-- 016: Hjælp til opbevaring og oprydning (se docs/runbook.md, afsnit Opbevaring).
-- Idempotent. Køres manuelt mod Supabase.

-- Markerer rækker hvor persondata er fjernet, men transaktionsdata (id, betalingsstatus,
-- tier, Stripe-id'er, datoer) bevares i 5 år efter bogføringsloven.
alter table public.health_checks add column if not exists anonymised_at timestamptz;

-- Kolonner som appen allerede skriver til; sikrer at anonymisering ikke fejler hvis
-- de endnu ikke findes i en given database.
alter table public.health_checks add column if not exists partial_results jsonb;
alter table public.health_checks add column if not exists pipeline_metrics jsonb;

-- Indekser til oprydnings- og sweeper-forespørgsler.
create index if not exists idx_health_checks_status_updated
  on public.health_checks (status, updated_at);
create index if not exists idx_health_checks_created
  on public.health_checks (created_at);
create index if not exists idx_nurture_emails_created
  on public.nurture_emails (created_at);
create index if not exists idx_lead_magnets_downloaded
  on public.lead_magnets (downloaded_at);
create index if not exists idx_waitlist_created
  on public.waitlist (created_at);
