
-- Update auto_approve_submission to support cross-type checking
-- Rule: If this link_type already submitted data for same date+shift, stay pending
-- Also insert ALL equipment rows (even empty) so unit count is accurate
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
  v_should_approve boolean := false;
  v_eq_code text;
  v_existing_eq_id uuid;
  v_link_type text;
  v_type_already_filled boolean := false;
  v_new_auto_note text;
  v_existing_auto_notes text;
  v_shift_label text;
BEGIN
  IF NEW.status != 'pending' THEN RETURN NEW; END IF;
  IF NEW.is_edit = true OR NEW.is_edit_request = true THEN RETURN NEW; END IF;

  SELECT * INTO v_link FROM shareable_links WHERE id = NEW.link_id;
  IF NOT FOUND OR v_link.auto_approve IS NOT TRUE THEN RETURN NEW; END IF;

  v_should_approve := true;
  IF NOT v_should_approve THEN RETURN NEW; END IF;

  v_submission_data := NEW.data;
  v_equipment_data := COALESCE(NEW.equipment_data, '[]'::jsonb);
  v_shift_label := CASE WHEN NEW.shift = 'pagi' THEN 'Pagi' ELSE 'Malam' END;

  -- Determine link_type
  v_link_type := COALESCE(v_link.link_type, 'full');
  -- Fallback: check allowed_fields for __link_type__ metadata
  IF v_link_type = 'full' THEN
    DECLARE
      v_field text;
    BEGIN
      FOR v_field IN SELECT jsonb_array_elements_text(v_link.allowed_fields)
      LOOP
        IF v_field LIKE '__link_type__%' THEN
          v_link_type := replace(v_field, '__link_type__', '');
          EXIT;
        END IF;
      END LOOP;
    END;
  END IF;

  -- Check if operation_log exists for this date+shift
  SELECT * INTO v_existing_log FROM operation_logs
  WHERE date = NEW.date AND shift = NEW.shift AND deleted_at IS NULL
  LIMIT 1;

  IF FOUND THEN
    v_op_log_id := v_existing_log.id;

    -- Check if THIS link_type already has data in the existing log
    IF v_link_type = 'hm_km' THEN
      SELECT EXISTS(
        SELECT 1 FROM equipment_logs
        WHERE operation_log_id = v_op_log_id
        AND (
          (operator_name IS NOT NULL AND operator_name != '' AND operator_name != '-')
          OR (hm_start IS NOT NULL AND hm_start > 0)
          OR (hm_end IS NOT NULL AND hm_end > 0)
          OR (km_start IS NOT NULL AND km_start > 0)
          OR (km_end IS NOT NULL AND km_end > 0)
          OR hm_pending = true
          OR km_pending = true
        )
      ) INTO v_type_already_filled;
    ELSIF v_link_type = 'fuel' THEN
      SELECT EXISTS(
        SELECT 1 FROM equipment_logs
        WHERE operation_log_id = v_op_log_id
        AND (
          (fuel_filled IS NOT NULL AND fuel_filled > 0)
          OR fuel_pending = true
        )
      ) INTO v_type_already_filled;
      -- Also check fuel running balance fields
      IF NOT v_type_already_filled THEN
        v_type_already_filled := (
          COALESCE(v_existing_log.fuel_stock_start, 0) > 0 OR
          COALESCE(v_existing_log.fuel_stock_end, 0) > 0 OR
          COALESCE(v_existing_log.fuel_added, 0) > 0
        );
      END IF;
    ELSIF v_link_type = 'production' THEN
      v_type_already_filled := (
        COALESCE(v_existing_log.mining_volume, 0) > 0 OR
        COALESCE(v_existing_log.washing_volume, 0) > 0 OR
        COALESCE(v_existing_log.barging_volume, 0) > 0
      );
    ELSE
      -- 'full' type: always pending if log already exists
      v_type_already_filled := true;
    END IF;

    IF v_type_already_filled THEN
      -- This type already has data → stay pending (safety)
      RETURN NEW;
    END IF;

    -- Type not yet filled → allow auto-merge
    v_new_auto_note := '[Auto-merged ' || v_shift_label || ': ' || COALESCE(NEW.submitted_by_name, 'Anonim') || ' @ ' || to_char(now(), 'DD/MM HH24:MI') || ']';
    v_existing_auto_notes := COALESCE(v_existing_log.auto_notes, '');
    IF v_existing_auto_notes != '' THEN
      v_existing_auto_notes := v_existing_auto_notes || E'\n' || v_new_auto_note;
    ELSE
      v_existing_auto_notes := v_new_auto_note;
    END IF;

    UPDATE operation_logs SET
      mining_volume = CASE WHEN COALESCE((v_submission_data->>'mining_volume')::numeric, 0) > 0 THEN (v_submission_data->>'mining_volume')::numeric ELSE mining_volume END,
      washing_volume = CASE WHEN COALESCE((v_submission_data->>'washing_volume')::numeric, 0) > 0 THEN (v_submission_data->>'washing_volume')::numeric ELSE washing_volume END,
      barging_volume = CASE WHEN COALESCE((v_submission_data->>'barging_volume')::numeric, 0) > 0 THEN (v_submission_data->>'barging_volume')::numeric ELSE barging_volume END,
      stock_ore = CASE WHEN COALESCE((v_submission_data->>'stock_ore')::numeric, 0) > 0 THEN (v_submission_data->>'stock_ore')::numeric ELSE stock_ore END,
      weather = CASE WHEN COALESCE(v_submission_data->>'weather', '') != '' THEN v_submission_data->>'weather' ELSE weather END,
      notes = CASE WHEN COALESCE(v_submission_data->>'notes', '') != '' THEN COALESCE(notes || E'\n', '') || v_submission_data->>'notes' ELSE notes END,
      pit_location = CASE WHEN COALESCE(v_submission_data->>'pit_location', '') != '' THEN v_submission_data->>'pit_location' ELSE pit_location END,
      fuel_stock_start = CASE WHEN COALESCE((v_submission_data->>'fuel_stock_start')::numeric, 0) > 0 THEN (v_submission_data->>'fuel_stock_start')::numeric ELSE fuel_stock_start END,
      fuel_stock_end = CASE WHEN COALESCE((v_submission_data->>'fuel_stock_end')::numeric, 0) > 0 THEN (v_submission_data->>'fuel_stock_end')::numeric ELSE fuel_stock_end END,
      fuel_added = CASE WHEN COALESCE((v_submission_data->>'fuel_added')::numeric, 0) > 0 THEN (v_submission_data->>'fuel_added')::numeric ELSE fuel_added END,
      auto_notes = v_existing_auto_notes,
      updated_at = now()
    WHERE id = v_op_log_id;

  ELSE
    -- No existing log → create new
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

  -- Auto-approve the submission
  NEW.status := 'approved';
  NEW.reviewed_at := now();
  NEW.reviewed_by := v_link.created_by;

  -- UPSERT ALL equipment logs (including empty ones for unit count)
  IF jsonb_array_length(v_equipment_data) > 0 THEN
    FOR v_eq IN SELECT * FROM jsonb_array_elements(v_equipment_data)
    LOOP
      v_eq_code := NULLIF(TRIM(COALESCE(v_eq->>'equipment_code', '')), '');

      -- Try to find existing equipment row
      IF v_eq_code IS NOT NULL THEN
        SELECT id INTO v_existing_eq_id FROM equipment_logs
        WHERE operation_log_id = v_op_log_id AND equipment_code = v_eq_code
        LIMIT 1;
      ELSE
        SELECT id INTO v_existing_eq_id FROM equipment_logs
        WHERE operation_log_id = v_op_log_id
          AND equipment_name = COALESCE(v_eq->>'equipment_name', '')
          AND (equipment_code IS NULL OR equipment_code = '')
        LIMIT 1;
      END IF;

      IF v_existing_eq_id IS NOT NULL THEN
        -- SMART MERGE: only update fields with new non-zero values
        UPDATE equipment_logs SET
          operator_name = CASE WHEN TRIM(COALESCE(v_eq->>'operator_name', '')) != '' AND TRIM(COALESCE(v_eq->>'operator_name', '')) != '-' THEN v_eq->>'operator_name' ELSE operator_name END,
          hm_start = CASE WHEN COALESCE((v_eq->>'hm_start')::numeric, 0) > 0 THEN (v_eq->>'hm_start')::numeric ELSE hm_start END,
          hm_end = CASE WHEN COALESCE((v_eq->>'hm_end')::numeric, 0) > 0 THEN (v_eq->>'hm_end')::numeric ELSE hm_end END,
          km_start = CASE WHEN COALESCE((v_eq->>'km_start')::numeric, 0) > 0 THEN (v_eq->>'km_start')::numeric ELSE km_start END,
          km_end = CASE WHEN COALESCE((v_eq->>'km_end')::numeric, 0) > 0 THEN (v_eq->>'km_end')::numeric ELSE km_end END,
          fuel_filled = CASE WHEN COALESCE((v_eq->>'fuel_used')::numeric, 0) > 0 THEN (v_eq->>'fuel_used')::numeric ELSE fuel_filled END,
          status = CASE WHEN TRIM(COALESCE(v_eq->>'status', '')) != '' AND TRIM(COALESCE(v_eq->>'status', '')) != 'standby' THEN v_eq->>'status' ELSE status END,
          hm_pending = CASE WHEN COALESCE((v_eq->>'hm_pending')::boolean, false) THEN true ELSE hm_pending END,
          km_pending = CASE WHEN COALESCE((v_eq->>'km_pending')::boolean, false) THEN true ELSE km_pending END,
          fuel_pending = CASE WHEN COALESCE((v_eq->>'fuel_pending')::boolean, false) THEN true ELSE fuel_pending END
        WHERE id = v_existing_eq_id;
      ELSE
        -- INSERT new equipment row (even if empty - for unit count)
        INSERT INTO equipment_logs (
          operation_log_id, equipment_name, equipment_code,
          operator_name, hm_start, hm_end, km_start, km_end,
          fuel_filled, status, uses_hm, uses_km, uses_fuel,
          hm_pending, km_pending, fuel_pending, vendor, is_production
        ) VALUES (
          v_op_log_id,
          COALESCE(v_eq->>'equipment_name', ''),
          v_eq_code,
          v_eq->>'operator_name',
          COALESCE((v_eq->>'hm_start')::numeric, 0),
          COALESCE((v_eq->>'hm_end')::numeric, 0),
          COALESCE((v_eq->>'km_start')::numeric, 0),
          COALESCE((v_eq->>'km_end')::numeric, 0),
          COALESCE((v_eq->>'fuel_used')::numeric, 0),
          COALESCE(v_eq->>'status', 'standby'),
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
    RAISE WARNING 'auto_approve_submission failed: % - %', SQLERRM, SQLSTATE;
    NEW.status := 'pending';
    NEW.reviewed_at := NULL;
    NEW.reviewed_by := NULL;
    RETURN NEW;
END;
$function$;

-- Ensure trigger exists
DROP TRIGGER IF EXISTS trigger_auto_approve ON pending_submissions;
CREATE TRIGGER trigger_auto_approve
  BEFORE INSERT ON pending_submissions
  FOR EACH ROW
  EXECUTE FUNCTION auto_approve_submission();
