-- Add report_title column to operation_logs
ALTER TABLE public.operation_logs 
ADD COLUMN report_title VARCHAR(255) NULL;

-- Create notification function for operation logs
CREATE OR REPLACE FUNCTION public.notify_on_operation_log_change()
RETURNS TRIGGER AS $$
DECLARE
  creator_name text;
  updater_name text;
  target_user_id uuid;
  log_link text;
  log_date text;
BEGIN
  -- Get creator name
  SELECT COALESCE(full_name, 'Seseorang') INTO creator_name
  FROM profiles WHERE id = NEW.created_by;
  
  log_link := '/tools/operation-log/' || NEW.id;
  log_date := to_char(NEW.date, 'DD Mon YYYY');
  
  -- For INSERT: notify all admins about new log
  IF TG_OP = 'INSERT' THEN
    FOR target_user_id IN 
      SELECT user_id FROM user_roles WHERE role = 'admin' AND user_id != NEW.created_by
    LOOP
      PERFORM create_notification(
        target_user_id,
        'operation_log_created',
        'Laporan Operasional Baru',
        creator_name || ' membuat laporan: ' || log_date || ' Shift ' || 
          CASE WHEN NEW.shift = 'pagi' THEN 'Pagi' ELSE 'Malam' END,
        log_link,
        jsonb_build_object('log_id', NEW.id)
      );
    END LOOP;
  END IF;
  
  -- For UPDATE: notify original creator if updated by different user
  IF TG_OP = 'UPDATE' THEN
    -- Get updater name (current user)
    SELECT COALESCE(full_name, 'Seseorang') INTO updater_name
    FROM profiles WHERE id = auth.uid();
    
    -- Notify original creator if they didn't make the update
    IF OLD.created_by != auth.uid() AND OLD.created_by IS NOT NULL THEN
      PERFORM create_notification(
        OLD.created_by,
        'operation_log_updated',
        'Laporan Anda Diubah',
        COALESCE(updater_name, 'Seseorang') || ' mengubah laporan Anda: ' || log_date,
        log_link,
        jsonb_build_object('log_id', NEW.id, 'updated_by', auth.uid())
      );
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create trigger for operation log notifications
DROP TRIGGER IF EXISTS operation_log_notification_trigger ON public.operation_logs;
CREATE TRIGGER operation_log_notification_trigger
AFTER INSERT OR UPDATE ON public.operation_logs
FOR EACH ROW EXECUTE FUNCTION public.notify_on_operation_log_change();

-- Add comment for documentation
COMMENT ON COLUMN public.operation_logs.report_title IS 'Custom title for the report, used for naming exports';