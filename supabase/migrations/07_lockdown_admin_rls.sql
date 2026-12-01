-- ============================================================
-- SRU Study Hub — Lock Down Admin RLS Policies
-- Run this in Supabase SQL Editor AFTER setting SUPABASE_SERVICE_ROLE_KEY
-- and ADMIN_PASSWORD in your local .env file.
-- ============================================================

-- 1. Remove permissive anon admin policies
DROP POLICY IF EXISTS "Allow delete papers"               ON papers;
DROP POLICY IF EXISTS "Allow delete resources"            ON resources;
DROP POLICY IF EXISTS "Allow update paper report_count"   ON papers;
DROP POLICY IF EXISTS "Allow update resource report_count" ON resources;
DROP POLICY IF EXISTS "Anyone can update settings"        ON site_settings;
DROP POLICY IF EXISTS "Anyone can read reports"           ON reports;
DROP POLICY IF EXISTS "Anyone can update reports"         ON reports;

-- 2. Keep public read on site_settings and public insert on reports
DROP POLICY IF EXISTS "Public read settings" ON site_settings;
CREATE POLICY "Public read settings" ON site_settings
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can report" ON reports;
CREATE POLICY "Anyone can report" ON reports
  FOR INSERT TO anon, authenticated WITH CHECK (true);

-- 3. Safe SECURITY DEFINER RPC so anon users can only increment report_count
CREATE OR REPLACE FUNCTION public.increment_item_reports(p_item_type text, p_item_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_item_type = 'paper' THEN
    UPDATE papers
    SET report_count = COALESCE(report_count, 0) + 1
    WHERE id::text = p_item_id;
  ELSIF p_item_type = 'resource' THEN
    UPDATE resources
    SET report_count = COALESCE(report_count, 0) + 1
    WHERE id::text = p_item_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_item_reports(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_item_reports(text, text) TO anon, authenticated;
