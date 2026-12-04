-- Stockage « event-files » : 5 règles d'accès convertissaient le 1er dossier du chemin en identifiant
-- d'événement (::uuid). Les dossiers transfer/ (LGEF Transfer), discussions/ et chats/ (pièces jointes des
-- messageries) ne sont pas des identifiants : la conversion PLANTAIT (« invalid input syntax for type uuid »)
-- dès qu'un utilisateur connecté listait ou lisait ces fichiers avec son propre compte. Aujourd'hui
-- l'application y accède avec la clé serveur, d'où aucun symptôme visible — mais tout futur écran aurait cassé.
--
-- Correctif : la conversion n'est faite que si le dossier a la forme d'un identifiant ; sinon la règle répond
-- « pas d'accès par cette règle » (au lieu d'une erreur). Pour un dossier-identifiant, le résultat est
-- strictement le même qu'avant. Au passage, auth.uid() et is_admin/is_super_user/is_technician_employee
-- sont évalués une fois par requête (comme 2026-12-03_rls_initplan.sql). Mêmes noms, commandes et rôles.
--
-- « List event files » (tout compte connecté du board lit tout event-files) n'englobe plus discussions/ et
-- chats/ : sans cela, le plantage corrigé aurait permis à chacun de LISTER les pièces jointes des messageries
-- des autres. L'application lit ces dossiers uniquement avec la clé serveur (src/app/actions/chat.ts) : rien
-- ne casse. transfer/ (ancien LGEF Transfer) reste tel quel, à la demande de Giovanni (03/12).

begin;

alter policy "storage_event_files_delete_authorized" on storage.objects
  using (((bucket_id = 'event-files'::text) AND (EXISTS ( SELECT 1
   FROM events e
  WHERE ((e.id = CASE WHEN (split_part(objects.name, '/'::text, 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'::text) THEN (split_part(objects.name, '/'::text, 1))::uuid ELSE NULL::uuid END) AND ((e.organizer_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_technician_employee(( SELECT auth.uid() AS uid)) AS is_technician_employee) OR ( SELECT is_admin(( SELECT auth.uid() AS uid)) AS is_admin) OR ( SELECT is_super_user(( SELECT auth.uid() AS uid)) AS is_super_user)))))));

alter policy "storage_event_files_insert_authorized" on storage.objects
  with check (((bucket_id = 'event-files'::text) AND (EXISTS ( SELECT 1
   FROM events e
  WHERE ((e.id = CASE WHEN (split_part(objects.name, '/'::text, 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'::text) THEN (split_part(objects.name, '/'::text, 1))::uuid ELSE NULL::uuid END) AND ((e.organizer_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_technician_employee(( SELECT auth.uid() AS uid)) AS is_technician_employee) OR ( SELECT is_admin(( SELECT auth.uid() AS uid)) AS is_admin) OR ( SELECT is_super_user(( SELECT auth.uid() AS uid)) AS is_super_user)))))));

alter policy "storage_event_files_read_authorized" on storage.objects
  using (((bucket_id = 'event-files'::text) AND (EXISTS ( SELECT 1
   FROM events e
  WHERE ((e.id = CASE WHEN (split_part(objects.name, '/'::text, 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'::text) THEN (split_part(objects.name, '/'::text, 1))::uuid ELSE NULL::uuid END) AND ((e.organizer_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_technician_employee(( SELECT auth.uid() AS uid)) AS is_technician_employee) OR ( SELECT is_admin(( SELECT auth.uid() AS uid)) AS is_admin) OR ( SELECT is_super_user(( SELECT auth.uid() AS uid)) AS is_super_user)))))));

alter policy "storage_insert_event_files" on storage.objects
  with check (((bucket_id = 'event-files'::text) AND (EXISTS ( SELECT 1
   FROM events e
  WHERE ((e.id = CASE WHEN (split_part(objects.name, '/'::text, 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'::text) THEN (split_part(objects.name, '/'::text, 1))::uuid ELSE NULL::uuid END) AND ((e.organizer_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
           FROM coverage_requests cr
          WHERE ((cr.event_id = e.id) AND (cr.assigned_technician_id = ( SELECT auth.uid() AS uid))))) OR COALESCE(((auth.jwt() ->> 'is_admin'::text))::boolean, false) OR COALESCE(((auth.jwt() ->> 'is_super_user'::text))::boolean, false)))))));

alter policy "storage_select_event_files" on storage.objects
  using (((bucket_id = 'event-files'::text) AND (EXISTS ( SELECT 1
   FROM events e
  WHERE ((e.id = CASE WHEN (split_part(objects.name, '/'::text, 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'::text) THEN (split_part(objects.name, '/'::text, 1))::uuid ELSE NULL::uuid END) AND ((e.organizer_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
           FROM coverage_requests cr
          WHERE ((cr.event_id = e.id) AND (cr.assigned_technician_id = ( SELECT auth.uid() AS uid))))) OR COALESCE(((auth.jwt() ->> 'is_admin'::text))::boolean, false) OR COALESCE(((auth.jwt() ->> 'is_super_user'::text))::boolean, false)))))));

alter policy "List event files" on storage.objects
  using (((bucket_id = 'event-files'::text) AND (split_part(name, '/'::text, 1) <> ALL (ARRAY['discussions'::text, 'chats'::text]))));

commit;
