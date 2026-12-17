-- NDNP MSP-MES Migration: Dedicated Seagrass Survey Table (FR-FORM-09)
-- Tracks the 5 required ecological seagrass monitoring indicators:
--   1. Turtle grass (Thalassia testudinum) — % cover
--   2. Manatee grass (Syringodium filiforme) — % cover
--   3. Broadleaf (Halophila spp.) — % cover
--   4. Urchins — organism count per transect
--   5. Halimeda — % cover

CREATE TABLE IF NOT EXISTS public.seagrass_surveys (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  station_id        UUID NOT NULL REFERENCES public.monitoring_stations(id) ON DELETE RESTRICT,
  surveyor_id       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  turtle_grass_pct  NUMERIC(5,1) NOT NULL DEFAULT 0 CHECK (turtle_grass_pct >= 0 AND turtle_grass_pct <= 100),
  manatee_grass_pct NUMERIC(5,1) NOT NULL DEFAULT 0 CHECK (manatee_grass_pct >= 0 AND manatee_grass_pct <= 100),
  broadleaf_pct     NUMERIC(5,1) NOT NULL DEFAULT 0 CHECK (broadleaf_pct >= 0 AND broadleaf_pct <= 100),
  urchins_count     INTEGER NOT NULL DEFAULT 0 CHECK (urchins_count >= 0),
  halimeda_pct      NUMERIC(5,1) NOT NULL DEFAULT 0 CHECK (halimeda_pct >= 0 AND halimeda_pct <= 100),
  depth_m           NUMERIC(5,1) CHECK (depth_m IS NULL OR depth_m >= 0),
  transect_len_m    NUMERIC(6,1) CHECK (transect_len_m IS NULL OR transect_len_m > 0),
  gps_lat           DOUBLE PRECISION,
  gps_lng           DOUBLE PRECISION,
  notes             TEXT,
  is_offline_sync   BOOLEAN NOT NULL DEFAULT FALSE,
  surveyed_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT seagrass_cover_sum_lte_100 CHECK (
    (turtle_grass_pct + manatee_grass_pct + broadleaf_pct + halimeda_pct) <= 100.0
  )
);

CREATE INDEX IF NOT EXISTS idx_seagrass_surveys_station_date
  ON public.seagrass_surveys (station_id, surveyed_at DESC);

CREATE INDEX IF NOT EXISTS idx_seagrass_surveys_surveyed_at
  ON public.seagrass_surveys (surveyed_at DESC);

ALTER TABLE public.seagrass_surveys ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'seagrass_surveys' AND policyname = 'seagrass_surveys_select_authenticated'
  ) THEN
    CREATE POLICY seagrass_surveys_select_authenticated
      ON public.seagrass_surveys
      FOR SELECT
      TO authenticated
      USING (TRUE);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'seagrass_surveys' AND policyname = 'seagrass_surveys_insert_staff'
  ) THEN
    CREATE POLICY seagrass_surveys_insert_staff
      ON public.seagrass_surveys
      FOR INSERT
      TO authenticated
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.role IN ('system_admin', 'park_manager', 'harbour_master', 'scientist', 'ranger')
        )
      );
  END IF;
END
$$;
