-- Add breakdown tracking columns to equipment_logs
ALTER TABLE equipment_logs 
ADD COLUMN IF NOT EXISTS breakdown_start_date date,
ADD COLUMN IF NOT EXISTS breakdown_end_date date;

-- Add status tracking columns to equipment_templates for reference
ALTER TABLE equipment_templates
ADD COLUMN IF NOT EXISTS current_status varchar DEFAULT 'standby',
ADD COLUMN IF NOT EXISTS status_since timestamp with time zone,
ADD COLUMN IF NOT EXISTS status_notes text;