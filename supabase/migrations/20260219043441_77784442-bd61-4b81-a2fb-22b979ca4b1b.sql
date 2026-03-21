
-- Fix auto_approve_submission trigger to SKIP empty equipment
-- Equipment is considered "empty" if it has no operator (or operator is '-'), 
-- no HM/KM data, no fuel data, and no meaningful status (breakdown/maintenance)
CREATE OR REPLACE FUNCTION auto_approve_submission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_link RECORD;
  v_op_log_id uuid;
  v_existing_log RECORD;
  v_submission_data jsonb;
  v_equipment_data jsonb;
  v_eq jsonb;
  v_trusted_submitters text[];
  v_submitter_name text;
  v_should_approve boolean := false;
  v_eq_code text;
  v_existing_eq_id uuid;
  -- Variables for filtering empty equipment
  v_operator text;
  v_has_operator boolean;
  v_has_hm boolean;
  v_has_km boolean;
  v_has_fuel boolean;
  v_has_active_status boolean;
  v_has_pending boolean;
  v_status text;
BEGIN
  -- Only process pending submissions
  IF NEW.status != 'pending' THEN
    RETURN NEW;
  END IF;

  -- Skip edit requests
  IF NEW.is_edit = true OR NEW.is_edit_request = true THEN
    RETURN NEW;
  END IF;

  -- Get the link details
  SELECT * INTO v_link FROM shareable_links WHERE id = NEW.link_id;
  IF NOT FOUND OR v_link.auto_approve IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  -- Check trusted_submitters if specified
  v_trusted_submitters := v_link.trusted_submitters;
  v_submitter_name := LOWER(TRIM(COALESCE(NEW.submitted_by_name, '')));
  
  IF v_trusted_submitters IS NOT NULL AND array_length(v_trusted_submitters, 1) > 0 THEN
    v_should_approve := v_submitter_name = ANY(v_trusted_submitters);
  ELSE
    v_should_approve := true;
  END IF;

  IF NOT v_should_approve THEN
    RETURN NEW;
  END IF;

  -- Auto-approve: update submission status
  NEW.status := 'approved';
  NEW.reviewed_at := now();
  NEW.reviewed_by := v_link.created_by;

  -- Get submission data
  v_submission_data := NEW.data;
  v_equipment_data := COALESCE(NEW.equipment_data, '[]'::jsonb);

  -- Check if operation_log for this date+shift already exists
  SELECT id INTO v_existing_log FROM operation_logs
    WHERE date = NEW.date AND shift = NEW.shift AND deleted_at IS NULL
    LIMIT 1;

  IF v_existing_log.id IS NOT NULL THEN
    v_op_log_id := v_existing_log.id;
    UPDATE operation_logs SET
      mining_volume = COALESCE((v_submission_data->>'mining_volume')::numeric, mining_volume),
      washing_volume = COALESCE((v_submission_data->>'washing_volume')::numeric, washing_volume),
      barging_volume = COALESCE((v_submission_data->>'barging_volume')::numeric, barging_volume),
      stock_ore = COALESCE((v_submission_data->>'stock_ore')::numeric, stock_ore),
      weather = COALESCE(v_submission_data->>'weather', weather),
      notes = COALESCE(v_submission_data->>'notes', notes),
      pit_location = COALESCE(v_submission_data->>'pit_location', pit_location),
      fuel_stock_start = COALESCE((v_submission_data->>'fuel_stock_start')::numeric, fuel_stock_start),
      fuel_stock_end = COALESCE((v_submission_data->>'fuel_stock_end')::numeric, fuel_stock_end),
      fuel_added = COALESCE((v_submission_data->>'fuel_added')::numeric, fuel_added),
      auto_notes = COALESCE(auto_notes, '') || E'\n[Auto-approved: ' || COALESCE(NEW.submitted_by_name, 'Anonim') || ' @ ' || to_char(now(), 'DD/MM HH24:MI') || ']',
      updated_at = now()
    WHERE id = v_op_log_id;
  ELSE
    INSERT INTO operation_logs (
      date, shift, created_by,
      mining_volume, washing_volume, barging_volume, stock_ore,
      weather, notes, pit_location,
      fuel_stock_start, fuel_stock_end, fuel_added,
      auto_notes, visibility
    ) VALUES (
      NEW.date, NEW.shift, v_link.created_by,
      COALESCE((v_submission_data->>'mining_volume')::numeric, 0),
      COALESCE((v_submission_data->>'washing_volume')::numeric, 0),
      COALESCE((v_submission_data->>'barging_volume')::numeric, 0),
      COALESCE((v_submission_data->>'stock_ore')::numeric, 0),
      v_submission_data->>'weather',
      v_submission_data->>'notes',
      v_submission_data->>'pit_location',
      COALESCE((v_submission_data->>'fuel_stock_start')::numeric, 0),
      COALESCE((v_submission_data->>'fuel_stock_end')::numeric, 0),
      COALESCE((v_submission_data->>'fuel_added')::numeric, 0),
      '[Auto-approved: ' || COALESCE(NEW.submitted_by_name, 'Anonim') || ' @ ' || to_char(now(), 'DD/MM HH24:MI') || ']',
      'team'
    ) RETURNING id INTO v_op_log_id;
  END IF;

  -- UPSERT equipment logs - ONLY for equipment with meaningful data
  IF jsonb_array_length(v_equipment_data) > 0 THEN
    FOR v_eq IN SELECT * FROM jsonb_array_elements(v_equipment_data)
    LOOP
      -- FILTER: Skip empty equipment entries (no real data filled)
      v_operator := TRIM(COALESCE(v_eq->>'operator_name', ''));
      v_status := TRIM(COALESCE(v_eq->>'status', 'standby'));
      
      v_has_operator := v_operator != '' AND v_operator != '-';
      v_has_hm := COALESCE((v_eq->>'hm_start')::numeric, 0) > 0 
               OR COALESCE((v_eq->>'hm_end')::numeric, 0) > 0;
      v_has_km := COALESCE((v_eq->>'km_start')::numeric, 0) > 0 
               OR COALESCE((v_eq->>'km_end')::numeric, 0) > 0;
      v_has_fuel := COALESCE((v_eq->>'fuel_used')::numeric, 0) > 0;
      v_has_active_status := v_status IN ('breakdown', 'maintenance');
      v_has_pending := COALESCE((v_eq->>'hm_pending')::boolean, false) 
                    OR COALESCE((v_eq->>'km_pending')::boolean, false) 
                    OR COALESCE((v_eq->>'fuel_pending')::boolean, false);
      
      -- Skip this equipment if it has NO meaningful data
      IF NOT (v_has_operator OR v_has_hm OR v_has_km OR v_has_fuel OR v_has_active_status OR v_has_pending) THEN
        -- Exception: fuel-only equipment (operator='-') with fuel data
        IF NOT (v_operator = '-' AND v_has_fuel) THEN
          CONTINUE;
        END IF;
      END IF;

      v_eq_code := v_eq->>'equipment_code';
      
      -- Try to find existing equipment log by equipment_code
      SELECT id INTO v_existing_eq_id FROM equipment_logs
        WHERE operation_log_id = v_op_log_id 
          AND equipment_code = v_eq_code
          AND v_eq_code IS NOT NULL AND v_eq_code != ''
        LIMIT 1;
      
      IF v_existing_eq_id IS NOT NULL THEN
        -- UPDATE existing equipment log
        UPDATE equipment_logs SET
          operator_name = COALESCE(NULLIF(v_eq->>'operator_name', ''), operator_name),
          hm_start = COALESCE(NULLIF((v_eq->>'hm_start')::numeric, 0), hm_start),
          hm_end = COALESCE(NULLIF((v_eq->>'hm_end')::numeric, 0), hm_end),
          km_start = COALESCE(NULLIF((v_eq->>'km_start')::numeric, 0), km_start),
          km_end = COALESCE(NULLIF((v_eq->>'km_end')::numeric, 0), km_end),
          fuel_filled = COALESCE(NULLIF((v_eq->>'fuel_used')::numeric, 0), fuel_filled),
          status = COALESCE(NULLIF(v_eq->>'status', ''), status),
          notes = COALESCE(v_eq->>'notes', notes),
          hm_pending = COALESCE((v_eq->>'hm_pending')::boolean, hm_pending),
          km_pending = COALESCE((v_eq->>'km_pending')::boolean, km_pending),
          fuel_pending = COALESCE((v_eq->>'fuel_pending')::boolean, fuel_pending)
        WHERE id = v_existing_eq_id;
      ELSE
        -- INSERT new equipment log
        INSERT INTO equipment_logs (
          operation_log_id, equipment_name, equipment_code,
          operator_name, hm_start, hm_end, km_start, km_end,
          fuel_filled, status, notes, uses_hm, uses_km, uses_fuel,
          hm_pending, km_pending, fuel_pending, vendor, is_production
        ) VALUES (
          v_op_log_id,
          COALESCE(v_eq->>'equipment_name', ''),
          v_eq->>'equipment_code',
          v_eq->>'operator_name',
          (v_eq->>'hm_start')::numeric,
          (v_eq->>'hm_end')::numeric,
          (v_eq->>'km_start')::numeric,
          (v_eq->>'km_end')::numeric,
          (v_eq->>'fuel_used')::numeric,
          COALESCE(v_eq->>'status', 'standby'),
          v_eq->>'notes',
          COALESCE((v_eq->>'uses_hm')::boolean, true),
          COALESCE((v_eq->>'uses_km')::boolean, false),
          COALESCE((v_eq->>'uses_fuel')::boolean, true),
          COALESCE((v_eq->>'hm_pending')::boolean, false),
          COALESCE((v_eq->>'km_pending')::boolean, false),
          COALESCE((v_eq->>'fuel_pending')::boolean, false),
          v_eq->>'vendor',
          (v_eq->>'is_production')::boolean
        );
      END IF;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

-- Also clean up the bad data: delete equipment_logs with no meaningful data
-- for the affected operation logs (Feb 19-20 with 60 items)
DELETE FROM equipment_logs 
WHERE operation_log_id IN (
  SELECT ol.id FROM operation_logs ol 
  WHERE ol.date >= '2026-02-19' AND ol.deleted_at IS NULL
)
AND COALESCE(operator_name, '') IN ('', '-')
AND COALESCE(hm_start, 0) = 0
AND COALESCE(hm_end, 0) = 0
AND COALESCE(km_start, 0) = 0
AND COALESCE(km_end, 0) = 0
AND COALESCE(fuel_filled, 0) = 0
AND COALESCE(status, 'standby') NOT IN ('breakdown', 'maintenance')
AND COALESCE(hm_pending, false) = false
AND COALESCE(km_pending, false) = false
AND COALESCE(fuel_pending, false) = false;
