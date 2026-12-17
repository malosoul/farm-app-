\set ON_ERROR_STOP 1
insert into auth.users values ('00000000-0000-0000-0000-0000000000a1','a@x'),('00000000-0000-0000-0000-0000000000b2','b@x'),('00000000-0000-0000-0000-0000000000c3','c@x');
set role authenticated;
-- A creates a farm
set request.jwt.sub = '00000000-0000-0000-0000-0000000000a1';
select id as farm, invite_code as code from public.create_farm('テスト農場') \gset
insert into public.records(id,farm_id,kind,data,updated_at) values ('11111111-1111-1111-1111-111111111111', :'farm','diary','{"date":"2026-12-01","crop":"トマト","hours":"2"}','2026-12-01T10:00:00Z');
select count(*) as a_sees from public.records;
-- C (outsider) sees nothing, cannot insert
set request.jwt.sub = '00000000-0000-0000-0000-0000000000c3';
select count(*) as c_sees_records, (select count(*) from public.farms) as c_sees_farms from public.records;
do $$ begin
  begin
    insert into public.records(id,farm_id,kind,data,updated_at) values (gen_random_uuid(), (select id from public.farms limit 1),'diary','{}',now());
    raise notice 'C insert: no visible farm -> null farm_id path';
  exception when others then raise notice 'C insert blocked: %', sqlerrm; end;
end $$;
\set ON_ERROR_STOP 0
insert into public.records(id,farm_id,kind,data,updated_at) values (gen_random_uuid(), :'farm','diary','{}',now());
\set ON_ERROR_STOP 1
-- C bad code
\set ON_ERROR_STOP 0
select public.join_farm('WRONG123');
\set ON_ERROR_STOP 1
-- B joins with code (lowercase + hyphen tolerated)
set request.jwt.sub = '00000000-0000-0000-0000-0000000000b2';
select name from public.join_farm(lower(substr(:'code',1,4)||'-'||substr(:'code',5)));
select count(*) as b_sees from public.records;
-- LWW: B writes an older version -> ignored; newer -> applied
update public.records set data='{"crop":"OLD"}', updated_at='2026-11-01T00:00:00Z' where id='11111111-1111-1111-1111-111111111111';
select data->>'crop' as after_old_write from public.records;
insert into public.records(id,farm_id,kind,data,updated_at) values ('11111111-1111-1111-1111-111111111111', :'farm','diary','{"crop":"きゅうり"}','2026-12-02T00:00:00Z')
  on conflict (id) do update set data=excluded.data, updated_at=excluded.updated_at, deleted=excluded.deleted;
select data->>'crop' as after_new_upsert, updated_by = '00000000-0000-0000-0000-0000000000b2' as updated_by_b from public.records;
-- view
select crop, hours from public.v_diary;
-- B (member) cannot regenerate code; cannot delete owner; physical delete not allowed
\set ON_ERROR_STOP 0
select public.regenerate_invite_code(:'farm');
\set ON_ERROR_STOP 1
delete from public.farm_members where user_id='00000000-0000-0000-0000-0000000000a1';
delete from public.records;
select (select count(*) from public.farm_members) as members, (select count(*) from public.records) as recs;
-- quota
select public.consume_ai_quota() as q1;
-- C has no farm -> quota false
set request.jwt.sub = '00000000-0000-0000-0000-0000000000c3';
select public.consume_ai_quota() as c_quota;
-- anon cannot call create_farm
reset role; set role anon;
\set ON_ERROR_STOP 0
select public.create_farm('x');
