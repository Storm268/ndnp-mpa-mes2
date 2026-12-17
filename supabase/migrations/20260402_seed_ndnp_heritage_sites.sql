-- Migration: Seed Preloaded Nelson's Dockyard National Park (NDNP) Heritage Sites
-- Date: 2026-04-02
-- Description:
--   Idempotently seeds key UNESCO World Heritage sites within NDNP so the
--   Heritage Condition Assessment form (FR-FORM-03) and heritage dashboards
--   always have a complete baseline site catalog.

CREATE UNIQUE INDEX IF NOT EXISTS idx_heritage_sites_site_code
  ON public.heritage_sites (site_code);

INSERT INTO public.heritage_sites (
  id,
  site_code,
  name,
  site_type,
  lat,
  lng,
  is_active
)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'HS-01', 'Nelson''s Dockyard', 'naval_dockyard', 17.0079, -61.7647, true),
  ('10000000-0000-4000-8000-000000000002', 'HS-02', 'Shirley Heights Lookout', 'military_fortification', 17.0014, -61.7519, true),
  ('10000000-0000-4000-8000-000000000003', 'HS-03', 'Fort Berkeley', 'military_fortification', 17.0034, -61.7667, true),
  ('10000000-0000-4000-8000-000000000004', 'HS-04', 'Dow''s Hill Interpretation Centre', 'heritage_centre', 17.0094, -61.7568, true),
  ('10000000-0000-4000-8000-000000000005', 'HS-05', 'Blockhouse Ruins', 'military_ruins', 17.0044, -61.7475, true),
  ('10000000-0000-4000-8000-000000000006', 'HS-06', 'Clarence House', 'historic_residence', 17.0086, -61.7592, true),
  ('10000000-0000-4000-8000-000000000007', 'HS-07', 'Admiral''s House', 'historic_building', 17.0081, -61.7644, true),
  ('10000000-0000-4000-8000-000000000008', 'HS-08', 'Copper and Lumber Store', 'historic_building', 17.0074, -61.7651, true),
  ('10000000-0000-4000-8000-000000000009', 'HS-09', 'Fort Charlotte / Pillars of Hercules', 'coastal_fortification', 17.0005, -61.7591, true),
  ('10000000-0000-4000-8000-000000000010', 'HS-10', 'Galleon Beach Historic Ruins', 'coastal_ruins', 17.0037, -61.7604, true)
ON CONFLICT (site_code) DO NOTHING;
