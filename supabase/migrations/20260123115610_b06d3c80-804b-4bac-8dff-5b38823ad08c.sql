-- Create equipment_category_settings table for persisting category order and is_production
CREATE TABLE public.equipment_category_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  category_name TEXT NOT NULL UNIQUE,
  is_production BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.equipment_category_settings ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "All authenticated users can view category settings"
ON public.equipment_category_settings
FOR SELECT
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Users can create category settings"
ON public.equipment_category_settings
FOR INSERT
WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Users can update category settings"
ON public.equipment_category_settings
FOR UPDATE
USING (auth.uid() = created_by OR has_role(auth.uid(), 'admin'::user_role));

CREATE POLICY "Users can delete their own category settings or admin can delete all"
ON public.equipment_category_settings
FOR DELETE
USING (auth.uid() = created_by OR has_role(auth.uid(), 'admin'::user_role));

-- Create trigger for auto-update updated_at
CREATE TRIGGER update_equipment_category_settings_updated_at
BEFORE UPDATE ON public.equipment_category_settings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Populate initial data from existing templates
INSERT INTO public.equipment_category_settings (category_name, is_production, sort_order, created_by)
SELECT DISTINCT 
  category,
  COALESCE(
    (SELECT is_production FROM equipment_templates et2 WHERE et2.category = et.category LIMIT 1),
    COALESCE(uses_hm, true) OR COALESCE(uses_km, false)
  ),
  ROW_NUMBER() OVER (ORDER BY MIN(sort_order)) - 1,
  (SELECT created_by FROM equipment_templates et2 WHERE et2.category = et.category LIMIT 1)
FROM equipment_templates et
WHERE category IS NOT NULL AND category != ''
GROUP BY category, uses_hm, uses_km
ON CONFLICT (category_name) DO NOTHING;