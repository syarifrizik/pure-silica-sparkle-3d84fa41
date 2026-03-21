-- Fix the permissive INSERT policy - only allow system/trigger inserts
DROP POLICY IF EXISTS "System can insert notifications" ON public.notifications;

-- Create a more secure INSERT policy - notifications are created by triggers with SECURITY DEFINER
-- Users should not be able to insert notifications directly
CREATE POLICY "Only authenticated system can insert"
ON public.notifications FOR INSERT
WITH CHECK (false);

-- Note: The triggers use SECURITY DEFINER so they bypass RLS and can insert notifications