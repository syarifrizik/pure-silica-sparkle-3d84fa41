
-- Allow users to delete their own notifications
CREATE POLICY "Users can delete own notifications"
ON public.notifications
FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

-- Trigger to notify admins when a new submission is created
CREATE OR REPLACE FUNCTION public.notify_on_pending_submission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_link_name text;
  v_target_user_id uuid;
  v_submitter text;
BEGIN
  IF NEW.status != 'pending' THEN RETURN NEW; END IF;

  SELECT name INTO v_link_name FROM shareable_links WHERE id = NEW.link_id;
  v_submitter := COALESCE(NEW.submitted_by_name, 'Seseorang');

  FOR v_target_user_id IN
    SELECT user_id FROM user_roles WHERE role = 'admin'
  LOOP
    PERFORM create_notification(
      v_target_user_id,
      'submission_new',
      'Data Baru: ' || v_submitter,
      v_submitter || ' mengirim data ' || COALESCE(v_link_name, '') || ' (' || NEW.date || ' ' || CASE WHEN NEW.shift = 'pagi' THEN 'Pagi' ELSE 'Malam' END || ')',
      '/tools/operation-log/review?scrollTo=' || NEW.date || '&highlightShift=' || NEW.shift,
      jsonb_build_object('date', NEW.date, 'shift', NEW.shift, 'link_name', v_link_name)
    );
  END LOOP;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_pending_submission_notify
AFTER INSERT ON public.pending_submissions
FOR EACH ROW EXECUTE FUNCTION public.notify_on_pending_submission();
