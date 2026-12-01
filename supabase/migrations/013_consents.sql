-- Samtykker: fortrydelsesret/B2B ved betaling og markedsføringssamtykke (markedsføringsloven §10).
ALTER TABLE health_checks
  ADD COLUMN IF NOT EXISTS consented_marketing_at timestamptz,
  ADD COLUMN IF NOT EXISTS b2b_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS waiver_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS consent_text_version text,
  ADD COLUMN IF NOT EXISTS marketing_consent_text_version text,
  ADD COLUMN IF NOT EXISTS marketing_consent_ip text,
  ADD COLUMN IF NOT EXISTS marketing_consent_user_agent text;

ALTER TABLE lead_magnets
  ADD COLUMN IF NOT EXISTS consented_marketing_at timestamptz,
  ADD COLUMN IF NOT EXISTS marketing_consent_text_version text,
  ADD COLUMN IF NOT EXISTS marketing_consent_ip text,
  ADD COLUMN IF NOT EXISTS marketing_consent_user_agent text;

ALTER TABLE nurture_emails
  ADD COLUMN IF NOT EXISTS consented_marketing_at timestamptz,
  ADD COLUMN IF NOT EXISTS marketing_consent_text_version text,
  ADD COLUMN IF NOT EXISTS marketing_consent_ip text,
  ADD COLUMN IF NOT EXISTS marketing_consent_user_agent text;

-- Atomisk claim af forfaldne nurture-mails.
-- 1) Frigiver rækker, der har hængt i processing i mere end stuck_minutes (eller mangler tidsstempel).
-- 2) Claimer op til batch_size rækker med markedsføringssamtykke
--    (på rækken selv eller på det tilknyttede helbredstjek).
CREATE OR REPLACE FUNCTION claim_nurture_batch(batch_size integer, stuck_minutes integer DEFAULT 15)
RETURNS SETOF nurture_emails
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE nurture_emails
     SET processing = FALSE, processing_started_at = NULL
   WHERE processing = TRUE
     AND (processing_started_at IS NULL
          OR processing_started_at < NOW() - make_interval(mins => stuck_minutes));

  RETURN QUERY
  WITH candidates AS (
    SELECT n.id
      FROM nurture_emails n
      LEFT JOIN health_checks h ON h.id = n.health_check_id
     WHERE n.completed = FALSE
       AND n.unsubscribed = FALSE
       AND n.processing = FALSE
       AND n.next_send_at <= NOW()
       AND (n.consented_marketing_at IS NOT NULL OR h.consented_marketing_at IS NOT NULL)
     ORDER BY n.next_send_at
     LIMIT batch_size
     FOR UPDATE OF n SKIP LOCKED
  )
  UPDATE nurture_emails n
     SET processing = TRUE, processing_started_at = NOW()
    FROM candidates c
   WHERE n.id = c.id
  RETURNING n.*;
END;
$$;

REVOKE ALL ON FUNCTION claim_nurture_batch(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION claim_nurture_batch(integer, integer) TO service_role;
