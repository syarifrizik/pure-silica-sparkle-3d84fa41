
-- Add unique constraint on operation_log_targets for upsert to work
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'operation_log_targets_op_target_unique'
  ) THEN
    ALTER TABLE operation_log_targets 
    ADD CONSTRAINT operation_log_targets_op_target_unique 
    UNIQUE (operation_log_id, production_target_id);
  END IF;
END $$;

-- Update auto_approve_submission to handle production_target and auto-allocate to operation_log_targets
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
  v_eq_name text;
  v_existing_eq_id uuid;
  v_link_type text;
  v_type_already_filled boolean := false;
  v_shift_label text;
  v_has_data boolean;
  v_has_hm_km_operator boolean;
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
  v_is_revision boolean;
  v_is_production boolean;
  v_clear_fields jsonb;
  v_eq_clear_fields jsonb;
  v_new_mining numeric;
  v_new_washing numeric;
  v_new_barging numeric;
  v_prev_stock_ore numeric;
  v_prev_washing_pagi numeric;
  v_production_target numeric;
  v_target_record RECORD;
BEGIN
  IF NEW.status != 'pending' THEN RETURN NEW; END IF;

  SELECT * INTO v_link FROM shareable_links WHERE id = NEW.link_id;
  IF NOT FOUND OR v_link.auto_approve IS NOT TRUE THEN RETURN NEW; END IF;

  v_today := CURRENT_DATE;
  v_submission_date := NEW.date;
  v_days_back := v_link.auto_approve_days_back;
  v_days_forward := v_link.auto_approve_days_forward;

  IF (v_days_back IS NULL OR v_days_forward IS NULL) AND v_link.category_id IS NOT NULL THEN
    SELECT 
      COALESCE(v_days_back, auto_approve_days_back),
      COALESCE(v_days_forward, auto_approve_days_forward)
    INTO v_days_back, v_days_forward
    FROM link_categories WHERE id = v_link.category_id;
  END IF;

  IF v_days_back IS NOT NULL AND v_submission_date < (v_today - v_days_back * INTERVAL '1 day')::date THEN
    RETURN NEW;
  END IF;
  IF v_days_forward IS NOT NULL AND v_submission_date > (v_today + v_days_forward * INTERVAL '1 day')::date THEN
    RETURN NEW;
  END IF;

  v_submission_data := CASE
    WHEN jsonb_typeof(COALESCE(NEW.data, '{}'::jsonb)) = 'object' THEN COALESCE(NEW.data, '{}'::jsonb)
    ELSE '{}'::jsonb
  END;

  v_equipment_data := CASE
    WHEN jsonb_typeof(COALESCE(NEW.equipment_data, '[]'::jsonb)) = 'array' THEN COALESCE(NEW.equipment_data, '[]'::jsonb)
    ELSE '[]'::jsonb
  END;

  v_shift_label := CASE WHEN NEW.shift = 'pagi' THEN 'Pagi' ELSE 'Malam' END;

  v_is_revision := COALESCE(
    LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_submission_data, 'is_revision'), 'false'))) IN ('true', 't', '1', 'yes', 'y'),
    false
  );

  v_clear_fields := v_submission_data->'__clear_fields';

  v_production_target := CASE 
    WHEN v_submission_data ? 'production_target' AND COALESCE(jsonb_extract_path_text(v_submission_data, 'production_target'), '') != '' 
    THEN safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'production_target'))
    ELSE 0 
  END;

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
  ORDER BY created_at DESC LIMIT 1;

  IF FOUND THEN
    v_op_log_id := v_existing_log.id;

    IF NEW.is_edit_request IS NOT TRUE THEN
      IF NOT v_is_revision THEN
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
          v_type_already_filled := false;
        END IF;

        IF v_type_already_filled THEN RETURN NEW; END IF;
      END IF;
    END IF;

    UPDATE operation_logs SET
      mining_volume = CASE 
        WHEN v_clear_fields IS NOT NULL AND v_clear_fields ? 'mining_volume' THEN 0
        WHEN v_submission_data ? 'mining_volume' AND COALESCE(jsonb_extract_path_text(v_submission_data, 'mining_volume'), '') != '' AND safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'mining_volume')) > 0 THEN safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'mining_volume'))
        ELSE mining_volume 
      END,
      washing_volume = CASE 
        WHEN v_clear_fields IS NOT NULL AND v_clear_fields ? 'washing_volume' THEN 0
        WHEN v_submission_data ? 'washing_volume' AND COALESCE(jsonb_extract_path_text(v_submission_data, 'washing_volume'), '') != '' AND safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'washing_volume')) > 0 THEN safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'washing_volume'))
        ELSE washing_volume 
      END,
      barging_volume = CASE 
        WHEN v_clear_fields IS NOT NULL AND v_clear_fields ? 'barging_volume' THEN 0
        WHEN v_submission_data ? 'barging_volume' AND COALESCE(jsonb_extract_path_text(v_submission_data, 'barging_volume'), '') != '' AND safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'barging_volume')) > 0 THEN safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'barging_volume'))
        ELSE barging_volume 
      END,
      production_target = CASE WHEN v_production_target > 0 THEN v_production_target ELSE production_target END,
      production_unit = CASE WHEN v_production_target > 0 THEN 'ton' ELSE production_unit END,
      stock_ore = CASE 
        WHEN v_clear_fields IS NOT NULL AND v_clear_fields ? 'stock_ore' THEN 0
        WHEN v_submission_data ? 'stock_ore' AND COALESCE(jsonb_extract_path_text(v_submission_data, 'stock_ore'), '') != '' THEN safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'stock_ore'))
        ELSE stock_ore 
      END,
      weather = CASE WHEN COALESCE(jsonb_extract_path_text(v_submission_data, 'weather'), '') != '' THEN jsonb_extract_path_text(v_submission_data, 'weather') ELSE weather END,
      notes = CASE 
        WHEN v_clear_fields IS NOT NULL AND v_clear_fields ? 'notes' THEN NULL
        WHEN COALESCE(jsonb_extract_path_text(v_submission_data, 'notes'), '') != '' THEN
          CASE WHEN v_is_revision THEN jsonb_extract_path_text(v_submission_data, 'notes')
          ELSE COALESCE(notes || E'\n', '') || jsonb_extract_path_text(v_submission_data, 'notes') END
        ELSE notes END,
      pit_location = CASE WHEN COALESCE(jsonb_extract_path_text(v_submission_data, 'pit_location'), '') != '' THEN jsonb_extract_path_text(v_submission_data, 'pit_location') ELSE pit_location END,
      fuel_stock_start = CASE 
        WHEN v_clear_fields IS NOT NULL AND v_clear_fields ? 'fuel_stock_start' THEN 0
        WHEN v_submission_data ? 'fuel_stock_start' AND COALESCE(jsonb_extract_path_text(v_submission_data, 'fuel_stock_start'), '') != '' AND safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'fuel_stock_start')) > 0 THEN safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'fuel_stock_start'))
        ELSE fuel_stock_start END,
      fuel_stock_end = CASE 
        WHEN v_clear_fields IS NOT NULL AND v_clear_fields ? 'fuel_stock_end' THEN 0
        WHEN v_submission_data ? 'fuel_stock_end' AND COALESCE(jsonb_extract_path_text(v_submission_data, 'fuel_stock_end'), '') != '' AND safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'fuel_stock_end')) > 0 THEN safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'fuel_stock_end'))
        ELSE fuel_stock_end END,
      fuel_added = CASE 
        WHEN v_clear_fields IS NOT NULL AND v_clear_fields ? 'fuel_added' THEN 0
        WHEN v_submission_data ? 'fuel_added' AND COALESCE(jsonb_extract_path_text(v_submission_data, 'fuel_added'), '') != '' AND safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'fuel_added')) > 0 THEN safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'fuel_added'))
        ELSE fuel_added END,
      mining_pit_breakdown = CASE WHEN v_submission_data ? 'mining_pit_breakdown' AND jsonb_typeof(v_submission_data->'mining_pit_breakdown') = 'array' THEN v_submission_data->'mining_pit_breakdown' ELSE mining_pit_breakdown END,
      washing_pit_breakdown = CASE WHEN v_submission_data ? 'washing_pit_breakdown' AND jsonb_typeof(v_submission_data->'washing_pit_breakdown') = 'array' THEN v_submission_data->'washing_pit_breakdown' ELSE washing_pit_breakdown END,
      barging_pit_breakdown = CASE WHEN v_submission_data ? 'barging_pit_breakdown' AND jsonb_typeof(v_submission_data->'barging_pit_breakdown') = 'array' THEN v_submission_data->'barging_pit_breakdown' ELSE barging_pit_breakdown END,
      updated_at = now()
    WHERE id = v_op_log_id;

    IF NEW.shift = 'malam' THEN
      SELECT mining_volume, washing_volume, barging_volume 
      INTO v_new_mining, v_new_washing, v_new_barging
      FROM operation_logs WHERE id = v_op_log_id;

      SELECT COALESCE(stock_ore, 0) INTO v_prev_stock_ore
      FROM operation_logs WHERE date = (NEW.date - INTERVAL '1 day')::date AND shift = 'malam' AND deleted_at IS NULL
      ORDER BY created_at DESC LIMIT 1;

      SELECT COALESCE(washing_volume, 0) INTO v_prev_washing_pagi
      FROM operation_logs WHERE date = NEW.date AND shift = 'pagi' AND deleted_at IS NULL
      ORDER BY created_at DESC LIMIT 1;

      IF v_prev_stock_ore > 0 OR v_prev_washing_pagi > 0 OR COALESCE(v_new_washing, 0) > 0 OR COALESCE(v_new_barging, 0) > 0 THEN
        UPDATE operation_logs SET
          stock_ore = COALESCE(v_prev_stock_ore, 0) + COALESCE(v_prev_washing_pagi, 0) + COALESCE(v_new_washing, 0) - COALESCE(v_new_barging, 0)
        WHERE id = v_op_log_id
          AND (stock_ore IS NULL OR stock_ore = 0 OR v_submission_data ? 'washing_volume' OR v_submission_data ? 'barging_volume');
      END IF;
    END IF;
  ELSE
    INSERT INTO operation_logs (
      date, shift, created_by,
      mining_volume, washing_volume, barging_volume, stock_ore,
      weather, notes, pit_location,
      fuel_stock_start, fuel_stock_end, fuel_added,
      mining_pit_breakdown, washing_pit_breakdown, barging_pit_breakdown,
      production_target, production_unit, visibility
    ) VALUES (
      NEW.date, NEW.shift, v_link.created_by,
      safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'mining_volume')),
      safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'washing_volume')),
      safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'barging_volume')),
      safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'stock_ore')),
      jsonb_extract_path_text(v_submission_data, 'weather'),
      jsonb_extract_path_text(v_submission_data, 'notes'),
      jsonb_extract_path_text(v_submission_data, 'pit_location'),
      safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'fuel_stock_start')),
      safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'fuel_stock_end')),
      safe_to_numeric(jsonb_extract_path_text(v_submission_data, 'fuel_added')),
      CASE WHEN v_submission_data ? 'mining_pit_breakdown' THEN v_submission_data->'mining_pit_breakdown' ELSE NULL END,
      CASE WHEN v_submission_data ? 'washing_pit_breakdown' THEN v_submission_data->'washing_pit_breakdown' ELSE NULL END,
      CASE WHEN v_submission_data ? 'barging_pit_breakdown' THEN v_submission_data->'barging_pit_breakdown' ELSE NULL END,
      CASE WHEN v_production_target > 0 THEN v_production_target ELSE 0 END,
      'ton', 'team'
    ) RETURNING id INTO v_op_log_id;
  END IF;

  -- Auto-allocate to operation_log_targets
  IF v_op_log_id IS NOT NULL THEN
    SELECT mining_volume, washing_volume, barging_volume
    INTO v_new_mining, v_new_washing, v_new_barging
    FROM operation_logs WHERE id = v_op_log_id;

    FOR v_target_record IN
      SELECT id FROM production_targets
      WHERE is_active = true AND start_date <= NEW.date AND (end_date IS NULL OR end_date >= NEW.date)
    LOOP
      INSERT INTO operation_log_targets (operation_log_id, production_target_id, mining_contribution, washing_contribution, barging_contribution)
      VALUES (v_op_log_id, v_target_record.id, COALESCE(v_new_mining, 0), COALESCE(v_new_washing, 0), COALESCE(v_new_barging, 0))
      ON CONFLICT (operation_log_id, production_target_id) DO UPDATE SET
        mining_contribution = COALESCE(v_new_mining, 0),
        washing_contribution = COALESCE(v_new_washing, 0),
        barging_contribution = COALESCE(v_new_barging, 0);
    END LOOP;
  END IF;

  NEW.status := 'approved';
  NEW.reviewed_at := now();
  NEW.reviewed_by := v_link.created_by;

  PERFORM set_config('app.skip_template_update', 'true', true);

  IF jsonb_array_length(v_equipment_data) > 0 THEN
    FOR v_eq IN SELECT value FROM jsonb_array_elements(v_equipment_data) AS t(value)
    LOOP
      IF jsonb_typeof(v_eq) IS DISTINCT FROM 'object' THEN CONTINUE; END IF;

      v_eq_name := COALESCE(TRIM(jsonb_extract_path_text(v_eq, 'equipment_name')), '');
      v_eq_code := NULLIF(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'equipment_code'), '')), '');
      v_operator := TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'operator_name'), ''));
      v_status := LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'status'), '')));

      IF v_eq_name = '' THEN CONTINUE; END IF;

      v_hm_start := CASE WHEN v_eq ? 'hm_start' THEN safe_to_numeric(jsonb_extract_path_text(v_eq, 'hm_start')) ELSE -1 END;
      v_hm_end := CASE WHEN v_eq ? 'hm_end' THEN safe_to_numeric(jsonb_extract_path_text(v_eq, 'hm_end')) ELSE -1 END;
      v_km_start := CASE WHEN v_eq ? 'km_start' THEN safe_to_numeric(jsonb_extract_path_text(v_eq, 'km_start')) ELSE -1 END;
      v_km_end := CASE WHEN v_eq ? 'km_end' THEN safe_to_numeric(jsonb_extract_path_text(v_eq, 'km_end')) ELSE -1 END;
      v_fuel := CASE WHEN v_eq ? 'fuel_used' THEN safe_to_numeric(jsonb_extract_path_text(v_eq, 'fuel_used')) ELSE -1 END;

      v_hm_pending := LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'hm_pending'), 'false'))) IN ('true', 't', '1', 'yes', 'y');
      v_km_pending := LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'km_pending'), 'false'))) IN ('true', 't', '1', 'yes', 'y');
      v_fuel_pending := LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'fuel_pending'), 'false'))) IN ('true', 't', '1', 'yes', 'y');

      v_eq_clear_fields := v_eq->'__clear_fields';

      v_has_hm_km_operator := (
        (v_operator != '' AND v_operator != '-') OR
        v_hm_start > 0 OR v_hm_end > 0 OR v_km_start > 0 OR v_km_end > 0 OR v_hm_pending OR v_km_pending
      );

      v_has_data := (v_has_hm_km_operator OR v_fuel > 0 OR v_fuel_pending);

      v_is_production := COALESCE(
        LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'is_production'), 'true'))) IN ('true', 't', '1', 'yes', 'y'),
        true
      );

      v_existing_eq_id := NULL;
      IF v_eq_code IS NOT NULL THEN
        SELECT id INTO v_existing_eq_id FROM equipment_logs
        WHERE operation_log_id = v_op_log_id AND equipment_code = v_eq_code LIMIT 1;
      ELSE
        SELECT id INTO v_existing_eq_id FROM equipment_logs
        WHERE operation_log_id = v_op_log_id AND equipment_name = v_eq_name
          AND (equipment_code IS NULL OR equipment_code = '') LIMIT 1;
      END IF;

      IF v_existing_eq_id IS NOT NULL THEN
        UPDATE equipment_logs SET
          operator_name = CASE 
            WHEN v_eq_clear_fields IS NOT NULL AND v_eq_clear_fields ? 'operator_name' THEN NULL
            WHEN v_operator != '' AND v_operator != '-' THEN v_operator ELSE operator_name END,
          hm_start = CASE WHEN v_eq_clear_fields IS NOT NULL AND v_eq_clear_fields ? 'hm_start' THEN NULL
            WHEN v_hm_start > 0 THEN v_hm_start ELSE hm_start END,
          hm_end = CASE WHEN v_eq_clear_fields IS NOT NULL AND v_eq_clear_fields ? 'hm_end' THEN NULL
            WHEN v_hm_end > 0 THEN v_hm_end ELSE hm_end END,
          km_start = CASE WHEN v_eq_clear_fields IS NOT NULL AND v_eq_clear_fields ? 'km_start' THEN NULL
            WHEN v_km_start > 0 THEN v_km_start ELSE km_start END,
          km_end = CASE WHEN v_eq_clear_fields IS NOT NULL AND v_eq_clear_fields ? 'km_end' THEN NULL
            WHEN v_km_end > 0 THEN v_km_end ELSE km_end END,
          fuel_filled = CASE WHEN v_eq_clear_fields IS NOT NULL AND v_eq_clear_fields ? 'fuel_filled' THEN NULL
            WHEN v_fuel > 0 THEN v_fuel ELSE fuel_filled END,
          status = CASE 
            WHEN v_eq_clear_fields IS NOT NULL AND v_eq_clear_fields ? 'status' THEN COALESCE(NULLIF(v_status, ''), 'standby')
            WHEN v_status != '' AND v_status != 'standby' THEN v_status 
            WHEN v_has_hm_km_operator AND (status IS NULL OR status = '' OR status = 'standby') THEN 'operasi'
            ELSE status END,
          hm_pending = CASE WHEN v_eq_clear_fields IS NOT NULL AND v_eq_clear_fields ? 'hm_pending' THEN false
            WHEN v_eq ? 'hm_pending' THEN v_hm_pending ELSE hm_pending END,
          km_pending = CASE WHEN v_eq_clear_fields IS NOT NULL AND v_eq_clear_fields ? 'km_pending' THEN false
            WHEN v_eq ? 'km_pending' THEN v_km_pending ELSE km_pending END,
          fuel_pending = CASE WHEN v_eq_clear_fields IS NOT NULL AND v_eq_clear_fields ? 'fuel_pending' THEN false
            WHEN v_eq ? 'fuel_pending' THEN v_fuel_pending ELSE fuel_pending END
        WHERE id = v_existing_eq_id;
      ELSE
        IF NOT v_is_production AND NOT v_has_data THEN CONTINUE; END IF;

        INSERT INTO equipment_logs (
          operation_log_id, equipment_name, equipment_code,
          operator_name, hm_start, hm_end, km_start, km_end,
          fuel_filled, status, uses_hm, uses_km, uses_fuel,
          hm_pending, km_pending, fuel_pending, vendor, is_production
        ) VALUES (
          v_op_log_id, v_eq_name, v_eq_code,
          CASE WHEN v_operator != '' AND v_operator != '-' THEN v_operator ELSE NULL END,
          CASE WHEN v_hm_start > 0 THEN v_hm_start ELSE 0 END,
          CASE WHEN v_hm_end > 0 THEN v_hm_end ELSE 0 END,
          CASE WHEN v_km_start > 0 THEN v_km_start ELSE NULL END,
          CASE WHEN v_km_end > 0 THEN v_km_end ELSE NULL END,
          CASE WHEN v_fuel > 0 THEN v_fuel ELSE NULL END,
          COALESCE(NULLIF(v_status, ''), CASE WHEN v_has_hm_km_operator THEN 'operasi' ELSE 'standby' END),
          COALESCE(LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'uses_hm'), 'true'))) IN ('true', 't', '1', 'yes', 'y'), true),
          COALESCE(LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'uses_km'), 'false'))) IN ('true', 't', '1', 'yes', 'y'), false),
          COALESCE(LOWER(TRIM(COALESCE(jsonb_extract_path_text(v_eq, 'uses_fuel'), 'true'))) IN ('true', 't', '1', 'yes', 'y'), true),
          v_hm_pending, v_km_pending, v_fuel_pending,
          jsonb_extract_path_text(v_eq, 'vendor'),
          v_is_production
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
