-- Règles d'accès (RLS) : même correctif que les annuaires (2026-12-03_annuaires_performance.sql) pour les 48
-- règles restantes qui appelaient has_role(auth.uid(), …) ou auth.uid() pour CHAQUE ligne.
--
-- Chaque règle est modifiée par ALTER POLICY (même nom, même commande, mêmes rôles, permissive/restrictive
-- inchangé) et son texte est IDENTIQUE à l'original, seuls les appels sont enveloppés dans (select …) :
-- Postgres les calcule une fois par requête au lieu d'une fois par ligne. Aucun droit n'est ajouté ni retiré.
-- Généré depuis pg_policy le 03/12/2026, vérifié : retirer les enveloppes redonne exactement le texte d'origine.

begin;

alter policy "Admins can update account requests" on public."account_requests"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "View account requests policy" on public."account_requests"
  using ((((( SELECT auth.uid() AS uid) IS NOT NULL) AND (( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role))) OR (created_at > (now() - '00:05:00'::interval))));

alter policy "Super users can manage assignments" on public."assignments"
  using (( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role));

alter policy "Technicians can view their assignments" on public."assignments"
  using (((technician_id = ( SELECT auth.uid() AS uid)) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "board_settings_update_admin" on public."board_settings"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role)))
  with check ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role)));

alter policy "Users can delete board shares" on public."board_shares"
  using (((EXISTS ( SELECT 1
   FROM boards
  WHERE ((boards.id = board_shares.board_id) AND (boards.created_by = ( SELECT auth.uid() AS uid))))) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "Users can share boards" on public."board_shares"
  with check (((EXISTS ( SELECT 1
   FROM boards
  WHERE ((boards.id = board_shares.board_id) AND (boards.created_by = ( SELECT auth.uid() AS uid))))) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "Users can view shared boards" on public."board_shares"
  using (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "Users can add comments to accessible cards" on public."card_comments"
  with check (((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1
   FROM (((cards c
     JOIN lists l ON ((l.id = c.list_id)))
     JOIN boards b ON ((b.id = l.board_id)))
     LEFT JOIN board_members bm ON (((bm.board_id = b.id) AND (bm.user_id = ( SELECT auth.uid() AS uid)))))
  WHERE ((c.id = card_comments.card_id) AND (( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'technician'::user_role) AS has_role) AND (EXISTS ( SELECT 1
           FROM assignments a
          WHERE ((a.event_id = b.event_id) AND (a.technician_id = ( SELECT auth.uid() AS uid)))))) OR (bm.user_id IS NOT NULL)))))));

alter policy "Users can view comments for accessible cards" on public."card_comments"
  using ((EXISTS ( SELECT 1
   FROM (((cards c
     JOIN lists l ON ((l.id = c.list_id)))
     JOIN boards b ON ((b.id = l.board_id)))
     LEFT JOIN board_members bm ON (((bm.board_id = b.id) AND (bm.user_id = ( SELECT auth.uid() AS uid)))))
  WHERE ((c.id = card_comments.card_id) AND (( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'technician'::user_role) AS has_role) AND (EXISTS ( SELECT 1
           FROM assignments a
          WHERE ((a.event_id = b.event_id) AND (a.technician_id = ( SELECT auth.uid() AS uid)))))) OR (bm.user_id IS NOT NULL))))));

alter policy "Users can manage card labels for their cards" on public."card_labels"
  using ((EXISTS ( SELECT 1
   FROM ((cards c
     JOIN lists l ON ((c.list_id = l.id)))
     JOIN boards b ON ((l.board_id = b.id)))
  WHERE ((c.id = card_labels.card_id) AND ((( SELECT has_role(( SELECT auth.uid() AS uid), 'technician'::user_role) AS has_role) AND (EXISTS ( SELECT 1
           FROM assignments a
          WHERE ((a.event_id = b.event_id) AND (a.technician_id = ( SELECT auth.uid() AS uid)))))) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role))))));

alter policy "Users can view card labels for visible cards" on public."card_labels"
  using ((EXISTS ( SELECT 1
   FROM ((cards c
     JOIN lists l ON ((c.list_id = l.id)))
     JOIN boards b ON ((l.board_id = b.id)))
  WHERE ((c.id = card_labels.card_id) AND ((( SELECT has_role(( SELECT auth.uid() AS uid), 'technician'::user_role) AS has_role) AND (EXISTS ( SELECT 1
           FROM assignments a
          WHERE ((a.event_id = b.event_id) AND (a.technician_id = ( SELECT auth.uid() AS uid)))))) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role))))));

alter policy "Super users and above can update coverage requests" on public."coverage_requests"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "Technician can update assigned request" on public."coverage_requests"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'technician'::user_role) AS has_role) AND (assigned_technician_id = ( SELECT auth.uid() AS uid))))
  with check ((( SELECT has_role(( SELECT auth.uid() AS uid), 'technician'::user_role) AS has_role) AND ((assigned_technician_id = ( SELECT auth.uid() AS uid)) OR ((technician_response = 'rejected'::text) AND (status = 'pending'::coverage_request_status) AND (assigned_technician_id IS NULL)))));

alter policy "Manage director attendance" on public."director_attendance"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'organizer'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'comite_directeur'::text) AS has_role)))
  with check ((( SELECT has_role(( SELECT auth.uid() AS uid), 'organizer'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'comite_directeur'::text) AS has_role)));

alter policy "View director attendance" on public."director_attendance"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'organizer'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'comite_directeur'::text) AS has_role)));

alter policy "Admins can manage event assignments" on public."event_assignments"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "Users can view their event assignments" on public."event_assignments"
  using (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "reactions_select_visible" on public."event_comment_reactions"
  using ((EXISTS ( SELECT 1
   FROM (event_comments c
     JOIN events e ON ((e.id = c.event_id)))
  WHERE ((c.id = event_comment_reactions.comment_id) AND (( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'technician'::user_role) AS has_role) OR (e.created_by = ( SELECT auth.uid() AS uid)))))));

alter policy "Insert own event comments" on public."event_comments"
  with check (((author_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM events e
  WHERE ((e.id = event_comments.event_id) AND (( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'technician'::user_role) AS has_role) OR (e.created_by = ( SELECT auth.uid() AS uid))))))));

alter policy "View event comments" on public."event_comments"
  using ((EXISTS ( SELECT 1
   FROM events e
  WHERE ((e.id = event_comments.event_id) AND (( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'technician'::user_role) AS has_role) OR (e.created_by = ( SELECT auth.uid() AS uid)))))));

alter policy "participants_select_visible" on public."event_discussion_participants"
  using (((user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM events e
  WHERE ((e.id = event_discussion_participants.event_id) AND (( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'technician'::user_role) AS has_role) OR (e.created_by = ( SELECT auth.uid() AS uid))))))));

alter policy "Users can delete their own expenses" on public."event_expenses"
  using (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "Users can update their own expenses" on public."event_expenses"
  using (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "Users can view their own expenses" on public."event_expenses"
  using (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "event_files_delete" on public."event_files"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role) OR (EXISTS ( SELECT 1
   FROM (profile_specialties ps
     JOIN specialties s ON ((s.id = ps.specialty_id)))
  WHERE ((ps.user_id = ( SELECT auth.uid() AS uid)) AND (s.slug = 'tech-salarie'::text)))) OR (uploaded_by = ( SELECT auth.uid() AS uid))));

alter policy "event_files_select" on public."event_files"
  using (((EXISTS ( SELECT 1
   FROM events e
  WHERE (e.id = event_files.event_id))) AND (( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'technician'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'organizer'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'comite_directeur'::text) AS has_role))));

alter policy "registration_campaigns_all" on public."event_registration_campaigns"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role) OR (EXISTS ( SELECT 1
   FROM (profile_specialties ps
     JOIN specialties s ON ((s.id = ps.specialty_id)))
  WHERE ((ps.user_id = ( SELECT auth.uid() AS uid)) AND (s.slug = 'tech-salarie'::text))))))
  with check ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role) OR (EXISTS ( SELECT 1
   FROM (profile_specialties ps
     JOIN specialties s ON ((s.id = ps.specialty_id)))
  WHERE ((ps.user_id = ( SELECT auth.uid() AS uid)) AND (s.slug = 'tech-salarie'::text))))));

alter policy "ev_delete_admins" on public."events"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role)));

alter policy "ev_delete_creator_or_admin" on public."events"
  using (((created_by = ( SELECT auth.uid() AS uid)) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role)));

alter policy "ev_insert_admins" on public."events"
  with check ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role)));

alter policy "ev_manage_admins" on public."events"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)))
  with check ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "delete_own_attachments_v2" on public."expense_attachments"
  using ((((submission_id IS NOT NULL) AND (submission_id IN ( SELECT expense_submissions.id
   FROM expense_submissions
  WHERE (expense_submissions.user_id = ( SELECT auth.uid() AS uid))))) OR ((expense_id IS NOT NULL) AND (expense_id IN ( SELECT event_expenses.id
   FROM event_expenses
  WHERE (event_expenses.user_id = ( SELECT auth.uid() AS uid))))) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "select_attachments_v2" on public."expense_attachments"
  using ((((submission_id IS NOT NULL) AND (submission_id IN ( SELECT expense_submissions.id
   FROM expense_submissions
  WHERE (expense_submissions.user_id = ( SELECT auth.uid() AS uid))))) OR ((expense_id IS NOT NULL) AND (expense_id IN ( SELECT event_expenses.id
   FROM event_expenses
  WHERE (event_expenses.user_id = ( SELECT auth.uid() AS uid))))) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "Users can delete their own documents" on public."expense_documents"
  using (((uploaded_by = ( SELECT auth.uid() AS uid)) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "Users can view their own documents" on public."expense_documents"
  using (((uploaded_by = ( SELECT auth.uid() AS uid)) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "Admins can update submissions" on public."expense_submissions"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "Users can view their own submissions" on public."expense_submissions"
  using (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "select_own_or_admin_expense_submissions" on public."expense_submissions"
  using (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "update_status_admin_expense_submissions" on public."expense_submissions"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)))
  with check ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "profile_specialties_select_self_or_admin" on public."profile_specialties"
  using (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "profile_specialties_write_admins" on public."profile_specialties"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)))
  with check ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "reg_contact_lists_all" on public."registration_contact_lists"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role) OR (EXISTS ( SELECT 1
   FROM (profile_specialties ps
     JOIN specialties s ON ((s.id = ps.specialty_id)))
  WHERE ((ps.user_id = ( SELECT auth.uid() AS uid)) AND (s.slug = 'tech-salarie'::text))))))
  with check ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role) OR (EXISTS ( SELECT 1
   FROM (profile_specialties ps
     JOIN specialties s ON ((s.id = ps.specialty_id)))
  WHERE ((ps.user_id = ( SELECT auth.uid() AS uid)) AND (s.slug = 'tech-salarie'::text))))));

alter policy "specialties_write_admins" on public."specialties"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)))
  with check ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "saet_write_admins" on public."specialty_allowed_event_types"
  using ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)))
  with check ((( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role)));

alter policy "Users can delete their own distances" on public."travel_distances"
  using (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role)));

alter policy "Users can view their own distances" on public."travel_distances"
  using (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::text) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'comite_directeur'::text) AS has_role)));

alter policy "Users can view their coverage files" on storage."objects"
  using (((bucket_id = 'coverage-files'::text) AND (((( SELECT auth.uid() AS uid))::text = (storage.foldername(name))[1]) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'admin'::user_role) AS has_role) OR ( SELECT has_role(( SELECT auth.uid() AS uid), 'super_user'::user_role) AS has_role))));


commit;
