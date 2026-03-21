-- Add soft delete columns to operation_logs table
ALTER TABLE public.operation_logs 
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE NULL,
ADD COLUMN IF NOT EXISTS deleted_by UUID NULL;

-- Add index for faster queries on non-deleted records
CREATE INDEX IF NOT EXISTS idx_operation_logs_deleted_at ON public.operation_logs(deleted_at);

-- Comment for documentation
COMMENT ON COLUMN public.operation_logs.deleted_at IS 'Timestamp when the record was soft-deleted';
COMMENT ON COLUMN public.operation_logs.deleted_by IS 'User ID who deleted the record';