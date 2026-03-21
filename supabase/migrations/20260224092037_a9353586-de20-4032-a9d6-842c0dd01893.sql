-- Fix existing equipment_logs with NULL is_production by cross-referencing with templates and category settings
UPDATE equipment_logs el
SET is_production = ecs.is_production
FROM equipment_templates et
JOIN equipment_category_settings ecs ON ecs.category_name = et.category
WHERE el.equipment_code = et.equipment_code
  AND el.is_production IS NULL;