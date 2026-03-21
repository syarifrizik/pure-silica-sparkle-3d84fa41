-- Allow anonymous users to read pit_locations (needed for public submit form)
CREATE POLICY "Anyone can view pit locations"
  ON public.pit_locations FOR SELECT
  USING (true);
