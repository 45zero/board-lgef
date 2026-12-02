-- Enquêtes de satisfaction RH (module Effectif → onglet « Enquêtes »).
--
-- 1. hr_surveys : enquêtes créées par les comptes Accès RH — questions (étoiles, smileys, choix,
--    texte libre), public (salariés ou tous les utilisateurs), récurrence (une fois, chaque jour,
--    chaque semaine, chaque mois : « météo du jour »…), dates d'ouverture et de clôture.
-- 2. hr_survey_responses : une réponse par personne et par période (jour, semaine, mois ou unique),
--    note moyenne (1 à 5) des questions notées pour les statistiques. Rangées dans le dossier du
--    salarié : visibles par la personne, sa hiérarchie (N+1, N+2…) et les RH — PAS anonymes, c'est
--    affiché au moment de répondre.
-- 3. Type de notification « hr_survey » (nouvelle enquête à remplir).
--
-- Droits : RLS activée SANS règle (comme les dossiers salariés) : tout passe par les server actions
-- (src/app/actions/hr-surveys.ts) qui vérifient les droits. Ajouts seulement.

alter type public.notification_type add value if not exists 'hr_survey';

begin;

create table if not exists public.hr_surveys (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  -- [{ id, type: stars|smileys|choice|text, label, options?, required }]
  questions jsonb not null default '[]'::jsonb,
  audience text not null default 'salaries' check (audience in ('salaries', 'all')),
  recurrence text not null default 'once' check (recurrence in ('once', 'daily', 'weekly', 'monthly')),
  starts_on date not null default current_date,
  ends_on date,
  active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.hr_surveys enable row level security;

create table if not exists public.hr_survey_responses (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.hr_surveys(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  -- Période répondue : jour (quotidienne), lundi (hebdomadaire), 1er du mois (mensuelle), ouverture (unique).
  period date not null,
  answers jsonb not null default '{}'::jsonb,
  score numeric(3, 2) check (score between 1 and 5),
  created_at timestamptz not null default now(),
  unique (survey_id, user_id, period)
);
create index if not exists hr_survey_responses_survey_idx on public.hr_survey_responses (survey_id, period);
create index if not exists hr_survey_responses_user_idx on public.hr_survey_responses (user_id, period desc);
alter table public.hr_survey_responses enable row level security;

commit;
