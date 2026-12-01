-- 014: Vedvarende rate limit og dagligt loft for gratis helbredstjek.
-- Erstatter den in-memory-begrænsning (virker ikke på serverless).
-- Kun service role (app-serveren) må kalde funktionen. Ingen rå IP/e-mail
-- gemmes: key_hash er en saltet SHA-256 beregnet i appen.
-- Køres manuelt mod Supabase (der er ingen automatisk migrationskørsel i projektet).

create table if not exists public.usage_events (
  id         bigint generated always as identity primary key,
  kind       text        not null,            -- 'ip' | 'email' | 'pipeline_run' | 'cap_alert'
  key_hash   text        not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_usage_events_kind_key_time
  on public.usage_events (kind, key_hash, created_at desc);
create index if not exists idx_usage_events_created
  on public.usage_events (created_at);

alter table public.usage_events enable row level security;
-- Ingen policies = kun service role har adgang.
revoke all on public.usage_events from anon, authenticated;

-- Atomisk: tjekker IP-grænse, e-mail-grænse og globalt dagligt loft (glidende
-- vindue) og registrerer kun forbruget hvis alle tre er ok.
-- Returnerer jsonb: { allowed, reason, retry_after_seconds, first_hit }
--   reason: null | 'ip_limit' | 'email_limit' | 'daily_cap'
--   first_hit: true kun første gang loftet rammes inden for 24 timer (til admin-alarm)
create or replace function public.claim_free_check_slot(
  p_ip_hash              text,
  p_email_hash           text,
  p_ip_max               int,
  p_ip_window_seconds    int,
  p_email_max            int,
  p_email_window_seconds int,
  p_daily_cap            int
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now        timestamptz := now();
  v_count      int;
  v_oldest     timestamptz;
  v_retry      int;
  v_first_hit  boolean := false;
begin
  -- Serialiser alle kald, så to samtidige requests ikke begge slipper igennem.
  perform pg_advisory_xact_lock(hashtext('claim_free_check_slot'));

  -- 1) IP
  select count(*), min(created_at) into v_count, v_oldest
    from usage_events
   where kind = 'ip' and key_hash = p_ip_hash
     and created_at > v_now - make_interval(secs => p_ip_window_seconds);
  if v_count >= p_ip_max then
    v_retry := greatest(1, ceil(extract(epoch from (v_oldest + make_interval(secs => p_ip_window_seconds) - v_now)))::int);
    return jsonb_build_object('allowed', false, 'reason', 'ip_limit',
                              'retry_after_seconds', v_retry, 'first_hit', false);
  end if;

  -- 2) E-mail
  select count(*), min(created_at) into v_count, v_oldest
    from usage_events
   where kind = 'email' and key_hash = p_email_hash
     and created_at > v_now - make_interval(secs => p_email_window_seconds);
  if v_count >= p_email_max then
    v_retry := greatest(1, ceil(extract(epoch from (v_oldest + make_interval(secs => p_email_window_seconds) - v_now)))::int);
    return jsonb_build_object('allowed', false, 'reason', 'email_limit',
                              'retry_after_seconds', v_retry, 'first_hit', false);
  end if;

  -- 3) Globalt dagligt loft på pipeline-kørsler (glidende 24 timer)
  select count(*), min(created_at) into v_count, v_oldest
    from usage_events
   where kind = 'pipeline_run'
     and created_at > v_now - interval '24 hours';
  if v_count >= p_daily_cap then
    if not exists (select 1 from usage_events
                    where kind = 'cap_alert' and created_at > v_now - interval '24 hours') then
      insert into usage_events (kind) values ('cap_alert');
      v_first_hit := true;
    end if;
    v_retry := greatest(1, ceil(extract(epoch from (v_oldest + interval '24 hours' - v_now)))::int);
    return jsonb_build_object('allowed', false, 'reason', 'daily_cap',
                              'retry_after_seconds', v_retry, 'first_hit', v_first_hit);
  end if;

  insert into usage_events (kind, key_hash) values
    ('ip', p_ip_hash),
    ('email', p_email_hash),
    ('pipeline_run', '');

  return jsonb_build_object('allowed', true, 'reason', null,
                            'retry_after_seconds', 0, 'first_hit', false);
end;
$$;

revoke all on function public.claim_free_check_slot(text, text, int, int, int, int, int)
  from public, anon, authenticated;
grant execute on function public.claim_free_check_slot(text, text, int, int, int, int, int)
  to service_role;
