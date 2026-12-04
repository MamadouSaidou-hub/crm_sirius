-- =====================================================================
-- SIRIUS CRM — Contrôle des commissions reçues des compagnies
-- À exécuter APRÈS 15_portfolio.sql (idempotent).
--
--   insurer_payments : par (compagnie, mois), le montant réellement versé
--   au cabinet par la compagnie. Le CRM calcule la commission due à partir
--   des polices et des contrats du mois ; cette table permet de saisir le
--   reçu et de faire ressortir les écarts.
--
--   - Lecture / écriture réservées à l'administration et à la gestionnaire.
--   - Une seule ligne par (compagnie, mois) : la mise à jour se fait via UPDATE.
--   - Sans trigger de verrouillage : un écart constaté après clôture peut être
--     corrigé jusqu'au paiement par la compagnie.
-- =====================================================================

create table if not exists public.insurer_payments (
  id              uuid primary key default gen_random_uuid(),
  insurer_id      text not null references public.insurers(id),
  period          text not null check (period ~ '^\d{4}-\d{2}$'),
  amount_received numeric not null check (amount_received >= 0),
  received_at     date,
  note            text,
  recorded_by     uuid references public.profiles(id) default auth.uid(),
  recorded_at     timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (insurer_id, period)
);

create index if not exists idx_insurer_payments_period
  on public.insurer_payments(period);

-- Mise à jour automatique de updated_at.
create or replace function public.touch_insurer_payments()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_touch_insurer_payments on public.insurer_payments;
create trigger trg_touch_insurer_payments
  before update on public.insurer_payments
  for each row execute function public.touch_insurer_payments();

alter table public.insurer_payments enable row level security;

drop policy if exists insurer_payments_select on public.insurer_payments;
create policy insurer_payments_select on public.insurer_payments for select
  using (public.is_admin() or public.is_gestionnaire());

drop policy if exists insurer_payments_insert on public.insurer_payments;
create policy insurer_payments_insert on public.insurer_payments for insert
  with check (public.is_admin() or public.is_gestionnaire());

drop policy if exists insurer_payments_update on public.insurer_payments;
create policy insurer_payments_update on public.insurer_payments for update
  using (public.is_admin() or public.is_gestionnaire())
  with check (public.is_admin() or public.is_gestionnaire());

drop policy if exists insurer_payments_delete on public.insurer_payments;
create policy insurer_payments_delete on public.insurer_payments for delete
  using (public.is_admin() or public.is_gestionnaire());
