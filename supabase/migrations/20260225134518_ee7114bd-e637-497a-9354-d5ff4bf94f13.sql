
CREATE OR REPLACE FUNCTION public.auto_approve_submission()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  v_operator text;
  v_has_operator boolean;
  v_has_hm boolean;
  v_has_km boolean;
  v_has_fuel boolean;
  v_has_active_status boolean;
  v_has_pending boolean;
  v_is_production boolean;
  v_status text;
  v_data_exists boolean := false;
  v_new_auto_note text;
  v_existing_auto_notes text;
  v_shift_label text;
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
  
  -- Determine shift label for ordering
  v_shift_label := CASE WHEN NEW.shift = 'pagi' THEN 'Pagi' ELSE 'Malam' END;

  -- Check if data already exists for this date+shift
  SELECT * INTO v_existing_log FROM operation_logs 
  WHERE date = NEW.date AND shift = NEW.shift AND deleted_at IS NULL
  LIMIT 1;

  IF FOUND THEN
    -- SMART MERGE: only update fields that have new non-zero/non-empty values
    v_op_log_id := v_existing_log.id;
    v_new_auto_note := '[Auto-merged ' || v_shift_label || ': ' || COALESCE(NEW.submitted_by_name, 'Anonim') || ' @ ' || to_char(now(), 'DD/MM HH24:MI') || ']';
    
    -- FIXED ORDERING: Rebuild auto_notes so Pagi always comes before Malam
    v_existing_auto_notes := COALESCE(v_existing_log.auto_notes, '');
    
    IF NEW.shift = 'pagi' AND v_existing_auto_notes LIKE '%Malam%' THEN
      v_existing_auto_notes := v_new_auto_note || E'\n' || v_existing_auto_notes;
    ELSE
      IF v_existing_auto_notes != '' THEN
        v_existing_auto_notes := v_existing_auto_notes || E'\n' || v_new_auto_note;
      ELSE
        v_existing_auto_notes := v_new_auto_note;
      END IF;
    END IF;
    
    UPDATE operation_logs SET
      mining_volume = CASE 
        WHEN COALESCE((v_submission_data->>'mining_volume')::numeric, 0) > 0 
        THEN (v_submission_data->>'mining_volume')::numeric 
        ELSE mining_volume END,
      washing_volume = CASE 
        WHEN COALESCE((v_submission_data->>'washing_volume')::numeric, 0) > 0 
        THEN (v_submission_data->>'washing_volume')::numeric 
        ELSE washing_volume END,
      barging_volume = CASE 
        WHEN COALESCE((v_submission_data->>'barging_volume')::numeric, 0) > 0 
        THEN (v_submission_data->>'barging_volume')::numeric 
        ELSE barging_volume END,
      stock_ore = CASE 
        WHEN COALESCE((v_submission_data->>'stock_ore')::numeric, 0) > 0 
        THEN (v_submission_data->>'stock_ore')::numeric 
        ELSE stock_ore END,
      weather = CASE 
        WHEN COALESCE(v_submission_data->>'weather', '') != '' 
        THEN v_submission_data->>'weather' 
        ELSE weather END,
      notes = CASE 
        WHEN COALESCE(v_submission_data->>'notes', '') != '' 
        THEN COALESCE(notes || E'\n', '') || v_submission_data->>'notes'
        ELSE notes END,
      pit_location = CASE 
        WHEN COALESCE(v_submission_data->>'pit_location', '') != '' 
        THEN v_submission_data->>'pit_location' 
        ELSE pit_location END,
      fuel_stock_start = CASE 
        WHEN COALESCE((v_submission_data->>'fuel_stock_start')::numeric, 0) > 0 
        THEN (v_submission_data->>'fuel_stock_start')::numeric 
        ELSE fuel_stock_start END,
      fuel_stock_end = CASE 
        WHEN COALESCE((v_submission_data->>'fuel_stock_end')::numeric, 0) > 0 
        THEN (v_submission_data->>'fuel_stock_end')::numeric 
        ELSE fuel_stock_end END,
      fuel_added = CASE 
        WHEN COALESCE((v_submission_data->>'fuel_added')::numeric, 0) > 0 
        THEN (v_submission_data->>'fuel_added')::numeric 
        ELSE fuel_added END,
      auto_notes = v_existing_auto_notes,
      updated_at = now()
    WHERE id = v_op_log_id;

  ELSE
    -- INSERT new record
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
      '[Auto-approved ' || v_shift_label || ': ' || COALESCE(NEW.submitted_by_name, 'Anonim') || ' @ ' || to_char(now(), 'DD/MM HH24:MI') || ']',
      'team'
    ) RETURNING id INTO v_op_log_id;
  END IF;

  -- UPSERT equipment logs - handle empty/null equipment_code properly
  IF jsonb_array_length(v_equipment_data) > 0 THEN
    FOR v_eq IN SELECT * FROM jsonb_array_elements(v_equipment_data)
    LOOP
      v_is_production := COALESCE((v_eq->>'is_production')::boolean, false);
      v_eq_code := NULLIF(TRIM(COALESCE(v_eq->>'equipment_code', '')), '');

      v_operator := TRIM(COALESCE(v_eq->>'operator_name', ''));
      v_status := TRIM(COALESCE(v_eq->>'status', 'standby'));
      
      v_has_operator := v_operator != '' AND v_operator != '-';
      v_has_hm := COALESCE((v_eq->>'hm_start')::numeric, 0) > 0 
               OR COALESCE((v_eq->>'hm_end')::numeric, 0) > 0;
      v_has_km := COALESCE((v_eq->>'km_start')::numeric, 0) > 0 
               OR COALESCE((v_eq->>'km_end')::numeric, 0) > 0;
      v_has_fuel := COALESCE((v_eq->>'fuel_used')::numeric, 0) > 0;

      -- Skip equipment with no meaningful data (no operator, no HM/KM, no fuel, status is standby or -)
      -- This prevents inserting 34+ empty rows for every submission
      IF NOT v_has_operator AND NOT v_has_hm AND NOT v_has_km AND NOT v_has_fuel 
         AND (v_status = 'standby' OR v_status = '-' OR v_status = '') THEN
        CONTINUE;
      END IF;

      -- Only UPSERT if we have a valid equipment_code for matching
      IF v_eq_code IS NOT NULL THEN
        SELECT id INTO v_existing_eq_id FROM equipment_logs
        WHERE operation_log_id = v_op_log_id AND equipment_code = v_eq_code
        LIMIT 1;
      ELSE
        -- No equipment_code: try matching by equipment_name within same log
        SELECT id INTO v_existing_eq_id FROM equipment_logs
        WHERE operation_log_id = v_op_log_id 
          AND equipment_name = COALESCE(v_eq->>'equipment_name', '')
          AND (equipment_code IS NULL OR equipment_code = '')
        LIMIT 1;
      END IF;

      IF v_existing_eq_id IS NOT NULL THEN
        -- SMART MERGE equipment: only update fields with new values
        UPDATE equipment_logs SET
          operator_name = CASE WHEN v_has_operator THEN v_eq->>'operator_name' ELSE operator_name END,
          hm_start = CASE WHEN COALESCE((v_eq->>'hm_start')::numeric, 0) > 0 THEN (v_eq->>'hm_start')::numeric ELSE hm_start END,
          hm_end = CASE WHEN COALESCE((v_eq->>'hm_end')::numeric, 0) > 0 THEN (v_eq->>'hm_end')::numeric ELSE hm_end END,
          km_start = CASE WHEN COALESCE((v_eq->>'km_start')::numeric, 0) > 0 THEN (v_eq->>'km_start')::numeric ELSE km_start END,
          km_end = CASE WHEN COALESCE((v_eq->>'km_end')::numeric, 0) > 0 THEN (v_eq->>'km_end')::numeric ELSE km_end END,
          fuel_filled = CASE WHEN COALESCE((v_eq->>'fuel_used')::numeric, 0) > 0 THEN (v_eq->>'fuel_used')::numeric ELSE fuel_filled END,
          status = CASE WHEN v_status != 'standby' AND v_status != '' THEN v_status ELSE status END,
          notes = CASE WHEN COALESCE(v_eq->>'notes', '') != '' THEN v_eq->>'notes' ELSE notes END,
          hm_pending = CASE WHEN COALESCE((v_eq->>'hm_pending')::boolean, false) THEN true ELSE hm_pending END,
          km_pending = CASE WHEN COALESCE((v_eq->>'km_pending')::boolean, false) THEN true ELSE km_pending END,
          fuel_pending = CASE WHEN COALESCE((v_eq->>'fuel_pending')::boolean, false) THEN true ELSE fuel_pending END
        WHERE id = v_existing_eq_id;
      ELSE
        -- INSERT new equipment
        INSERT INTO equipment_logs (
          operation_log_id, equipment_name, equipment_code,
          operator_name, hm_start, hm_end, km_start, km_end,
          fuel_filled, status, notes, uses_hm, uses_km, uses_fuel,
          hm_pending, km_pending, fuel_pending, vendor, is_production
        ) VALUES (
          v_op_log_id,
          COALESCE(v_eq->>'equipment_name', ''),
          v_eq_code,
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
EXCEPTION
  WHEN others THEN
    -- Log the error but don't fail the submission insert
    -- The submission will remain as 'pending' instead of being auto-approved
    RAISE WARNING 'auto_approve_submission failed: % - %', SQLERRM, SQLSTATE;
    -- Reset to pending so the submission is saved but not auto-approved
    NEW.status := 'pending';
    NEW.reviewed_at := NULL;
    NEW.reviewed_by := NULL;
    RETURN NEW;
END;
$function$;
