-- Add new columns for handling equipment without HM and pending HM
ALTER TABLE public.equipment_logs
ADD COLUMN IF NOT EXISTS uses_hm BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS operating_start_time TIME NULL,
ADD COLUMN IF NOT EXISTS operating_end_time TIME NULL,
ADD COLUMN IF NOT EXISTS hm_pending BOOLEAN DEFAULT false;

-- Add comment for documentation
COMMENT ON COLUMN public.equipment_logs.uses_hm IS 'Whether equipment uses Hour Meter tracking';
COMMENT ON COLUMN public.equipment_logs.operating_start_time IS 'Start time for non-HM equipment';
COMMENT ON COLUMN public.equipment_logs.operating_end_time IS 'End time for non-HM equipment';
COMMENT ON COLUMN public.equipment_logs.hm_pending IS 'Flag if HM reading is pending to be recorded later';

-- Also add uses_hm to equipment_templates for default setting
ALTER TABLE public.equipment_templates
ADD COLUMN IF NOT EXISTS uses_hm BOOLEAN DEFAULT true;

COMMENT ON COLUMN public.equipment_templates.uses_hm IS 'Default HM tracking setting for this equipment type';