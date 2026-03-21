-- Add position column to profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS position text;

-- Update RLS policy for profiles to allow users to update their position only if it's currently NULL
-- First, drop the existing update policy
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;

-- Create new policy: Users can update their own profile, but position only if it's currently NULL
CREATE POLICY "Users can update their own profile" 
ON public.profiles 
FOR UPDATE 
USING (auth.uid() = id)
WITH CHECK (
  auth.uid() = id AND (
    -- If the user is admin, they can update anything
    public.has_role(auth.uid(), 'admin'::user_role) OR
    -- If not admin, position can only be set if it was NULL before
    (
      SELECT position IS NULL FROM public.profiles WHERE id = auth.uid()
    ) OR
    -- Or if position is not being changed
    position = (SELECT position FROM public.profiles WHERE id = auth.uid())
  )
);

-- Admin can update any profile
CREATE POLICY "Admins can update any profile" 
ON public.profiles 
FOR UPDATE 
USING (public.has_role(auth.uid(), 'admin'::user_role));