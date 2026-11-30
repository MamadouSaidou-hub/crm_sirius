-- =====================================================================
-- SIRIUS CRM — Comptes désactivés : vraiment coupés
-- À exécuter APRÈS 12_payroll_closing.sql (idempotent).
--
-- Avant : « Désactiver » ne changeait qu'un indicateur ; la personne gardait
-- l'accès tant que sa session durait. Maintenant :
--  1. Désactiver un compte le BLOQUE dans Supabase Auth (connexion et
--     renouvellement de session refusés) et ferme ses sessions.
--  2. Les règles de la base refusent tout compte désactivé : plus aucune
--     lecture ni écriture, même avec une session encore valide.
--  3. On ne peut pas désactiver son propre compte ; seul le super admin
--     désactive un admin.
--  4. Le manager peut de nouveau (de)sactiver SES commerciaux (cf. script 04,
--     que le verrou du script 11 avait cassé).
-- =====================================================================

-- ----------------------------------------------------------------------
-- 1) Fonctions de droits : un compte inactif n'a aucun droit
-- ----------------------------------------------------------------------
create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.profiles
    where id = (select auth.uid()) and active
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.profiles
    where id = (select auth.uid()) and active and role::text in ('admin','super_admin')
  );
$$;

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.profiles
    where id = (select auth.uid()) and active and role::text = 'super_admin'
  );
$$;

create or replace function public.is_gestionnaire()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.profiles
    where id = (select auth.uid()) and active and role::text = 'gestionnaire'
  );
$$;

create or replace function public.is_manager_or_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.profiles
    where id = (select auth.uid()) and active
      and role::text in ('admin','super_admin','manager')
  );
$$;

create or replace function public.is_payroll_writer()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.profiles
    where id = (select auth.uid()) and active
      and role::text in ('admin','super_admin','manager','gestionnaire')
  );
$$;

-- Qui voit les données de `target` : admin, ou soi-même, ou son manager —
-- à condition que l'appelant soit actif.
create or replace function public.can_see_user(target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select
    public.is_admin()
    or (
      public.is_active_user()
      and (
        target = (select auth.uid())
        or exists(
          select 1 from public.profiles
          where id = target and manager_id = (select auth.uid())
        )
      )
    );
$$;

-- Liste des mois clôturés : réservée aux comptes actifs.
create or replace function public.closed_periods()
returns setof text language sql stable security definer set search_path = public as $$
  select period from public.payroll_closings
  where public.is_active_user()
  order by period;
$$;

-- ----------------------------------------------------------------------
-- 2) Lectures « tout utilisateur connecté » : seulement les comptes actifs
-- ----------------------------------------------------------------------
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (public.is_active_user());

drop policy if exists insurers_select on public.insurers;
create policy insurers_select on public.insurers for select
  using (public.is_active_user());

drop policy if exists payroll_products_select on public.payroll_products;
create policy payroll_products_select on public.payroll_products for select
  using (public.is_active_user());

drop policy if exists remuneration_plans_select on public.remuneration_plans;
create policy remuneration_plans_select on public.remuneration_plans for select
  using (public.is_active_user());

-- ----------------------------------------------------------------------
-- 3) Verrou des profils (remplace celui du script 11)
-- ----------------------------------------------------------------------
create or replace function public.guard_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  caller uuid := (select auth.uid());
begin
  -- Hors application (service_role, éditeur SQL) : libre.
  if caller is null then
    return new;
  end if;

  if new.active is distinct from old.active then
    if new.id = caller and not new.active then
      raise exception 'Vous ne pouvez pas désactiver votre propre compte.';
    end if;
    if old.role::text in ('admin','super_admin') and not public.is_super_admin() then
      raise exception 'Seul un super administrateur peut (dés)activer un administrateur.';
    end if;
  end if;

  -- Niveau administratif : le reste est libre.
  if public.is_admin() then
    return new;
  end if;

  if new.email is distinct from old.email
     or new.agency is distinct from old.agency
     or new.manager_id is distinct from old.manager_id then
    raise exception 'Modification non autorisée : seuls nom et téléphone sont modifiables.';
  end if;

  -- Le statut : seulement un manager, et seulement pour l'un de SES commerciaux.
  if new.active is distinct from old.active then
    if not (
      public.is_manager_or_admin()
      and old.role::text = 'commercial'
      and old.manager_id = caller
    ) then
      raise exception 'Modification non autorisée : statut du compte.';
    end if;
  end if;

  return new;
end;
$$;

-- ----------------------------------------------------------------------
-- 4) Désactiver = bloquer la connexion et fermer les sessions
-- ----------------------------------------------------------------------
create or replace function public.sync_auth_ban()
returns trigger language plpgsql security definer set search_path = public, auth as $$
begin
  if new.active is distinct from old.active then
    update auth.users
       set banned_until = case when new.active then null else now() + interval '100 years' end
     where id = new.id;
    if not new.active then
      delete from auth.sessions where user_id = new.id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_auth_ban on public.profiles;
create trigger trg_sync_auth_ban
  after update of active on public.profiles
  for each row execute function public.sync_auth_ban();

-- Comptes déjà désactivés avant ce script : on les bloque aussi.
update auth.users u
   set banned_until = now() + interval '100 years'
  from public.profiles p
 where p.id = u.id and not p.active and u.banned_until is null;
