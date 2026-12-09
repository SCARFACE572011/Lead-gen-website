-- One server-recorded activation per account. A duplicate search preserves the
-- original completion time, and deleting the account removes its activation.
begin;

create table if not exists public.web_design_pilot_activations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  first_nonempty_at timestamptz not null default now()
);

alter table public.web_design_pilot_activations enable row level security;
revoke all on table public.web_design_pilot_activations from public, anon, authenticated, service_role;
grant select, insert on table public.web_design_pilot_activations to service_role;

commit;
