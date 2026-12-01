-- 015: RLS deny-all på alle tabeller der kun bruges af app-serveren (service role).
-- Service role omgår RLS, så appen virker uændret. Uden policies kan anon- og
-- authenticated-nøglen (som er offentlig i browseren) hverken læse eller skrive.
-- Køres manuelt mod Supabase. Kræver at 014 er kørt (usage_events).

alter table if exists public.waitlist           enable row level security;
alter table if exists public.nurture_emails     enable row level security;
alter table if exists public.lead_magnets       enable row level security;
alter table if exists public.email_preferences  enable row level security;
alter table if exists public.verified_citations enable row level security;
alter table if exists public.usage_events       enable row level security;

revoke all on public.waitlist           from anon, authenticated;
revoke all on public.nurture_emails     from anon, authenticated;
revoke all on public.lead_magnets       from anon, authenticated;
revoke all on public.email_preferences  from anon, authenticated;
revoke all on public.verified_citations from anon, authenticated;
revoke all on public.usage_events       from anon, authenticated;

-- health_checks: al skrivning sker via service role (API-ruterne). Fjern den åbne
-- INSERT-policy, så ingen kan oprette rækker direkte med den offentlige nøgle.
-- SELECT-policyen "Users can view own health checks" bevares (dashboard).
drop policy if exists "Anyone can insert health checks" on public.health_checks;

-- Sikkerhedsnet: aktiver RLS på enhver anden tabel i public, der endnu ikke har det
-- (fx tabeller fra migrationer, der ikke ligger i dette repo). Uden policies = deny-all
-- for anon/authenticated; service role er upåvirket.
do $$
declare
  r record;
begin
  for r in
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relkind = 'r'
       and not c.relrowsecurity
  loop
    execute format('alter table public.%I enable row level security', r.relname);
    raise notice 'RLS aktiveret på public.%', r.relname;
  end loop;
end
$$;
