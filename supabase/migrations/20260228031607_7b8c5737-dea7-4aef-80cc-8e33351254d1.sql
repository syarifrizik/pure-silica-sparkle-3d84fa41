
-- Issue 1: Add date range columns to link_categories
ALTER TABLE public.link_categories 
  ADD COLUMN IF NOT EXISTS auto_approve_days_back integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS auto_approve_days_forward integer DEFAULT NULL;

-- Recreate auto_approve_submission trigger function with ALL fixes:
-- 1. Date range check for auto-approve
-- 2. Allow is_edit_request to auto-approve if within date range
-- 3. Insert ALL equipment (not just ones with data)
-- 4. Pit breakdown support
-- 5. Remove "Anonim" from auto_notes
CREATE OR REPLACE FUNCTION public.auto_approve_submission()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_link RECORD;
  v_category RECORD;
  v_op_log_id uuid;
  v_existing_log RECORD;
  v_submission_data jsonb;
  v_equipment_data jsonb;
  v_eq jsonb;
  v_eq_code text;
  v_eq_name text;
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
  v_status text;
  v_hm_pending boolean;
  v_km_pending boolean;
  v_fuel_pending boolean;
  v_days_back integer;
  v_days_forward integer;
  v_today date;
  v_submission_date date;
BEGIN
  IF NEW.status != 'pending' THEN RETURN NEW; END IF;

  SELECT * INTO v_link FROM shareable_links WHERE id = NEW.link_id;
  IF NOT FOUND OR v_link.auto_approve IS NOT TRUE THEN RETURN NEW; END IF;

  -- Date range check: get category settings
  v_today := CURRENT_DATE;
  v_submission_date := NEW.date;
  
  IF v_link.category_id IS NOT NULL THEN
    SELECT auto_approve_days_back, auto_approve_days_forward 
    INTO v_days_back, v_days_forward
    FROM link_categories WHERE id = v_link.category_id;
    
    -- Check if submission date is within allowed range
    IF v_days_back IS NOT NULL AND v_submission_date < (v_today - v_days_back * INTERVAL '1 day')::date THEN
      -- Too far in the past, stay pending
      RETURN NEW;
    END IF;
    IF v_days_forward IS NOT NULL AND v_submission_date > (v_today + v_days_forward * INTERVAL '1 day')::date THEN
      -- Too far in the future, stay pending
      RETURN NEW;
    END IF;
  END IF;

  -- Allow is_edit_request to auto-approve if within date range (remove old block)
  -- (Previously: IF NEW.is_edit_request = true THEN RETURN NEW; END IF;)

  v_submission_data := CASE
    WHEN jsonb_typeof(COALESCE(NEW.data, '{}'::jsonb)) = 'object' THEN COALESCE(NEW.data, '{}'::jsonb)
    ELSE '{}'::jsonb
  END;

  v_equipment_data := CASE
    WHEN jsonb_typeof(COALESCE(NEW.equipment_data, '[]'::jsonb)) = 'array' THEN COALESCE(NEW.equipment_data, '[]'::jsonb)
    ELSE '[]'::jsonb
  END;

  v_shift_label := CASE WHEN NEW.shift = 'pagi' THEN 'Pagi' ELSE 'Malam' END;

  v_link_type := COALESCE(NULLIF(v_link.link_type, 'full'), 'full');
  IF v_link_type = 'full' THEN
    DECLARE v_field text;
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

  SELECT * INTO v_existing_log FROM operation_logs
  WHERE date = NEW.date AND shift = NEW.shift AND deleted_at IS NULL
  LIMIT 1;

  IF FOUND THEN
    v_op_log_id := v_existing_log.id;

    -- For edit requests, skip the "already filled" check - allow overwrite
    IF NEW.is_edit_request IS NOT TRUE THEN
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
            OR hm_pending = true OR km_pending = true
          )
        ) INTO v_type_already_filled;
      ELSIF v_link_type = 'fuel' THEN
        SELECT EXISTS(
          SELECT 1 FROM equipment_logs
          WHERE operation_log_id = v_op_log_id
          AND ((fuel_filled IS NOT NULL AND fuel_filled > 0) OR fuel_pending = true)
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

      IF v_type_already_filled THEN RETURN NEW; END IF;
    END IF;

    -- Auto notes: don't include submitter name (Issue 5)
    v_new_auto_note := '[Auto-merged ' || v_shift_label || ' @ ' || to_char(now(), 'DD/MM HH24:MI') || ']';
    v_existing_auto_notes := COALESCE(v_existing_log.auto_notes, '');
    IF v_existing_auto_notes != '' THEN
      v_existing_auto_notes := v_existing_auto_notes || E'\n' || v_new_auto_note;
    ELSE
      v_existing_auto_notes := v_new_auto_note;
    END IF;

    UPDATE operation_logs SET
      mining_volume = CASE WHEN COALESCE(NULLIF(jsonb_extract_path_text(v_submission_data, 'mining_volume'), '')::numeric, 0) > 0 THEN NULLIF(jsonb_extract_path_text(v_submission_data, 'mining_volume'), '')::numeric ELSE mining_volume END,
      washing_volume = CASE WHEN COALESCE(NULLIF(jsonb_extract_path_text(v_submission_data, 'washing_volume'), '')::numeric, 0) > 0 THEN NULLIF(jsonb_extract_path_text(v_submission_data, 'washing_volume'), '')::numeric ELSE washing_volume END,
      barging_volume = CASE WHEN COALESCE(NULLIF(jsonb_extract_path_text(v_submission_data, 'barging_volume'), '')::numeric, 0) > 0 THEN NULLIF(jsonb_extract_path_text(v_submission_data, 'barging_volume'), '')::numeric ELSE barging_volume END,
      stock_ore = CASE WHEN COALESCE(NULLIF(jsonb_extract_path_text(v_submission_data, 'stock_ore'), '')::numeric, 0) > 0 THEN NULLIF(jsonb_extract_path_text(v_submission_data, 'stock_ore'), '')::numeric ELSE stock_ore END,
      weather = CASE WHEN COALESCE(jsonb_extract_path_text(v_submission_data, 'weather'), '') != '' THEN jsonb_extract_path_text(v_submission_data, 'weather') ELSE weather END,
      notes = CASE WHEN COALESCE(jsonb_extract_path_text(v_submission_data, 'notes'), '') != '' THEN COALESCE(notes || E'\n', '') || jsonb_extract_path_text(v_submission_data, 'notes') ELSE notes END,
      pit_location = CASE WHEN COALESCE(jsonb_extract_path_text(v_submission_data, 'pit_location'), '') != '' THEN jsonb_extract_path_text(v_submission_data, 'pit_location') ELSE pit_location END,
      fuel_stock_start = CASE WHEN COALESCE(NULLIF(jsonb_extract_path_text(v_submission_data, 'fuel_stock_start'), '')::numeric, 0) > 0 THEN NULLIF(jsonb_extract_path_text(v_submission_data, 'fuel_stock_start'), '')::numeric ELSE fuel_stock_start END,
      fuel_stock_end = CASE WHEN COALESCE(NULLIF(jsonb_extract_path_text(v_submission_data, 'fuel_stock_end'), '')::numeric, 0) > 0 THEN NULLIF(jsonb_extract_path_text(v_submission_data, 'fuel_stock_end'), '')::numeric ELSE fuel_stock_end END,
      fuel_added = CASE WHEN COALESCE(NULLIF(jsonb_extract_path_text(v_submission_data, 'fuel_added'), '')::numeric, 0) > 0 THEN NULLIF(jsonb_extract_path_text(v_submission_data, 'fuel_added'), '')::numeric ELSE fuel_added END,
      -- Issue 4: Pit breakdown support
      mining_pit_breakdown = CASE WHEN v_submission_data ? 'mining_pit_breakdown' AND jsonb_typeof(v_submission_data->'mining_pit_breakdown') = 'array' THEN v_submission_data->'mining_pit_breakdown' ELSE mining_pit_breakdown END,
      washing_pit_breakdown = CASE WHEN v_submission_data ? 'washing_pit_breakdown' AND jsonb_typeof(v_submission_data->'washing_pit_breakdown') = 'array' THEN v_submission_data->'washing_pit_breakdown' ELSE washing_pit_breakdown END,
      barging_pit_breakdown = CASE WHEN v_submission_data ? 'barging_pit_breakdown' AND jsonb_typeof(v_submission_data->'barging_pit_breakdown') = 'array' THEN v_submission_data->'barging_pit_breakdown' ELSE barging_pit_breakdown END,
      auto_notes = v_existing_auto_notes,
      updated_at = now()
    WHERE id = v_op_log_id;
  ELSE
    INSERT INTO operation_logs (
      date, shift, created_by,
      mining_volume, washing_volume, barging_volume, stock_ore,
      weather, notes, pit_location,
      fuel_stock_start, fuel_stock_end, fuel_added,
      mining_pit_breakdown, washing_pit_breakdown, barging_pit_breakdown,
      auto_notes, visibility
    ) VALUES (
      NEW.date, NEW.shift, v_link.created_by,
      COALESCE(NULLIF(jsonb_extract_path_text(v_submission_data, 'mining_volume'), '')::numeric, 0),
      COALESCE(NULLIF(jsonb_extract_path_text(v_submission_data, 'washing_volume'), '')::numeric, 0),
      COALESCE(NULLIF(jsonb_extract_path_text(v_submission_data, 'barging_volume'), '')::numeric, 0),
      COALESCE(NULLIF(jsonb_extract_path_text(v_submission_data, 'stock_ore'), '')::numeric, 0),
      jsonb_extract_path_text(v_submission_data, 'weather'),
      jsonb_extract_path_text(v_submission_data, 'notes'),
      jsonb_extract_path_text(v_submission_data, 'pit_location'),
      COALESCE(NULLIF(jsonb_extract_path_text(v_submission_data, 'fuel_stock_start'), '')::numeric, 0),
      COALESCE(NULLIF(jsonb_extract_path_text(v_submission_data, 'fuel_stock_end'), '')::numeric, 0),
      COALESCE(NULLIF(jsonb_extract_path_text(v_submission_data, 'fuel_added'), '')::numeric, 0),
      -- Issue 4: Pit breakdown
      CASE WHEN v_submission_data ? 'mining_pit_breakdown' THEN v_submission_data->'mining_pit_breakdown' ELSE NULL END,
      CASE WHEN v_submission_data ? 'washing_pit_breakdown' THEN v_submission_data->'washing_pit_breakdown' ELSE NULL END,
      CASE WHEN v_submission_data ? 'barging_pit_breakdown' THEN v_submission_data->'barging_pit_breakdown' ELSE NULL END,
      -- Issue 5: No submitter name in auto_notes
      '[Auto-approved ' || v_shift_label || ' @ ' || to_char(now(), 'DD/MM HH24:MI') || ']',
      'team'
    ) RETURNING id INTO v_op_log_id;
  END IF;

  NEW.status := 'approved';
  NEW.reviewed_at := now();
  NEW.reviewed_by := v_link.created_by;

  PERFORM set_config('app.skip_template_update', 'true', true);

  IF jsonb_array_length(v_equipment_data) > 0 THEN
    FOR v_eq IN SELECT value FROM jsonb_array_elements(v_equipment_data) AS t(value)
    LOOP
      IF jsonb_typeof(v_eq) IS DISTINCT FROM 'object' THEN
        CONTINUE;
      END IF;

      v_eq_name := COALESCE(TRIM(jsonb_extract_path_text(v_eq, 'equipment_name')), '');
      v_eq_code := NULLIF(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'equipment_code'), '')), '');
      v_operator := TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'operator_name'), ''));
      v_status := LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'status'), '')));

      -- Skip entries without equipment_name
      IF v_eq_name = '' THEN CONTINUE; END IF;

      v_hm_start := COALESCE(NULLIF(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'hm_start'), '')), '')::numeric, 0);
      v_hm_end := COALESCE(NULLIF(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'hm_end'), '')), '')::numeric, 0);
      v_km_start := COALESCE(NULLIF(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'km_start'), '')), '')::numeric, 0);
      v_km_end := COALESCE(NULLIF(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'km_end'), '')), '')::numeric, 0);
      v_fuel := COALESCE(NULLIF(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'fuel_used'), '')), '')::numeric, 0);

      v_hm_pending := LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'hm_pending'), 'false'))) IN ('true', 't', '1', 'yes', 'y');
      v_km_pending := LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'km_pending'), 'false'))) IN ('true', 't', '1', 'yes', 'y');
      v_fuel_pending := LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'fuel_pending'), 'false'))) IN ('true', 't', '1', 'yes', 'y');

      v_has_data := (
        (v_operator != '' AND v_operator != '-') OR
        v_hm_start > 0 OR v_hm_end > 0 OR
        v_km_start > 0 OR v_km_end > 0 OR
        v_fuel > 0 OR
        v_hm_pending OR v_km_pending OR v_fuel_pending
      );

      -- Issue 3: Find existing equipment log
      v_existing_eq_id := NULL;
      IF v_eq_code IS NOT NULL THEN
        SELECT id INTO v_existing_eq_id FROM equipment_logs
        WHERE operation_log_id = v_op_log_id AND equipment_code = v_eq_code LIMIT 1;
      ELSE
        SELECT id INTO v_existing_eq_id FROM equipment_logs
        WHERE operation_log_id = v_op_log_id
          AND equipment_name = v_eq_name
          AND (equipment_code IS NULL OR equipment_code = '') LIMIT 1;
      END IF;

      IF v_existing_eq_id IS NOT NULL THEN
        -- Update existing: only overwrite fields that have data
        IF v_has_data THEN
          UPDATE equipment_logs SET
            operator_name = CASE WHEN v_operator != '' AND v_operator != '-' THEN v_operator ELSE operator_name END,
            hm_start = CASE WHEN v_hm_start > 0 THEN v_hm_start ELSE hm_start END,
            hm_end = CASE WHEN v_hm_end > 0 THEN v_hm_end ELSE hm_end END,
            km_start = CASE WHEN v_km_start > 0 THEN v_km_start ELSE km_start END,
            km_end = CASE WHEN v_km_end > 0 THEN v_km_end ELSE km_end END,
            fuel_filled = CASE WHEN v_fuel > 0 THEN v_fuel ELSE fuel_filled END,
            status = CASE WHEN v_status != '' AND v_status != 'standby' THEN v_status ELSE status END,
            hm_pending = CASE WHEN v_hm_pending THEN true ELSE hm_pending END,
            km_pending = CASE WHEN v_km_pending THEN true ELSE km_pending END,
            fuel_pending = CASE WHEN v_fuel_pending THEN true ELSE fuel_pending END
          WHERE id = v_existing_eq_id;
        END IF;
      ELSE
        -- Issue 3: Insert ALL equipment (even without data) - use standby as default if no data
        INSERT INTO equipment_logs (
          operation_log_id, equipment_name, equipment_code,
          operator_name, hm_start, hm_end, km_start, km_end,
          fuel_filled, status, uses_hm, uses_km, uses_fuel,
          hm_pending, km_pending, fuel_pending, vendor, is_production
        ) VALUES (
          v_op_log_id, v_eq_name, v_eq_code,
          CASE WHEN v_operator != '' AND v_operator != '-' THEN v_operator ELSE NULL END,
          v_hm_start, v_hm_end, v_km_start, v_km_end, v_fuel,
          COALESCE(NULLIF(v_status, ''), CASE WHEN v_has_data THEN 'operasi' ELSE 'standby' END),
          COALESCE(LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'uses_hm'), 'true'))) IN ('true', 't', '1', 'yes', 'y'), true),
          COALESCE(LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'uses_km'), 'false'))) IN ('true', 't', '1', 'yes', 'y'), false),
          COALESCE(LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'uses_fuel'), 'true'))) IN ('true', 't', '1', 'yes', 'y'), true),
          v_hm_pending,
          v_km_pending,
          v_fuel_pending,
          jsonb_extract_path_text(v_eq, 'vendor'),
          COALESCE(LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'is_production'), 'true'))) IN ('true', 't', '1', 'yes', 'y'), true)
        );
      END IF;
    END LOOP;
  END IF;

  PERFORM set_config('app.skip_template_update', 'false', true);

  RETURN NEW;
EXCEPTION
  WHEN others THEN
    NEW.status := 'pending';
    NEW.rejection_reason := 'Auto-approve error [' || SQLSTATE || ']: ' || SQLERRM;
    NEW.reviewed_at := NULL;
    NEW.reviewed_by := NULL;
    PERFORM set_config('app.skip_template_update', 'false', true);
    RETURN NEW;
END;
$function$;
