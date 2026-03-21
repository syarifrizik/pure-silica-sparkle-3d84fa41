-- Update Equipment Logs for 20 January 2026 with HM/KM and Operator data
-- Using equipment_name instead of equipment_code

-- First, let's update equipment_code for all equipment that needs it
UPDATE equipment_logs 
SET equipment_code = 'EXC 0' || SUBSTRING(equipment_name FROM '[0-9]+')
WHERE equipment_name LIKE 'Excavator%' 
AND equipment_code IS NULL
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20');

UPDATE equipment_logs 
SET equipment_code = 'DT 0' || SUBSTRING(equipment_name FROM '[0-9]+')
WHERE equipment_name LIKE 'Dump Truck%' 
AND equipment_code IS NULL
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20');

-- Fix codes that have extra leading zeros (e.g., DT 010 -> DT 10)
UPDATE equipment_logs 
SET equipment_code = 
  CASE 
    WHEN equipment_code LIKE 'DT 0%' AND LENGTH(SUBSTRING(equipment_code FROM '[0-9]+')) > 2 
    THEN 'DT ' || LTRIM(SUBSTRING(equipment_code FROM '[0-9]+'), '0')
    WHEN equipment_code LIKE 'EXC 0%' AND LENGTH(SUBSTRING(equipment_code FROM '[0-9]+')) > 2 
    THEN 'EXC ' || LTRIM(SUBSTRING(equipment_code FROM '[0-9]+'), '0')
    ELSE equipment_code
  END
WHERE operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20');

-- SHIFT PAGI - Equipment Updates by equipment_name

-- Excavator 2 (should be EXC 02)
UPDATE equipment_logs 
SET operator_name = 'Pius', hm_start = 2548, hm_end = 2557
WHERE equipment_name = 'Excavator 2'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Excavator 7
UPDATE equipment_logs 
SET operator_name = 'Hardimus', hm_start = 2727, hm_end = 2734
WHERE equipment_name = 'Excavator 7'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Excavator 9
UPDATE equipment_logs 
SET operator_name = 'Sartono', hm_start = 3028, hm_end = 3036
WHERE equipment_name = 'Excavator 9'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Excavator 10
UPDATE equipment_logs 
SET operator_name = 'Ravael', hm_start = 2391, hm_end = 2400
WHERE equipment_name = 'Excavator 10'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Excavator 15
UPDATE equipment_logs 
SET operator_name = 'Yunus', hm_start = 370, hm_end = 380
WHERE equipment_name = 'Excavator 15'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Dump Truck 1
UPDATE equipment_logs 
SET operator_name = 'Reza', hm_start = 3016, hm_end = 3025, km_start = 36207, km_end = 36299, uses_km = true
WHERE equipment_name = 'Dump Truck 1'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Dump Truck 3
UPDATE equipment_logs 
SET operator_name = 'Arya', hm_start = 2977, hm_end = 2986, km_start = 31875, km_end = 32211, uses_km = true
WHERE equipment_name = 'Dump Truck 3'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Dump Truck 4
UPDATE equipment_logs 
SET operator_name = 'Syawal', hm_start = 2986, hm_end = 2995, uses_km = true
WHERE equipment_name = 'Dump Truck 4'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Dump Truck 7
UPDATE equipment_logs 
SET operator_name = 'Kusnen', hm_start = 1169, hm_end = 1179, km_start = 9614, km_end = 9711, uses_km = true
WHERE equipment_name = 'Dump Truck 7'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Dump Truck 11
UPDATE equipment_logs 
SET operator_name = 'Mardian', hm_start = 1064, hm_end = 1073, km_start = 9004, km_end = 9102, uses_km = true
WHERE equipment_name = 'Dump Truck 11'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Dump Truck 14
UPDATE equipment_logs 
SET km_start = 6987, km_end = 7073, uses_km = true
WHERE equipment_name = 'Dump Truck 14'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Dump Truck 17
UPDATE equipment_logs 
SET operator_name = 'Sahuriadi', hm_start = 896, hm_end = 905, km_start = 8134, km_end = 8218, uses_km = true
WHERE equipment_name = 'Dump Truck 17'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- SHIFT MALAM - Equipment Updates

-- Excavator 2 - Malam
UPDATE equipment_logs 
SET operator_name = 'Bernadus', hm_start = 2557, hm_end = 2566
WHERE equipment_name = 'Excavator 2'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Excavator 7 - Malam
UPDATE equipment_logs 
SET operator_name = 'Junialdi', hm_start = 2734, hm_end = 2742
WHERE equipment_name = 'Excavator 7'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Excavator 9 - Malam
UPDATE equipment_logs 
SET operator_name = 'Dedi', hm_start = 3036, hm_end = 3044
WHERE equipment_name = 'Excavator 9'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Excavator 10 - Malam
UPDATE equipment_logs 
SET operator_name = 'Sugianto', hm_start = 2400, hm_end = 2408
WHERE equipment_name = 'Excavator 10'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Excavator 15 - Malam
UPDATE equipment_logs 
SET operator_name = 'Liswanto', hm_start = 380, hm_end = 389
WHERE equipment_name = 'Excavator 15'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Dump Truck 1 - Malam
UPDATE equipment_logs 
SET operator_name = 'M. Aldo', hm_start = 3025, hm_end = 3034, km_start = 36299, km_end = 36391, uses_km = true
WHERE equipment_name = 'Dump Truck 1'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Dump Truck 3 - Malam
UPDATE equipment_logs 
SET operator_name = 'Rendi', hm_start = 2986, hm_end = 2995, km_start = 32211, km_end = 32305, uses_km = true
WHERE equipment_name = 'Dump Truck 3'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Dump Truck 4 - Malam
UPDATE equipment_logs 
SET operator_name = 'M. Safi''i', hm_start = 2995, hm_end = 3004, uses_km = true
WHERE equipment_name = 'Dump Truck 4'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Dump Truck 7 - Malam
UPDATE equipment_logs 
SET operator_name = 'Dedi', hm_start = 1179, hm_end = 1188, km_start = 9711, km_end = 9803, uses_km = true
WHERE equipment_name = 'Dump Truck 7'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Dump Truck 11 - Malam
UPDATE equipment_logs 
SET operator_name = 'Widodo', hm_start = 1073, hm_end = 1082, km_start = 9102, km_end = 9196, uses_km = true
WHERE equipment_name = 'Dump Truck 11'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Dump Truck 14 - Malam
UPDATE equipment_logs 
SET operator_name = 'Juanda', km_start = 7073, km_end = 7165, uses_km = true
WHERE equipment_name = 'Dump Truck 14'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Dump Truck 17 - Malam
UPDATE equipment_logs 
SET operator_name = 'Agus', hm_start = 905, hm_end = 914, km_start = 8218, km_end = 8310, uses_km = true
WHERE equipment_name = 'Dump Truck 17'
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');