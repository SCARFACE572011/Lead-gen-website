-- Early projects provisioned from schema.sql used UUIDs for both identifiers.
-- Keep record_id as the row UUID and allow text IDs from directory providers.
do $$
begin
  if exists (
    select 1 from pg_attribute
    where attrelid = 'public.leads'::regclass
      and attname = 'id' and not attisdropped and atttypid = 'uuid'::regtype
  ) then
    alter table public.leads alter column id drop default;
    alter table public.leads alter column id type text using id::text;
    alter table public.leads alter column id set default gen_random_uuid()::text;
  end if;
end;
$$;
