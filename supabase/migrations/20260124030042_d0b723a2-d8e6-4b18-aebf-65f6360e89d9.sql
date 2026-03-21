-- 1. Update Genset WP Biru to is_production = true (masuk Tabel 1)
UPDATE equipment_templates 
SET is_production = true, category = 'UNIT SUPPORT'
WHERE equipment_name = 'Genset WP Biru';

-- 2. Add is_production column to equipment_logs table to store the production flag
ALTER TABLE equipment_logs 
ADD COLUMN IF NOT EXISTS is_production boolean DEFAULT null;

-- 3. Add missing equipment templates for the data
INSERT INTO equipment_templates (equipment_name, equipment_code, category, uses_hm, uses_km, uses_fuel, is_active, is_production, created_by, sort_order)
VALUES 
  -- Unit Support (masuk Tabel 1 - is_production = true)
  ('Compactor 1', 'CPT-01', 'UNIT SUPPORT', true, false, true, true, true, (SELECT id FROM profiles LIMIT 1), 1),
  ('Grader 1', 'GD-01', 'UNIT SUPPORT', true, false, true, true, true, (SELECT id FROM profiles LIMIT 1), 2),
  ('Genset Jetty', NULL, 'UNIT SUPPORT', false, false, true, true, true, (SELECT id FROM profiles LIMIT 1), 3),
  ('Mesin Wp BMI', NULL, 'UNIT SUPPORT', false, false, true, true, true, (SELECT id FROM profiles LIMIT 1), 4),
  
  -- Wheel Loaders (masuk Tabel 1 - is_production = true) - Update existing
  ('Loader 1', 'WL-01', 'Wheel Loader (WL)', true, false, true, true, true, (SELECT id FROM profiles LIMIT 1), 1),
  ('Loader 2', 'WL-02', 'Wheel Loader (WL)', true, false, true, true, true, (SELECT id FROM profiles LIMIT 1), 2),
  ('Loader 4', 'WL-04', 'Wheel Loader (WL)', true, false, true, true, true, (SELECT id FROM profiles LIMIT 1), 4),
  
  -- BGW units (masuk Tabel 1 - is_production = true)
  ('BGW 214', 'BGW-214', 'UNIT SUPPORT', true, false, true, true, true, (SELECT id FROM profiles LIMIT 1), 10),
  ('BGW 217', 'BGW-217', 'UNIT SUPPORT', true, false, true, true, true, (SELECT id FROM profiles LIMIT 1), 11),
  ('BGW 218', 'BGW-218', 'UNIT SUPPORT', true, false, true, true, true, (SELECT id FROM profiles LIMIT 1), 12),
  ('BGW 337', 'BGW-337', 'UNIT SUPPORT', true, false, true, true, true, (SELECT id FROM profiles LIMIT 1), 13),
  ('BGW 338', 'BGW-338', 'UNIT SUPPORT', true, false, true, true, true, (SELECT id FROM profiles LIMIT 1), 14),
  ('BGW 340', 'BGW-340', 'UNIT SUPPORT', true, false, true, true, true, (SELECT id FROM profiles LIMIT 1), 15),
  
  -- Lainnya (masuk Tabel 2 - is_production = false)
  ('Workshop', NULL, 'Lainnya (lebih ke fuel/bbm)', false, false, true, true, false, (SELECT id FROM profiles LIMIT 1), 1),
  ('Pengapalan', NULL, 'Lainnya (lebih ke fuel/bbm)', false, false, true, true, false, (SELECT id FROM profiles LIMIT 1), 2),
  ('Sumbangan', NULL, 'Lainnya (lebih ke fuel/bbm)', false, false, true, true, false, (SELECT id FROM profiles LIMIT 1), 3),
  
  -- LV (Light Vehicle) - update category
  ('Lv 1', 'LV-01', 'Kendaraan Mobil Roda 4', false, true, true, true, true, (SELECT id FROM profiles LIMIT 1), 10),
  ('Lv 2', 'LV-02', 'Kendaraan Mobil Roda 4', false, true, true, true, true, (SELECT id FROM profiles LIMIT 1), 11),
  ('Lv 3', 'LV-03', 'Kendaraan Mobil Roda 4', false, true, true, true, true, (SELECT id FROM profiles LIMIT 1), 12)
ON CONFLICT DO NOTHING;

-- 4. Update existing wheel loaders to is_production = true
UPDATE equipment_templates 
SET is_production = true 
WHERE category = 'Wheel Loader (WL)';

-- 5. Update existing Kendaraan to is_production = true (masuk Tabel 1)
UPDATE equipment_templates 
SET is_production = true 
WHERE category = 'Kendaraan Mobil Roda 4' OR category = 'Kendaraan Motor Roda 2';