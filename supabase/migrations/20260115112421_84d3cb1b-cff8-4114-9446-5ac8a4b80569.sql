-- Add new production category columns to operation_logs
ALTER TABLE public.operation_logs
ADD COLUMN IF NOT EXISTS mining_volume numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS washing_volume numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS barging_volume numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS stock_ore numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS stock_ore_added numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS fuel_stock_start numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS fuel_stock_end numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS fuel_added numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS auto_notes text DEFAULT NULL;

-- Create equipment_templates table
CREATE TABLE IF NOT EXISTS public.equipment_templates (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  equipment_name varchar NOT NULL,
  equipment_code varchar,
  last_hm numeric DEFAULT 0,
  default_operator varchar,
  is_active boolean DEFAULT true,
  created_by uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

-- Enable RLS on equipment_templates
ALTER TABLE public.equipment_templates ENABLE ROW LEVEL SECURITY;

-- RLS policies for equipment_templates
CREATE POLICY "All authenticated users can view equipment templates"
ON public.equipment_templates
FOR SELECT
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Users can create equipment templates"
ON public.equipment_templates
FOR INSERT
WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Users can update their templates or admin can update all"
ON public.equipment_templates
FOR UPDATE
USING ((auth.uid() = created_by) OR has_role(auth.uid(), 'admin'::user_role));

CREATE POLICY "Users can delete their templates or admin can delete all"
ON public.equipment_templates
FOR DELETE
USING ((auth.uid() = created_by) OR has_role(auth.uid(), 'admin'::user_role));

-- Create trigger for updated_at on equipment_templates
CREATE TRIGGER update_equipment_templates_updated_at
BEFORE UPDATE ON public.equipment_templates
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create function to update equipment template last_hm from equipment_logs
CREATE OR REPLACE FUNCTION public.update_equipment_template_hm()
RETURNS TRIGGER AS $$
BEGIN
  -- Update the equipment template's last_hm with the new hm_end value
  UPDATE public.equipment_templates
  SET last_hm = NEW.hm_end,
      updated_at = now()
  WHERE equipment_name = NEW.equipment_name
    AND (equipment_code = NEW.equipment_code OR (equipment_code IS NULL AND NEW.equipment_code IS NULL));
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create trigger to auto-update equipment template HM
CREATE TRIGGER update_equipment_hm_on_log
AFTER INSERT OR UPDATE ON public.equipment_logs
FOR EACH ROW
EXECUTE FUNCTION public.update_equipment_template_hm();