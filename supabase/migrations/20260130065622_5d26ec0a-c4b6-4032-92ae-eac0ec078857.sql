-- Update "Genset WP Biru" template to use fuel-only mode (no HM/KM tracking)
-- This will make the status default to '-' instead of 'standby'
UPDATE public.equipment_templates 
SET 
  uses_hm = false, 
  uses_km = false, 
  is_production = false 
WHERE equipment_name ILIKE '%Genset WP Biru%';