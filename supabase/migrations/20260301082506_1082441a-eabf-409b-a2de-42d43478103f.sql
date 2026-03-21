
-- The auto_approve_submission function already has the date range check 
-- (it was added previously). However, the trigger is missing. Let's verify 
-- the trigger exists and recreate it.

-- Recreate the BEFORE INSERT trigger for auto-approve
DROP TRIGGER IF EXISTS trg_auto_approve_submission ON pending_submissions;
CREATE TRIGGER trg_auto_approve_submission
  BEFORE INSERT ON pending_submissions
  FOR EACH ROW
  EXECUTE FUNCTION auto_approve_submission();

-- Also recreate the AFTER INSERT trigger for auto-approve history
DROP TRIGGER IF EXISTS trg_auto_approve_history ON pending_submissions;
CREATE TRIGGER trg_auto_approve_history
  AFTER INSERT ON pending_submissions
  FOR EACH ROW
  EXECUTE FUNCTION auto_approve_history();
