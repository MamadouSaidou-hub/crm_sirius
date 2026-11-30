-- =====================================================================
-- SIRIUS CRM — Clients du cabinet et registre de polices
-- À exécuter APRÈS 13_inactive_accounts.sql (idempotent).
--
--  - clients : les clients du cabinet (jamais d'un commercial en particulier).
--    Visibles et modifiables par la gestionnaire et la direction SEULEMENT ;
--    ni les managers ni les commerciaux n'y ont accès.
--  - payroll_policies : une police peut maintenant n'avoir AUCUN commercial
--    (affaire du cabinet : toute la commission lui revient) et se rattache à
--    un client.
-- =====================================================================

create extension if not exists pg_trgm;

do $$ begin create type client_type as enum ('particulier','societe','flotte'); exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------
-- Clients
-- ----------------------------------------------------------------------
create table if not exists public.clients (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) >= 2),
  client_type client_type not null default 'particulier',
  phone       text,
  -- Les 9 derniers chiffres du téléphone : sert à chercher et à repérer les doublons.
  phone_key   text,
  email       text,
  address     text,
  note        text,
  created_by  uuid references public.profiles(id) default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists idx_clients_name_trgm on public.clients using gin (name gin_trgm_ops);
create index if not exists idx_clients_phone_key on public.clients (phone_key);

create or replace function public.touch_client_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_touch_client on public.clients;
create trigger trg_touch_client
  before update on public.clients
  for each row execute function public.touch_client_updated_at();

alter table public.clients enable row level security;

drop policy if exists clients_select on public.clients;
create policy clients_select on public.clients for select
  using (public.is_gestionnaire() or public.is_admin());

drop policy if exists clients_insert on public.clients;
create policy clients_insert on public.clients for insert
  with check (public.is_gestionnaire() or public.is_admin());

drop policy if exists clients_update on public.clients;
create policy clients_update on public.clients for update
  using (public.is_gestionnaire() or public.is_admin())
  with check (public.is_gestionnaire() or public.is_admin());

-- Supprimer un client : direction seulement (et impossible s'il a des polices).
drop policy if exists clients_delete on public.clients;
create policy clients_delete on public.clients for delete
  using (public.is_admin());

-- Toute modification est tracée dans le journal d'audit.
drop trigger if exists trg_audit_clients on public.clients;
create trigger trg_audit_clients
  after insert or update or delete on public.clients
  for each row execute function public.log_audit();

-- ----------------------------------------------------------------------
-- Polices : commercial facultatif + rattachement à un client
-- Sans commercial = affaire du cabinet (aucune rétrocession). Les règles de
-- lecture existantes la réservent à la gestionnaire et à la direction : une
-- valeur NULL n'est visible d'aucun manager ni d'aucun commercial.
-- ----------------------------------------------------------------------
alter table public.payroll_policies
  alter column commercial_id drop not null;

alter table public.payroll_policies
  add column if not exists client_id uuid references public.clients(id) on delete restrict;

create index if not exists idx_payroll_policies_client
  on public.payroll_policies (client_id, effective_date desc);
