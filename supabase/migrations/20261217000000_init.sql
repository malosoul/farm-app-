-- 農場管理アプリ：初期スキーマ
-- Supabase ダッシュボードの「SQL Editor」に全文を貼り付けて実行するか、
-- Supabase CLI で `supabase db push` してください。

-- ============ テーブル ============

create table if not exists public.farms (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  invite_code text not null unique,
  created_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.farm_members (
  farm_id   uuid not null references public.farms (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  role      text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (farm_id, user_id)
);
create index if not exists farm_members_user_idx on public.farm_members (user_id);

-- アプリのデータはすべてこの1テーブルに入る（kind で種類を区別、中身は data の JSON）。
-- 外部のアプリと連携するときも、このテーブル（または下のビュー）を読み書きする。
create table if not exists public.records (
  id                uuid primary key,
  farm_id           uuid not null references public.farms (id) on delete cascade,
  kind              text not null check (kind in ('diary','shipment','todo','pesticide','fertilizer','material','crop','location')),
  data              jsonb not null default '{}'::jsonb,
  updated_at        timestamptz not null,           -- 端末で変更した時刻（新しい方を採用）
  deleted           boolean not null default false, -- 削除は印を付けるだけ（他の端末に削除を伝えるため）
  updated_by        uuid default auth.uid(),
  server_updated_at timestamptz not null default now() -- サーバーに届いた時刻（差分取得に使う）
);
create index if not exists records_farm_sync_idx on public.records (farm_id, server_updated_at);
create index if not exists records_farm_kind_idx on public.records (farm_id, kind) where not deleted;

-- AI の使いすぎ防止（1人1日あたりの回数）
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  count   int  not null default 0,
  primary key (user_id, day)
);

-- ============ 関数 ============

create or replace function public.is_farm_member(p_farm uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.farm_members where farm_id = p_farm and user_id = auth.uid());
$$;

create or replace function public.is_farm_owner(p_farm uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.farm_members where farm_id = p_farm and user_id = auth.uid() and role = 'owner');
$$;

-- 読み間違えにくい文字だけで 8 文字の招待コードを作る
create or replace function public.gen_invite_code()
returns text language plpgsql volatile set search_path = public as $$
declare
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.farms where invite_code = code);
  end loop;
  return code;
end $$;

create or replace function public.create_farm(p_name text)
returns public.farms language plpgsql security definer set search_path = public as $$
declare f public.farms;
begin
  if auth.uid() is null then raise exception 'ログインが必要です'; end if;
  insert into public.farms (name, invite_code, created_by)
    values (trim(p_name), public.gen_invite_code(), auth.uid()) returning * into f;
  insert into public.farm_members (farm_id, user_id, role) values (f.id, auth.uid(), 'owner');
  return f;
end $$;

create or replace function public.join_farm(p_code text)
returns public.farms language plpgsql security definer set search_path = public as $$
declare f public.farms;
begin
  if auth.uid() is null then raise exception 'ログインが必要です'; end if;
  select * into f from public.farms where invite_code = upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'));
  if f.id is null then raise exception '招待コードが正しくありません'; end if;
  insert into public.farm_members (farm_id, user_id, role) values (f.id, auth.uid(), 'member')
    on conflict do nothing;
  return f;
end $$;

create or replace function public.regenerate_invite_code(p_farm uuid)
returns text language plpgsql security definer set search_path = public as $$
declare code text;
begin
  if not public.is_farm_owner(p_farm) then raise exception '農場のオーナーだけが変更できます'; end if;
  code := public.gen_invite_code();
  update public.farms set invite_code = code where id = p_farm;
  return code;
end $$;

-- AI を1回使う。上限（1日50回）を超えたら false
create or replace function public.consume_ai_quota()
returns boolean language plpgsql security definer set search_path = public as $$
declare c int;
begin
  if auth.uid() is null then return false; end if;
  if not exists (select 1 from public.farm_members where user_id = auth.uid()) then return false; end if;
  insert into public.ai_usage (user_id, day, count) values (auth.uid(), current_date, 1)
    on conflict (user_id, day) do update set count = public.ai_usage.count + 1
    returning count into c;
  return c <= 50;
end $$;

-- records の更新ルール：
--  - サーバー到着時刻と更新者を記録
--  - 端末の更新時刻が古い変更は無視（新しい変更を古い変更で上書きしない）
--  - 農場の付け替えは禁止
create or replace function public.records_before_write()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.updated_at < old.updated_at then
      return old;
    end if;
    new.farm_id := old.farm_id;
  end if;
  new.server_updated_at := clock_timestamp();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;

drop trigger if exists records_before_write on public.records;
create trigger records_before_write before insert or update on public.records
  for each row execute function public.records_before_write();

-- ============ アクセス権（RLS） ============

alter table public.farms        enable row level security;
alter table public.farm_members enable row level security;
alter table public.records      enable row level security;
alter table public.ai_usage     enable row level security; -- ポリシーなし＝直接は読み書きできない

drop policy if exists farms_select on public.farms;
create policy farms_select on public.farms for select to authenticated using (public.is_farm_member(id));
drop policy if exists farms_update on public.farms;
create policy farms_update on public.farms for update to authenticated
  using (public.is_farm_owner(id)) with check (public.is_farm_owner(id));

drop policy if exists members_select on public.farm_members;
create policy members_select on public.farm_members for select to authenticated using (public.is_farm_member(farm_id));
-- 自分で抜ける、またはオーナーが外す（オーナー自身は抜けられない）
drop policy if exists members_delete on public.farm_members;
create policy members_delete on public.farm_members for delete to authenticated
  using ((user_id = auth.uid() and role <> 'owner') or (public.is_farm_owner(farm_id) and user_id <> auth.uid()));

drop policy if exists records_select on public.records;
create policy records_select on public.records for select to authenticated using (public.is_farm_member(farm_id));
drop policy if exists records_insert on public.records;
create policy records_insert on public.records for insert to authenticated with check (public.is_farm_member(farm_id));
drop policy if exists records_update on public.records;
create policy records_update on public.records for update to authenticated
  using (public.is_farm_member(farm_id)) with check (public.is_farm_member(farm_id));
-- 物理削除は不可（deleted フラグで削除する）

revoke all on function public.create_farm(text), public.join_farm(text), public.regenerate_invite_code(uuid),
  public.consume_ai_quota(), public.gen_invite_code() from public, anon;
grant execute on function public.create_farm(text), public.join_farm(text), public.regenerate_invite_code(uuid),
  public.consume_ai_quota() to authenticated;

-- ============ 他のアプリから読みやすくするビュー ============
-- 例：select * from public.v_diary where farm_id = '...';
-- security_invoker なので、見る人の権限（RLS）がそのまま効く。

create or replace view public.v_diary with (security_invoker = true) as
select r.id, r.farm_id, (r.data->>'date')::date as date, r.data->>'crop' as crop, r.data->>'location' as location,
       r.data->>'workType' as work_type, nullif(r.data->>'hours','')::numeric as hours, r.data->>'weather' as weather,
       nullif(r.data->>'pesticideId','')::uuid as pesticide_id, r.data->>'pest' as pest,
       r.data->>'dilution' as dilution, r.data->>'sprayAmount' as spray_amount, r.data->'fertilizers' as fertilizers,
       r.data->>'memo' as memo, r.updated_at
from public.records r where r.kind = 'diary' and not r.deleted;

create or replace view public.v_shipment with (security_invoker = true) as
select r.id, r.farm_id, (r.data->>'date')::date as date, r.data->>'crop' as crop, r.data->>'location' as location,
       r.data->>'channel' as channel, nullif(r.data->>'amount','')::numeric as amount, r.data->>'unit' as unit,
       nullif(r.data->>'price','')::numeric as price, r.data->>'memo' as memo, r.updated_at
from public.records r where r.kind = 'shipment' and not r.deleted;

create or replace view public.v_pesticide with (security_invoker = true) as
select r.id, r.farm_id, r.data->>'name' as name, r.data->>'fracCode' as frac_code, r.data->>'iracCode' as irac_code,
       nullif(r.data->>'maxUses','')::int as max_uses, nullif(r.data->>'preharvest','')::int as preharvest_days,
       r.data->'applicableCrops' as applicable_crops, r.data->>'pests' as pests, r.updated_at
from public.records r where r.kind = 'pesticide' and not r.deleted;

-- ============ リアルタイム（他の人の変更をすぐ反映） ============
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.records;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
