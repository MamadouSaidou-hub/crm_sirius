-- =====================================================================
-- SIRIUS CRM — Pipeline de relance des renouvellements IARD
-- À exécuter APRÈS 16_insurer_payments.sql (idempotent).
--
-- Chaque police IARD arrivant à échéance passe par un petit workflow de
-- relance : À relancer → Contactée → Renouvelée / Perdue / Sans réponse.
-- Deux colonnes sur `payroll_policies` suffisent (pas de table à part :
-- une police n'a qu'un cycle de renouvellement en cours à un instant t).
-- L'historique précédent reste tracé via `audit_log` grâce au trigger
-- `trg_audit_payroll_policies` posé en 11_security.sql.
-- =====================================================================

do $$ begin
  create type renewal_status as enum (
    'a_relancer', 'contacte', 'renouvele', 'perdu', 'sans_reponse'
  );
exception when duplicate_object then null; end $$;

alter table public.payroll_policies
  add column if not exists renewal_status renewal_status,
  add column if not exists renewal_note   text,
  add column if not exists renewal_followup_date date,
  add column if not exists renewal_updated_at    timestamptz,
  add column if not exists renewal_updated_by    uuid references public.profiles(id);

-- Index pour la page /renewals : lister toutes les polices avec un cycle en cours,
-- par échéance la plus proche.
create index if not exists idx_payroll_policies_renewal
  on public.payroll_policies (renewal_status, expiry_date)
  where renewal_status is not null;

-- ----------------------------------------------------------------------
-- Trigger : horodate chaque changement de statut de relance et nomme son auteur
-- ----------------------------------------------------------------------
create or replace function public.touch_renewal_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.renewal_status      is distinct from old.renewal_status
     or new.renewal_note          is distinct from old.renewal_note
     or new.renewal_followup_date is distinct from old.renewal_followup_date then
    new.renewal_updated_at := now();
    new.renewal_updated_by := coalesce((select auth.uid()), old.renewal_updated_by);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_touch_renewal_update on public.payroll_policies;
create trigger trg_touch_renewal_update
  before update of renewal_status, renewal_note, renewal_followup_date
  on public.payroll_policies
  for each row execute function public.touch_renewal_update();

-- ----------------------------------------------------------------------
-- Comment on the columns so the next developer knows their intent.
-- ----------------------------------------------------------------------
comment on column public.payroll_policies.renewal_status is
  'Cycle de relance en cours : null = pas encore entré, sinon a_relancer | contacte | renouvele | perdu | sans_reponse.';
comment on column public.payroll_policies.renewal_note is
  'Note libre : contexte du dernier contact, date de rappel verbalisée, etc.';
comment on column public.payroll_policies.renewal_followup_date is
  'Date de rappel programmée (optionnelle) pour la prochaine relance.';
