-- FIEF : photo de couverture de la page d'une membre (bandeau au-dessus de sa photo de profil).
-- Fichier dans le Drive du board (FIEF / Couvertures) ; cover_path garde son identifiant, comme avatar_path.
-- Les deux colonnes ne s'écrivent que côté serveur (routes /api/fief/avatar et /api/fief/cover, clé
-- service) : la garde fief_members_guard empêche désormais une membre de les modifier directement,
-- sinon elle pourrait y mettre l'identifiant de n'importe quel fichier du Drive et le lire par la route.
-- Rien d'autre ne change : la page Profil n'écrit que bio, phone et show_phone.

begin;

alter table public.fief_members add column if not exists cover_path text;

create or replace function public.fief_members_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is null or public.fief_is_manager() then
    return new;
  end if;
  if new.user_id is distinct from old.user_id
     or new.application_id is distinct from old.application_id
     or new.email is distinct from old.email
     or new.first_name is distinct from old.first_name
     or new.last_name is distinct from old.last_name
     or new.birth_date is distinct from old.birth_date
     or new.club_number is distinct from old.club_number
     or new.club_name is distinct from old.club_name
     or new.status is distinct from old.status
     or new.status_reason is distinct from old.status_reason
     or new.approved_by is distinct from old.approved_by
     or new.joined_at is distinct from old.joined_at
     or new.avatar_path is distinct from old.avatar_path
     or new.cover_path is distinct from old.cover_path then
    raise exception 'Seule l''équipe FIEF peut modifier ces informations.' using errcode = '42501';
  end if;
  return new;
end
$$;

commit;
