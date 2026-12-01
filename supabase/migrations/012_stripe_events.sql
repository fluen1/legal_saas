-- Idempotens for Stripe-webhooks: hvert behandlet event.id gemmes én gang.
CREATE TABLE IF NOT EXISTS stripe_events (
  id TEXT PRIMARY KEY,            -- Stripe event.id (evt_...)
  type TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Kun service role (webhook) skal tilgå tabellen: RLS slået til uden policies.
ALTER TABLE stripe_events ENABLE ROW LEVEL SECURITY;
