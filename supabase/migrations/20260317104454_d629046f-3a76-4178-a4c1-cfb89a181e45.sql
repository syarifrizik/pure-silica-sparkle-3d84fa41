CREATE POLICY "Authenticated can view active links"
ON public.shareable_links FOR SELECT TO authenticated
USING (is_active = true);