
-- Drop the weather check constraint to allow JSON format
ALTER TABLE operation_logs DROP CONSTRAINT IF EXISTS operation_logs_weather_check;
