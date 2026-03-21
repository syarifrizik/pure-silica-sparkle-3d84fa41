
-- Create pit_locations table for autocomplete suggestions
CREATE TABLE public.pit_locations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  category VARCHAR NOT NULL CHECK (category IN ('mining', 'washing', 'barging')),
  created_by UUID NOT NULL,
  usage_count INTEGER NOT NULL DEFAULT 1,
  last_used_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.pit_locations ENABLE ROW LEVEL SECURITY;

-- Users can view their own pit locations
CREATE POLICY "Users can view their own pit locations"
ON public.pit_locations FOR SELECT
USING (auth.uid() = created_by);

-- Users can insert their own pit locations
CREATE POLICY "Users can insert their own pit locations"
ON public.pit_locations FOR INSERT
WITH CHECK (auth.uid() = created_by);

-- Users can update their own pit locations
CREATE POLICY "Users can update their own pit locations"
ON public.pit_locations FOR UPDATE
USING (auth.uid() = created_by);

-- Users can delete their own pit locations
CREATE POLICY "Users can delete their own pit locations"
ON public.pit_locations FOR DELETE
USING (auth.uid() = created_by);

-- Index for fast lookup
CREATE INDEX idx_pit_locations_created_by_category ON public.pit_locations(created_by, category);
CREATE UNIQUE INDEX idx_pit_locations_unique_name ON public.pit_locations(created_by, category, name);
