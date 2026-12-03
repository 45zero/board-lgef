-- Enquêtes RH anonymes (option par enquête, Effectif → Enquêtes → Gérer).
--
-- Une enquête anonyme n'enregistre JAMAIS l'auteur d'une réponse :
-- 1. hr_survey_responses.user_id devient facultatif : NULL pour une enquête anonyme. On garde seulement
--    la direction et le N+1 direct du moment (direction, team_id) pour les statistiques par groupe,
--    affichées à partir de 5 réponses ; l'heure de réponse n'est pas gardée (midi du jour).
-- 2. hr_survey_participation : qui a répondu à quelle période, SANS lien avec la réponse — empêche de
--    répondre deux fois et donne le taux de participation.
-- 3. hr_surveys.anonymous : l'option ; figée dès la première réponse (règle dans les server actions).
--
-- Droits : RLS activée sans règle permissive, comme les autres tables hr_* (tout passe par
-- src/app/actions/hr-surveys.ts). Ajouts seulement : les réponses existantes ne changent pas.

begin;

alter table public.hr_surveys add column if not exists anonymous boolean not null default false;

alter table public.hr_survey_responses alter column user_id drop not null;
alter table public.hr_survey_responses add column if not exists direction text;
alter table public.hr_survey_responses add column if not exists team_id uuid references public.profiles(id) on delete set null;
create index if not exists hr_survey_responses_team_idx on public.hr_survey_responses (team_id) where user_id is null;

create table if not exists public.hr_survey_participation (
  survey_id uuid not null references public.hr_surveys(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  period date not null,
  primary key (survey_id, user_id, period)
);
create index if not exists hr_survey_participation_user_idx on public.hr_survey_participation (user_id);
alter table public.hr_survey_participation enable row level security;

commit;
