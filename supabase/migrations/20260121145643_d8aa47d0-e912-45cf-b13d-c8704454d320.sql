-- Update Equipment Logs for 20 January 2026 with HM/KM and Operator data

-- SHIFT PAGI - Equipment Updates
-- Excavator EXC 02
UPDATE equipment_logs 
SET operator_name = 'Pius', hm_start = 2548, hm_end = 2557
WHERE equipment_code = 'EXC 02' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Excavator EXC 07
UPDATE equipment_logs 
SET operator_name = 'Hardimus', hm_start = 2727, hm_end = 2734
WHERE equipment_code = 'EXC 07' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Excavator EXC 09
UPDATE equipment_logs 
SET operator_name = 'Sartono', hm_start = 3028, hm_end = 3036
WHERE equipment_code = 'EXC 09' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Excavator EXC 10
UPDATE equipment_logs 
SET operator_name = 'Ravael', hm_start = 2391, hm_end = 2400
WHERE equipment_code = 'EXC 10' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Excavator EXC 15
UPDATE equipment_logs 
SET operator_name = 'Yunus', hm_start = 370, hm_end = 380
WHERE equipment_code = 'EXC 15' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Dump Truck DT 01
UPDATE equipment_logs 
SET operator_name = 'Reza', hm_start = 3016, hm_end = 3025, km_start = 36207, km_end = 36299, uses_km = true
WHERE equipment_code = 'DT 01' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Dump Truck DT 03
UPDATE equipment_logs 
SET operator_name = 'Arya', hm_start = 2977, hm_end = 2986, km_start = 31875, km_end = 32211, uses_km = true
WHERE equipment_code = 'DT 03' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Dump Truck DT 04
UPDATE equipment_logs 
SET operator_name = 'Syawal', hm_start = 2986, hm_end = 2995, uses_km = true
WHERE equipment_code = 'DT 04' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Dump Truck DT 07
UPDATE equipment_logs 
SET operator_name = 'Kusnen', hm_start = 1169, hm_end = 1179, km_start = 9614, km_end = 9711, uses_km = true
WHERE equipment_code = 'DT 07' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Dump Truck DT 11
UPDATE equipment_logs 
SET operator_name = 'Mardian', hm_start = 1064, hm_end = 1073, km_start = 9004, km_end = 9102, uses_km = true
WHERE equipment_code = 'DT 11' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Dump Truck DT 14
UPDATE equipment_logs 
SET km_start = 6987, km_end = 7073, uses_km = true
WHERE equipment_code = 'DT 14' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- Dump Truck DT 17
UPDATE equipment_logs 
SET operator_name = 'Sahuriadi', hm_start = 896, hm_end = 905, km_start = 8134, km_end = 8218, uses_km = true
WHERE equipment_code = 'DT 17' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'pagi');

-- SHIFT MALAM - Equipment Updates
-- Excavator EXC 02
UPDATE equipment_logs 
SET operator_name = 'Bernadus', hm_start = 2557, hm_end = 2566
WHERE equipment_code = 'EXC 02' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Excavator EXC 07
UPDATE equipment_logs 
SET operator_name = 'Junialdi', hm_start = 2734, hm_end = 2742
WHERE equipment_code = 'EXC 07' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Excavator EXC 09
UPDATE equipment_logs 
SET operator_name = 'Dedi', hm_start = 3036, hm_end = 3044
WHERE equipment_code = 'EXC 09' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Excavator EXC 10
UPDATE equipment_logs 
SET operator_name = 'Sugianto', hm_start = 2400, hm_end = 2408
WHERE equipment_code = 'EXC 10' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Excavator EXC 15
UPDATE equipment_logs 
SET operator_name = 'Liswanto', hm_start = 380, hm_end = 389
WHERE equipment_code = 'EXC 15' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Dump Truck DT 01 - Malam
UPDATE equipment_logs 
SET operator_name = 'M. Aldo', hm_start = 3025, hm_end = 3034, km_start = 36299, km_end = 36391, uses_km = true
WHERE equipment_code = 'DT 01' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Dump Truck DT 03 - Malam
UPDATE equipment_logs 
SET operator_name = 'Rendi', hm_start = 2986, hm_end = 2995, km_start = 32211, km_end = 32305, uses_km = true
WHERE equipment_code = 'DT 03' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Dump Truck DT 04 - Malam
UPDATE equipment_logs 
SET operator_name = 'M. Safi`i', hm_start = 2995, hm_end = 3004, uses_km = true
WHERE equipment_code = 'DT 04' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Dump Truck DT 07 - Malam
UPDATE equipment_logs 
SET operator_name = 'Dedi', hm_start = 1179, hm_end = 1188, km_start = 9711, km_end = 9803, uses_km = true
WHERE equipment_code = 'DT 07' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Dump Truck DT 11 - Malam
UPDATE equipment_logs 
SET operator_name = 'Widodo', hm_start = 1073, hm_end = 1082, km_start = 9102, km_end = 9196, uses_km = true
WHERE equipment_code = 'DT 11' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Dump Truck DT 14 - Malam
UPDATE equipment_logs 
SET operator_name = 'Juanda', km_start = 7073, km_end = 7165, uses_km = true
WHERE equipment_code = 'DT 14' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');

-- Dump Truck DT 17 - Malam
UPDATE equipment_logs 
SET operator_name = 'Agus', hm_start = 905, hm_end = 914, km_start = 8218, km_end = 8310, uses_km = true
WHERE equipment_code = 'DT 17' 
AND operation_log_id IN (SELECT id FROM operation_logs WHERE date = '2026-01-20' AND shift = 'malam');