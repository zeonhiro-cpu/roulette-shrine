-- カシオレ ルーレット V1.1（初期設定用）
-- おみくじと同じSupabaseプロジェクトのSQL Editorで全体を1回実行してください。
-- おみくじの app_settings と omikuji_admins の既存データ・ポリシーは変更しません。
begin;

-- 既存の管理者UIDテーブルが必要（おみくじV6.4以降の複数管理者設定）。
do $$
begin
  if to_regclass('public.omikuji_admins') is null then
    raise exception '先におみくじの複数管理者設定（omikuji_admins）が必要です。';
  end if;
end $$;

-- JSONの入力検証。均等モードでは保存された重みを使わず、全項目が厳密に等確率。
create or replace function public.roulette_v1_valid_settings(p_mode text, p_results jsonb)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare
  item jsonb;
  p numeric;
  total numeric := 0;
begin
  if p_mode is null or p_mode not in ('equal','weighted')
    or p_results is null or jsonb_typeof(p_results) <> 'array' then return false; end if;
  if jsonb_array_length(p_results) not between 1 and 20 then return false; end if;
  for item in select value from jsonb_array_elements(p_results) loop
    if jsonb_typeof(item) is distinct from 'object'
      or jsonb_typeof(item->'name') is distinct from 'string'
      or length(btrim(item->>'name')) not between 1 and 20
      or length(item->>'name') > 20
      or jsonb_typeof(item->'probability') is distinct from 'number'
      or jsonb_typeof(item->'reward') is distinct from 'string'
      or length(item->>'reward') > 100
      or jsonb_typeof(item->'effect') is distinct from 'string' then return false; end if;
    p := (item->>'probability')::numeric;
    if p <> trunc(p) or p < 0 or p > 1000 then return false; end if;
    total := total + p;
  end loop;
  return p_mode = 'equal' or total = 1000;
end
$$;

create table if not exists public.roulette_settings (
  id integer primary key check (id = 1),
  mode text not null default 'equal' check (mode in ('equal','weighted')),
  results jsonb not null,
  updated_at timestamptz not null default now(),
  constraint roulette_v1_valid check (public.roulette_v1_valid_settings(mode, results))
);

insert into public.roulette_settings (id, mode, results) values (1,'equal','[
  {"name":"項目1","probability":250,"effect":"normal","reward":""},
  {"name":"項目2","probability":250,"effect":"normal","reward":""},
  {"name":"項目3","probability":250,"effect":"normal","reward":""},
  {"name":"項目4","probability":250,"effect":"normal","reward":""}
]'::jsonb) on conflict (id) do nothing;

alter table public.roulette_settings enable row level security;
revoke all on public.roulette_settings from anon, authenticated;
grant select on public.roulette_settings to anon, authenticated;
grant update (mode, results, updated_at) on public.roulette_settings to authenticated;

drop policy if exists "Roulette settings public read" on public.roulette_settings;
create policy "Roulette settings public read"
on public.roulette_settings for select to anon, authenticated using (true);

drop policy if exists "Roulette settings manager update" on public.roulette_settings;
create policy "Roulette settings manager update"
on public.roulette_settings for update to authenticated
using (exists (select 1 from public.omikuji_admins a where a.user_id = (select auth.uid())))
with check (exists (select 1 from public.omikuji_admins a where a.user_id = (select auth.uid())));

commit;
