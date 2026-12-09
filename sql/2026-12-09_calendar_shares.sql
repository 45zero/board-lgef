-- Calendrier : agendas partagés.
--
-- Chacun peut partager son agenda (les événements où il est sollicité ; jamais ses événements Perso,
-- privés pour tout le monde) avec
-- les personnes de son choix. Son N+1 (et toute sa hiérarchie au-dessus) le voit déjà, sans ligne ici :
-- c'est la section « Calendriers N-1 » de la colonne du calendrier.
--
-- Lecture des événements d'un autre : action serveur getPeopleEvents (src/app/actions/calendar-people.ts),
-- qui vérifie « est mon N-1 » ou « m'a partagé son agenda » avant de lire avec la clé de service.
-- Ici, seulement qui partage avec qui :
--   - le propriétaire ajoute / retire ses partages (owner_id = soi) ;
--   - chacun lit les lignes qui le concernent (les siennes, ou celles qu'on lui a partagées).
-- Comptes FIEF : exclus par la cloison automatique (event trigger de 2026-11-13_fief_cloison.sql).

begin;

create table if not exists public.calendar_shares (
  owner_id uuid not null references public.profiles (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, viewer_id),
  check (owner_id <> viewer_id)
);

create index if not exists calendar_shares_viewer_idx on public.calendar_shares (viewer_id);

alter table public.calendar_shares enable row level security;

drop policy if exists calendar_shares_select on public.calendar_shares;
create policy calendar_shares_select on public.calendar_shares for select to authenticated
  using ((select auth.uid()) in (owner_id, viewer_id));

drop policy if exists calendar_shares_insert on public.calendar_shares;
create policy calendar_shares_insert on public.calendar_shares for insert to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists calendar_shares_delete on public.calendar_shares;
create policy calendar_shares_delete on public.calendar_shares for delete to authenticated
  using (owner_id = (select auth.uid()));

grant select, insert, delete on public.calendar_shares to authenticated;

commit;
