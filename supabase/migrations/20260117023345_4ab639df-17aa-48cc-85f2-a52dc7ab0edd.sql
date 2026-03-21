-- Update the existing production target with correct data
UPDATE production_targets 
SET 
  target_name = 'Target Januari 2026',
  end_date = '2026-01-31',
  daily_mining_target = 194,
  daily_washing_target = 160,
  daily_barging_target = 150,
  is_active = true,
  auto_fill_enabled = true
WHERE id = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';

-- Update all operation_logs from January 2026 to have correct production_target
UPDATE operation_logs 
SET production_target = 194 
WHERE date >= '2026-01-01' AND date <= '2026-01-31' AND (production_target IS NULL OR production_target = 0);