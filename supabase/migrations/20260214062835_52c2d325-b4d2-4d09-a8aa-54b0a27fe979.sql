CREATE POLICY "Anyone can view category settings"
  ON equipment_category_settings FOR SELECT
  USING (true);