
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
  v_eq_code text;
  v_existing_eq_id uuid;
  v_link_type text;
  v_type_already_filled boolean := false;
  v_new_auto_note text;
  v_existing_auto_notes text;
  v_shift_label text;
  v_has_data boolean;
  v_hm_start numeric;
  v_hm_end numeric;
  v_km_start numeric;
  v_km_end numeric;
  v_fuel numeric;
  v_operator text;
BEGIN
  IF NEW.status != 'pending' THEN RETURN NEW; END IF;
  IF NEW.is_edit_request = true THEN RETURN NEW; END IF;

  SELECT * INTO v_link FROM shareable_links WHERE id = NEW.link_id;
  IF NOT FOUND OR v_link.auto_approve IS NOT TRUE THEN RETURN NEW; END IF;

  v_submission_data := NEW.data;
  v_equipment_data := COALESCE(NEW.equipment_data, '[]'::jsonb);
  v_shift_label := CASE WHEN NEW.shift = 'pagi' THEN 'Pagi' ELSE 'Malam' END;

  -- Determine link_type
  v_link_type := COALESCE(NULLIF(v_link.link_type, 'full'), 'full');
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

  RAISE WARNING 'auto_approve: link=% type=% date=% shift=%', v_link.name, v_link_type, NEW.date, NEW.shift;

  -- Check if operation_log exists
  SELECT * INTO v_existing_log FROM operation_logs
  WHERE date = NEW.date AND shift = NEW.shift AND deleted_at IS NULL
  LIMIT 1;

  IF FOUND THEN
    v_op_log_id := v_existing_log.id;

    IF v_link_type = 'hm_km' THEN
      SELECT EXISTS(
        SELECT 1 FROM equipment_logs
        WHERE operation_log_id = v_op_log_id
        AND (
          (operator_name IS NOT NULL AND operator_name != '' AND operator_name != '-'
            AND hm_start IS NOT NULL AND hm_start > 0)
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
      v_type_already_filled := true;
    END IF;

    RAISE WARNING 'auto_approve: type=% already_filled=%', v_link_type, v_type_already_filled;

    IF v_type_already_filled THEN
      RETURN NEW;
    END IF;

    -- Auto-merge into existing log
    v_new_auto_note := '[Auto-merged ' || v_shift_label || ': ' || COALESCE(NEW.submitted_by_name, 'Anonim') || ' @ ' || to_char(now(), 'DD/MM HH24:MI') || ']';
    v_existing_auto_notes := COALESCE(v_existing_log.auto_notes, '');
    IF v_existing_auto_notes != '' THEN
      v_existing_auto_notes := v_existing_auto_notes || E'\n' || v_new_auto_note;
    ELSE
      v_existing_auto_notes := v_new_auto_note;
    END IF;

    UPDATE operation_logs SET
      mining_volume = CASE WHEN COALESCE(NULLIF(v_submission_data->>'mining_volume', '')::numeric, 0) > 0 THEN NULLIF(v_submission_data->>'mining_volume', '')::numeric ELSE mining_volume END,
      washing_volume = CASE WHEN COALESCE(NULLIF(v_submission_data->>'washing_volume', '')::numeric, 0) > 0 THEN NULLIF(v_submission_data->>'washing_volume', '')::numeric ELSE washing_volume END,
      barging_volume = CASE WHEN COALESCE(NULLIF(v_submission_data->>'barging_volume', '')::numeric, 0) > 0 THEN NULLIF(v_submission_data->>'barging_volume', '')::numeric ELSE barging_volume END,
      stock_ore = CASE WHEN COALESCE(NULLIF(v_submission_data->>'stock_ore', '')::numeric, 0) > 0 THEN NULLIF(v_submission_data->>'stock_ore', '')::numeric ELSE stock_ore END,
      weather = CASE WHEN COALESCE(v_submission_data->>'weather', '') != '' THEN v_submission_data->>'weather' ELSE weather END,
      notes = CASE WHEN COALESCE(v_submission_data->>'notes', '') != '' THEN COALESCE(notes || E'\n', '') || v_submission_data->>'notes' ELSE notes END,
      pit_location = CASE WHEN COALESCE(v_submission_data->>'pit_location', '') != '' THEN v_submission_data->>'pit_location' ELSE pit_location END,
      fuel_stock_start = CASE WHEN COALESCE(NULLIF(v_submission_data->>'fuel_stock_start', '')::numeric, 0) > 0 THEN NULLIF(v_submission_data->>'fuel_stock_start', '')::numeric ELSE fuel_stock_start END,
      fuel_stock_end = CASE WHEN COALESCE(NULLIF(v_submission_data->>'fuel_stock_end', '')::numeric, 0) > 0 THEN NULLIF(v_submission_data->>'fuel_stock_end', '')::numeric ELSE fuel_stock_end END,
      fuel_added = CASE WHEN COALESCE(NULLIF(v_submission_data->>'fuel_added', '')::numeric, 0) > 0 THEN NULLIF(v_submission_data->>'fuel_added', '')::numeric ELSE fuel_added END,
      auto_notes = v_existing_auto_notes,
      updated_at = now()
    WHERE id = v_op_log_id;

  ELSE
    -- Create new log
    RAISE WARNING 'auto_approve: CREATING NEW log for date=% shift=%', NEW.date, NEW.shift;
    INSERT INTO operation_logs (
      date, shift, created_by,
      mining_volume, washing_volume, barging_volume, stock_ore,
      weather, notes, pit_location,
      fuel_stock_start, fuel_stock_end, fuel_added,
      auto_notes, visibility
    ) VALUES (
      NEW.date, NEW.shift, v_link.created_by,
      COALESCE(NULLIF(v_submission_data->>'mining_volume', '')::numeric, 0),
      COALESCE(NULLIF(v_submission_data->>'washing_volume', '')::numeric, 0),
      COALESCE(NULLIF(v_submission_data->>'barging_volume', '')::numeric, 0),
      COALESCE(NULLIF(v_submission_data->>'stock_ore', '')::numeric, 0),
      v_submission_data->>'weather',
      v_submission_data->>'notes',
      v_submission_data->>'pit_location',
      COALESCE(NULLIF(v_submission_data->>'fuel_stock_start', '')::numeric, 0),
      COALESCE(NULLIF(v_submission_data->>'fuel_stock_end', '')::numeric, 0),
      COALESCE(NULLIF(v_submission_data->>'fuel_added', '')::numeric, 0),
      '[Auto-approved ' || v_shift_label || ': ' || COALESCE(NEW.submitted_by_name, 'Anonim') || ' @ ' || to_char(now(), 'DD/MM HH24:MI') || ']',
      'team'
    ) RETURNING id INTO v_op_log_id;
  END IF;

  -- Auto-approve
  NEW.status := 'approved';
  NEW.reviewed_at := now();
  NEW.reviewed_by := v_link.created_by;

  -- Disable template HM update trigger during bulk insert (prevent overwriting with 0)
  SET LOCAL session_replication_role = 'replica';

  -- UPSERT equipment logs - SKIP empty entries
  IF jsonb_array_length(v_equipment_data) > 0 THEN
    FOR v_eq IN SELECT * FROM jsonb_array_elements(v_equipment_data)
    LOOP
      v_eq_code := NULLIF(TRIM(COALESCE(v_eq->>'equipment_code', '')), '');
      v_operator := TRIM(COALESCE(v_eq->>'operator_name', ''));
      v_hm_start := COALESCE(NULLIF(TRIM(COALESCE(v_eq->>'hm_start', '')), '')::numeric, 0);
      v_hm_end := COALESCE(NULLIF(TRIM(COALESCE(v_eq->>'hm_end', '')), '')::numeric, 0);
      v_km_start := COALESCE(NULLIF(TRIM(COALESCE(v_eq->>'km_start', '')), '')::numeric, 0);
      v_km_end := COALESCE(NULLIF(TRIM(COALESCE(v_eq->>'km_end', '')), '')::numeric, 0);
      v_fuel := COALESCE(NULLIF(TRIM(COALESCE(v_eq->>'fuel_used', '')), '')::numeric, 0);

      -- Check if this equipment has any meaningful data
      v_has_data := (
        (v_operator != '' AND v_operator != '-') OR
        v_hm_start > 0 OR v_hm_end > 0 OR
        v_km_start > 0 OR v_km_end > 0 OR
        v_fuel > 0 OR
        COALESCE((v_eq->>'hm_pending')::boolean, false) OR
        COALESCE((v_eq->>'km_pending')::boolean, false) OR
        COALESCE((v_eq->>'fuel_pending')::boolean, false)
      );

      -- Skip empty equipment entries
      IF NOT v_has_data THEN
        CONTINUE;
      END IF;

      -- Find existing equipment log
      v_existing_eq_id := NULL;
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
        UPDATE equipment_logs SET
          operator_name = CASE WHEN v_operator != '' AND v_operator != '-' THEN v_operator ELSE operator_name END,
          hm_start = CASE WHEN v_hm_start > 0 THEN v_hm_start ELSE hm_start END,
          hm_end = CASE WHEN v_hm_end > 0 THEN v_hm_end ELSE hm_end END,
          km_start = CASE WHEN v_km_start > 0 THEN v_km_start ELSE km_start END,
          km_end = CASE WHEN v_km_end > 0 THEN v_km_end ELSE km_end END,
          fuel_filled = CASE WHEN v_fuel > 0 THEN v_fuel ELSE fuel_filled END,
          status = CASE WHEN TRIM(COALESCE(v_eq->>'status', '')) != '' AND TRIM(COALESCE(v_eq->>'status', '')) != 'standby' THEN v_eq->>'status' ELSE status END,
          hm_pending = CASE WHEN COALESCE((v_eq->>'hm_pending')::boolean, false) THEN true ELSE hm_pending END,
          km_pending = CASE WHEN COALESCE((v_eq->>'km_pending')::boolean, false) THEN true ELSE km_pending END,
          fuel_pending = CASE WHEN COALESCE((v_eq->>'fuel_pending')::boolean, false) THEN true ELSE fuel_pending END
        WHERE id = v_existing_eq_id;
      ELSE
        INSERT INTO equipment_logs (
          operation_log_id, equipment_name, equipment_code,
          operator_name, hm_start, hm_end, km_start, km_end,
          fuel_filled, status, uses_hm, uses_km, uses_fuel,
          hm_pending, km_pending, fuel_pending, vendor, is_production
        ) VALUES (
          v_op_log_id,
          COALESCE(v_eq->>'equipment_name', ''),
          v_eq_code,
          CASE WHEN v_operator != '' AND v_operator != '-' THEN v_operator ELSE NULL END,
          v_hm_start, v_hm_end, v_km_start, v_km_end,
          v_fuel,
          COALESCE(NULLIF(TRIM(v_eq->>'status'), ''), 'operasi'),
          COALESCE((v_eq->>'uses_hm')::boolean, true),
          COALESCE((v_eq->>'uses_km')::boolean, false),
          COALESCE((v_eq->>'uses_fuel')::boolean, true),
          COALESCE((v_eq->>'hm_pending')::boolean, false),
          COALESCE((v_eq->>'km_pending')::boolean, false),
          COALESCE((v_eq->>'fuel_pending')::boolean, false),
          v_eq->>'vendor',
          COALESCE((v_eq->>'is_production')::boolean, true)
        );
      END IF;
    END LOOP;
  END IF;

  -- Re-enable triggers
  SET LOCAL session_replication_role = 'origin';

  RETURN NEW;
EXCEPTION
  WHEN others THEN
    RAISE WARNING 'auto_approve_submission FAILED: % [%]', SQLERRM, SQLSTATE;
    -- Save error to rejection_reason for debugging
    NEW.status := 'pending';
    NEW.rejection_reason := 'Auto-approve error: ' || SQLERRM;
    NEW.reviewed_at := NULL;
    NEW.reviewed_by := NULL;
    -- Reset replication role just in case
    SET LOCAL session_replication_role = 'origin';
    RETURN NEW;
END;
$function$;

-- Ensure only one trigger exists
DROP TRIGGER IF EXISTS trigger_auto_approve ON public.pending_submissions;
DROP TRIGGER IF EXISTS auto_approve_submission_trigger ON public.pending_submissions;
CREATE TRIGGER auto_approve_submission_trigger
  BEFORE INSERT ON public.pending_submissions
  FOR EACH ROW
  EXECUTE FUNCTION auto_approve_submission();
