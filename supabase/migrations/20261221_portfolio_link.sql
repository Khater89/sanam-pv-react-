-- Applied to the Supabase project on 2026-12-21 (migration portfolio_link).
-- One read-only link to ALL projects (/view/all/<token>): a list of every saved project that has a design (kWp > 0) and is not hidden,
-- each opening in the same read-only viewer as /view/<token>. No login, nothing saved; client name and quotation fields never leave the DB.
create table if not exists public.portfolio_links (
  token text primary key check (length(token) >= 20),
  created_at timestamptz not null default now());
-- one link at most: a second insert (double click, another tab) fails, so a cancelled link can never leave an older one still open
create unique index if not exists portfolio_links_one on public.portfolio_links ((true));
alter table public.portfolio_links enable row level security;
drop policy if exists portfolio_links_rw on public.portfolio_links;
create policy portfolio_links_rw on public.portfolio_links for all to authenticated using (private.is_app_user()) with check (private.is_app_user());

-- the owner can keep a project (a test, an empty one) out of the all-projects link
alter table public.projects add column if not exists in_portfolio boolean not null default true;

create or replace function public.shared_portfolio(t text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case when t is null or length(t) < 20 or not exists (select 1 from public.portfolio_links l where l.token = t) then null
    else jsonb_build_object('projects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'system_type', p.system_type, 'kwp', p.kwp, 'kwac', p.kwac, 'battery_kwh', p.battery_kwh, 'updated_at', p.updated_at,
        'mount', p.data->'fields'->>'mount', 'city', p.data->'fields'->>'city', 'btype', p.data->'fields'->>'btype') order by p.kwp desc)
      from public.projects p where p.in_portfolio and coalesce(p.kwp, 0) > 0), '[]'::jsonb)) end
$$;

create or replace function public.portfolio_project(t text, pid bigint)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'name', p.name,
    'data', jsonb_set(p.data, '{fields}', coalesce((select jsonb_object_agg(k, v) from jsonb_each(coalesce(p.data->'fields', '{}'::jsonb)) as e(k, v)
                                                     where k <> 'client' and k !~ '^q[A-Z]'), '{}'::jsonb)),
    'kwp', p.kwp, 'kwac', p.kwac, 'system_type', p.system_type, 'updated_at', p.updated_at,
    'db', jsonb_build_object(
      'modules',   coalesce((select jsonb_agg(to_jsonb(m)) from public.modules m   where 'd:' || m.id = p.data->'fields'->>'modP'), '[]'::jsonb),
      'inverters', coalesce((select jsonb_agg(to_jsonb(i)) from public.inverters i where 'd:' || i.id = p.data->'fields'->>'invP'), '[]'::jsonb),
      'batteries', coalesce((select jsonb_agg(to_jsonb(b)) from public.batteries b where 'd:' || b.id = p.data->'fields'->>'batP'), '[]'::jsonb)))
  from public.projects p
  where t is not null and length(t) >= 20 and exists (select 1 from public.portfolio_links l where l.token = t)
    and p.id = pid and p.in_portfolio and coalesce(p.kwp, 0) > 0
  limit 1
$$;

revoke all on function public.shared_portfolio(text) from public;
revoke all on function public.portfolio_project(text, bigint) from public;
grant execute on function public.shared_portfolio(text) to anon, authenticated;
grant execute on function public.portfolio_project(text, bigint) to anon, authenticated;
