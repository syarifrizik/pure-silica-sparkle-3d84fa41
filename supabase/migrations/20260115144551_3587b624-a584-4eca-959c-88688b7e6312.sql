-- Create production_targets table for CRUD target management
CREATE TABLE public.production_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_type VARCHAR NOT NULL CHECK (period_type IN ('daily', 'monthly', 'yearly')),
  target_value NUMERIC NOT NULL DEFAULT 0,
  start_date DATE NOT NULL,
  end_date DATE,
  calculation_method VARCHAR NOT NULL DEFAULT 'fixed' CHECK (calculation_method IN ('fixed', 'distributed')),
  notes TEXT,
  is_active BOOLEAN DEFAULT true,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.production_targets ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "All authenticated users can view production targets"
ON public.production_targets FOR SELECT
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can create production targets"
ON public.production_targets FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::user_role));

CREATE POLICY "Admins can update production targets"
ON public.production_targets FOR UPDATE
USING (has_role(auth.uid(), 'admin'::user_role));

CREATE POLICY "Admins can delete production targets"
ON public.production_targets FOR DELETE
USING (has_role(auth.uid(), 'admin'::user_role));

-- Trigger for updated_at
CREATE TRIGGER update_production_targets_updated_at
BEFORE UPDATE ON public.production_targets
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insert sample targets
INSERT INTO public.production_targets (period_type, target_value, start_date, end_date, calculation_method, notes, created_by)
SELECT 
  'monthly',
  50000,
  DATE_TRUNC('month', CURRENT_DATE),
  (DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month - 1 day')::DATE,
  'distributed',
  'Target produksi mining bulanan Januari 2025',
  id
FROM auth.users LIMIT 1;

INSERT INTO public.production_targets (period_type, target_value, start_date, end_date, calculation_method, notes, created_by)
SELECT 
  'yearly',
  600000,
  DATE_TRUNC('year', CURRENT_DATE),
  (DATE_TRUNC('year', CURRENT_DATE) + INTERVAL '1 year - 1 day')::DATE,
  'distributed',
  'Target produksi mining tahunan 2025',
  id
FROM auth.users LIMIT 1;