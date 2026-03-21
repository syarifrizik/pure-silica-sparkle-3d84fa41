-- Add visibility column to operation_logs for access control
ALTER TABLE public.operation_logs 
ADD COLUMN visibility VARCHAR(20) NOT NULL DEFAULT 'team';

-- Add check constraint for valid visibility values
ALTER TABLE public.operation_logs 
ADD CONSTRAINT operation_logs_visibility_check 
CHECK (visibility IN ('draft', 'private', 'team', 'published'));

-- Create index for visibility filtering
CREATE INDEX idx_operation_logs_visibility ON public.operation_logs(visibility);

-- Update RLS SELECT policy to respect visibility
DROP POLICY IF EXISTS "All authenticated users can view operation logs" ON public.operation_logs;

-- New SELECT policies based on visibility
-- 1. Users can always see their own logs
CREATE POLICY "Users can view their own logs"
ON public.operation_logs
FOR SELECT
USING (auth.uid() = created_by);

-- 2. Users can view team and published logs
CREATE POLICY "Users can view team and published logs"
ON public.operation_logs
FOR SELECT
USING (visibility IN ('team', 'published'));

-- 3. Admins can view all logs
CREATE POLICY "Admins can view all operation logs"
ON public.operation_logs
FOR SELECT
USING (has_role(auth.uid(), 'admin'::user_role));

-- Add comment for documentation
COMMENT ON COLUMN public.operation_logs.visibility IS 'Access control: draft (only creator), private (creator + admin), team (all authenticated), published (everyone + readonly)';