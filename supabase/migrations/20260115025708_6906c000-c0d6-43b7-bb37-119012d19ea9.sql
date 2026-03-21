-- Create operation_logs table for daily operation reports
CREATE TABLE public.operation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date DATE NOT NULL,
  shift VARCHAR(20) NOT NULL CHECK (shift IN ('pagi', 'malam')),
  
  -- Produksi
  production_volume DECIMAL(12,2) DEFAULT 0,
  production_target DECIMAL(12,2) DEFAULT 0,
  production_unit VARCHAR(20) DEFAULT 'ton',
  pit_location VARCHAR(100),
  
  -- BBM
  fuel_received DECIMAL(10,2) DEFAULT 0,
  fuel_unit VARCHAR(20) DEFAULT 'liter',
  
  -- Cuaca & Catatan
  weather VARCHAR(50) CHECK (weather IN ('cerah', 'mendung', 'hujan', 'hujan_lebat')),
  notes TEXT,
  
  -- Metadata
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Create equipment_logs table for HM and fuel per equipment
CREATE TABLE public.equipment_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_log_id UUID NOT NULL REFERENCES public.operation_logs(id) ON DELETE CASCADE,
  
  equipment_name VARCHAR(100) NOT NULL,
  equipment_code VARCHAR(50),
  
  -- Hour Meter
  hm_start DECIMAL(10,2) DEFAULT 0,
  hm_end DECIMAL(10,2) DEFAULT 0,
  
  -- BBM per alat
  fuel_used DECIMAL(10,2) DEFAULT 0,
  
  -- Status
  status VARCHAR(20) DEFAULT 'operasi' CHECK (status IN ('operasi', 'standby', 'breakdown', 'maintenance')),
  operator_name VARCHAR(100),
  
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.operation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment_logs ENABLE ROW LEVEL SECURITY;

-- Create indexes
CREATE INDEX idx_operation_logs_date ON public.operation_logs(date);
CREATE INDEX idx_operation_logs_created_by ON public.operation_logs(created_by);
CREATE INDEX idx_equipment_logs_operation_log_id ON public.equipment_logs(operation_log_id);

-- RLS Policies for operation_logs
-- All authenticated users can view all operation logs
CREATE POLICY "All authenticated users can view operation logs"
  ON public.operation_logs
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Authenticated users can create operation logs
CREATE POLICY "Authenticated users can create operation logs"
  ON public.operation_logs
  FOR INSERT
  WITH CHECK (auth.uid() = created_by);

-- Users can update their own logs, admins can update all
CREATE POLICY "Users can update own logs or admin can update all"
  ON public.operation_logs
  FOR UPDATE
  USING (
    auth.uid() = created_by OR 
    public.has_role(auth.uid(), 'admin'::public.user_role)
  );

-- Users can delete their own logs, admins can delete all
CREATE POLICY "Users can delete own logs or admin can delete all"
  ON public.operation_logs
  FOR DELETE
  USING (
    auth.uid() = created_by OR 
    public.has_role(auth.uid(), 'admin'::public.user_role)
  );

-- RLS Policies for equipment_logs (follows parent operation_log permissions)
CREATE POLICY "All authenticated users can view equipment logs"
  ON public.equipment_logs
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Users can insert equipment logs for their operation logs"
  ON public.equipment_logs
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.operation_logs 
      WHERE id = operation_log_id AND created_by = auth.uid()
    )
  );

CREATE POLICY "Users can update equipment logs for their operation logs"
  ON public.equipment_logs
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.operation_logs ol
      WHERE ol.id = operation_log_id 
      AND (ol.created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.user_role))
    )
  );

CREATE POLICY "Users can delete equipment logs for their operation logs"
  ON public.equipment_logs
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.operation_logs ol
      WHERE ol.id = operation_log_id 
      AND (ol.created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.user_role))
    )
  );

-- Create trigger for updated_at
CREATE TRIGGER update_operation_logs_updated_at
  BEFORE UPDATE ON public.operation_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();