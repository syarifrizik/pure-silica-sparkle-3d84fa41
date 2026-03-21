-- Add km_pending column to equipment_logs table
ALTER TABLE public.equipment_logs
ADD COLUMN IF NOT EXISTS km_pending BOOLEAN DEFAULT false;

COMMENT ON COLUMN public.equipment_logs.km_pending IS 'Flag if KM reading is pending to be recorded later';