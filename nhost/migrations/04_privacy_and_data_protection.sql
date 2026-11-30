-- ==============================================================================
-- PRINROX PRIVACY, CONSENT & DATA PROTECTION MIGRATION
-- Migration: 04_privacy_and_data_protection.sql
-- Implements consent logs, data subject requests (export/deletion), and configurable data retention
-- In compliance with India Digital Personal Data Protection (DPDP) Act 2023 principles
-- ==============================================================================

-- 1. PRIVACY_CONSENTS TABLE
-- Records user cookie and data processing consent with timestamp and policy version
CREATE TABLE IF NOT EXISTS public.privacy_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  anonymous_id VARCHAR(100),
  consent_status VARCHAR(50) NOT NULL DEFAULT 'essential', -- 'all', 'essential', 'custom', 'withdrawn'
  essential BOOLEAN DEFAULT true NOT NULL,
  functional BOOLEAN DEFAULT false NOT NULL,
  analytics BOOLEAN DEFAULT false NOT NULL,
  marketing BOOLEAN DEFAULT false NOT NULL,
  policy_version VARCHAR(20) DEFAULT '1.0' NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_privacy_consents_user_id ON public.privacy_consents(user_id);
CREATE INDEX IF NOT EXISTS idx_privacy_consents_anon_id ON public.privacy_consents(anonymous_id);

-- 2. DATA_SUBJECT_REQUESTS TABLE
-- Tracks user data export, deletion, and correction requests with audit timestamps
CREATE TABLE IF NOT EXISTS public.data_subject_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  request_type VARCHAR(50) NOT NULL, -- 'export', 'deletion', 'correction'
  status VARCHAR(50) DEFAULT 'pending' NOT NULL, -- 'pending', 'processing', 'completed', 'rejected'
  request_details JSONB DEFAULT '{}'::jsonb NOT NULL,
  resolution_notes TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_data_subject_requests_user_id ON public.data_subject_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_data_subject_requests_status ON public.data_subject_requests(status);

-- 3. DATA_RETENTION_RULES TABLE
-- Configurable retention windows for temporary files, orders, and logs
CREATE TABLE IF NOT EXISTS public.data_retention_rules (
  category VARCHAR(100) PRIMARY KEY,
  description TEXT NOT NULL,
  retention_hours INTEGER NOT NULL,
  action VARCHAR(50) DEFAULT 'delete' NOT NULL, -- 'delete', 'anonymize'
  is_active BOOLEAN DEFAULT true NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Seed default configurable retention rules
INSERT INTO public.data_retention_rules (category, description, retention_hours, action, is_active)
VALUES
  ('ready_pickup_files', 'Uploaded documents and order blobs after marked ready for collection', 8, 'delete', true),
  ('temporary_upload_drafts', 'Uploaded files for abandoned or unsubmitted order drafts', 24, 'delete', true),
  ('cancelled_order_files', 'Uploaded files and attachments for cancelled or rejected print orders', 24, 'delete', true),
  ('completed_order_metadata', 'Completed order line items and financial references for accounting & shop payout verification', 8760, 'anonymize', true), -- 365 days
  ('anonymous_consent_records', 'Anonymous visitor cookie consent preferences', 4320, 'delete', true) -- 180 days
ON CONFLICT (category) DO UPDATE
SET
  description = EXCLUDED.description,
  retention_hours = EXCLUDED.retention_hours,
  updated_at = NOW();

-- 4. CLEANUP AUTOMATION FUNCTION (Automated data retention purge)
CREATE OR REPLACE FUNCTION public.execute_data_retention_cleanup()
RETURNS TABLE (
  purged_category VARCHAR(100),
  affected_records INTEGER
) AS $$
DECLARE
  pickup_hours INT;
  cancelled_hours INT;
  draft_hours INT;
  purged_pickup INT := 0;
  purged_cancelled INT := 0;
BEGIN
  -- Get configured hours or defaults
  SELECT retention_hours INTO pickup_hours FROM public.data_retention_rules WHERE category = 'ready_pickup_files';
  IF pickup_hours IS NULL THEN pickup_hours := 8; END IF;

  SELECT retention_hours INTO cancelled_hours FROM public.data_retention_rules WHERE category = 'cancelled_order_files';
  IF cancelled_hours IS NULL THEN cancelled_hours := 24; END IF;

  -- 1. Purge expired ready_for_collection / completed orders past retention window
  WITH expired_pickup AS (
    DELETE FROM public.orders
    WHERE status IN ('ready_for_collection', 'completed')
      AND (completed_at < (NOW() - (pickup_hours || ' hours')::INTERVAL)
           OR (completed_at IS NULL AND updated_at < (NOW() - (pickup_hours || ' hours')::INTERVAL)))
    RETURNING id
  )
  SELECT COUNT(*)::INTEGER INTO purged_pickup FROM expired_pickup;

  -- 2. Purge cancelled / rejected orders past retention window
  WITH expired_cancelled AS (
    DELETE FROM public.orders
    WHERE status IN ('cancelled', 'rejected')
      AND updated_at < (NOW() - (cancelled_hours || ' hours')::INTERVAL)
    RETURNING id
  )
  SELECT COUNT(*)::INTEGER INTO purged_cancelled FROM expired_cancelled;

  RETURN QUERY
    SELECT 'ready_pickup_files'::VARCHAR(100), purged_pickup
    UNION ALL
    SELECT 'cancelled_order_files'::VARCHAR(100), purged_cancelled;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
