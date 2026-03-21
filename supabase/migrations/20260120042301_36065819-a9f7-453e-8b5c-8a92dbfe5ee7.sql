-- Update existing equipment templates with categories
UPDATE equipment_templates SET category = 'Dump Truck' WHERE equipment_name ILIKE '%dump%' OR equipment_name ILIKE '%hino%';
UPDATE equipment_templates SET category = 'Excavator' WHERE equipment_name ILIKE '%excavator%' OR equipment_name ILIKE '%komatsu%' OR equipment_name ILIKE '%hitachi%';
UPDATE equipment_templates SET category = 'Wheel Loader' WHERE equipment_name ILIKE '%loader%' OR equipment_name ILIKE '%cat%';
UPDATE equipment_templates SET category = 'Pendukung' WHERE equipment_name ILIKE '%genset%' OR equipment_name ILIKE '%pompa%' OR equipment_name ILIKE '%kompresor%';

-- Insert SHACMAN F3000 Dump Trucks (17 units: DT-01 to DT-18, skip DT-13)
INSERT INTO equipment_templates (equipment_name, equipment_code, category, vendor, uses_hm, uses_km, uses_fuel, service_interval_km, created_by)
SELECT 'SHACMAN F3000', 'DT-' || LPAD(n::text, 2, '0'), 'Dump Truck', 'UNIQUIP', false, true, true, 5000, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2'::uuid
FROM generate_series(1, 18) AS n
WHERE n != 13
ON CONFLICT DO NOTHING;

-- Insert SANY SY215C Excavators (7 units: EX-01 to EX-07)
INSERT INTO equipment_templates (equipment_name, equipment_code, category, vendor, uses_hm, uses_km, uses_fuel, service_interval_hm, created_by)
SELECT 'SANY SY215C', 'EX-' || LPAD(n::text, 2, '0'), 'Excavator', 'SANY', true, false, true, 500, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2'::uuid
FROM generate_series(1, 7) AS n
ON CONFLICT DO NOTHING;

-- Insert CAT 320GX Excavators (3 units: EX-08, EX-09, EX-10)
INSERT INTO equipment_templates (equipment_name, equipment_code, category, vendor, uses_hm, uses_km, uses_fuel, service_interval_hm, created_by)
SELECT 'CAT 320GX', 'EX-' || LPAD(n::text, 2, '0'), 'Excavator', 'TRAKINDO', true, false, true, 500, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2'::uuid
FROM generate_series(8, 10) AS n
ON CONFLICT DO NOTHING;

-- Insert HYUNDAI HX300HD Excavators (3 units: EX-11, EX-14, EX-15)
INSERT INTO equipment_templates (equipment_name, equipment_code, category, vendor, uses_hm, uses_km, uses_fuel, service_interval_hm, created_by)
VALUES 
  ('HYUNDAI HX300HD', 'EX-11', 'Excavator', 'UNIQUIP', true, false, true, 250, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2'::uuid),
  ('HYUNDAI HX300HD', 'EX-14', 'Excavator', 'UNIQUIP', true, false, true, 250, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2'::uuid),
  ('HYUNDAI HX300HD', 'EX-15', 'Excavator', 'UNIQUIP', true, false, true, 250, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2'::uuid)
ON CONFLICT DO NOTHING;

-- Insert ZOOMLION ZE215E Excavator (1 unit: EX-12)
INSERT INTO equipment_templates (equipment_name, equipment_code, category, vendor, uses_hm, uses_km, uses_fuel, service_interval_hm, created_by)
VALUES ('ZOOMLION ZE215E', 'EX-12', 'Excavator', 'ZOOMLION', true, false, true, 500, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2'::uuid)
ON CONFLICT DO NOTHING;

-- Insert SANY SW936K1 Wheel Loaders (4 units: WL-01 to WL-04)
INSERT INTO equipment_templates (equipment_name, equipment_code, category, vendor, uses_hm, uses_km, uses_fuel, service_interval_hm, created_by)
SELECT 'SANY SW936K1', 'WL-' || LPAD(n::text, 2, '0'), 'Wheel Loader', 'SANY', true, false, true, 500, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2'::uuid
FROM generate_series(1, 4) AS n
ON CONFLICT DO NOTHING;

-- Insert CHANGLIN 713H Grader (1 unit: MG-01)
INSERT INTO equipment_templates (equipment_name, equipment_code, category, vendor, uses_hm, uses_km, uses_fuel, service_interval_hm, created_by)
VALUES ('CHANGLIN 713H', 'MG-01', 'Grader', 'UNIQUIP', true, false, true, 250, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2'::uuid)
ON CONFLICT DO NOTHING;

-- Insert DYNAPAC DRS120D Compactor (1 unit: CP-01)
INSERT INTO equipment_templates (equipment_name, equipment_code, category, vendor, uses_hm, uses_km, uses_fuel, service_interval_hm, created_by)
VALUES ('DYNAPAC DRS120D', 'CP-01', 'Compactor', 'UNIQUIP', true, false, true, 500, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2'::uuid)
ON CONFLICT DO NOTHING;

-- Insert Toyota Hilux Double Cabin 2.8 (1 unit: LV-01)
INSERT INTO equipment_templates (equipment_name, equipment_code, category, vendor, uses_hm, uses_km, uses_fuel, service_interval_km, created_by)
VALUES ('Toyota Hilux Double Cabin 2.8', 'LV-01', 'Light Vehicle', 'TOYOTA', false, true, true, 10000, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2'::uuid)
ON CONFLICT DO NOTHING;

-- Insert Toyota Hilux Double Cabin 2.4 G (1 unit: LV-02)
INSERT INTO equipment_templates (equipment_name, equipment_code, category, vendor, uses_hm, uses_km, uses_fuel, service_interval_km, created_by)
VALUES ('Toyota Hilux Double Cabin 2.4 G', 'LV-02', 'Light Vehicle', 'TOYOTA', false, true, true, 10000, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2'::uuid)
ON CONFLICT DO NOTHING;

-- Insert Mitsubishi Triton Single Cabin GLX (1 unit: LV-03)
INSERT INTO equipment_templates (equipment_name, equipment_code, category, vendor, uses_hm, uses_km, uses_fuel, service_interval_km, created_by)
VALUES ('Mitsubishi Triton Single Cabin GLX', 'LV-03', 'Light Vehicle', 'MITSUBISHI', false, true, true, 10000, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2'::uuid)
ON CONFLICT DO NOTHING;

-- Insert Honda CB 150 Verza Motorcycles (3 units: MT-01 to MT-03)
INSERT INTO equipment_templates (equipment_name, equipment_code, category, vendor, uses_hm, uses_km, uses_fuel, service_interval_km, created_by)
SELECT 'Honda CB 150 Verza', 'MT-' || LPAD(n::text, 2, '0'), 'Motor', 'HONDA', false, true, true, 3000, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2'::uuid
FROM generate_series(1, 3) AS n
ON CONFLICT DO NOTHING;