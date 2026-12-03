-- Message de l'événement et dépôt de médias ouverts à tous (signalement du 03/12/2026).
--
-- Constat :
--   a. Depuis sql/2026-11-20_events_edition_restreinte.sql, seuls l'organisateur, le pôle et la
--      coordination médias peuvent modifier un événement. Le « Message (optionnel) » de la fiche est une
--      colonne de l'événement (organizer_message) : les autres ne pouvaient plus l'enregistrer.
--   b. Le dépôt « Facture ou média » de la barre du haut n'acceptait les photos / vidéos que des
--      publicateurs (module Audiovisuel, 9 comptes sur 91) ou des participants de l'événement
--      (sql/2026-11-20_tables_ouvertes.sql). Les frais sont déjà ouverts à tous.
--
-- 1. set_event_message(événement, message) : tout compte connecté du board (pas FIEF) peut écrire le
--    message d'un événement qu'il peut voir — ce champ seulement, rien d'autre. Un événement Perso reste
--    réservé à son auteur (type « kanban » en base, comme ev_perso_owner_only).
-- 2. event_files : chacun peut déposer un média sur n'importe quel événement (hors Perso d'un autre),
--    en son nom (uploaded_by vaut auth.uid() par défaut). Modification / suppression : inchangées.
-- 3. media_publications : chacun peut proposer une publication « À publier » en son nom (created_by).
--    La publication sur les réseaux reste réservée aux publicateurs (centre de publication).
--
-- Retour arrière :
--   drop function public.set_event_message(uuid, text);
--   drop policy ef_insert_board_members on public.event_files;
--   drop policy mp_insert_board_members on public.media_publications;

begin;

create or replace function public.set_event_message(p_event uuid, p_message text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or public.is_fief_account() then
    return false;
  end if;
  update events
     set organizer_message = nullif(btrim(left(coalesce(p_message, ''), 5000)), '')
   where id = p_event
     and (event_type is distinct from 'kanban' or created_by = v_uid);
  return found;
end;
$$;

revoke all on function public.set_event_message(uuid, text) from public, anon;
grant execute on function public.set_event_message(uuid, text) to authenticated;

drop policy if exists ef_insert_board_members on public.event_files;
create policy ef_insert_board_members on public.event_files for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and not (select public.is_fief_account())
    and exists (
      select 1 from public.events e
       where e.id = event_id
         and (e.event_type is distinct from 'kanban' or e.created_by = (select auth.uid()))
    )
  );

drop policy if exists mp_insert_board_members on public.media_publications;
create policy mp_insert_board_members on public.media_publications for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and status = 'to_publish'
    and not (select public.is_fief_account())
  );

commit;
