-- Insert Operation Logs for 20 January 2026
-- First, create new equipment templates if needed
INSERT INTO equipment_templates (equipment_name, equipment_code, category, uses_hm, uses_km, uses_fuel, created_by)
SELECT 'Mesin Wp BMI', 'MESIN-WP-BMI', 'Genset', false, false, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f'
WHERE NOT EXISTS (SELECT 1 FROM equipment_templates WHERE equipment_name = 'Mesin Wp BMI');

INSERT INTO equipment_templates (equipment_name, equipment_code, category, uses_hm, uses_km, uses_fuel, created_by)
SELECT 'Peminjaman BMI', 'PINJAM-BMI', 'Lainnya', false, false, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f'
WHERE NOT EXISTS (SELECT 1 FROM equipment_templates WHERE equipment_name = 'Peminjaman BMI');

-- Create operation logs for 20 January 2026
-- Morning shift
INSERT INTO operation_logs (
  id, date, shift, mining_volume, washing_volume, barging_volume, stock_ore,
  notes, created_by, visibility
) VALUES (
  gen_random_uuid(),
  '2026-01-20',
  'pagi',
  1940,
  1408,
  0,
  22506.87,
  'Waduk WP Karim surut sehingga mengganggu produksi',
  '100d6ef7-f406-4834-94f7-737dbafdbb8f',
  'team'
);

-- Night shift
INSERT INTO operation_logs (
  id, date, shift, mining_volume, washing_volume, barging_volume, stock_ore,
  notes, created_by, visibility
) VALUES (
  gen_random_uuid(),
  '2026-01-20',
  'malam',
  508,
  879,
  0,
  22506.87,
  NULL,
  '100d6ef7-f406-4834-94f7-737dbafdbb8f',
  'team'
);

-- Now insert equipment logs using the operation_log_id from the inserted logs
-- Morning shift equipment
WITH morning_log AS (
  SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi' LIMIT 1
)
INSERT INTO equipment_logs (operation_log_id, equipment_name, equipment_code, operator_name, hm_start, hm_end, km_start, km_end, fuel_filled, uses_hm, uses_km, uses_fuel, status)
SELECT 
  morning_log.id,
  v.equipment_name,
  v.equipment_code,
  v.operator_name,
  v.hm_start,
  v.hm_end,
  v.km_start,
  v.km_end,
  v.fuel_filled,
  v.uses_hm,
  v.uses_km,
  v.uses_fuel,
  v.status
FROM morning_log, (VALUES
  -- Operating units with data
  ('Excavator', 'EXC 02', 'Pius', 2548, 2557, NULL::numeric, NULL::numeric, NULL::numeric, true, false, true, 'operasi'),
  ('Excavator', 'EXC 07', 'Hardimus', 2727, 2734, NULL, NULL, NULL, true, false, true, 'operasi'),
  ('Excavator', 'EXC 09', 'Sartono', 3028, 3036, NULL, NULL, 170, true, false, true, 'operasi'),
  ('Excavator', 'EXC 10', 'Ravael', 2391, 2400, NULL, NULL, 220, true, false, true, 'operasi'),
  ('Excavator', 'EXC 15', 'Yunus', 370, 380, NULL, NULL, 220, true, false, true, 'operasi'),
  ('Grader', 'GD 01', 'Reza', 3016, 3025, NULL, NULL, 220, true, false, true, 'operasi'),
  ('Dump Truck', 'DT 01', NULL, NULL, NULL, 36207, 36299, NULL, false, true, true, 'operasi'),
  ('Dump Truck', 'DT 03', 'Arya', 2977, 2986, 31875, 32211, NULL, true, true, true, 'operasi'),
  ('Dump Truck', 'DT 04', 'Syawal', 2986, 2995, NULL, NULL, NULL, true, false, true, 'operasi'),
  ('Dump Truck', 'DT 07', 'Kusnen', 1169, 1179, 9614, 9711, NULL, true, true, true, 'operasi'),
  ('Dump Truck', 'DT 11', 'Mardian', 1064, 1073, 9004, 9102, 140, true, true, true, 'operasi'),
  ('Dump Truck', 'DT 14', NULL, NULL, NULL, 6987, 7073, NULL, false, true, true, 'operasi'),
  ('Dump Truck', 'DT 17', 'Sahuriadi', 896, 905, 8134, 8218, 115, true, true, true, 'operasi'),
  -- Fuel only units
  ('Excavator', 'EXC 11', NULL, NULL, NULL, NULL, NULL, 250, true, false, true, 'standby'),
  ('Excavator', 'EXC 14', NULL, NULL, NULL, NULL, NULL, 260, true, false, true, 'standby'),
  ('Excavator', 'EXC 05', NULL, NULL, NULL, NULL, NULL, 100, true, false, true, 'standby'),
  ('Excavator', 'EXC 04', NULL, NULL, NULL, NULL, NULL, 120, true, false, true, 'standby'),
  ('Genset Wp Biru', 'GENSET-WP-BIRU', NULL, NULL, NULL, NULL, NULL, 305, false, false, true, 'operasi'),
  ('Mesin Wp BMI', 'MESIN-WP-BMI', NULL, NULL, NULL, NULL, NULL, 650, false, false, true, 'operasi'),
  ('LV 1', 'LV-01', NULL, NULL, NULL, NULL, NULL, 55, false, false, true, 'operasi'),
  ('Peminjaman BMI', 'PINJAM-BMI', NULL, NULL, NULL, NULL, NULL, 2000, false, false, true, 'operasi'),
  -- Standby units
  ('Excavator', 'EXC 01', NULL, NULL, NULL, NULL, NULL, NULL, true, false, true, 'standby'),
  ('Excavator', 'EXC 03', NULL, NULL, NULL, NULL, NULL, NULL, true, false, true, 'standby'),
  ('Excavator', 'EXC 06', NULL, NULL, NULL, NULL, NULL, NULL, true, false, true, 'standby'),
  ('Excavator', 'EXC 08', NULL, NULL, NULL, NULL, NULL, NULL, true, false, true, 'standby'),
  ('Excavator', 'EXC 12', NULL, NULL, NULL, NULL, NULL, NULL, true, false, true, 'standby'),
  ('Compactor', 'CPT 01', NULL, NULL, NULL, NULL, NULL, NULL, true, false, true, 'standby'),
  ('Dump Truck', 'DT 02', NULL, NULL, NULL, NULL, NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 05', NULL, NULL, NULL, NULL, NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 06', NULL, NULL, NULL, NULL, NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 08', NULL, NULL, NULL, NULL, NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 09', NULL, NULL, NULL, NULL, NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 10', NULL, NULL, NULL, NULL, NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 12', NULL, NULL, NULL, NULL, NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 13', NULL, NULL, NULL, NULL, NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 15', NULL, NULL, NULL, NULL, NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 16', NULL, NULL, NULL, NULL, NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 18', NULL, NULL, NULL, NULL, NULL, NULL, true, true, true, 'standby')
) AS v(equipment_name, equipment_code, operator_name, hm_start, hm_end, km_start, km_end, fuel_filled, uses_hm, uses_km, uses_fuel, status);

-- Night shift equipment
WITH night_log AS (
  SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam' LIMIT 1
)
INSERT INTO equipment_logs (operation_log_id, equipment_name, equipment_code, operator_name, fuel_filled, uses_hm, uses_km, uses_fuel, status)
SELECT 
  night_log.id,
  v.equipment_name,
  v.equipment_code,
  v.operator_name,
  v.fuel_filled,
  v.uses_hm,
  v.uses_km,
  v.uses_fuel,
  v.status
FROM night_log, (VALUES
  -- Fuel units for night shift
  ('Genset Wp Biru', 'GENSET-WP-BIRU', NULL, 200::numeric, false, false, true, 'operasi'),
  ('Excavator', 'EXC 11', NULL, 150, true, false, true, 'standby'),
  ('Excavator', 'EXC 01', NULL, 100, true, false, true, 'standby'),
  ('Excavator', 'EXC 04', NULL, 150, true, false, true, 'standby'),
  ('Excavator', 'EXC 05', NULL, 130, true, false, true, 'standby'),
  ('Dump Truck', 'DT 11', NULL, 120, true, true, true, 'standby'),
  ('Dump Truck', 'DT 01', NULL, 280, true, true, true, 'standby'),
  ('Dump Truck', 'DT 04', NULL, 130, true, true, true, 'standby'),
  ('Dump Truck', 'DT 03', NULL, 180, true, true, true, 'standby'),
  ('Dump Truck', 'DT 14', NULL, 160, true, true, true, 'standby'),
  ('Dump Truck', 'DT 07', NULL, 200, true, true, true, 'standby'),
  ('Dump Truck', 'DT 13', NULL, 100, true, true, true, 'standby'),
  -- Other standby units
  ('Excavator', 'EXC 02', NULL, NULL, true, false, true, 'standby'),
  ('Excavator', 'EXC 03', NULL, NULL, true, false, true, 'standby'),
  ('Excavator', 'EXC 06', NULL, NULL, true, false, true, 'standby'),
  ('Excavator', 'EXC 07', NULL, NULL, true, false, true, 'standby'),
  ('Excavator', 'EXC 08', NULL, NULL, true, false, true, 'standby'),
  ('Excavator', 'EXC 09', NULL, NULL, true, false, true, 'standby'),
  ('Excavator', 'EXC 10', NULL, NULL, true, false, true, 'standby'),
  ('Excavator', 'EXC 12', NULL, NULL, true, false, true, 'standby'),
  ('Excavator', 'EXC 14', NULL, NULL, true, false, true, 'standby'),
  ('Excavator', 'EXC 15', NULL, NULL, true, false, true, 'standby'),
  ('Compactor', 'CPT 01', NULL, NULL, true, false, true, 'standby'),
  ('Grader', 'GD 01', NULL, NULL, true, false, true, 'standby'),
  ('Dump Truck', 'DT 02', NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 05', NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 06', NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 08', NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 09', NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 10', NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 12', NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 15', NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 16', NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 17', NULL, NULL, true, true, true, 'standby'),
  ('Dump Truck', 'DT 18', NULL, NULL, true, true, true, 'standby')
) AS v(equipment_name, equipment_code, operator_name, fuel_filled, uses_hm, uses_km, uses_fuel, status);