-- Add new columns to production_targets for tracking completion and priority
ALTER TABLE production_targets
ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
ADD COLUMN IF NOT EXISTS completion_reason VARCHAR DEFAULT NULL,
ADD COLUMN IF NOT EXISTS priority_order INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS current_achieved NUMERIC DEFAULT 0;

-- Add comment for completion_reason values
COMMENT ON COLUMN production_targets.completion_reason IS 'Values: achieved (100% completed), manual (manually deactivated), expired (past end date)';

-- Create table for tracking which targets an operation log contributes to
CREATE TABLE IF NOT EXISTS operation_log_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_log_id UUID NOT NULL REFERENCES operation_logs(id) ON DELETE CASCADE,
  production_target_id UUID NOT NULL REFERENCES production_targets(id) ON DELETE CASCADE,
  mining_contribution NUMERIC DEFAULT 0,
  washing_contribution NUMERIC DEFAULT 0,
  barging_contribution NUMERIC DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(operation_log_id, production_target_id)
);

-- Enable RLS on operation_log_targets
ALTER TABLE operation_log_targets ENABLE ROW LEVEL SECURITY;

-- RLS policies for operation_log_targets
CREATE POLICY "All authenticated users can view operation_log_targets"
ON operation_log_targets
FOR SELECT
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Users can insert their own operation_log_targets"
ON operation_log_targets
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM operation_logs
    WHERE operation_logs.id = operation_log_targets.operation_log_id
    AND operation_logs.created_by = auth.uid()
  )
);

CREATE POLICY "Users can update their own operation_log_targets"
ON operation_log_targets
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM operation_logs ol
    WHERE ol.id = operation_log_targets.operation_log_id
    AND (ol.created_by = auth.uid() OR has_role(auth.uid(), 'admin'::user_role))
  )
);

CREATE POLICY "Users can delete their own operation_log_targets"
ON operation_log_targets
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM operation_logs ol
    WHERE ol.id = operation_log_targets.operation_log_id
    AND (ol.created_by = auth.uid() OR has_role(auth.uid(), 'admin'::user_role))
  )
);

-- Create function to update target progress when operation log is saved
CREATE OR REPLACE FUNCTION update_target_progress()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_record RECORD;
  total_mining NUMERIC;
BEGIN
  -- Update current_achieved for all affected targets
  FOR target_record IN
    SELECT DISTINCT production_target_id FROM operation_log_targets
    WHERE operation_log_id = NEW.operation_log_id
  LOOP
    -- Calculate total mining contribution for this target
    SELECT COALESCE(SUM(mining_contribution), 0) INTO total_mining
    FROM operation_log_targets
    WHERE production_target_id = target_record.production_target_id;
    
    -- Update the target's current_achieved
    UPDATE production_targets
    SET current_achieved = total_mining,
        -- Auto-complete if 100% achieved
        completed_at = CASE 
          WHEN total_mining >= target_value AND completed_at IS NULL 
          THEN now() 
          ELSE completed_at 
        END,
        completion_reason = CASE 
          WHEN total_mining >= target_value AND completion_reason IS NULL 
          THEN 'achieved' 
          ELSE completion_reason 
        END,
        is_active = CASE 
          WHEN total_mining >= target_value 
          THEN false 
          ELSE is_active 
        END,
        updated_at = now()
    WHERE id = target_record.production_target_id;
  END LOOP;
  
  RETURN NEW;
END;
$$;

-- Create trigger to update progress after operation_log_targets changes
DROP TRIGGER IF EXISTS trigger_update_target_progress ON operation_log_targets;
CREATE TRIGGER trigger_update_target_progress
AFTER INSERT OR UPDATE OR DELETE ON operation_log_targets
FOR EACH ROW
EXECUTE FUNCTION update_target_progress();