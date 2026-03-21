CREATE POLICY "Anyone can view active equipment templates"
ON public.equipment_templates
FOR SELECT
USING (is_active = true);