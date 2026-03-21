-- Fix DT (Dump Truck) equipment logs yang salah uses_hm = false
-- DT seharusnya selalu uses_hm = true dan uses_km = true

UPDATE equipment_logs
SET uses_hm = true, uses_km = true
WHERE (UPPER(equipment_code) LIKE 'DT%' OR UPPER(equipment_code) LIKE '% DT%')
  AND (uses_hm = false OR uses_km = false);

-- Fix EXC (Excavator) equipment logs yang seharusnya uses_hm = true, uses_km = false  
UPDATE equipment_logs
SET uses_hm = true, uses_km = false
WHERE (UPPER(equipment_code) LIKE 'EXC%' OR UPPER(equipment_code) LIKE '% EXC%')
  AND uses_hm = false;