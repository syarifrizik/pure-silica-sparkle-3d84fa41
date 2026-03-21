-- =============================================
-- SEED DATA: Production Target Januari 2026
-- =============================================

INSERT INTO production_targets (
  id, target_name, target_value, period_type, start_date, end_date,
  daily_mining_target, daily_washing_target, daily_barging_target,
  calculation_method, is_active, auto_fill_enabled, priority_order,
  notes, created_by, created_at
) VALUES (
  'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  'Target Produksi Januari 2026',
  6000,
  'monthly',
  '2026-01-01',
  '2026-01-31',
  200, 170, 120,
  'distributed',
  true,
  true,
  1,
  'Target produksi silica sand bulan Januari 2026. Fokus pada peningkatan efisiensi washing dan barging.',
  'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2',
  '2025-12-28 10:00:00+07'
);

-- =============================================
-- SEED DATA: Equipment Templates (using gen_random_uuid())
-- =============================================

INSERT INTO equipment_templates (equipment_name, equipment_code, uses_hm, last_hm, default_operator, is_active, created_by, created_at) VALUES
('Excavator Komatsu PC-200', 'EXC-01', true, 5000, 'Pak Budi', true, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2', '2025-12-28 10:00:00+07'),
('Excavator Komatsu PC-300', 'EXC-02', true, 3500, 'Pak Andi', true, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2', '2025-12-28 10:00:00+07'),
('Dump Truck Hino 500', 'DT-01', true, 4200, 'Pak Joko', true, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2', '2025-12-28 10:00:00+07'),
('Dump Truck Hino 500', 'DT-02', true, 3800, 'Pak Rudi', true, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2', '2025-12-28 10:00:00+07'),
('Dump Truck Hino 500', 'DT-03', true, 4500, 'Pak Eko', true, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2', '2025-12-28 10:00:00+07'),
('Wheel Loader Caterpillar 950H', 'WL-01', true, 2800, 'Pak Deni', true, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2', '2025-12-28 10:00:00+07'),
('Genset Perkins 150 KVA', 'GEN-01', false, null, null, true, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2', '2025-12-28 10:00:00+07'),
('Pompa Air Submersible', 'PMP-01', false, null, null, true, 'b9c623ed-6234-4a3c-90e9-a91cbc9e8ba2', '2025-12-28 10:00:00+07');