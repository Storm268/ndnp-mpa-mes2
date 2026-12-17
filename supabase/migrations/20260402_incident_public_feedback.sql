-- Migration: Separate Public Resolution Notes from Internal Validator Notes & Support 'responded' Status
-- Date: 2026-04-02
-- Description:
--   1. Adds nullable `public_resolution_note` TEXT column on `public.citizen_science_reports`
--      for sanitized citizen-facing resolution summaries (strictly separate from internal `validator_notes`).
--   2. Updates any CHECK constraint on `validation_status` to allow `pending`, `approved`,
--      `accepted`, `responded`, `resolved`, and `rejected`.

ALTER TABLE public.citizen_science_reports
  ADD COLUMN IF NOT EXISTS public_resolution_note TEXT;

COMMENT ON COLUMN public.citizen_science_reports.validator_notes IS
  'Internal ranger/manager verification and enforcement notes. NEVER exposed to public/citizen endpoints.';

COMMENT ON COLUMN public.citizen_science_reports.public_resolution_note IS
  'Sanitized, citizen-facing resolution summary shown in public status tracking once staff respond or resolve.';

DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  FOR constraint_name IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'citizen_science_reports'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%validation_status%'
  LOOP
    EXECUTE format('ALTER TABLE public.citizen_science_reports DROP CONSTRAINT IF EXISTS %I', constraint_name);
  END LOOP;
END $$;

ALTER TABLE public.citizen_science_reports
  ADD CONSTRAINT citizen_science_reports_validation_status_check
  CHECK (
    validation_status IN (
      'pending',
      'approved',
      'accepted',
      'responded',
      'resolved',
      'rejected'
    )
  );
