-- OWNER: run in the members-platform SQL editor BEFORE 202612100001_admin_member_lookup.sql. Read-only.
-- The lookup function depends on exactly these four columns of public.profiles. The centralized Members Platform is
-- still evolving; if any row below says MISSING or a type differs, do not apply the function — send me the output.
select required.column_name,
       coalesce(c.data_type, 'MISSING') as data_type,
       case when c.column_name is null then 'MISSING'
            when required.expected <> c.data_type then 'TYPE DIFFERS (expected ' || required.expected || ')'
            else 'ok' end as status
from (values ('id', 'uuid'), ('username', 'text'), ('email', 'text'), ('is_admin', 'boolean')) as required(column_name, expected)
left join information_schema.columns c
  on c.table_schema = 'public' and c.table_name = 'profiles' and c.column_name = required.column_name
order by 1;

-- Name collision check: must return 0 rows (no existing function with this name).
select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'lbht_admin_member_lookup';

-- Administrators who will be able to search (the function refuses everyone else). Count only, no identities.
select count(*) as administrators from public.profiles where is_admin;
