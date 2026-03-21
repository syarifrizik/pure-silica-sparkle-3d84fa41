-- Add columns for pit breakdown storage
-- This stores the pit breakdown data for mining, washing, and barging volumes

ALTER TABLE operation_logs 
ADD COLUMN IF NOT EXISTS mining_pit_breakdown jsonb DEFAULT NULL,
ADD COLUMN IF NOT EXISTS washing_pit_breakdown jsonb DEFAULT NULL,
ADD COLUMN IF NOT EXISTS barging_pit_breakdown jsonb DEFAULT NULL;

-- Format of pit breakdown JSON:
-- [{"pitName": "Pit A", "volume": 500}, {"pitName": "Pit B", "volume": 1117}]

COMMENT ON COLUMN operation_logs.mining_pit_breakdown IS 'JSON array of pit breakdown for mining volume';
COMMENT ON COLUMN operation_logs.washing_pit_breakdown IS 'JSON array of pit breakdown for washing volume';
COMMENT ON COLUMN operation_logs.barging_pit_breakdown IS 'JSON array of pit breakdown for barging volume';