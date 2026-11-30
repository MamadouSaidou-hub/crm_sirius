-- =====================================================================
-- SIRIUS CRM — Vue d'ensemble des clients (portefeuille)
-- À exécuter APRÈS 14_clients.sql (idempotent).
--
-- client_overview : chaque client avec le nombre de ses polices, la date de fin
-- de sa dernière police, sa prochaine échéance et s'il est couvert aujourd'hui.
-- La vue s'exécute avec les droits de celui qui la lit (security_invoker) : elle
-- reste donc réservée à la gestionnaire et à la direction, comme les clients.
-- =====================================================================

create or replace view public.client_overview
with (security_invoker = true) as
select
  c.id,
  c.name,
  c.client_type,
  c.phone,
  c.phone_key,
  c.email,
  c.address,
  c.note,
  c.created_at,
  count(p.id)                                              as policy_count,
  max(p.expiry_date)                                       as last_expiry,
  min(p.expiry_date) filter (where p.expiry_date >= current_date) as next_expiry,
  coalesce(max(p.expiry_date) >= current_date, false)      as covered
from public.clients c
left join public.payroll_policies p on p.client_id = c.id
group by c.id;

revoke all on public.client_overview from anon;
grant select on public.client_overview to authenticated;

-- Index pour les filtres et recherches de la page « Polices ».
create index if not exists idx_payroll_policies_expiry
  on public.payroll_policies (expiry_date);
create index if not exists idx_payroll_policies_effective
  on public.payroll_policies (effective_date desc);
create index if not exists idx_payroll_policies_reference_trgm
  on public.payroll_policies using gin (reference gin_trgm_ops);
create index if not exists idx_payroll_policies_client_name_trgm
  on public.payroll_policies using gin (client_name gin_trgm_ops);
