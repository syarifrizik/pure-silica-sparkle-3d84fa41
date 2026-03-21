-- Create table for shareable links (permanent until deleted)
CREATE TABLE public.shareable_links (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  shift TEXT NOT NULL DEFAULT 'pagi' CHECK (shift IN ('pagi', 'malam')),
  allowed_fields JSONB NOT NULL DEFAULT '["mining_volume", "washing_volume", "barging_volume", "stock_ore", "weather", "notes"]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create table for pending submissions (staging before approval)
CREATE TABLE public.pending_submissions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  link_id UUID NOT NULL REFERENCES public.shareable_links(id) ON DELETE CASCADE,
  submitted_by_name TEXT,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  shift TEXT NOT NULL CHECK (shift IN ('pagi', 'malam')),
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  equipment_data JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.shareable_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pending_submissions ENABLE ROW LEVEL SECURITY;

-- RLS Policies for shareable_links (Admin only)
CREATE POLICY "Admin can view shareable links"
ON public.shareable_links FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::user_role));

CREATE POLICY "Admin can create shareable links"
ON public.shareable_links FOR INSERT
TO authenticated
WITH CHECK (has_role(auth.uid(), 'admin'::user_role) AND auth.uid() = created_by);

CREATE POLICY "Admin can update shareable links"
ON public.shareable_links FOR UPDATE
TO authenticated
USING (has_role(auth.uid(), 'admin'::user_role));

CREATE POLICY "Admin can delete shareable links"
ON public.shareable_links FOR DELETE
TO authenticated
USING (has_role(auth.uid(), 'admin'::user_role));

-- Public can view active links by code (for the public form)
CREATE POLICY "Anyone can view active link by code"
ON public.shareable_links FOR SELECT
TO anon
USING (is_active = true);

-- RLS Policies for pending_submissions
-- Anyone can submit (anon users from public form)
CREATE POLICY "Anyone can submit via public form"
ON public.pending_submissions FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.shareable_links 
    WHERE id = link_id AND is_active = true
  )
);

-- Admin can view all submissions
CREATE POLICY "Admin can view all submissions"
ON public.pending_submissions FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::user_role));

-- Admin can update submissions (approve/reject)
CREATE POLICY "Admin can update submissions"
ON public.pending_submissions FOR UPDATE
TO authenticated
USING (has_role(auth.uid(), 'admin'::user_role));

-- Admin can delete submissions
CREATE POLICY "Admin can delete submissions"
ON public.pending_submissions FOR DELETE
TO authenticated
USING (has_role(auth.uid(), 'admin'::user_role));

-- Create indexes for performance
CREATE INDEX idx_shareable_links_code ON public.shareable_links(code);
CREATE INDEX idx_shareable_links_is_active ON public.shareable_links(is_active);
CREATE INDEX idx_pending_submissions_link_id ON public.pending_submissions(link_id);
CREATE INDEX idx_pending_submissions_status ON public.pending_submissions(status);
CREATE INDEX idx_pending_submissions_date ON public.pending_submissions(date);

-- Trigger to update updated_at
CREATE TRIGGER update_shareable_links_updated_at
BEFORE UPDATE ON public.shareable_links
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Enable realtime for pending_submissions
ALTER PUBLICATION supabase_realtime ADD TABLE public.pending_submissions;