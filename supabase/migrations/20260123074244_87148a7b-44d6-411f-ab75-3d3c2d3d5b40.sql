-- Add is_production column to equipment_templates
ALTER TABLE public.equipment_templates
ADD COLUMN IF NOT EXISTS is_production BOOLEAN DEFAULT true;

COMMENT ON COLUMN public.equipment_templates.is_production IS 
  'true = Tabel 1 (Alat Produksi), false = Tabel 2 (BBM Lainnya)';

-- Update existing: fuel-only items ke Tabel 2
UPDATE public.equipment_templates
SET is_production = false
WHERE uses_hm = false AND uses_km = false;