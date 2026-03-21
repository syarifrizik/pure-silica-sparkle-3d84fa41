
-- Step 1: Drop and recreate trigger with mining_volume included
DROP TRIGGER IF EXISTS trg_recalculate_stock_ore ON public.operation_logs;

CREATE TRIGGER trg_recalculate_stock_ore
BEFORE INSERT OR UPDATE OF washing_volume, barging_volume, stock_ore_added, mining_volume
ON public.operation_logs
FOR EACH ROW
EXECUTE FUNCTION public.recalculate_malam_stock_ore();

-- Step 2: One-time batch recalculation of ALL malam stock_ore values
DO $$
DECLARE
  v_rec RECORD;
  v_prev_stock_ore numeric := 0;
  v_washing_pagi numeric;
  v_new_stock_ore numeric;
BEGIN
  -- Loop through all dates with malam shifts, ordered chronologically
  FOR v_rec IN
    SELECT id, date, 
           COALESCE(washing_volume, 0) as washing_malam,
           COALESCE(barging_volume, 0) as barging_malam,
           COALESCE(stock_ore_added, 0) as stock_ore_added
    FROM operation_logs
    WHERE shift = 'malam' AND deleted_at IS NULL
    ORDER BY date ASC, created_at ASC
  LOOP
    -- Get today's pagi washing
    SELECT COALESCE(washing_volume, 0) INTO v_washing_pagi
    FROM operation_logs
    WHERE date = v_rec.date AND shift = 'pagi' AND deleted_at IS NULL
    ORDER BY created_at DESC LIMIT 1;
    
    IF v_washing_pagi IS NULL THEN v_washing_pagi := 0; END IF;
    
    -- Calculate stock_ore
    v_new_stock_ore := v_prev_stock_ore + v_washing_pagi + v_rec.washing_malam - v_rec.barging_malam + v_rec.stock_ore_added;
    
    -- Update this malam row directly (bypass trigger since we're recalculating everything)
    UPDATE operation_logs SET stock_ore = v_new_stock_ore WHERE id = v_rec.id;
    
    -- This becomes the previous stock_ore for the next day
    v_prev_stock_ore := v_new_stock_ore;
  END LOOP;
END $$;
