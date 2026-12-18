-- Applied to the Supabase project on 2026-12-18 (migration project_share_links).
-- Read-only share links: the owner puts a random token on a project; anyone with the link reads that one project (no login), nothing else.
alter table public.projects add column if not exists share_token text;
create unique index if not exists projects_share_token_key on public.projects (share_token) where share_token is not null;

create or replace function public.shared_project(t text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'name', p.name, 'data', p.data, 'kwp', p.kwp, 'kwac', p.kwac, 'system_type', p.system_type, 'updated_at', p.updated_at,
    'db', jsonb_build_object(
      'modules',   coalesce((select jsonb_agg(to_jsonb(m)) from public.modules m   where 'd:' || m.id = p.data->'fields'->>'modP'), '[]'::jsonb),
      'inverters', coalesce((select jsonb_agg(to_jsonb(i)) from public.inverters i where 'd:' || i.id = p.data->'fields'->>'invP'), '[]'::jsonb),
      'batteries', coalesce((select jsonb_agg(to_jsonb(b)) from public.batteries b where 'd:' || b.id = p.data->'fields'->>'batP'), '[]'::jsonb)))
  from public.projects p
  where t is not null and length(t) >= 20 and p.share_token = t
  limit 1
$$;

revoke all on function public.shared_project(text) from public;
grant execute on function public.shared_project(text) to anon, authenticated;

-- Same day, second migration (project_share_links_strip_private): the shared copy never carries the client's name or the quotation settings.
create or replace function public.shared_project(t text)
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
  where t is not null and length(t) >= 20 and p.share_token = t
  limit 1
$$;
revoke all on function public.shared_project(text) from public;
grant execute on function public.shared_project(text) to anon, authenticated;
