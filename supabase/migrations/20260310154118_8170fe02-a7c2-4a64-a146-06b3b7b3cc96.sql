CREATE OR REPLACE FUNCTION public.preprocess_pending_submission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_latest_approved_id uuid;
BEGIN
  IF NEW.status IS DISTINCT FROM 'pending' THEN
    RETURN NEW;
  END IF;

  -- Keep only the newest pending row for this link/date/shift.
  DELETE FROM public.pending_submissions
  WHERE link_id = NEW.link_id
    AND date = NEW.date
    AND shift = NEW.shift
    AND status = 'pending'
    AND id <> NEW.id;

  -- If approved data already exists, mark this as edit and attach original_submission_id.
  SELECT id INTO v_latest_approved_id
  FROM public.pending_submissions
  WHERE link_id = NEW.link_id
    AND date = NEW.date
    AND shift = NEW.shift
    AND status = 'approved'
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_latest_approved_id IS NOT NULL THEN
    NEW.is_edit := true;
    IF NEW.original_submission_id IS NULL THEN
      NEW.original_submission_id := v_latest_approved_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS aaa_preprocess_pending_submission ON public.pending_submissions;
CREATE TRIGGER aaa_preprocess_pending_submission
BEFORE INSERT ON public.pending_submissions
FOR EACH ROW
EXECUTE FUNCTION public.preprocess_pending_submission();

-- One-time cleanup: remove stale pending rows on auto-approve links when approved already exists.
DELETE FROM public.pending_submissions p
USING public.shareable_links l
WHERE p.link_id = l.id
  AND l.auto_approve = true
  AND p.status = 'pending'
  AND EXISTS (
    SELECT 1
    FROM public.pending_submissions a
    WHERE a.link_id = p.link_id
      AND a.date = p.date
      AND a.shift = p.shift
      AND a.status = 'approved'
  );