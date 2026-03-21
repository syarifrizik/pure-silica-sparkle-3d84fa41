-- Create enum for report status
CREATE TYPE report_status AS ENUM ('draft', 'completed');

-- Create enum for user roles
CREATE TYPE user_role AS ENUM ('admin', 'surveyor');

-- Create user_roles table
CREATE TABLE public.user_roles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role user_role NOT NULL DEFAULT 'surveyor',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);

-- Create draught_survey_reports table
CREATE TABLE public.draught_survey_reports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- File Information
  file_order_no TEXT,
  applicant TEXT DEFAULT 'PT. Silica Jayaraya Mineral',
  consignment TEXT DEFAULT 'Silica Sand',
  
  -- Vessel Information
  vessel_name TEXT NOT NULL,
  voyage TEXT,
  port TEXT,
  nationality_flag TEXT,
  deadweight DECIMAL,
  port_of_registry TEXT,
  light_ship DECIMAL,
  constant DECIMAL,
  
  -- Survey Timing
  initial_date_time TIMESTAMP WITH TIME ZONE,
  final_date_time TIMESTAMP WITH TIME ZONE,
  
  -- Draught Readings (JSONB for flexibility)
  initial_readings JSONB DEFAULT '{}'::jsonb,
  final_readings JSONB DEFAULT '{}'::jsonb,
  
  -- Displacement & Corrections
  displacement_initial DECIMAL,
  displacement_final DECIMAL,
  trim_correction_initial DECIMAL,
  trim_correction_final DECIMAL,
  list_correction_initial DECIMAL,
  list_correction_final DECIMAL,
  density_correction_initial DECIMAL,
  density_correction_final DECIMAL,
  
  -- Deduct Weights (JSONB)
  deduct_weights_initial JSONB DEFAULT '{}'::jsonb,
  deduct_weights_final JSONB DEFAULT '{}'::jsonb,
  
  -- Results
  net_displacement_initial DECIMAL,
  net_displacement_final DECIMAL,
  cargo_loaded_discharged DECIMAL,
  
  -- Additional Info
  remarks TEXT,
  sea_state TEXT,
  master_name TEXT,
  surveyor_name TEXT,
  
  -- Status
  status report_status NOT NULL DEFAULT 'draft'
);

-- Enable Row Level Security
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.draught_survey_reports ENABLE ROW LEVEL SECURITY;

-- RLS Policies for user_roles
CREATE POLICY "Users can view their own role"
ON public.user_roles
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all roles"
ON public.user_roles
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'admin'
  )
);

CREATE POLICY "Admins can insert roles"
ON public.user_roles
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'admin'
  )
);

CREATE POLICY "Admins can update roles"
ON public.user_roles
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'admin'
  )
);

-- RLS Policies for draught_survey_reports
CREATE POLICY "Users can view their own reports"
ON public.draught_survey_reports
FOR SELECT
USING (auth.uid() = created_by);

CREATE POLICY "Admins can view all reports"
ON public.draught_survey_reports
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'admin'
  )
);

CREATE POLICY "Authenticated users can create reports"
ON public.draught_survey_reports
FOR INSERT
WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Users can update their own reports"
ON public.draught_survey_reports
FOR UPDATE
USING (auth.uid() = created_by);

CREATE POLICY "Admins can update all reports"
ON public.draught_survey_reports
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'admin'
  )
);

CREATE POLICY "Users can delete their own reports"
ON public.draught_survey_reports
FOR DELETE
USING (auth.uid() = created_by);

CREATE POLICY "Admins can delete all reports"
ON public.draught_survey_reports
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'admin'
  )
);

-- Create function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create triggers for automatic timestamp updates
CREATE TRIGGER update_user_roles_updated_at
BEFORE UPDATE ON public.user_roles
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_draught_survey_reports_updated_at
BEFORE UPDATE ON public.draught_survey_reports
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create function to handle new user registration (auto-assign surveyor role)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'surveyor');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create trigger on auth.users
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();