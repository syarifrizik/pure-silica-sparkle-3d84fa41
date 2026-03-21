-- Add is_public column to tasks table for public/private visibility
ALTER TABLE public.tasks ADD COLUMN is_public boolean NOT NULL DEFAULT false;

-- Create RLS policy for viewing public tasks (all authenticated users can see public tasks)
CREATE POLICY "Users can view public tasks"
ON public.tasks
FOR SELECT
USING (is_public = true);

-- Add comment for documentation
COMMENT ON COLUMN public.tasks.is_public IS 'When true, task is visible to all team members. When false, only creator and assignee can see it.';