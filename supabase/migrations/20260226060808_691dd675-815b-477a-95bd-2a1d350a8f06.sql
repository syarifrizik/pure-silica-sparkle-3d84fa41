-- Add pin_plain column to link_categories for admin PIN visibility
ALTER TABLE public.link_categories ADD COLUMN IF NOT EXISTS pin_plain text;