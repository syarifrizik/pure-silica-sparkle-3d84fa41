-- Add sort_order column for drag-drop ordering within categories
ALTER TABLE public.equipment_templates 
ADD COLUMN IF NOT EXISTS sort_order integer DEFAULT 0;

-- Delete ALL existing equipment templates to start fresh
DELETE FROM public.equipment_templates;

-- Insert Excavator templates (14 units: EXC 00 - EXC 14, skip EXC 13)
-- All excavators use HM (not KM) and Fuel
INSERT INTO public.equipment_templates (equipment_name, equipment_code, category, uses_hm, uses_km, uses_fuel, is_active, created_by, sort_order) VALUES
('ZOOMLION ZE215E', 'EXC 00', 'Excavator', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 0),
('SANY 215', 'EXC 01', 'Excavator', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 1),
('SANY 215', 'EXC 02', 'Excavator', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 2),
('SANY 215', 'EXC 03', 'Excavator', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 3),
('SANY 215', 'EXC 04', 'Excavator', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 4),
('SANY 215', 'EXC 05', 'Excavator', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 5),
('SANY 215', 'EXC 06', 'Excavator', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 6),
('SANY 215', 'EXC 07', 'Excavator', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 7),
('CAT 320GX', 'EXC 08', 'Excavator', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 8),
('CAT 320GX', 'EXC 09', 'Excavator', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 9),
('CAT 320GX', 'EXC 10', 'Excavator', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 10),
('HYUNDAI HX300 HD', 'EXC 11', 'Excavator', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 11),
('HYUNDAI HX300 HD', 'EXC 12', 'Excavator', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 12),
('HYUNDAI HX300 HD', 'EXC 14', 'Excavator', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 13);

-- Insert Dump Truck templates (17 units: DT 01 - DT 18, skip DT 13)
-- All dump trucks use KM (not HM) and Fuel
INSERT INTO public.equipment_templates (equipment_name, equipment_code, category, uses_hm, uses_km, uses_fuel, is_active, created_by, sort_order) VALUES
('SHACMAN F3000', 'DT 01', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 0),
('SHACMAN F3000', 'DT 02', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 1),
('SHACMAN F3000', 'DT 03', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 2),
('SHACMAN F3000', 'DT 04', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 3),
('SHACMAN F3000', 'DT 05', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 4),
('SHACMAN F3000', 'DT 06', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 5),
('SHACMAN F3000', 'DT 07', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 6),
('SHACMAN F3000', 'DT 08', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 7),
('SHACMAN F3000', 'DT 09', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 8),
('SHACMAN F3000', 'DT 10', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 9),
('SHACMAN F3000', 'DT 11', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 10),
('SHACMAN F3000', 'DT 12', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 11),
('SHACMAN F3000', 'DT 14', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 12),
('SHACMAN F3000', 'DT 15', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 13),
('SHACMAN F3000', 'DT 16', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 14),
('SHACMAN F3000', 'DT 17', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 15),
('SHACMAN F3000', 'DT 18', 'Dump Truck', false, true, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 16);

-- Re-add Compactor
INSERT INTO public.equipment_templates (equipment_name, equipment_code, category, uses_hm, uses_km, uses_fuel, is_active, created_by, sort_order) VALUES
('Compactor', 'CPT 01', 'Alat Berat', true, false, true, true, '100d6ef7-f406-4834-94f7-737dbafdbb8f', 0);