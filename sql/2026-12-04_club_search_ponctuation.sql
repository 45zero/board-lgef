-- Recherche de club (FIEF /adhesion et déclaration de tournoi /tournoi) : la ponctuation et les espaces
-- ne comptent plus. « AS Musau », « as musau », « A.S. Musau » et « A.S MUSAU » trouvent le même club.
-- Clé de recherche = fief_fold (minuscules, sans accents) puis on ne garde que lettres et chiffres.
-- fief_fold lui-même n'est pas modifié. Résultats, colonnes et droits d'exécution inchangés.

begin;

create or replace function public.fief_search_key(t text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select regexp_replace(public.fief_fold(t), '[^a-z0-9]', '', 'g')
$$;

create or replace function public.fief_club_search(q text, max_rows int default 20)
returns table (club_number text, club_name text, city text)
language sql
stable
security definer
set search_path = public
as $$
  with clubs as (
    select distinct on (m.club_number)
           m.club_number, m.club, m.city
    from public.registration_contact_list_members m
    where m.club_number is not null and m.club is not null
    order by m.club_number, m.created_at desc
  ), k as (
    select public.fief_search_key(q) as key
  )
  select c.club_number, c.club, c.city
  from clubs c, k
  where length(k.key) >= 2
    and (public.fief_search_key(c.club) like '%' || k.key || '%'
         or public.fief_search_key(c.city) like k.key || '%'
         or c.club_number = trim(q))
  order by (public.fief_search_key(c.club) like k.key || '%') desc, c.club
  limit least(greatest(coalesce(max_rows, 20), 1), 50)
$$;

create or replace function public.tournament_club_search(q text, max_rows int default 12)
returns table (club_number text, club_name text, city text, district_code text, district_name text)
language sql
stable
security definer
set search_path = public
as $$
  with k as (select public.fief_search_key(q) as key)
  select c.club_number, c.name, c.city, d.code, d.short_name
  from public.tournament_clubs c
  cross join k
  left join public.tournament_districts d on d.code = c.district_code
  where c.active
    and length(k.key) >= 2
    and (public.fief_search_key(c.name) like '%' || k.key || '%'
         or public.fief_search_key(c.city) like k.key || '%'
         or c.club_number = trim(q))
  order by (public.fief_search_key(c.name) like k.key || '%') desc, c.name
  limit least(greatest(coalesce(max_rows, 12), 1), 30)
$$;

revoke execute on function public.fief_club_search(text, int) from public;
grant execute on function public.fief_club_search(text, int) to anon, authenticated;
revoke execute on function public.tournament_club_search(text, int) from public;
grant execute on function public.tournament_club_search(text, int) to anon, authenticated;

commit;
