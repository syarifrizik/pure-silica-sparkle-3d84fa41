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
  
  -- For INSERT of a malam row, handle directly
  IF TG_OP = 'INSERT' AND NEW.shift = 'malam' THEN
    -- Get latest available stock_ore (not just H-1 malam)
    SELECT COALESCE(stock_ore, 0) INTO v_prev_stock_ore
    FROM operation_logs
    WHERE deleted_at IS NULL
      AND stock_ore IS NOT NULL AND stock_ore > 0
      AND (date < v_date OR (date = v_date AND shift = 'pagi'))
    ORDER BY date DESC, (CASE shift WHEN 'malam' THEN 1 ELSE 0 END) DESC
    LIMIT 1;
    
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
    
    IF v_prev_stock_ore > 0 OR v_washing_pagi > 0 OR v_washing_malam > 0 THEN
      NEW.stock_ore := v_new_stock_ore;
    END IF;
    
    RETURN NEW;
  END IF;
  
  -- Original logic for UPDATE (and INSERT of pagi rows)
  SELECT id, COALESCE(washing_volume, 0), COALESCE(barging_volume, 0), COALESCE(stock_ore_added, 0)
  INTO v_malam_id, v_washing_malam, v_barging_malam, v_stock_ore_added
  FROM operation_logs
  WHERE date = v_date AND shift = 'malam' AND deleted_at IS NULL
  ORDER BY created_at DESC LIMIT 1;
  
  IF v_malam_id IS NULL THEN RETURN NEW; END IF;
  
  -- Get latest available stock_ore before this date (not just H-1 malam)
  SELECT COALESCE(stock_ore, 0) INTO v_prev_stock_ore
  FROM operation_logs
  WHERE deleted_at IS NULL
    AND stock_ore IS NOT NULL AND stock_ore > 0
    AND date < v_date
  ORDER BY date DESC, (CASE shift WHEN 'malam' THEN 1 ELSE 0 END) DESC
  LIMIT 1;
  
  IF v_prev_stock_ore IS NULL THEN v_prev_stock_ore := 0; END IF;
  
  -- Get today's pagi washing
  SELECT COALESCE(washing_volume, 0) INTO v_washing_pagi
  FROM operation_logs
  WHERE date = v_date AND shift = 'pagi' AND deleted_at IS NULL AND id != v_malam_id
  ORDER BY created_at DESC LIMIT 1;
  
  IF v_washing_pagi IS NULL THEN v_washing_pagi := 0; END IF;
  
  IF v_malam_id = NEW.id THEN
    v_washing_malam := COALESCE(NEW.washing_volume, 0);
    v_barging_malam := COALESCE(NEW.barging_volume, 0);
    v_stock_ore_added := COALESCE(NEW.stock_ore_added, 0);
  END IF;
  
  IF NEW.shift = 'pagi' AND NEW.id != v_malam_id THEN
    v_washing_pagi := COALESCE(NEW.washing_volume, 0);
  END IF;
  
  v_new_stock_ore := v_prev_stock_ore + v_washing_pagi + v_washing_malam - v_barging_malam + v_stock_ore_added;
  
  IF v_malam_id = NEW.id THEN
    NEW.stock_ore := v_new_stock_ore;
  ELSE
    UPDATE operation_logs SET stock_ore = v_new_stock_ore 
    WHERE id = v_malam_id AND stock_ore IS DISTINCT FROM v_new_stock_ore;
  END IF;
  
  RETURN NEW;
END;
$function$;