-- Dossiers salariés et entretiens (module Effectif → « Mon espace », « Mes N-1 », « Tout l'effectif »).
--
-- 1. hr_profiles : fiche RH d'une personne (poste, direction, catégorie, dates) — reprise dans les
--    comptes rendus d'entretien.
-- 2. hr_documents : documents du dossier, rangés par année — documents permanents (pièce d'identité,
--    permis, contrat, RIB…), fiches de paie (année + mois), autres documents. Fichiers dans le DRIVE DU
--    BOARD (rien dans Supabase Storage) : Dossiers salariés / <personne> / <année> / … — jamais
--    partagés, servis par /api/hr/file après contrôle des droits (src/lib/hr/storage.ts).
-- 3. hr_interviews : entretiens annuels et professionnels (mêmes rubriques que les fiches Excel
--    « COMPTE RENDU D'ENTRETIEN ANNUEL / PRO »), circuit : brouillon du N+1 → signature du salarié →
--    signature du N+1 → signé (verrouillé, PDF rangé dans le Drive : pdf_file_ref).
-- 4. Accès RH : nouvelle spécialité « access-rh » (case « Accès RH (dossiers salariés) » dans la fiche
--    utilisateur) : voit et alimente le dossier de tout l'effectif (fiches de paie comprises).
-- 5. Types de notification « hr_interview » (entretien à signer, signé…) et « hr_document » (nouvelle
--    fiche de paie, document ajouté au dossier).
--
-- Droits : RLS activée SANS aucune règle sur les trois tables — ni anon ni authenticated n'y lisent
-- ou n'écrivent ; tout passe par les server actions (client service) qui vérifient : la personne
-- elle-même, sa chaîne hiérarchique (N+1, N+2… : documents permanents et entretiens, pas les fiches de
-- paie), les comptes « Accès RH ». Les administrateurs n'ont PAS d'accès automatique.
-- Ajouts seulement : aucune table, donnée ou règle existante modifiée.

-- ALTER TYPE … ADD VALUE ne peut pas être utilisé dans la transaction qui l'ajoute : à part.
alter type public.notification_type add value if not exists 'hr_interview';
alter type public.notification_type add value if not exists 'hr_document';

begin;

/* ---------- 4. Spécialité « Accès RH » ---------- */

insert into public.specialties (slug, label, domain)
select 'access-rh', 'Accès RH (dossiers salariés)', 'technician'
where not exists (select 1 from public.specialties where slug = 'access-rh');

/* ---------- 1. Fiche RH ---------- */

create table if not exists public.hr_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  job_title text,
  direction text,
  category text,
  job_since date,
  category_since date,
  contract_type text,
  hired_on date,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.hr_profiles enable row level security;

/* ---------- 2. Documents ---------- */

create table if not exists public.hr_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('permanent', 'paie', 'autre')),
  -- Documents permanents : cni, passeport, permis, contrat, avenant, rib, carte_vitale, diplome, titre_sejour, autre.
  kind text,
  title text not null,
  year int not null check (year between 1990 and 2100),
  month int check (month between 1 and 12),
  -- Fichier dans le Drive du board (id), posé quand l'envoi est confirmé.
  file_ref text unique,
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  -- false : envoi commencé mais pas confirmé — jamais affiché.
  ready boolean not null default false,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists hr_documents_user_idx on public.hr_documents (user_id, year desc);
alter table public.hr_documents enable row level security;

/* ---------- 3. Entretiens ---------- */

create table if not exists public.hr_interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('annuel', 'pro')),
  year int not null check (year between 2000 and 2100),
  interviewer_id uuid references public.profiles(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'employee', 'manager', 'done')),
  interview_date date,
  convocation_date date,
  -- Réponses du formulaire (voir src/lib/hr/forms.ts) et identité figée à l'envoi.
  data jsonb not null default '{}'::jsonb,
  -- Demande de modification du salarié (retour au brouillon), effacée au renvoi.
  change_request text,
  sent_at timestamptz,
  -- { name, image (PNG data URL), signed_at, hash } — hash : empreinte SHA-256 du contenu signé.
  employee_signature jsonb,
  manager_signature jsonb,
  completed_at timestamptz,
  -- PDF du compte rendu signé, déposé dans le Drive du board (id).
  pdf_file_ref text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists hr_interviews_user_idx on public.hr_interviews (user_id, year desc);
create index if not exists hr_interviews_interviewer_idx on public.hr_interviews (interviewer_id) where status <> 'done';
alter table public.hr_interviews enable row level security;

commit;

-- Appliqué le 02/12/2026 avec l'accord de Giovanni, puis accès au module Effectif ouvert « à ceux de
-- droit » (réglable dans Paramètres → Modules ; les administrateurs le voient toujours) : salariés,
-- comptes Accès RH et N+1 du moment (un nouveau N+1 est à ajouter dans la liste des personnes).
update public.module_access
set everyone = false,
    specialty_slugs = array['tech-salarie', 'access-rh'],
    include_user_ids = (select coalesce(array_agg(distinct manager_id), '{}') from public.profile_managers where manager_id is not null),
    updated_at = now()
where module_id = 'effectif';
