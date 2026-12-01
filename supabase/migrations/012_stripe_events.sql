-- Idempotens for Stripe-webhooks: hvert event.id reserveres som 'processing'
-- og markeres færdigt (processed_at) først, når handleren er gennemført.
-- En reservation uden processed_at, der er ældre end få minutter, regnes som efterladt og genbehandles.
CREATE TABLE IF NOT EXISTS stripe_events (
  id TEXT PRIMARY KEY,            -- Stripe event.id (evt_...)
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing',
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

-- Kun service role (webhook) skal tilgå tabellen: RLS slået til uden policies.
ALTER TABLE stripe_events ENABLE ROW LEVEL SECURITY;
