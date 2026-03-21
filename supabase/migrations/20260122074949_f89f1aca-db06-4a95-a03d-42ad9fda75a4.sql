-- Hapus constraint lama
ALTER TABLE equipment_logs DROP CONSTRAINT IF EXISTS equipment_logs_status_check;

-- Tambahkan constraint baru dengan status "-" untuk item fuel-only
ALTER TABLE equipment_logs 
ADD CONSTRAINT equipment_logs_status_check 
CHECK (status IN ('operasi', 'standby', 'breakdown', 'maintenance', '-'));