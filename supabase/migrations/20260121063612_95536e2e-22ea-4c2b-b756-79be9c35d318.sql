
-- First, alter the weather column to allow longer values
ALTER TABLE operation_logs ALTER COLUMN weather TYPE text;

-- Also alter report_title to allow longer values
ALTER TABLE operation_logs ALTER COLUMN report_title TYPE text;
