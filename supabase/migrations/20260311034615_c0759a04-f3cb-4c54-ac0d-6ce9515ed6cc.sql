-- Allow public users to view submission status via active shareable links
CREATE POLICY "Public can view submission status via link"
ON public.pending_submissions
FOR SELECT
TO public
USING (
  EXISTS (
    SELECT 1 FROM shareable_links
    WHERE shareable_links.id = pending_submissions.link_id
    AND shareable_links.is_active = true
  )
);