-- Centre de publication : doublon dans « À publier » quand un média est déposé depuis le tableau de bord
-- par quelqu'un qui ne publie pas (« proposition »).
--
-- Le déclencheur queue_event_media_for_publication met chaque photo/vidéo ajoutée à un événement dans
-- « À publier » (fiche automatique, created_by null). Quand la publication est créée depuis le centre ou
-- le tableau de bord, le board crée sa propre fiche puis retire la fiche automatique
-- (claimFilesForPublication). Les membres de l'équipe de publication en ont le droit ; un déposant
-- ordinaire non (mp_delete : admin, module audiovisuel ou créateur), d'où le doublon.
--
-- Cette fonction retire ces fiches automatiques pour le compte de celui qui vient de créer la publication,
-- avec des garde-fous stricts :
--   - l'appelant doit être le créateur de la publication (ou admin / module audiovisuel) ;
--   - les fichiers indiqués doivent tous appartenir à cette publication ;
--   - ne sont supprimées que les fiches « À publier », automatiques (created_by null), sans média autonome,
--     dont TOUS les fichiers sont compris dans la publication — rien d'autre n'est touché.
-- Aucune table, colonne ni règle d'accès existante n'est modifiée.

begin;

create or replace function public.claim_publication_files(p_publication uuid, p_file_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  n integer;
begin
  if uid is null or p_file_ids is null or cardinality(p_file_ids) = 0 then
    return 0;
  end if;

  if not exists (
    select 1 from public.media_publications p
    where p.id = p_publication
      and p.file_ids @> p_file_ids
      and (p.created_by = uid
           or public.is_admin_or_super(uid)
           or public.can_see_module(uid, 'audiovisuel'))
  ) then
    return 0;
  end if;

  delete from public.media_publications m
  where m.id <> p_publication
    and m.status = 'to_publish'
    and m.created_by is null
    and coalesce(jsonb_array_length(case when jsonb_typeof(m.media) = 'array' then m.media end), 0) = 0
    and cardinality(m.file_ids) > 0
    and m.file_ids <@ p_file_ids;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.claim_publication_files(uuid, uuid[]) from public, anon;
grant execute on function public.claim_publication_files(uuid, uuid[]) to authenticated;

commit;
