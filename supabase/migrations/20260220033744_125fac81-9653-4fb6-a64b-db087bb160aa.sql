
-- 1. Create link_categories table
CREATE TABLE public.link_categories (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  code text NOT NULL UNIQUE,
  pin_hash text NOT NULL,
  reviewer_name text NOT NULL,
  auto_approve_to_main boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.link_categories ENABLE ROW LEVEL SECURITY;

-- Admin can CRUD
CREATE POLICY "Admin can manage link_categories"
ON public.link_categories FOR ALL
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Anyone can SELECT by code (for public review page)
CREATE POLICY "Anyone can view categories by code"
ON public.link_categories FOR SELECT
USING (true);

-- Trigger for updated_at
CREATE TRIGGER update_link_categories_updated_at
BEFORE UPDATE ON public.link_categories
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Add category_id to shareable_links
ALTER TABLE public.shareable_links
ADD COLUMN category_id uuid REFERENCES public.link_categories(id) ON DELETE SET NULL;

-- 3. Add sub-approval columns to pending_submissions
ALTER TABLE public.pending_submissions
ADD COLUMN sub_approved_by text,
ADD COLUMN sub_approved_at timestamptz;
