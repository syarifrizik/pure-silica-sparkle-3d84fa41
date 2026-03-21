-- Equipment logs untuk 1-5 Januari 2026 (Batch 1)
-- Mapping:
-- 2026-01-01 pagi: 11111111-0101-2026-0001-000000000001
-- 2026-01-01 malam: 233bfc38-2adb-41b5-9b87-1105f2625765
-- 2026-01-02 pagi: 9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1
-- 2026-01-02 malam: 98661412-ccdc-42cc-a4d6-8257d39c1602
-- 2026-01-03 pagi: 64a631d3-af50-4942-bee3-62dd70e9a7f7
-- 2026-01-03 malam: e8f256f0-f53b-419c-8222-4590c8d6f3e9
-- 2026-01-04 pagi: a9353a03-457e-499a-9669-39d2344c6314
-- 2026-01-04 malam: 9ba72dd6-e03b-4a0a-8dbe-b33d62e4d84d
-- 2026-01-05 pagi: daf39d00-1c35-450d-8c9f-6c7c69c7ef18
-- 2026-01-05 malam: 33adef06-9ebd-4deb-85d6-8aca873e3266

INSERT INTO equipment_logs (operation_log_id, equipment_name, equipment_code, hm_start, hm_end, km_start, km_end, fuel_filled, uses_hm, uses_km, uses_fuel, is_production, status)
VALUES
-- 01/01/2026 Pagi
('11111111-0101-2026-0001-000000000001', 'Genset Mes', NULL, NULL, NULL, NULL, NULL, 70, false, false, true, false, '-'),
('11111111-0101-2026-0001-000000000001', 'Excavator 1', 'EXC 01', NULL, 2458, NULL, NULL, 180, true, false, true, true, 'operasi'),
('11111111-0101-2026-0001-000000000001', 'Excavator 5', 'EXC 05', NULL, 2552, NULL, NULL, 160, true, false, true, true, 'operasi'),
('11111111-0101-2026-0001-000000000001', 'Excavator 7', 'EXC 07', NULL, 1985, NULL, NULL, 120, true, false, true, true, 'operasi'),
('11111111-0101-2026-0001-000000000001', 'Excavator 2', 'EXC 02', NULL, 2393, NULL, NULL, 130, true, false, true, true, 'operasi'),
('11111111-0101-2026-0001-000000000001', 'Excavator 14', 'EXC 14', NULL, 39, NULL, NULL, 140, true, false, true, true, 'operasi'),

-- 01/01/2026 Malam
('233bfc38-2adb-41b5-9b87-1105f2625765', 'Excavator 10', 'EXC 10', NULL, 2131, NULL, NULL, 60, true, false, true, true, 'operasi'),
('233bfc38-2adb-41b5-9b87-1105f2625765', 'Excavator 15', 'EXC 15', NULL, 39, NULL, NULL, 200, true, false, true, true, 'operasi'),
('233bfc38-2adb-41b5-9b87-1105f2625765', 'Excavator 9', 'EXC 09', NULL, 2741, NULL, NULL, 160, true, false, true, true, 'operasi'),
('233bfc38-2adb-41b5-9b87-1105f2625765', 'Excavator 5', 'EXC 05', NULL, 2556, NULL, NULL, 60, true, false, true, true, 'operasi'),
('233bfc38-2adb-41b5-9b87-1105f2625765', 'Dump Truck 12', 'DT 12', NULL, 785, NULL, 7898, 160, true, true, true, true, 'operasi'),
('233bfc38-2adb-41b5-9b87-1105f2625765', 'Dump Truck 13', 'DT 13', NULL, 606, NULL, 5736, 147, true, true, true, true, 'operasi'),
('233bfc38-2adb-41b5-9b87-1105f2625765', 'Dump Truck 4', 'DT 04', NULL, 3110, NULL, 36619, 233, true, true, true, true, 'operasi'),
('233bfc38-2adb-41b5-9b87-1105f2625765', 'Dump Truck 3', 'DT 03', NULL, 2728, NULL, 29760, 155, true, true, true, true, 'operasi'),
('233bfc38-2adb-41b5-9b87-1105f2625765', 'Dump Truck 18', 'DT 18', NULL, 409, NULL, 3480, 137, true, true, true, true, 'operasi'),
('233bfc38-2adb-41b5-9b87-1105f2625765', 'Excavator 1', 'EXC 01', NULL, 2462, NULL, NULL, 50, true, false, true, true, 'operasi'),

-- 02/01/2026 Pagi
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Excavator 15', 'EXC 15', NULL, NULL, NULL, NULL, 190, true, false, true, true, 'operasi'),
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Excavator 5', 'EXC 05', NULL, NULL, NULL, NULL, 140, true, false, true, true, 'operasi'),
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Dump Truck 7', 'DT 07', NULL, 585, NULL, 7369, 237, true, true, true, true, 'operasi'),
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Dump Truck 12', 'DT 12', NULL, 794, NULL, 7978, 128, true, true, true, true, 'operasi'),
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Dump Truck 14', 'DT 14', NULL, 435, NULL, 5056, 240, true, true, true, true, 'operasi'),
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Dump Truck 1', 'DT 01', NULL, 2772, NULL, 34213, 160, true, true, true, true, 'operasi'),
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Dump Truck 11', 'DT 11', NULL, 778, NULL, 6667, 160, true, true, true, true, 'operasi'),
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Dump Truck 17', 'DT 17', NULL, 615, NULL, 5818, 140, true, true, true, true, 'operasi'),
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Dump Truck 16', 'DT 16', NULL, 478, NULL, 4353, 180, true, true, true, true, 'operasi'),
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Excavator 14', 'EXC 14', NULL, 45, NULL, NULL, 189, true, false, true, true, 'operasi'),
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Excavator 7', 'EXC 07', NULL, 1996, NULL, NULL, 160, true, false, true, true, 'operasi'),
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Excavator 2', 'EXC 02', NULL, 2403, NULL, NULL, 190, true, false, true, true, 'operasi'),
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Excavator 3', 'EXC 03', NULL, 2726, NULL, NULL, 160, true, false, true, true, 'operasi'),
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Excavator 10', 'EXC 10', NULL, 2144, NULL, NULL, 140, true, false, true, true, 'operasi'),
('9f7ccbe6-5c77-4fe3-a282-cf93c043d2e1', 'Genset Mes', NULL, NULL, NULL, NULL, NULL, 70, false, false, true, false, '-'),

-- 02/01/2026 Malam
('98661412-ccdc-42cc-a4d6-8257d39c1602', 'Excavator 5', 'EXC 05', NULL, 2572, NULL, NULL, 120, true, false, true, true, 'operasi'),
('98661412-ccdc-42cc-a4d6-8257d39c1602', 'Excavator 15', 'EXC 15', NULL, 563, NULL, NULL, 200, true, false, true, true, 'operasi'),
('98661412-ccdc-42cc-a4d6-8257d39c1602', 'Genset Wp Biru', NULL, NULL, NULL, NULL, NULL, 100, false, false, true, true, '-'),
('98661412-ccdc-42cc-a4d6-8257d39c1602', 'Excavator 10', 'EXC 10', NULL, NULL, NULL, NULL, 120, true, false, true, true, 'operasi'),
('98661412-ccdc-42cc-a4d6-8257d39c1602', 'Excavator 3', 'EXC 03', NULL, NULL, NULL, NULL, 150, true, false, true, true, 'operasi'),
('98661412-ccdc-42cc-a4d6-8257d39c1602', 'Excavator 1', 'EXC 01', NULL, NULL, NULL, NULL, 150, true, false, true, true, 'operasi'),

-- 03/01/2026 Pagi
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Genset Mes', NULL, NULL, NULL, NULL, NULL, 70, false, false, true, false, '-'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Lv 1', 'LV-01', NULL, NULL, NULL, NULL, 40, false, true, true, true, 'operasi'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Excavator 10', 'EXC 10', NULL, 2149, NULL, NULL, 120, true, false, true, true, 'operasi'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Excavator 14', 'EXC 14', NULL, 52, NULL, NULL, 180, true, false, true, true, 'operasi'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Excavator 15', 'EXC 15', NULL, 62, NULL, NULL, 150, true, false, true, true, 'operasi'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Excavator 3', 'EXC 03', NULL, 2732, NULL, NULL, 160, true, false, true, true, 'operasi'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Excavator 5', 'EXC 05', NULL, 2578, NULL, NULL, 120, true, false, true, true, 'operasi'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Excavator 1', 'EXC 01', NULL, 2474, NULL, NULL, 80, true, false, true, true, 'operasi'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Excavator 9', 'EXC 09', NULL, 2763, NULL, NULL, 140, true, false, true, true, 'operasi'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Lv 2', 'LV-02', NULL, NULL, NULL, NULL, 40, false, true, true, true, 'operasi'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Loader 1', 'WL-01', NULL, 505, NULL, NULL, 120, true, false, true, true, 'operasi'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Excavator 8', 'EXC 08', NULL, 2380, NULL, NULL, 160, true, false, true, true, 'operasi'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Pengapalan', NULL, NULL, NULL, NULL, NULL, 420, false, false, true, false, '-'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Genset Jetty', NULL, NULL, NULL, NULL, NULL, 35, false, false, true, true, '-'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Excavator 4', 'EXC 04', NULL, 2561, NULL, NULL, 90, true, false, true, true, 'operasi'),
('64a631d3-af50-4942-bee3-62dd70e9a7f7', 'Loader 4', 'WL-04', NULL, 1031, NULL, NULL, 150, true, false, true, true, 'operasi'),

-- 03/01/2026 Malam
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Excavator 14', 'EXC 14', NULL, 63, NULL, NULL, 250, true, false, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Excavator 15', 'EXC 15', NULL, 73, NULL, NULL, 250, true, false, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Excavator 3', 'EXC 03', NULL, 2737, NULL, NULL, 80, true, false, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Excavator 10', 'EXC 10', NULL, 2154, NULL, NULL, 70, true, false, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Excavator 5', 'EXC 05', NULL, 2585, NULL, NULL, 110, true, false, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Excavator 1', 'EXC 01', NULL, 2482, NULL, NULL, 100, true, false, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Compactor 1', 'CPT-01', NULL, 1744, NULL, NULL, 90, true, false, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Dump Truck 3', 'DT 03', NULL, 2758, NULL, 30093, 222, true, true, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Dump Truck 7', 'DT 07', NULL, 880, NULL, 7447, 210, true, true, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Dump Truck 12', 'DT 12', NULL, 815, NULL, 8176, 190, true, true, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Dump Truck 11', 'DT 11', NULL, 793, NULL, 6772, 173, true, true, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Dump Truck 4', 'DT 04', NULL, 3140, NULL, 36912, 163, true, true, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Dump Truck 8', 'DT 08', NULL, 670, NULL, 8166, 193, true, true, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Dump Truck 1', 'DT 01', NULL, 2781, NULL, 34327, 135, true, true, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Dump Truck 10', 'DT 10', NULL, 749, NULL, 7155, 280, true, true, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Dump Truck 16', 'DT 16', NULL, 492, NULL, 4493, 190, true, true, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Dump Truck 17', 'DT 17', NULL, 632, NULL, 5978, 175, true, true, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Excavator 7', 'EXC 07', NULL, 2009, NULL, NULL, 190, true, false, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Excavator 4', 'EXC 04', NULL, 2569, NULL, NULL, 120, true, false, true, true, 'operasi'),
('e8f256f0-f53b-419c-8222-4590c8d6f3e9', 'Lv 3', 'LV-03', NULL, NULL, NULL, NULL, 60, false, true, true, true, 'operasi'),

-- 04/01/2026 Pagi
('a9353a03-457e-499a-9669-39d2344c6314', 'Genset Mes', NULL, NULL, NULL, NULL, NULL, 70, false, false, true, false, '-'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Workshop', NULL, NULL, NULL, NULL, NULL, 30, false, false, true, false, '-'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Excavator 14', 'EXC 14', NULL, 72, NULL, NULL, 160, true, false, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Excavator 15', 'EXC 15', NULL, 82, NULL, NULL, 200, true, false, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Excavator 10', 'EXC 10', NULL, 2159, NULL, NULL, 100, true, false, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Excavator 3', 'EXC 03', NULL, 2746, NULL, NULL, 170, true, false, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Excavator 9', 'EXC 09', NULL, 2777, NULL, NULL, 150, true, false, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Excavator 1', 'EXC 01', NULL, 2485, NULL, NULL, 140, true, false, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Excavator 5', 'EXC 05', NULL, 2589, NULL, NULL, 100, true, false, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Dump Truck 17', 'DT 17', NULL, 636, NULL, 6036, 100, true, true, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Dump Truck 3', 'DT 03', NULL, 2765, NULL, 30167, 110, true, true, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Dump Truck 9', 'DT 09', NULL, 623, NULL, 8474, 200, true, true, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Dump Truck 14', 'DT 14', NULL, 452, NULL, 5244, 230, true, true, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Grader 1', 'GD-01', NULL, 1498, NULL, NULL, 270, true, false, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Excavator 2', 'EXC 02', NULL, 2410, NULL, NULL, 180, true, false, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Genset Wp Biru', NULL, NULL, NULL, NULL, NULL, 90, false, false, true, true, '-'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Dump Truck 11', 'DT 11', NULL, 808, NULL, 6926, 240, true, true, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Excavator 7', 'EXC 07', NULL, 2017, NULL, NULL, 160, true, false, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Excavator 8', 'EXC 08', NULL, 2397, NULL, NULL, 180, true, false, true, true, 'operasi'),
('a9353a03-457e-499a-9669-39d2344c6314', 'Excavator 4', 'EXC 04', NULL, 2578, NULL, NULL, 160, true, false, true, true, 'operasi'),

-- 04/01/2026 Malam
('9ba72dd6-e03b-4a0a-8dbe-b33d62e4d84d', 'Excavator 14', 'EXC 14', NULL, 83, NULL, NULL, 200, true, false, true, true, 'operasi'),
('9ba72dd6-e03b-4a0a-8dbe-b33d62e4d84d', 'Excavator 10', 'EXC 10', NULL, 2170, NULL, NULL, 160, true, false, true, true, 'operasi'),
('9ba72dd6-e03b-4a0a-8dbe-b33d62e4d84d', 'Excavator 15', 'EXC 15', NULL, 93, NULL, NULL, 170, true, false, true, true, 'operasi'),
('9ba72dd6-e03b-4a0a-8dbe-b33d62e4d84d', 'Excavator 9', 'EXC 09', NULL, 2786, NULL, NULL, 120, true, false, true, true, 'operasi'),
('9ba72dd6-e03b-4a0a-8dbe-b33d62e4d84d', 'Excavator 5', 'EXC 05', NULL, 2593, NULL, NULL, 100, true, false, true, true, 'operasi'),
('9ba72dd6-e03b-4a0a-8dbe-b33d62e4d84d', 'Dump Truck 4', 'DT 04', NULL, 3157, NULL, 37062, 200, true, true, true, true, 'operasi'),
('9ba72dd6-e03b-4a0a-8dbe-b33d62e4d84d', 'Dump Truck 7', 'DT 07', NULL, 898, NULL, 7518, 185, true, true, true, true, 'operasi'),
('9ba72dd6-e03b-4a0a-8dbe-b33d62e4d84d', 'Dump Truck 1', 'DT 01', NULL, 9799, NULL, 34455, 220, true, true, true, true, 'operasi'),
('9ba72dd6-e03b-4a0a-8dbe-b33d62e4d84d', 'Dump Truck 8', 'DT 08', NULL, 685, NULL, 8370, 248, true, true, true, true, 'operasi'),
('9ba72dd6-e03b-4a0a-8dbe-b33d62e4d84d', 'Dump Truck 10', 'DT 10', NULL, 764, NULL, 7343, 212, true, true, true, true, 'operasi'),
('9ba72dd6-e03b-4a0a-8dbe-b33d62e4d84d', 'Dump Truck 16', 'DT 16', NULL, 506, NULL, 4655, 135, true, true, true, true, 'operasi'),
('9ba72dd6-e03b-4a0a-8dbe-b33d62e4d84d', 'Genset Mes', NULL, NULL, NULL, NULL, NULL, 140, false, false, true, false, '-'),
('9ba72dd6-e03b-4a0a-8dbe-b33d62e4d84d', 'Dump Truck 12', 'DT 12', NULL, 833, NULL, 1297, 110, true, true, true, true, 'operasi'),

-- 05/01/2026 Pagi
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Dump Truck 12', 'DT 12', NULL, 636, NULL, 8331, 180, true, true, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Dump Truck 17', 'DT 17', NULL, 654, NULL, 6108, 170, true, true, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Dump Truck 3', 'DT 03', NULL, 2783, NULL, 30334, 170, true, true, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Dump Truck 18', 'DT 18', NULL, 429, NULL, 3751, 190, true, true, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Dump Truck 9', 'DT 09', NULL, 640, NULL, 8703, 200, true, true, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Dump Truck 15', 'DT 15', NULL, 427, NULL, 4364, 200, true, true, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'BGW 214', 'BGW-214', NULL, 15627, NULL, NULL, 100, true, false, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Genset Mes', NULL, NULL, NULL, NULL, NULL, 70, false, false, true, false, '-'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Genset Wp Biru', NULL, NULL, NULL, NULL, NULL, 140, false, false, true, true, '-'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Compactor 1', 'CPT-01', NULL, 1766, NULL, NULL, 130, true, false, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Excavator 3', 'EXC 03', NULL, 2765, NULL, NULL, 130, true, false, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Excavator 10', 'EXC 10', NULL, 2175, NULL, NULL, 120, true, false, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Excavator 15', 'EXC 15', NULL, 101, NULL, NULL, 280, true, false, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Excavator 14', 'EXC 14', NULL, 92, NULL, NULL, 240, true, false, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Excavator 7', 'EXC 07', NULL, 2021, NULL, NULL, 130, true, false, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Excavator 1', 'EXC 01', NULL, 2497, NULL, NULL, 120, true, false, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Sumbangan', NULL, NULL, NULL, NULL, NULL, 500, false, false, true, false, '-'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Excavator 4', 'EXC 04', NULL, 2592, NULL, NULL, 180, true, false, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Excavator 8', 'EXC 08', NULL, 2403, NULL, NULL, 90, true, false, true, true, 'operasi'),
('daf39d00-1c35-450d-8c9f-6c7c69c7ef18', 'Excavator 2', 'EXC 02', NULL, 2424, NULL, NULL, 150, true, false, true, true, 'operasi'),

-- 05/01/2026 Malam
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Excavator 3', 'EXC 03', NULL, 2776, NULL, NULL, 150, true, false, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Excavator 14', 'EXC 14', NULL, 103, NULL, NULL, 260, true, false, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Excavator 10', 'EXC 10', NULL, 2183, NULL, NULL, 140, true, false, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Excavator 15', 'EXC 15', NULL, 112, NULL, NULL, 250, true, false, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Excavator 9', 'EXC 09', NULL, 2802, NULL, NULL, 160, true, false, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Excavator 5', 'EXC 05', NULL, 2597, NULL, NULL, 120, true, false, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Excavator 1', 'EXC 01', NULL, 2506, NULL, NULL, 120, true, false, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Dump Truck 8', 'DT 08', NULL, 701, NULL, 8596, 200, true, true, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Dump Truck 16', 'DT 16', NULL, 520, NULL, 4850, 170, true, true, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Dump Truck 4', 'DT 04', NULL, 3175, NULL, 37462, 120, true, true, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Dump Truck 11', 'DT 11', NULL, 823, NULL, 7003, 120, true, true, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Dump Truck 3', 'DT 03', NULL, 2792, NULL, 30433, 140, true, true, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Dump Truck 18', 'DT 18', NULL, 440, NULL, 3896, 170, true, true, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Dump Truck 10', 'DT 10', NULL, 778, NULL, 7556, 170, true, true, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Dump Truck 1', 'DT 01', NULL, 2816, NULL, 34633, 120, true, true, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Dump Truck 12', 'DT 12', NULL, 850, NULL, 8465, 170, true, true, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'Dump Truck 14', 'DT 14', NULL, 471, NULL, 5461, 170, true, true, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'BGW 217', 'BGW-217', NULL, 46265, NULL, NULL, 100, true, false, true, true, 'operasi'),
('33adef06-9ebd-4deb-85d6-8aca873e3266', 'BGW 337', 'BGW-337', NULL, 157362, NULL, NULL, 100, true, false, true, true, 'operasi')
ON CONFLICT DO NOTHING;