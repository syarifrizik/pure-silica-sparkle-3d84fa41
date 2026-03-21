-- =====================================================
-- NOTIFICATION SYSTEM: Automatic Triggers
-- =====================================================

-- 1. Create a helper function to insert notifications
-- Using SECURITY DEFINER to bypass RLS
CREATE OR REPLACE FUNCTION public.create_notification(
  p_user_id uuid,
  p_type varchar,
  p_title text,
  p_message text,
  p_link text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO notifications (user_id, type, title, message, link, metadata)
  VALUES (p_user_id, p_type, p_title, p_message, p_link, p_metadata);
END;
$$;

-- 2. Trigger function for task notifications
CREATE OR REPLACE FUNCTION public.notify_on_task_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  creator_name text;
  target_user_id uuid;
  task_link text;
BEGIN
  -- Get creator name
  SELECT COALESCE(full_name, 'Seseorang') INTO creator_name
  FROM profiles
  WHERE id = NEW.created_by;
  
  task_link := '/tools/tasks?task=' || NEW.id;
  
  -- For INSERT: notify assigned user or all users for public tasks
  IF TG_OP = 'INSERT' THEN
    IF NEW.assigned_to IS NOT NULL AND NEW.assigned_to != NEW.created_by THEN
      -- Notify specific assigned user
      PERFORM create_notification(
        NEW.assigned_to,
        'task_assigned',
        'Task Baru Ditugaskan',
        creator_name || ' menugaskan Anda: "' || LEFT(NEW.title, 50) || '"',
        task_link,
        jsonb_build_object('task_id', NEW.id, 'priority', NEW.priority)
      );
    ELSIF NEW.is_public = true AND NEW.assigned_to IS NULL THEN
      -- Notify all users except creator for public tasks
      FOR target_user_id IN 
        SELECT id FROM profiles WHERE id != NEW.created_by
      LOOP
        PERFORM create_notification(
          target_user_id,
          'task_team',
          'Task Baru untuk Tim',
          creator_name || ' membuat task: "' || LEFT(NEW.title, 50) || '"',
          task_link,
          jsonb_build_object('task_id', NEW.id, 'priority', NEW.priority)
        );
      END LOOP;
    END IF;
  END IF;
  
  -- For UPDATE: notify if assignment changed
  IF TG_OP = 'UPDATE' THEN
    -- Check if assigned_to changed to a new user
    IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to 
       AND NEW.assigned_to IS NOT NULL 
       AND NEW.assigned_to != NEW.created_by THEN
      PERFORM create_notification(
        NEW.assigned_to,
        'task_assigned',
        'Task Ditugaskan ke Anda',
        creator_name || ' menugaskan Anda: "' || LEFT(NEW.title, 50) || '"',
        task_link,
        jsonb_build_object('task_id', NEW.id, 'priority', NEW.priority)
      );
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- 3. Create trigger for tasks
DROP TRIGGER IF EXISTS task_notification_trigger ON tasks;
CREATE TRIGGER task_notification_trigger
  AFTER INSERT OR UPDATE ON tasks
  FOR EACH ROW
  EXECUTE FUNCTION notify_on_task_change();

-- 4. Trigger function for calendar notes notifications
CREATE OR REPLACE FUNCTION public.notify_on_calendar_note()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  creator_name text;
  target_user_id uuid;
  note_link text;
BEGIN
  -- Get creator name
  SELECT COALESCE(full_name, 'Admin') INTO creator_name
  FROM profiles
  WHERE id = NEW.created_by;
  
  note_link := '/tools/analytics/attendance';
  
  -- Notify specific user or all users
  IF NEW.user_id IS NOT NULL AND NEW.user_id != NEW.created_by THEN
    -- Notify specific user
    PERFORM create_notification(
      NEW.user_id,
      'calendar_note',
      'Catatan Admin',
      LEFT(COALESCE(NEW.note, ''), 100),
      note_link,
      jsonb_build_object('date', NEW.date, 'color', NEW.color)
    );
  ELSIF NEW.user_id IS NULL THEN
    -- Notify all users except creator
    FOR target_user_id IN 
      SELECT id FROM profiles WHERE id != NEW.created_by
    LOOP
      PERFORM create_notification(
        target_user_id,
        'calendar_note',
        'Catatan Admin untuk Semua',
        LEFT(COALESCE(NEW.note, ''), 100),
        note_link,
        jsonb_build_object('date', NEW.date, 'color', NEW.color)
      );
    END LOOP;
  END IF;
  
  RETURN NEW;
END;
$$;

-- 5. Create trigger for calendar notes
DROP TRIGGER IF EXISTS calendar_note_notification_trigger ON calendar_notes;
CREATE TRIGGER calendar_note_notification_trigger
  AFTER INSERT ON calendar_notes
  FOR EACH ROW
  EXECUTE FUNCTION notify_on_calendar_note();

-- 6. Trigger function for task comments notifications
CREATE OR REPLACE FUNCTION public.notify_on_task_comment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  commenter_name text;
  task_record RECORD;
  task_link text;
BEGIN
  -- Get commenter name
  SELECT COALESCE(full_name, 'Seseorang') INTO commenter_name
  FROM profiles
  WHERE id = NEW.user_id;
  
  -- Get task info
  SELECT id, title, created_by, assigned_to INTO task_record
  FROM tasks
  WHERE id = NEW.task_id;
  
  task_link := '/tools/tasks?task=' || task_record.id;
  
  -- Notify task creator if not the commenter
  IF task_record.created_by != NEW.user_id THEN
    PERFORM create_notification(
      task_record.created_by,
      'task_comment',
      'Komentar Baru',
      commenter_name || ' berkomentar di "' || LEFT(task_record.title, 40) || '"',
      task_link,
      jsonb_build_object('task_id', task_record.id, 'comment_id', NEW.id)
    );
  END IF;
  
  -- Notify assigned user if different from creator and commenter
  IF task_record.assigned_to IS NOT NULL 
     AND task_record.assigned_to != NEW.user_id 
     AND task_record.assigned_to != task_record.created_by THEN
    PERFORM create_notification(
      task_record.assigned_to,
      'task_comment',
      'Komentar Baru',
      commenter_name || ' berkomentar di "' || LEFT(task_record.title, 40) || '"',
      task_link,
      jsonb_build_object('task_id', task_record.id, 'comment_id', NEW.id)
    );
  END IF;
  
  RETURN NEW;
END;
$$;

-- 7. Create trigger for task comments
DROP TRIGGER IF EXISTS task_comment_notification_trigger ON task_comments;
CREATE TRIGGER task_comment_notification_trigger
  AFTER INSERT ON task_comments
  FOR EACH ROW
  EXECUTE FUNCTION notify_on_task_comment();