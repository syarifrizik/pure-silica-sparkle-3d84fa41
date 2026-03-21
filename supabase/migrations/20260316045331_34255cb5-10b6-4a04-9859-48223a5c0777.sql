CREATE OR REPLACE FUNCTION public.recalculate_malam_stock_ore()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_date date;
  v_malam_id uuid;
  v_prev_stock_ore numeric;
  v_washing_pagi numeric;
  v_washing_malam numeric;
  v_barging_malam numeric;
  v_stock_ore_added numeric;
  v_new_stock_ore numeric;
BEGIN
  v_date := NEW.date;
  
  -- For INSERT of a malam row, we can't find it via SELECT yet (BEFORE INSERT)
  -- So handle it directly
  IF TG_OP = 'INSERT' AND NEW.shift = 'malam' THEN
    -- Get previous day's malam stock_ore
    SELECT COALESCE(stock_ore, 0) INTO v_prev_stock_ore
    FROM operation_logs
    WHERE date = (v_date - INTERVAL '1 day')::date AND shift = 'malam' AND deleted_at IS NULL
    ORDER BY created_at DESC LIMIT 1;
    
    IF v_prev_stock_ore IS NULL THEN v_prev_stock_ore := 0; END IF;
    
    -- Get today's pagi washing
    SELECT COALESCE(washing_volume, 0) INTO v_washing_pagi
    FROM operation_logs
    WHERE date = v_date AND shift = 'pagi' AND deleted_at IS NULL
    ORDER BY created_at DESC LIMIT 1;
    
    IF v_washing_pagi IS NULL THEN v_washing_pagi := 0; END IF;
    
    v_washing_malam := COALESCE(NEW.washing_volume, 0);
    v_barging_malam := COALESCE(NEW.barging_volume, 0);
    v_stock_ore_added := COALESCE(NEW.stock_ore_added, 0);
    
    v_new_stock_ore := v_prev_stock_ore + v_washing_pagi + v_washing_malam - v_barging_malam + v_stock_ore_added;
    
    -- Only override if we have meaningful source data (prev stock or washing)
    IF v_prev_stock_ore > 0 OR v_washing_pagi > 0 OR v_washing_malam > 0 THEN
      NEW.stock_ore := v_new_stock_ore;
    END IF;
    
    RETURN NEW;
  END IF;
  
  -- Original logic for UPDATE (and INSERT of pagi rows)
  -- Find the malam log for this date
  SELECT id, COALESCE(washing_volume, 0), COALESCE(barging_volume, 0), COALESCE(stock_ore_added, 0)
  INTO v_malam_id, v_washing_malam, v_barging_malam, v_stock_ore_added
  FROM operation_logs
  WHERE date = v_date AND shift = 'malam' AND deleted_at IS NULL
  ORDER BY created_at DESC LIMIT 1;
  
  IF v_malam_id IS NULL THEN RETURN NEW; END IF;
  
  -- Get previous day's malam stock_ore
  SELECT COALESCE(stock_ore, 0) INTO v_prev_stock_ore
  FROM operation_logs
  WHERE date = (v_date - INTERVAL '1 day')::date AND shift = 'malam' AND deleted_at IS NULL
  ORDER BY created_at DESC LIMIT 1;
  
  IF v_prev_stock_ore IS NULL THEN v_prev_stock_ore := 0; END IF;
  
  -- Get today's pagi washing
  SELECT COALESCE(washing_volume, 0) INTO v_washing_pagi
  FROM operation_logs
  WHERE date = v_date AND shift = 'pagi' AND deleted_at IS NULL AND id != v_malam_id
  ORDER BY created_at DESC LIMIT 1;
  
  IF v_washing_pagi IS NULL THEN v_washing_pagi := 0; END IF;
  
  -- If the current row IS the malam log, use NEW values
  IF v_malam_id = NEW.id THEN
    v_washing_malam := COALESCE(NEW.washing_volume, 0);
    v_barging_malam := COALESCE(NEW.barging_volume, 0);
    v_stock_ore_added := COALESCE(NEW.stock_ore_added, 0);
  END IF;
  
  -- If the current row IS a pagi log, use NEW washing value
  IF NEW.shift = 'pagi' AND NEW.id != v_malam_id THEN
    v_washing_pagi := COALESCE(NEW.washing_volume, 0);
  END IF;
  
  -- Calculate new stock_ore
  v_new_stock_ore := v_prev_stock_ore + v_washing_pagi + v_washing_malam - v_barging_malam + v_stock_ore_added;
  
  -- Update malam's stock_ore
  IF v_malam_id = NEW.id THEN
    NEW.stock_ore := v_new_stock_ore;
  ELSE
    UPDATE operation_logs SET stock_ore = v_new_stock_ore 
    WHERE id = v_malam_id AND stock_ore IS DISTINCT FROM v_new_stock_ore;
  END IF;
  
  RETURN NEW;
END;
$function$;