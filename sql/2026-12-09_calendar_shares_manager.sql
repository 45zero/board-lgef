-- Calendrier : le N+1 partage l'agenda d'un N-1 avec quelqu'un d'autre — seulement avec l'accord du N-1.
--
-- 1. profiles.calendar_share_by_manager : accord du N-1 (Paramètres → Calendrier), non par défaut.
--    Écrit par l'action serveur setMyCalendarConsent (clé de service) ; le retirer supprime les partages
--    faits par la hiérarchie.
-- 2. calendar_shares.shared_by : qui a créé le partage (le propriétaire lui-même, ou son N+1, N+2…).
--    Les partages du N+1 sont créés par l'action serveur setReportCalendarShares, après contrôle
--    (« est mon N-1 » et accord donné). Le propriétaire peut toujours les retirer ; celui qui les a
--    créés aussi.
-- Jamais les événements Perso (privés pour tout le monde) : voir getPeopleEvents.

begin;

alter table public.profiles add column if not exists calendar_share_by_manager boolean not null default false;

alter table public.calendar_shares add column if not exists shared_by uuid references public.profiles (id) on delete set null;
update public.calendar_shares set shared_by = owner_id where shared_by is null;

drop policy if exists calendar_shares_select on public.calendar_shares;
create policy calendar_shares_select on public.calendar_shares for select to authenticated
  using ((select auth.uid()) in (owner_id, viewer_id, shared_by));

drop policy if exists calendar_shares_insert on public.calendar_shares;
create policy calendar_shares_insert on public.calendar_shares for insert to authenticated
  with check (owner_id = (select auth.uid()) and coalesce(shared_by, owner_id) = owner_id);

drop policy if exists calendar_shares_delete on public.calendar_shares;
create policy calendar_shares_delete on public.calendar_shares for delete to authenticated
  using ((select auth.uid()) in (owner_id, shared_by));

commit;
