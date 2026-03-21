-- 1. Add new columns to equipment_templates
ALTER TABLE equipment_templates ADD COLUMN IF NOT EXISTS category VARCHAR(50);
ALTER TABLE equipment_templates ADD COLUMN IF NOT EXISTS vendor VARCHAR(100);
ALTER TABLE equipment_templates ADD COLUMN IF NOT EXISTS uses_km BOOLEAN DEFAULT false;
ALTER TABLE equipment_templates ADD COLUMN IF NOT EXISTS uses_fuel BOOLEAN DEFAULT true;
ALTER TABLE equipment_templates ADD COLUMN IF NOT EXISTS last_km NUMERIC(12,2);
ALTER TABLE equipment_templates ADD COLUMN IF NOT EXISTS service_interval_km NUMERIC(12,2);
ALTER TABLE equipment_templates ADD COLUMN IF NOT EXISTS service_interval_hm NUMERIC(12,2);
ALTER TABLE equipment_templates ADD COLUMN IF NOT EXISTS template_notes TEXT;

-- 2. Add uses_fuel column to equipment_logs
ALTER TABLE equipment_logs ADD COLUMN IF NOT EXISTS uses_fuel BOOLEAN DEFAULT true;
ALTER TABLE equipment_logs ADD COLUMN IF NOT EXISTS vendor VARCHAR(100);

-- 3. Create index for category lookups
CREATE INDEX IF NOT EXISTS idx_equipment_templates_category ON equipment_templates(category);
CREATE INDEX IF NOT EXISTS idx_equipment_templates_vendor ON equipment_templates(vendor);