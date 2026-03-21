-- Allow anon users to read operation_logs (for pre-fill in public forms)
CREATE POLICY "Anyone can view operation logs"
ON public.operation_logs
FOR SELECT
USING (deleted_at IS NULL);

-- Allow anon users to read equipment_logs (for pre-fill in public forms)
CREATE POLICY "Anyone can view equipment logs"
ON public.equipment_logs
FOR SELECT
USING (true);