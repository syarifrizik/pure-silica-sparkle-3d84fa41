
-- Step 1: Enable Realtime on operation_logs and equipment_logs
ALTER PUBLICATION supabase_realtime ADD TABLE public.operation_logs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.equipment_logs;

-- Step 2: Create trigger function for stock ore auto-recalculation
CREATE OR REPLACE FUNCTION public.recalculate_malam_stock_ore()
RETURNS trigger AS $$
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
    -- We're updating the malam row itself - modify NEW directly
    NEW.stock_ore := v_new_stock_ore;
  ELSE
    -- We're updating pagi - update malam row separately (avoid infinite loop with IS DISTINCT FROM)
    UPDATE operation_logs SET stock_ore = v_new_stock_ore 
    WHERE id = v_malam_id AND stock_ore IS DISTINCT FROM v_new_stock_ore;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public';

-- Create BEFORE trigger (BEFORE so we can modify NEW for same-row updates)
CREATE TRIGGER trg_recalculate_stock_ore
BEFORE INSERT OR UPDATE OF washing_volume, barging_volume, stock_ore_added
ON public.operation_logs
FOR EACH ROW
EXECUTE FUNCTION public.recalculate_malam_stock_ore();
