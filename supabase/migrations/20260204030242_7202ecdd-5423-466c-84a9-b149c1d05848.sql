-- Add auto_approve column to shareable_links for trusted links
ALTER TABLE shareable_links 
ADD COLUMN IF NOT EXISTS auto_approve BOOLEAN DEFAULT false;

-- Add edit tracking columns to pending_submissions
ALTER TABLE pending_submissions
ADD COLUMN IF NOT EXISTS is_edit BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS is_edit_request BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS original_submission_id UUID REFERENCES pending_submissions(id),
ADD COLUMN IF NOT EXISTS previous_submission_id UUID REFERENCES pending_submissions(id);