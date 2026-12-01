-- 017: Supabase security advisor 1/12-2026.
-- handle_new_user er en trigger-funktion (SECURITY DEFINER) og skal ikke kunne kaldes via /rest/v1/rpc.
-- Faste search_path på begge trigger-funktioner.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
alter function public.handle_new_user() set search_path = public;
alter function public.update_updated_at() set search_path = public;
