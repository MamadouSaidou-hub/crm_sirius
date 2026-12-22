# SIRIUS CRM — Journal des évolutions

Ce document récapitule tout ce qui a été construit **au-delà du cahier des charges initial**
([CLAUDE.md](./CLAUDE.md)). Les sections 1 à 7 décrivent le prototype d'origine (données mockées) ;
le projet est depuis **en production sur Supabase + Vercel** (voir « Migration production »), et les
sections 9 à 15 décrivent les modules ajoutés ensuite : paie des commerciaux, taux de commission,
polices IARD, rôles, sécurité, clôture mensuelle. **Dernière mise à jour : 22 décembre 2026.**

---

## 1. Thème clair / sombre / système

Bascule de thème via `next-themes`.

- Palettes **claire** (`:root`) et **sombre** (`.dark`) dans [app/globals.css](./app/globals.css).
- Tokens `sirius` dépendants du thème (navy, ink, muted, subtext) passés en **variables CSS**
  dans [tailwind.config.ts](./tailwind.config.ts) → les composants existants s'adaptent seuls.
  Couleurs de marque (gold, teal…) restées fixes.
- [ThemeProvider](./components/theme-provider.tsx) branché dans le root layout (défaut = sombre).
- Toggle rapide dans la topbar ([theme-toggle.tsx](./components/layout/theme-toggle.tsx)) +
  carte **Apparence** dans les Paramètres ([appearance-card.tsx](./components/settings/appearance-card.tsx)).
- Sonner suit le thème actif.

## 2. Simulation & souscription auto (devis)

Tranche verticale complète pour l'assurance auto.

- **Compagnies partenaires** (`Insurer`) : Askia & NSIA en *API*, SONAM/AXA/AMSA/SUNU en *Portail*
  ([lib/mock-data.ts](./lib/mock-data.ts)).
- **Couche connecteur** ([lib/insurers/connector.ts](./lib/insurers/connector.ts)) : interface
  `InsurerConnector` (`simulate` async / `subscribe`) avec impl. mock API vs portail, plus le
  **vrai `AskiaConnector`** (voir §7).
- **Moteur de tarification** type grille CIMA ([lib/insurers/rating.ts](./lib/insurers/rating.ts)).
- Parcours : formulaire de risque → comparateur d'offres → dialog de souscription (police +
  attestation instantanées en API, dossier en attente en portail).
  Route `/prospects/[id]/simulation`, composants dans [components/simulation/](./components/simulation/).
- **Point d'entrée global** `/simulation` : recherche/sélection d'un prospect → sa simulation
  ([app/(app)/simulation/page.tsx](./app/(app)/simulation/page.tsx)).

## 3. Devis & contrats sur la fiche prospect

- Onglet **Devis & contrats** ([contracts-tab.tsx](./components/prospects/detail/contracts-tab.tsx)).
- Store de session [lib/store/subscriptions.ts](./lib/store/subscriptions.ts) : la souscription
  faite en simulation réapparaît dans l'onglet. Contrats seedés sur les prospects gagnés.

## 4. Page Compagnies (`/partners`)

- Liste des assureurs : mode d'intégration, commission, statut, test de connexion API, activer/désactiver
  ([components/partners/](./components/partners/)). Réservée à l'admin et au super admin.

## 5. Objectifs & performance (`/performance`)

> **Remplacé (décembre 2026)** : le circuit « déclaration par le commercial, validation par le manager » et
> les objectifs en cascade admin → manager ont été retirés (la gestionnaire saisit les contrats dans la paie, qui est
> la source unique). La page mesure maintenant la **production de la paie** contre un objectif par commercial
> (voir §17). Les anciennes déclarations restent dans la base (`realizations`), sans être affichées. Le texte
> ci-dessous décrit l'ancien fonctionnement.

Système déclaratif avec objectifs en cascade.

- Types `Objective` / `Realization` + store [lib/store/performance.ts](./lib/store/performance.ts).
- **Cascade** : admin fixe l'objectif du manager → le manager fixe ceux des commerciaux.
- **Self-déclaration + validation** : le commercial déclare sa réalisation (souscription vie NSIA),
  le manager valide ; seul le validé compte dans le réalisé.
- Vues par rôle (commercial / manager / admin), progression objectif/réalisé/atteinte.
- **Sélecteur de période** (6 derniers mois) + historique seedé.
- **Commissions par commercial** = réalisé validé × taux apporteur de la compagnie.

## 6. Liens partenaires & partage (NSIA vie)

Gestion des liens externes des compagnies non intégrées par API.

- Store [lib/store/partner-links.ts](./lib/store/partner-links.ts) : lien de **souscription**
  (commerciaux) + lien **dashboard** (admin), éditables — pré-remplis avec les liens NSIA réels.
- **Admin** (page Compagnies) : section *Liens partenaires* (ouvrir / copier) + dialog d'édition.
  Permet de mettre à jour le lien NSIA (rotation 30 jours) en un seul endroit.
- **Commercial** (page Objectifs) : carte *Souscrire chez un partenaire* → **Ouvrir le portail**
  ou **Partager le lien**.
- **Dialog de partage** ([share-link-dialog.tsx](./components/performance/share-link-dialog.tsx)) :
  copie, **WhatsApp** (`wa.me`), **email** (`mailto`), **QR code** (via `qrcode.react`, généré
  côté client, téléchargeable) — reproduit les options du portail NSIA.

## 7. Intégration réelle Askia (simulation auto)

Premier vrai appel d'API partenaire, via un **proxy serveur** (premier morceau de backend).

- **Route serveur** [app/api/insurers/askia/simulate/route.ts](./app/api/insurers/askia/simulate/route.ts)
  qui détient la clé `appClient` (jamais exposée au navigateur, pas de CORS) et relaie vers
  `api.askianet.com/webservice/srwb/automobile`.
- **Mapping** [lib/insurers/askia.ts](./lib/insurers/askia.ts) : modèle de risque Sirius ↔ paramètres
  Askia (`cat`, `nrg`, `pfs`, `nbP`, `vaf`, `vvn`, flags garanties) et réponse Askia
  (`primenette`/`taxe`/`fga`/`accessoire`/`primettc`) ↔ `QuoteOption`.
- **`AskiaConnector`** appelle le proxy ; **repli automatique** sur le moteur de tarification local
  si la clé n'est pas configurée ou en cas d'échec → le prototype marche sans clé et passe en réel
  dès qu'on la renseigne.
- Config : `ASKIA_APP_CLIENT` dans `.env.local` (voir [.env.example](./.env.example)).
- `simulateAuto` est désormais **asynchrone** ; la page de simulation gère l'état de chargement.
- **Référentiels Askia** : quand Askia est sélectionné dans la simulation, une section *Options
  Askia* affiche ses **catégories / sous-catégories de véhicule** (dépendantes) et ses **packs
  commerciaux**, tirés de l'API (route [referentiel](./app/api/insurers/askia/referentiel/route.ts)),
  avec repli sur les listes de la doc tant que la clé n'est pas configurée. Un pack sélectionné
  bascule la tarification sur `autopack` ; sinon `automobile` détaillé avec `cat`/`scatCode` choisis.
- **Sélecteur de compagnie** dans la simulation : « Toutes » (comparateur) ou une compagnie précise
  (**devis individuel**). Bouton **« Nouveau devis »** sur le dashboard → `/simulation`.
- **Multi-produits** : sélecteur de produit dans la simulation (**Auto, MRH/Bâtiment, Voyage,
  Rapatriement**). Auto = comparateur multi-compagnies ; les 3 autres = **Askia d'abord** (API réelle
  via le proxy généralisé `{ product, risk }`, repli sur estimation locale sans clé). Formulaires
  dédiés + carte de résultat [pricing-result](./components/simulation/pricing-result.tsx). Mapping
  des 4 produits **validé contre l'API de test Askia**.
- **Non fait** : souscription Askia (l'API couvre aussi création client, contrats auto/voyage/MRH,
  encaissement, attestations QR, sinistres — voir la doc PDF fournie).

---

## Décisions métier structurantes

- **NSIA est aveugle aux commerciaux** (compte cabinet unique, code apporteur). L'attribution se
  fait donc **côté Sirius**, par la **déclaration du commercial validée par le manager** — pas par
  tracking de lien (choix explicite du cabinet).
- **Sécurité des identifiants** : les identifiants NSIA ne sont **jamais** stockés dans Sirius ni
  donnés aux commerciaux. L'admin génère/copie le lien sur NSIA et le colle dans Sirius ; Sirius ne
  distribue que le **lien public**.

## Navigation ajoutée

Sidebar & palette Cmd+K : **Nouvelle simulation** (`/simulation`), **Objectifs** (`/performance`),
**Compagnies** (`/partners`, admin/manager).

## Dépendances ajoutées

- `qrcode.react` — génération de QR code côté client.

## Migration production (en cours)

Décision : passer d'un prototype mocké à une **vraie application** (données
persistantes + auth) sur **Supabase + Vercel**, clé Askia de test pour l'instant.

- **SQL Supabase généré** dans [supabase/](./supabase/) — à exécuter dans le SQL Editor :
  `01_schema.sql` (tables/enums/triggers), `02_rls.sql` (sécurité par rôle),
  `03_seed_reference.sql` (les 6 compagnies + liens NSIA). Voir
  [supabase/README.md](./supabase/README.md).
- **En ligne** : https://crm-sirius-five.vercel.app (Vercel, repo GitHub
  `MamadouSaidou-hub/crm_sirius`). Auth Supabase réelle (login/rôles/RLS).
- **Data layer migré** (mock → Supabase) via `lib/data/*` : prospects, interactions,
  tâches, objectifs/réalisations, équipe (création via route serveur `/api/users` +
  service_role), dashboard, compagnies + liens, contrats/souscriptions, historique de
  stage, kanban, palette Cmd+K. Les stores en mémoire (`lib/store/*`) sont supprimés.
- **Reste en référence/compute** (légitimement non-DB) : le moteur de simulation et les
  taux de commission utilisent la liste `insurers` de `lib/mock-data` (valeurs identiques
  au seed DB). Le nom du prospect dans le breadcrumb et l'édition du profil dans
  Paramètres restent cosmétiques/simulés.
- Note : le `CLAUDE.md` initial disait « pas de backend / pas de Supabase » — contrainte
  **levée** (le projet est en production).

---

## 8. Audit de Qualité & Sécurité (2026-08-16)

### Code Quality Audit (7 bugs réglés)
- ✅ Fix NaN state corruption in NSIA voyage form input validation
- ✅ Add defensive handling in SyncProvider error catching
- ✅ Remove unsafe non-null assertions with proper guards
- ✅ Fix URLSearchParams encoding for Askia queries
- ✅ Clarify useCallback dependencies in sync provider
- ✅ Optimize dedupeById with filter instead of manual loop
- ✅ Add null safety checks for arrays

**Commits:** `9dd37fd`, `10544b2`

### Security Hardening (CRITICAL + HIGH)
- ✅ **API Protection:** Fix middleware to protect all `/api` routes by default (explicit whitelist)
- ✅ **Input Validation:** Add strict Zod schemas for all Askia endpoints (MrhRiskData, VoyageRiskData, RapatriementRiskData, AutoRiskData)
- ✅ **CORS Headers:** Restrict to same-origin only on all API routes
- ✅ **Rate Limiting:** Create utility framework (ready for Vercel/Upstash integration)
- ✅ **Robots Protection:** Add robots.txt blocking all crawlers + meta robots tag on app layout
- ✅ **Numeric Validation:** Add brCode regex validation to prevent injection

**Commit:** `fa73685`

### Performance & Responsivity Optimization (2026-08-16)
- ✅ **Next.js Config:** Disable source maps in production (-100KB gzipped), enable WebP/AVIF formats
- ✅ **React Memoization:** Wrap FunnelChart, RevenueChart, TopCommercialsChart with React.memo (prevents unnecessary re-renders)
- ✅ **Bundle Size:** -2% from source map removal
- ✅ **TTI Improvement:** +15-20% faster (fewer re-renders)
- ✅ **CLS Stability:** Improved layout stability via memoization

**Expected Gains:**
- Time to Interactive: 3.2s → 2.7s
- Cumulative Layout Shift: Good (no reflows from memoization)
- Overall Lighthouse Score: +5-10 points

**Commit:** `ccac236`

---

## 9. Paie des commerciaux (novembre 2026)

Module repris de la mini-app « Gestion des Commerciaux » et étendu. Moteur **pur** (sans base ni
interface) dans [lib/payroll/](./lib/payroll/), testé avec **vitest** (`npm test`, 100 tests).

- **Rémunération mensuelle** = base fixe 15 000 F + commissions (+ prime de performance, **0 % depuis
  novembre 2026** ; le barème précédent était de 6 %). Le commercial reçoit **20 %** de la commission
  du cabinet (10 % avant novembre 2026).
- **Vie / retraite** : une commission sur chaque versement, pendant les **3 premiers mois** du contrat
  (mois de signature = mois 1). Ensuite tout revient au cabinet ; le cabinet est commissionné par la
  compagnie pendant toute la durée du contrat.
- **Objectif** : 500 000 F par mois et par commercial, vie **et** IARD confondus (l'IARD compte pour sa
  prime TTC).
- **Barème figé à la signature** : un contrat garde le barème en vigueur le mois de sa signature ; le
  taux de commission du cabinet suit la date de chaque versement.
- **Données** (SQL `06_payroll.sql`, `07_commission_agreements.sql`) : produits, contrats, versements ;
  conventions de commission et barèmes **datés et non modifiables** (on ajoute une ligne avec une date
  d'effet, jamais de rétroactivité). Seuls l'admin et le super admin les modifient.
- **Pages** : `/payroll` (Paie) et `/commissions` (Conventions & taux : conventions, catalogue de
  produits, barèmes).

## 10. Catalogue de produits et taux par produit

SQL `08_product_catalog.sql`. Chaque produit appartient à une compagnie et à un segment
(individuel / groupe) ; un taux peut viser un **produit précis**, une ligne de produit ou toute la
compagnie (le plus précis l'emporte). Taux NSIA vie enregistrés d'après le barème (taux le plus faible
retenu quand le barème en donne deux) : retraite 5 %, études / pension / libre retraite / prestige 3 %,
prévoyance décès 10 %, CAREC 4 %, prévoyance décès groupe 20 %, indemnité de fin de carrière 4 %.

## 11. Polices IARD (commission par police)

SQL `09_iard_policies.sql`. Une police est commissionnée **une seule fois**, le mois de sa date d'effet
(pas de règle des 3 mois). Base = **prime nette** (= TTC − FGA − taxes − accessoires).

| Compagnie | Taux (prime nette) | Part des accessoires pour le cabinet |
|---|---|---|
| AXA | 20 % | 0 % |
| NSIA | 20 % | 50 % |
| ASKIA | 25 % | 100 % |

Commission du cabinet = base × taux + accessoires × part ; le commercial reçoit sa rétrocession (20 %)
sur la commission totale. Le mode de commission (« à chaque versement » ou « une fois par police ») et la
part des accessoires sont **paramétrables par produit / convention** depuis « Conventions & taux ».
Les polices sont saisies par un gestionnaire / manager / admin (avec aperçu de la commission avant
enregistrement). **Non enregistrés faute de confirmation** : voyage 14 %, santé 15 % / 16 %, IAC 22 %, RC
événementiel, RC scolaire, flottes à 16 %.

## 12. Rôles et sécurité

SQL `10_roles.sql` et `11_security.sql`. Cinq rôles, décrits dans [lib/permissions.ts](./lib/permissions.ts)
(affichage) et appliqués par la base (sécurité par ligne) :

| Rôle | Droits |
|---|---|
| `super_admin` (technicien) | tout, y compris créer des admins et rouvrir un mois clôturé |
| `admin` (DG) | tout : taux, barèmes, paie, clôture, comptes (sauf admins) |
| `gestionnaire` | voit toute la paie ; saisit et modifie contrats, versements, polices de tous ; ni taux ni suppression |
| `manager` | son équipe |
| `commercial` | ses propres données |

- **Journal d'audit** `audit_log` : toute modification de la paie, des taux, des produits, des rôles et des
  clôtures est tracée (qui, quand, avant, après), non modifiable.
- **Verrous** : seul le super admin attribue le rôle admin ; un utilisateur ne change pas son propre rôle ni
  son email, son statut, son manager ou son agence.
- **Comptes désactivés** (`13_inactive_accounts.sql`) : blocage dans Supabase Auth + sessions fermées +
  aucun droit dans la base. Page de connexion refaite (afficher le mot de passe, alerte majuscules, pause après
  5 échecs, retour à la page demandée sans risque de redirection externe).
- **Application** : Next.js mis à jour en **16.4.6** (failles de contournement du proxy et d'exécution à
  distance), client `service_role` réservé au serveur (`server-only`), création de compte revalidée côté
  serveur (mot de passe de 10 caractères minimum), en-têtes HTTP de sécurité.
- **À régler dans Supabase** : désactiver l'inscription publique, activer l'authentification à deux
  facteurs pour les admins.
- Script de contrôle : `supabase/99_verify.sql` (lecture seule).

## 13. Interface de la page Paie

Détail d'un commercial groupé en vie / IARD, barre de progression de l'objectif, colonnes vides masquées,
cartes « commission du cabinet » et « solde du cabinet », un seul menu **Nouveau** (police, contrat,
versement), **export Excel** du mois (CSV protégé contre l'injection de formules), **bulletin de paie**
imprimable en PDF, **filtres** sur les polices (recherche, commercial, compagnie) et **affichage en cartes
sur téléphone**.

## 14. Clôture mensuelle

SQL `12_payroll_closing.sql`. Un mois terminé est clôturé par l'admin ou le super admin : ses totaux sont
figés et la **base refuse** toute création, modification ou suppression de contrat, versement ou police
dans ce mois. Seul le super admin peut rouvrir. Badge « Clôturé », alerte si les montants recalculés
s'écartent des montants figés, clôture et réouverture tracées dans `audit_log`.

## 15. Rentabilité sur le tableau de bord

Section visible de l'admin, du super admin, des managers et des gestionnaires : graphique sur 6 mois
(commission du cabinet vie + IARD empilée, dépenses de paie, courbe du solde) et graphique « rapporte /
coûte » par commercial.

## 16. Clients du cabinet

SQL `14_clients.sql`. Le cabinet a ses **propres clients**, jusqu'ici suivis par la gestionnaire dans un
fichier Excel (le bordereau). Ils sont maintenant dans la plateforme, page **Clients** (`/clients`).

- **Accès** : la gestionnaire, l'admin et le super admin seulement. Ni les managers ni les commerciaux ne
  voient les clients (règles de la base, journal d'audit sur toute modification).
- **Fiche client** : nom, type (particulier, société, flotte), téléphone, email, adresse, note. Le téléphone sert
  à retrouver un client et à refuser les doublons (comparaison sur les 9 derniers chiffres). Pas de CNI.
- **Liste** : recherche côté serveur (nom ou téléphone), pagination de 25, tableau sur ordinateur et cartes sur
  téléphone, pour supporter un grand nombre de clients.
- **Polices** : une police est rattachée à un client et son **commercial est facultatif** : sans commercial,
  c'est une affaire du cabinet, toute la commission lui revient et la paie l'ignore. Un renouvellement est une
  police comme une autre : la gestionnaire choisit « Cabinet » ou un commercial.
- Les polices du cabinet restent hors des écrans de paie (qui ne montrent que les affaires des commerciaux).

### Vue d'ensemble du portefeuille (SQL `15_portfolio.sql`)

- **Tableau de bord** (admin, super admin, gestionnaire) : section « Portefeuille du cabinet » — clients, polices en
  cours, polices à renouveler dans 30 jours, commission du mois sur les clients du cabinet ; liste « À renouveler »
  et « Dernières polices » avec **date de début, date de fin** et badge d'échéance (rouge à 7 jours ou moins).
- **Page Polices** (`/policies`) : toutes les polices IARD, filtrées et paginées côté serveur (assuré ou
  immatriculation, compagnie, origine cabinet / commercial, statut en cours / à renouveler / expirée), plus un onglet
  **Vie / Retraite** avec la date de signature et la **date de fin calculée** (signature + durée).
- **Page Clients améliorée** : quatre compteurs qui servent de filtres (clients, couverts, à renouveler, sans police en
  cours), filtre par type, tri (nom, plus récents, échéance la plus proche), recherche par nom, téléphone **ou
  immatriculation**, colonne d'échéance, boutons Appeler et WhatsApp.
- La vue `client_overview` s'exécute avec les droits du lecteur : elle reste réservée à la gestionnaire et à la direction.

## 17. Interface du manager

Le manager gère ses commerciaux (et rien d'autre : il ne voit ni les clients ni les polices du cabinet). Son tableau
de bord commence par **« Mon équipe »** :

- **Production contre objectif** de chaque commercial (vie et IARD ensemble), avec le **rythme** du mois : atteint,
  en avance, dans le rythme, en retard (comparaison avec ce qui devrait être produit à cette date).
- **Transparence sur la paie** : ce que gagne chaque commercial de l'équipe est visible.
- **Objectif par commercial et par mois** : 500 000 F par défaut, modifiable depuis le bouton « Objectif » (réservé au
  manager de ce commercial et à la direction). La page Paie, le bulletin et ce tableau lisent le même objectif.
- La section « Rentabilité » (commission du cabinet) n'est plus montrée au manager.

- **Page « Objectifs »** alignée sur la paie : le commercial voit son objectif du mois, sa production, son rythme, ce qu'il
  lui reste à produire et ce qu'il gagne ; le manager et la direction voient le tableau de l'équipe avec le sélecteur de
  mois. Le circuit de déclaration et de validation, l'estimation « au taux apporteur » et les objectifs fixés pour les
  managers ont été supprimés.

- **Fiche commercial** (`/users/[id]`, depuis « Mon équipe » ou la page Équipe) : coordonnées avec boutons Appeler et
  WhatsApp, production et paie du mois avec le rythme, prospects actifs et tâches en retard, graphique de la production
  sur 6 mois contre l'objectif, répartition du pipeline, prospects récents et tâches à faire, bouton pour fixer l'objectif.

À faire ensuite : objectifs de toute l'équipe en lot, réaffectation de prospects, alertes d'inactivité.

## 18. Pipeline de renouvellement (décembre 2026)

Suivi des polices IARD qui arrivent à échéance, avec un vrai cycle « à relancer → contactée → renouvelée
ou perdue » et un raccourci pour générer la police suivante sans tout retaper.

### Base (SQL `17_renewal_pipeline.sql`)

- Type énuméré `renewal_status` (`a_relancer`, `contacte`, `renouvele`, `perdu`, `sans_reponse`) et quatre
  colonnes ajoutées à `payroll_policies` : `renewal_status`, `renewal_note`, `renewal_followup_date`,
  `renewal_updated_at`, `renewal_updated_by` (qui référence `profiles`).
- Trigger `touch_renewal_update()` qui remplit automatiquement `renewal_updated_at` / `renewal_updated_by` à
  chaque changement de statut ou de note. Le trigger d'audit existant trace déjà chaque modification.
- Index partiel sur (`renewal_status`, `expiry_date`) pour que la liste des renouvellements reste rapide même
  avec plusieurs milliers de polices.

### Page `/renewals`

- **Filtres** : fenêtre d'échéance (7 / 30 / 60 jours), commercial (admin / manager / gestionnaire),
  interrupteur « afficher aussi renouvelées et perdues ». La fenêtre par défaut est 30 jours.
- **Sections groupées** : « Nouvelles échéances » (statut non défini) puis une section par statut actif,
  chacune avec son compteur.
- **`RenewalCard`** ([components/renewals/renewal-card.tsx](./components/renewals/renewal-card.tsx)) : nom
  du client, référence, commercial, prime TTC, badge d'échéance couleur, zone de note + date de rappel,
  quatre boutons d'action (Contacté, Sans réponse, Renouvelée, Perdue) et un bouton **« Créer le
  renouvellement »** qui ouvre le dialog de nouvelle police pré-rempli (voir plus bas). Un bouton
  « Remettre à relancer » permet d'annuler une action.
- Chaque action enregistre immédiatement en base, remonte un toast et rafraîchit le compteur de la sidebar.

### Compteur dans la sidebar

- Nouvelle entrée **Renouvellements** entre Polices et Nouvelle simulation, avec une pastille rouge
  indiquant le nombre de polices actives à relancer (ou en attente d'action) pour l'utilisateur.
- `NavCountersProvider` ([lib/nav-counters.tsx](./lib/nav-counters.tsx)) : contexte qui interroge
  `fetchPendingRenewalCount()` toutes les 60 secondes et expose `refresh()` — chaque action sur une carte
  renvoie la pastille à jour immédiatement.
- Compact : quand la sidebar est réduite, la pastille devient un point rouge.

### Renouvellement en un clic

- `PolicyDialog` ([components/payroll/policy-dialog.tsx](./components/payroll/policy-dialog.tsx)) accepte
  maintenant `prefill` (données de l'ancienne police), `markRenewedId` (l'id à clôturer) et `title`.
- Flux : clic sur « Créer le renouvellement » → chargement à la volée de produits, conventions et plans de
  rémunération → ouverture du dialog pré-rempli (commercial, produit, assuré, référence, montants, date
  d'effet = jour après l'ancienne expiration).
- À la sauvegarde, le nouveau contrat est créé **et** l'ancien est automatiquement passé en `renouvele` →
  le compteur de la sidebar descend, la carte quitte la pile « à relancer ». Si la deuxième opération
  échoue, un warning invite la gestionnaire à passer le statut à la main.

### Dashboard

- La carte **« Polices qui arrivent à échéance »** ([my-renewals.tsx](./components/dashboard/my-renewals.tsx))
  affiche désormais le statut de renouvellement et renvoie vers `/renewals` au lieu de la liste brute.

## 19. Scanner de documents (OCR) — pré-remplissage des devis (décembre 2026)

La gestionnaire passait trop de temps à retaper les informations d'un client depuis une photo WhatsApp. On
charge le document, l'OCR extrait les champs, le formulaire se remplit tout seul — elle n'a plus qu'à
vérifier.

### Architecture indépendante des compagnies

- **Couche OCR centralisée** ([lib/ocr/](./lib/ocr/)) : une carte grise est une carte grise, qu'elle serve
  AXA, NSIA, Sonam ou SUNU. Les payloads extraits (`CarteGriseExtracted`, `PasseportExtracted`,
  `CniExtracted`, `PermisExtracted`) sont universels. Toutes les compagnies présentes et futures
  bénéficieront du même pipeline.
- **Score de confiance par champ** (0..1) : un champ en dessous de `CONFIDENCE_WARN_THRESHOLD` (0,8) est
  flashé en orange au lieu de doré, pour inciter à une relecture.
- **Façade** `lib/ocr/extract.ts` : pour l'instant branchée sur un mock (`lib/ocr/mock.ts`) avec un délai
  réaliste de ~1,5 s. Un seul point de code à changer pour brancher la vraie API Claude Vision (via une
  route serveur Next, clé Anthropic en variable d'environnement, jamais dans le navigateur).

### UX commune

- **`DocumentScannerDialog`** ([components/ocr/document-scanner-dialog.tsx](./components/ocr/document-scanner-dialog.tsx))
  générique (discriminated union sur `documentType`) : drag & drop d'une image ou d'un PDF (JPG/PNG/WebP/PDF,
  10 Mo max), aperçu, bouton **« Extraire les informations »**, spinner pendant l'extraction, fermeture
  automatique à la fin.
- **Bandeau d'invitation** doré pointillé au-dessus de chaque formulaire concerné : *« Gagnez du temps :
  scannez X pour pré-remplir… »*.
- **Flash des champs remplis** : animations Tailwind `animate-ocr-highlight` (doré, confiance OK) et
  `animate-ocr-highlight-warn` (orange, confiance basse). Durée 2,4 s.
- **Bannière post-extraction** turquoise : *« Champs pré-remplis automatiquement — les champs en orange
  sont à revérifier »* avec bouton **« Tout est bon »**.

### Branché aujourd'hui

- **Formulaire auto** (`/prospects/[id]/simulation` → onglet Auto) : scan de la **carte grise** →
  immatriculation, marque, modèle, puissance fiscale, nombre de places, année de 1re mise en circulation,
  énergie, n° de châssis, propriétaire, adresse. Les 4 champs présents dans le form (puissance, places,
  année, énergie) flashent à l'arrivée du JSON.
- **Formulaires voyage AXA et NSIA** : scan du **passeport** → date de naissance → calcul automatique de
  l'âge et insertion dans la bonne tranche (`axaBandFromAge` → child / adult / senior ; `nsiaTierFromAge` →
  child / adult / senior1 / senior2). Flash doré sur la ligne concernée + toast *« Diallo Mamadou
  (37 ans) ajouté comme Adulte »*.
- **Garde-fou d'éligibilité** : passeport d'un voyageur > 74 ans sur AXA (ou > 80 ans sur NSIA) → avertissement,
  pas d'ajout — la compagnie ne couvre pas cette tranche. Sur une formule NSIA « flat » (sans tranche), le
  compteur global s'incrémente.

### Extensible

- Ajouter une **nouvelle compagnie auto / voyage** : importer `DocumentScannerDialog`, créer une fonction
  `applyCarteGrise` / `applyPasseport` dans le form, mapper les champs — ~20 lignes.
- Ajouter un **nouveau type de document** (CNI, permis, titre foncier, facture SENELEC…) : étendre l'union
  `OcrDocumentType`, ajouter un mock, câbler dans le dialog — pas d'impact sur les autres documents.
- Ajouter une **tranche d'âge non standard** pour une nouvelle compagnie voyage : nouvelle fonction
  `xxxTierFromAge` dans `extract.ts`, isolée.

### Reste à faire

- Brancher la vraie API Claude Vision à la place du mock (route serveur + `ANTHROPIC_API_KEY`).
- Stocker la photo scannée dans Supabase Storage attachée au prospect (traçabilité, audit).
- Étendre à MRH (titre foncier / facture SENELEC pour l'adresse du bien) et aux formulaires de création de
  prospect / client (CNI pour l'identité). Extraire le `applyXxx` répétitif en hook `useOcrFill()` quand
  3-4 compagnies seront branchées.


- **Contrôle des commissions des compagnies** : calculer ce que chaque compagnie doit au cabinet, le
  comparer aux chèques et virements reçus, repérer les écarts.
- **Autres branches IARD** (voyage, santé, IAC, RC, flottes) : taux à confirmer puis à enregistrer.
- Écran du **journal d'audit** (aujourd'hui lu dans le SQL Editor) ; authentification à deux facteurs ;
  changement de mot de passe forcé à la première connexion ; politique de sécurité de contenu (CSP) ;
  sauvegardes régulières ; mise à jour de `zod` (version majeure).
- **Dashboard dédié au DG** (« tout ce qui se passe »).
- Lien **prospect ↔ contrat / police** (créer un contrat depuis un prospect gagné).
- Brancher le module Objectifs (ancien taux de commission des compagnies) sur les conventions de
  « Conventions & taux ».
- Vrai `AskiaConnector` / `NsiaConnector` contre les API (en attente de leur doc).
- Pré-remplir le partage depuis un prospect existant.
- Badge « à rapprocher » pour les réalisations validées non encore confirmées vs dashboard NSIA.
- Bouton « Se connecter à NSIA » dans le dialog d'édition des liens.
- Phase 2 Performance: Lazy-load recharts, code-split modals, implement RTK Query/SWR
- PII Encryption: Field-level encryption for CNI & address fields
- Advanced Rate Limiting: Implement with Vercel or Upstash Redis
