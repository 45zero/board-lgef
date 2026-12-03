-- Annuaires (registration_contact_list_members, ~21 600 fiches dont 18 000 dans « Fief ») : fin des lenteurs.
--
-- Mesuré le 03/12 (admin connecté) : une page de 1000 fiches = 1,4 s, un simple comptage = 1,3 s,
-- ouvrir l'annuaire Fief (19 pages) ≈ 25 s. Cause : la règle d'accès appelait has_role(auth.uid(), …)
-- pour CHAQUE ligne (fonction non « stable » : Postgres ne peut pas la mettre en cache).
--
-- 1. Règles d'accès réécrites À L'IDENTIQUE (mêmes rôles : admin, super_user, réseau salarié) mais
--    avec (select …) : évaluées une fois par requête au lieu d'une fois par ligne. Même chose pour
--    event_registration_recipients (même règle, se remplit à partir des annuaires).
-- 2. Index pour les tris utilisés par les écrans (plus de tri sur disque à chaque page).
-- 3. Colonne `search` (club, n°, nom, emails, mobile, ville, sans accents, en minuscules) tenue à jour
--    par Postgres + index trigramme : la recherche se fait dans la base, la liste n'affiche que 200 fiches.
-- 4. bulk_update_contact_list_members(jsonb) : un réimport Excel met à jour les fiches par lots de 500
--    au lieu d'une requête par fiche. SECURITY INVOKER : les règles d'accès s'appliquent comme avant.
--
-- Rien n'est supprimé : aucune donnée, aucune colonne. Le format des Excel ne change pas.

begin;

-- 1. Règles d'accès -----------------------------------------------------------------------------

drop policy if exists "reg_contact_list_members_all" on public.registration_contact_list_members;
create policy "reg_contact_list_members_all" on public.registration_contact_list_members
  to authenticated
  using (
    (select public.has_role((select auth.uid()), 'admin'::text))
    or (select public.has_role((select auth.uid()), 'super_user'::text))
    or (select exists (
      select 1 from public.profile_specialties ps join public.specialties s on s.id = ps.specialty_id
      where ps.user_id = (select auth.uid()) and s.slug = 'tech-salarie'))
  )
  with check (
    (select public.has_role((select auth.uid()), 'admin'::text))
    or (select public.has_role((select auth.uid()), 'super_user'::text))
    or (select exists (
      select 1 from public.profile_specialties ps join public.specialties s on s.id = ps.specialty_id
      where ps.user_id = (select auth.uid()) and s.slug = 'tech-salarie'))
  );

drop policy if exists "registration_recipients_all" on public.event_registration_recipients;
create policy "registration_recipients_all" on public.event_registration_recipients
  to authenticated
  using (
    (select public.has_role((select auth.uid()), 'admin'::text))
    or (select public.has_role((select auth.uid()), 'super_user'::text))
    or (select exists (
      select 1 from public.profile_specialties ps join public.specialties s on s.id = ps.specialty_id
      where ps.user_id = (select auth.uid()) and s.slug = 'tech-salarie'))
  )
  with check (
    (select public.has_role((select auth.uid()), 'admin'::text))
    or (select public.has_role((select auth.uid()), 'super_user'::text))
    or (select exists (
      select 1 from public.profile_specialties ps join public.specialties s on s.id = ps.specialty_id
      where ps.user_id = (select auth.uid()) and s.slug = 'tech-salarie'))
  );

-- 2. Index de tri -------------------------------------------------------------------------------

-- Inscriptions et Cartographie : par club puis nom.
create index if not exists reg_contact_members_list_club_name_idx
  on public.registration_contact_list_members (list_id, club, name, id);
-- FIEF Annuaire : par nom puis prénom.
create index if not exists reg_contact_members_list_person_idx
  on public.registration_contact_list_members (list_id, last_name, first_name, id);

-- 3. Recherche sans accents ---------------------------------------------------------------------

create extension if not exists unaccent with schema extensions;

-- unaccent() n'est pas déclarée « immutable » : enveloppe figée sur son dictionnaire, utilisable dans un index.
create or replace function public.immutable_unaccent(text)
  returns text
  language sql
  immutable
  parallel safe
  strict
  set search_path = ''
as $$ select extensions.unaccent('extensions.unaccent'::regdictionary, $1) $$;

alter table public.registration_contact_list_members
  add column if not exists search text generated always as (
    lower(public.immutable_unaccent(
      coalesce(club, '') || ' ' || coalesce(club_number, '') || ' ' || coalesce(first_name, '') || ' ' ||
      coalesce(last_name, '') || ' ' || name || ' ' || coalesce(email, '') || ' ' ||
      coalesce(email_secondary, '') || ' ' || coalesce(phone, '') || ' ' || coalesce(city, '') || ' ' ||
      coalesce(postal_code, '')
    ))
  ) stored;

create index if not exists reg_contact_members_search_trgm_idx
  on public.registration_contact_list_members using gin (search gin_trgm_ops);

-- 4. Mise à jour groupée (réimport Excel) -------------------------------------------------------

-- patches : [{ "id": "…", "email": "…", "lat": null, "extra": {…}, … }]. Seules les clés présentes
-- sont modifiées ; une clé à null vide le champ (sauf name, obligatoire, et extra qui repasse à {}).
create or replace function public.bulk_update_contact_list_members(patches jsonb)
  returns integer
  language sql
  security invoker
  set search_path = ''
as $$
  with p as (
    select (e->>'id')::uuid as id, e from jsonb_array_elements(patches) as e
  ), u as (
    update public.registration_contact_list_members m set
      name            = case when p.e ? 'name'            then coalesce(p.e->>'name', m.name) else m.name end,
      email           = case when p.e ? 'email'           then p.e->>'email'           else m.email end,
      email_secondary = case when p.e ? 'email_secondary' then p.e->>'email_secondary' else m.email_secondary end,
      club            = case when p.e ? 'club'            then p.e->>'club'            else m.club end,
      club_number     = case when p.e ? 'club_number'     then p.e->>'club_number'     else m.club_number end,
      civility        = case when p.e ? 'civility'        then p.e->>'civility'        else m.civility end,
      first_name      = case when p.e ? 'first_name'      then p.e->>'first_name'      else m.first_name end,
      last_name       = case when p.e ? 'last_name'       then p.e->>'last_name'       else m.last_name end,
      phone           = case when p.e ? 'phone'           then p.e->>'phone'           else m.phone end,
      address         = case when p.e ? 'address'         then p.e->>'address'         else m.address end,
      postal_code     = case when p.e ? 'postal_code'     then p.e->>'postal_code'     else m.postal_code end,
      city            = case when p.e ? 'city'            then p.e->>'city'            else m.city end,
      lat             = case when p.e ? 'lat'             then (p.e->>'lat')::double precision else m.lat end,
      lng             = case when p.e ? 'lng'             then (p.e->>'lng')::double precision else m.lng end,
      geocoded_at     = case when p.e ? 'geocoded_at'     then (p.e->>'geocoded_at')::timestamptz else m.geocoded_at end,
      extra           = case when p.e ? 'extra'           then coalesce(nullif(p.e->'extra', 'null'::jsonb), '{}'::jsonb) else m.extra end
    from p
    where m.id = p.id
    returning 1
  )
  select count(*)::integer from u
$$;

revoke all on function public.bulk_update_contact_list_members(jsonb) from public, anon;
grant execute on function public.bulk_update_contact_list_members(jsonb) to authenticated, service_role;

commit;
