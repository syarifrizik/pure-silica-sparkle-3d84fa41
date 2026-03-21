-- Add new columns to production_targets for enhanced target management
ALTER TABLE production_targets
ADD COLUMN IF NOT EXISTS target_name VARCHAR(100),
ADD COLUMN IF NOT EXISTS daily_mining_target NUMERIC DEFAULT 0,
ADD COLUMN IF NOT EXISTS daily_washing_target NUMERIC DEFAULT 0,
ADD COLUMN IF NOT EXISTS daily_barging_target NUMERIC DEFAULT 0,
ADD COLUMN IF NOT EXISTS auto_fill_enabled BOOLEAN DEFAULT true;

-- Add comment for clarity
COMMENT ON COLUMN production_targets.target_name IS 'Display name like "Target Tahunan 2026" or "Target Q1 2026"';
COMMENT ON COLUMN production_targets.daily_mining_target IS 'Recommended daily mining target in tons';
COMMENT ON COLUMN production_targets.daily_washing_target IS 'Recommended daily washing target in tons';
COMMENT ON COLUMN production_targets.daily_barging_target IS 'Recommended daily barging target in tons';
COMMENT ON COLUMN production_targets.auto_fill_enabled IS 'Whether to auto-fill daily targets in new operation logs';