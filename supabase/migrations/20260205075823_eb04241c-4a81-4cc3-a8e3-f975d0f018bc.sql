-- Fix 4: Update FK constraint pada submission_history untuk memungkinkan CASCADE DELETE
-- Ini akan memperbaiki masalah link "BBM Baru" yang gagal dihapus

ALTER TABLE submission_history
DROP CONSTRAINT IF EXISTS submission_history_submission_id_fkey;

ALTER TABLE submission_history
ADD CONSTRAINT submission_history_submission_id_fkey
FOREIGN KEY (submission_id) REFERENCES pending_submissions(id)
ON DELETE CASCADE;