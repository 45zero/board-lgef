// Généré par introspection SQL directe (information_schema + pg_catalog) sur le
// projet Supabase ofyxybcxvhqwkemskldl, schéma "public" — la CLI officielle
// (`supabase gen types`) restait bloquée indéfiniment dans cet environnement
// (bloqué après la lecture de ~/.supabase/profile, cause non identifiée, sans
// rapport avec la connexion DB elle-même qui fonctionne — testée via psql).
//
// Régénérer proprement dès que possible avec :
//   npx supabase gen types typescript --project-id ofyxybcxvhqwkemskldl --schema public
// (ou --db-url) une fois la CLI utilisable dans l'environnement de dev.
//
// Le schéma "public" est partagé avec lgef-quiz- (même projet Supabase) : les
// tables quiz_*, specialties, cards, boards, etc. y apparaissent aussi.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

// Tournois (sql/2026-11-16_tournois.sql, 2026-11-16_tournois_matchs_logiciel.sql) — ajout manuel.
type TRow<R> = { Row: R; Insert: Partial<R>; Update: Partial<R>; Relationships: [] }
type TournamentDistrict = { code: string; name: string; short_name: string; is_ligue: boolean; contact_name: string | null; emails: string[]; phone: string | null; address: string | null; auto_send: boolean; position: number; active: boolean }
type TournamentClub = { club_number: string; name: string; district_code: string | null; address_line: string | null; address_extra: string | null; postal_code: string | null; city: string | null; contact_civility: string | null; contact_first_name: string | null; contact_last_name: string | null; contact_mobile: string | null; contact_email: string | null; official_email: string | null; active: boolean; imported_at: string }
type TournamentSettings = { id: boolean; min_notice_days: number; intro_text: string | null; updated_by: string | null; updated_at: string }
type TournamentCategory = { slug: string; label: string; kind: "rassemblement" | "tournoi"; position: number; active: boolean }
type TournamentDeclaration = {
  id: string; ref: string | null; status: "received" | "reviewing" | "info_requested" | "validated" | "refused" | "cancelled"
  club_number: string | null; club_name: string; club_official_email: string | null; district_code: string | null
  title: string; start_date: string; end_date: string; start_time: string | null; end_time: string | null; address: string; lat: number | null; lng: number | null
  contact_first_name: string; contact_last_name: string; contact_phone: string; contact_landline: string | null; contact_email: string
  clubs_expected: number | null; other_districts: boolean | null; other_countries: boolean | null; participant_charter: boolean | null; educational_messages: string | null; match_sheets_at_start: boolean | null; discipline_commission: boolean | null
  refreshments: boolean | null; catering: "internal" | "external" | "none" | null; hot_points: boolean | null; parking: string | null; first_aid: string | null; spectators_expected: number | null; animations: string | null; other_info: string | null; uses_league_software: boolean
  submitted_at: string; late: boolean; finalized_at: string | null
  assigned_to: string | null; district_opinion: "yes" | "no" | null; district_opinion_note: string | null; decision_note: string | null; decided_by: string | null; decided_at: string | null; calendar_event_id: string | null
  report: Json | null; report_at: string | null; created_at: string; updated_at: string
}
type TournamentDeclarationCategory = { declaration_id: string; category_slug: string; teams: number | null; play_date: string | null; players_per_team: number | null; substitutes: number | null; surface: string | null; format: "poules" | "elimination" | "poules_elimination" | "plateau" | null; match_minutes: number | null; matches_per_team: number | null; min_play_minutes: number | null; max_play_minutes: number | null }
type TournamentFile = { id: string; declaration_id: string; message_id: string | null; kind: "poster" | "rules" | "other" | "reply"; file_name: string; mime_type: string | null; size_bytes: number | null; status: "uploading" | "ready"; upload_url: string | null; storage_key: string | null; source: "form" | "board" | "reply"; uploaded_by: string | null; created_at: string }
type TournamentMessage = { id: string; declaration_id: string; kind: "mail" | "forward" | "auto" | "note" | "reply"; subject: string | null; body: string | null; sent_by: string | null; copy_to_sender: boolean; include_pdf: boolean; parent_message_id: string | null; from_name: string | null; from_email: string | null; read_at: string | null; created_at: string }
type TournamentMessageRecipient = { id: string; message_id: string; email: string; name: string | null; role: "contact" | "club" | "district" | "ligue" | "sender" | "other"; field: "to" | "cc" | "bcc"; delivery: "pending" | "sent" | "failed"; error: string | null; reply_token_hash: string | null; opened_at: string | null; replied_at: string | null }
type TournamentMessageFile = { message_id: string; file_id: string }
type TournamentActivity = { id: number; declaration_id: string; actor: string | null; action: string; details: Json; created_at: string }

export type Database = {
  public: {
    Tables: {
      tournament_districts: TRow<TournamentDistrict>
      tournament_clubs: TRow<TournamentClub>
      tournament_settings: TRow<TournamentSettings>
      tournament_categories: TRow<TournamentCategory>
      tournament_ref_counters: TRow<{ year: number; last_value: number }>
      tournament_declarations: TRow<TournamentDeclaration>
      tournament_declaration_categories: TRow<TournamentDeclarationCategory>
      tournament_files: TRow<TournamentFile>
      tournament_messages: TRow<TournamentMessage>
      tournament_message_recipients: TRow<TournamentMessageRecipient>
      tournament_message_files: TRow<TournamentMessageFile>
      tournament_activity: TRow<TournamentActivity>
      org_services: {
        Row: { key: string; label: string; manager_id: string | null; sort: number; updated_by: string | null; updated_at: string }
        Insert: { key: string; label: string; manager_id?: string | null; sort?: number; updated_by?: string | null; updated_at?: string }
        Update: { label?: string; manager_id?: string | null; sort?: number; updated_by?: string | null; updated_at?: string }
        Relationships: []
      }
      approval_actions: {
        Row: { key: string; label: string; description: string | null; sort: number }
        Insert: { key: string; label: string; description?: string | null; sort?: number }
        Update: { label?: string; description?: string | null; sort?: number }
        Relationships: []
      }
      approval_delegations: {
        Row: { id: string; delegator_id: string; delegate_id: string; action: string; service_key: string | null; starts_on: string | null; ends_on: string | null; note: string | null; created_by: string | null; created_at: string }
        Insert: { id?: string; delegator_id: string; delegate_id: string; action: string; service_key?: string | null; starts_on?: string | null; ends_on?: string | null; note?: string | null; created_by?: string | null }
        Update: { delegate_id?: string; action?: string; service_key?: string | null; starts_on?: string | null; ends_on?: string | null; note?: string | null }
        Relationships: []
      }
      account_requests: {
        Row: {
          id: string
          email: string
          first_name: string
          last_name: string
          phone: string | null
          organization: string | null
          role_requested: string | null
          reason: string | null
          status: string | null
          created_at: string
          updated_at: string
          reviewed_by: string | null
          reviewed_at: string | null
          service_key: string | null
          escalated_at: string | null
        }
        Insert: {
          id?: string
          email: string
          first_name: string
          last_name: string
          phone?: string | null
          organization?: string | null
          role_requested?: string | null
          reason?: string | null
          status?: string | null
          created_at?: string
          updated_at?: string
          reviewed_by?: string | null
          reviewed_at?: string | null
          service_key?: string | null
          escalated_at?: string | null
        }
        Update: {
          id?: string
          email?: string
          first_name?: string
          last_name?: string
          phone?: string | null
          organization?: string | null
          role_requested?: string | null
          reason?: string | null
          status?: string | null
          created_at?: string
          updated_at?: string
          reviewed_by?: string | null
          reviewed_at?: string | null
          service_key?: string | null
          escalated_at?: string | null
        }
        Relationships: []
      }
      ai_r1_homiris_context: {
        Row: {
          id: string
          data: Json
          updated_at: string | null
        }
        Insert: {
          id?: string
          data: Json
          updated_at?: string | null
        }
        Update: {
          id?: string
          data?: Json
          updated_at?: string | null
        }
        Relationships: []
      }
      assignments: {
        Row: {
          id: string
          event_id: string | null
          technician_id: string | null
          assigned_by: string | null
          assigned_at: string | null
          status: string | null
          notes: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          event_id?: string | null
          technician_id?: string | null
          assigned_by?: string | null
          assigned_at?: string | null
          status?: string | null
          notes?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          event_id?: string | null
          technician_id?: string | null
          assigned_by?: string | null
          assigned_at?: string | null
          status?: string | null
          notes?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      board_members: {
        Row: {
          id: string
          board_id: string | null
          user_id: string | null
          role: string | null
          added_at: string | null
          added_by: string | null
        }
        Insert: {
          id?: string
          board_id?: string | null
          user_id?: string | null
          role?: string | null
          added_at?: string | null
          added_by?: string | null
        }
        Update: {
          id?: string
          board_id?: string | null
          user_id?: string | null
          role?: string | null
          added_at?: string | null
          added_by?: string | null
        }
        Relationships: []
      }
      board_shares: {
        Row: {
          id: string
          board_id: string | null
          user_id: string | null
          shared_at: string | null
        }
        Insert: {
          id?: string
          board_id?: string | null
          user_id?: string | null
          shared_at?: string | null
        }
        Update: {
          id?: string
          board_id?: string | null
          user_id?: string | null
          shared_at?: string | null
        }
        Relationships: []
      }
      chat_conversation_members: {
        Row: {
          conversation_id: string
          user_id: string
          joined_at: string
          last_read_at: string | null
          archived_at: string | null
        }
        Insert: {
          conversation_id: string
          user_id: string
          joined_at?: string
          last_read_at?: string | null
          archived_at?: string | null
        }
        Update: {
          conversation_id?: string
          user_id?: string
          joined_at?: string
          last_read_at?: string | null
          archived_at?: string | null
        }
        Relationships: []
      }
      chat_conversations: {
        Row: {
          id: string
          created_by: string
          created_at: string
          last_message_at: string | null
        }
        Insert: {
          id?: string
          created_by: string
          created_at?: string
          last_message_at?: string | null
        }
        Update: {
          id?: string
          created_by?: string
          created_at?: string
          last_message_at?: string | null
        }
        Relationships: []
      }
      chat_message_attachments: {
        Row: {
          id: string
          message_id: string
          path: string
          filename: string
          content_type: string | null
          size_bytes: number | null
          kind: string
          duration_ms: number | null
          created_at: string
        }
        Insert: {
          id?: string
          message_id: string
          path: string
          filename: string
          content_type?: string | null
          size_bytes?: number | null
          kind?: string
          duration_ms?: number | null
          created_at?: string
        }
        Update: {
          id?: string
          message_id?: string
          path?: string
          filename?: string
          content_type?: string | null
          size_bytes?: number | null
          kind?: string
          duration_ms?: number | null
          created_at?: string
        }
        Relationships: []
      }
      chat_message_reactions: {
        Row: {
          message_id: string
          user_id: string
          type: string
          created_at: string
        }
        Insert: {
          message_id: string
          user_id: string
          type?: string
          created_at?: string
        }
        Update: {
          message_id?: string
          user_id?: string
          type?: string
          created_at?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          id: string
          conversation_id: string
          author_id: string
          body: string
          parent_id: string | null
          mentions: string[] | null
          created_at: string
        }
        Insert: {
          id?: string
          conversation_id: string
          author_id: string
          body: string
          parent_id?: string | null
          mentions?: string[] | null
          created_at?: string
        }
        Update: {
          id?: string
          conversation_id?: string
          author_id?: string
          body?: string
          parent_id?: string | null
          mentions?: string[] | null
          created_at?: string
        }
        Relationships: []
      }
      facebook_pages_directory: {
        Row: {
          id: string
          name: string
          search: string
          source: string
          tag_count: number
          mention_count: number
          last_seen_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          name: string
          search: string
          source?: string
          tag_count?: number
          mention_count?: number
          last_seen_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          search?: string
          source?: string
          tag_count?: number
          mention_count?: number
          last_seen_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      // FIEF (sql/2026-11-13_fief_membres.sql) — ajout manuel.
      fief_settings: {
        Row: {
          id: boolean
          minors_allowed: boolean
          min_age: number
          parental_consent_under: number
          charter_text: string | null
          request_recipient_ids: string[]
          doc_members_share: boolean
          doc_sharer_ids: string[]
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          id?: boolean
          minors_allowed?: boolean
          min_age?: number
          parental_consent_under?: number
          charter_text?: string | null
          request_recipient_ids?: string[]
          doc_members_share?: boolean
          doc_sharer_ids?: string[]
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          minors_allowed?: boolean
          min_age?: number
          parental_consent_under?: number
          charter_text?: string | null
          request_recipient_ids?: string[]
          doc_members_share?: boolean
          doc_sharer_ids?: string[]
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      fief_member_functions: {
        Row: { slug: string; label: string; position: number; active: boolean }
        Insert: { slug: string; label: string; position?: number; active?: boolean }
        Update: { slug?: string; label?: string; position?: number; active?: boolean }
        Relationships: []
      }
      fief_applications: {
        Row: {
          id: string
          email: string
          first_name: string
          last_name: string
          birth_date: string
          phone: string | null
          club_number: string | null
          club_name: string | null
          club_not_listed: boolean
          functions: string[]
          message: string | null
          status: "awaiting_parent" | "pending" | "approved" | "refused" | "withdrawn"
          parent_name: string | null
          parent_email: string | null
          parent_token_hash: string | null
          parent_consent_at: string | null
          charter_accepted_at: string
          refusal_reason: string | null
          reviewed_by: string | null
          reviewed_at: string | null
          user_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          email: string
          first_name: string
          last_name: string
          birth_date: string
          phone?: string | null
          club_number?: string | null
          club_name?: string | null
          club_not_listed?: boolean
          functions?: string[]
          message?: string | null
          status?: "awaiting_parent" | "pending" | "approved" | "refused" | "withdrawn"
          parent_name?: string | null
          parent_email?: string | null
          parent_token_hash?: string | null
          parent_consent_at?: string | null
          charter_accepted_at: string
          refusal_reason?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          user_id?: string | null
        }
        Update: {
          status?: "awaiting_parent" | "pending" | "approved" | "refused" | "withdrawn"
          parent_token_hash?: string | null
          parent_consent_at?: string | null
          refusal_reason?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      fief_members: {
        Row: {
          user_id: string
          application_id: string | null
          email: string
          first_name: string
          last_name: string
          birth_date: string | null
          phone: string | null
          club_number: string | null
          club_name: string | null
          functions: string[]
          bio: string | null
          avatar_path: string | null
          cover_path: string | null
          show_phone: boolean
          status: "active" | "suspended" | "left"
          status_reason: string | null
          approved_by: string | null
          joined_at: string
          last_seen_at: string | null
          updated_at: string
        }
        Insert: {
          user_id: string
          application_id?: string | null
          email: string
          first_name: string
          last_name: string
          birth_date?: string | null
          phone?: string | null
          club_number?: string | null
          club_name?: string | null
          functions?: string[]
          bio?: string | null
          avatar_path?: string | null
          cover_path?: string | null
          show_phone?: boolean
          status?: "active" | "suspended" | "left"
          status_reason?: string | null
          approved_by?: string | null
        }
        Update: {
          first_name?: string
          last_name?: string
          phone?: string | null
          club_number?: string | null
          club_name?: string | null
          functions?: string[]
          bio?: string | null
          avatar_path?: string | null
          cover_path?: string | null
          show_phone?: boolean
          status?: "active" | "suspended" | "left"
          status_reason?: string | null
          last_seen_at?: string | null
        }
        Relationships: []
      }
      // FIEF lot 2 (sql/2026-11-13_fief_evenements.sql) — ajout manuel.
      fief_event_shares: {
        Row: {
          event_id: string
          audience: "all" | "clubs" | "functions" | "members"
          club_numbers: string[]
          functions: string[]
          member_ids: string[]
          shared_by: string | null
          shared_at: string
          notified_at: string | null
          updated_at: string
          mode: "info" | "invitation"
        }
        Insert: {
          event_id: string
          mode?: "info" | "invitation"
          audience?: "all" | "clubs" | "functions" | "members"
          club_numbers?: string[]
          functions?: string[]
          member_ids?: string[]
          shared_by?: string | null
          shared_at?: string
          notified_at?: string | null
        }
        Update: {
          mode?: "info" | "invitation"
          audience?: "all" | "clubs" | "functions" | "members"
          club_numbers?: string[]
          functions?: string[]
          member_ids?: string[]
          shared_by?: string | null
          notified_at?: string | null
        }
        Relationships: []
      }
      // FIEF évolutions (sql/2026-11-16_fief_evolutions.sql) — ajout manuel.
      fief_event_responses: {
        Row: { event_id: string; user_id: string; response: "yes" | "maybe" | "no"; responded_at: string }
        Insert: { event_id: string; user_id: string; response: "yes" | "maybe" | "no"; responded_at?: string }
        Update: { response?: "yes" | "maybe" | "no"; responded_at?: string }
        Relationships: []
      }
      fief_notifications: {
        Row: {
          id: string
          user_id: string
          kind: "event" | "membership" | "info" | "comment" | "message" | "post" | "mention"
          title: string
          body: string | null
          route: string | null
          event_id: string | null
          read_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          kind: "event" | "membership" | "info" | "comment" | "message" | "post" | "mention"
          title: string
          body?: string | null
          route?: string | null
          event_id?: string | null
          read_at?: string | null
        }
        Update: { read_at?: string | null }
        Relationships: []
      }
      fief_push_subscriptions: {
        Row: { endpoint: string; user_id: string; p256dh: string; auth: string; created_at: string }
        Insert: { endpoint: string; user_id: string; p256dh: string; auth: string }
        Update: { user_id?: string; p256dh?: string; auth?: string }
        Relationships: []
      }
      // FIEF lot 3 (sql/2026-11-13_fief_social.sql) — ajout manuel.
      fief_posts: {
        Row: { id: string; author_id: string; as_team: boolean; body: string; pinned: boolean; hidden_at: string | null; hidden_by: string | null; hidden_reason: string | null; edited_at: string | null; created_at: string; audience: "all" | "custom" | "private"; audience_ids: string[]; audience_functions: string[]; audience_clubs: string[]; mention_ids: string[] }
        Insert: { id?: string; author_id: string; as_team?: boolean; body?: string; pinned?: boolean; hidden_at?: string | null; hidden_by?: string | null; hidden_reason?: string | null; audience?: "all" | "custom" | "private"; audience_ids?: string[]; audience_functions?: string[]; audience_clubs?: string[]; mention_ids?: string[] }
        Update: { body?: string; pinned?: boolean; hidden_at?: string | null; hidden_by?: string | null; hidden_reason?: string | null; edited_at?: string | null; mention_ids?: string[] }
        Relationships: []
      }
      fief_media: {
        Row: { id: string; uploader_id: string; post_id: string | null; storage_id: string; mime_type: string; size_bytes: number; width: number | null; height: number | null; position: number; created_at: string }
        Insert: { id?: string; uploader_id: string; post_id?: string | null; storage_id: string; mime_type: string; size_bytes?: number; width?: number | null; height?: number | null; position?: number }
        Update: { post_id?: string | null; position?: number }
        Relationships: []
      }
      fief_comments: {
        Row: { id: string; post_id: string; author_id: string; as_team: boolean; body: string; hidden_at: string | null; hidden_by: string | null; created_at: string; mention_ids: string[] }
        Insert: { id?: string; post_id: string; author_id: string; as_team?: boolean; body: string; mention_ids?: string[] }
        Update: { hidden_at?: string | null; hidden_by?: string | null }
        Relationships: []
      }
      fief_reactions: {
        Row: { post_id: string; user_id: string; created_at: string }
        Insert: { post_id: string; user_id: string }
        Update: { created_at?: string }
        Relationships: []
      }
      fief_reports: {
        Row: { id: string; reporter_id: string; post_id: string | null; comment_id: string | null; message_id: string | null; reason: string | null; status: "open" | "resolved"; resolved_by: string | null; resolved_at: string | null; created_at: string }
        Insert: { id?: string; reporter_id: string; post_id?: string | null; comment_id?: string | null; message_id?: string | null; reason?: string | null }
        Update: { status?: "open" | "resolved"; resolved_by?: string | null; resolved_at?: string | null }
        Relationships: []
      }
      fief_conversations: {
        Row: { id: string; created_at: string; last_message_at: string }
        Insert: { id?: string; last_message_at?: string }
        Update: { last_message_at?: string }
        Relationships: []
      }
      fief_conversation_members: {
        Row: { conversation_id: string; user_id: string; last_read_at: string; archived_at: string | null; cleared_at: string | null }
        Insert: { conversation_id: string; user_id: string; last_read_at?: string; archived_at?: string | null; cleared_at?: string | null }
        Update: { last_read_at?: string; archived_at?: string | null; cleared_at?: string | null }
        Relationships: []
      }
      fief_messages: {
        Row: { id: string; conversation_id: string; sender_id: string; body: string; created_at: string; reply_to: string | null; deleted_at: string | null }
        Insert: { id?: string; conversation_id: string; sender_id: string; body: string; reply_to?: string | null }
        Update: { body?: string; deleted_at?: string | null }
        Relationships: []
      }
      // FIEF messagerie (sql/2026-12-09_fief_messages_documents.sql) — ajout manuel.
      fief_message_hidden: {
        Row: { message_id: string; user_id: string }
        Insert: { message_id: string; user_id: string }
        Update: { message_id?: string; user_id?: string }
        Relationships: []
      }
      fief_message_reactions: {
        Row: { message_id: string; user_id: string; created_at: string }
        Insert: { message_id: string; user_id: string }
        Update: { message_id?: string; user_id?: string }
        Relationships: []
      }
      // FIEF lot 4 (sql/2026-11-13_fief_documents.sql) — ajout manuel.
      fief_doc_folders: {
        Row: { id: string; name: string; position: number; created_at: string }
        Insert: { id?: string; name: string; position?: number }
        Update: { name?: string; position?: number }
        Relationships: []
      }
      fief_documents: {
        Row: { id: string; owner_id: string; as_team: boolean; folder_id: string | null; name: string; description: string | null; mime_type: string; size_bytes: number; visibility: "private" | "shared"; status: "uploading" | "ready"; storage_id: string | null; upload_url: string | null; created_at: string; updated_at: string; audience: "all" | "custom"; audience_ids: string[]; audience_functions: string[]; audience_clubs: string[] }
        Insert: { id?: string; owner_id: string; as_team?: boolean; folder_id?: string | null; name: string; description?: string | null; mime_type?: string; size_bytes?: number; visibility?: "private" | "shared"; status?: "uploading" | "ready"; storage_id?: string | null; upload_url?: string | null; audience?: "all" | "custom"; audience_ids?: string[]; audience_functions?: string[]; audience_clubs?: string[] }
        Update: { folder_id?: string | null; name?: string; description?: string | null; visibility?: "private" | "shared"; status?: "uploading" | "ready"; storage_id?: string | null; upload_url?: string | null; audience?: "all" | "custom"; audience_ids?: string[]; audience_functions?: string[]; audience_clubs?: string[] }
        Relationships: []
      }
      // FIEF publicités (sql/2026-11-13_fief_ads.sql) — ajout manuel.
      fief_ads: {
        Row: { id: string; title: string; body: string | null; link_url: string | null; link_label: string | null; advertiser: string | null; image_storage_id: string | null; image_mime: string | null; active: boolean; starts_on: string | null; ends_on: string | null; position: number; clicks: number; created_by: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; title: string; body?: string | null; link_url?: string | null; link_label?: string | null; advertiser?: string | null; image_storage_id?: string | null; image_mime?: string | null; active?: boolean; starts_on?: string | null; ends_on?: string | null; position?: number; clicks?: number; created_by?: string | null }
        Update: { title?: string; body?: string | null; link_url?: string | null; link_label?: string | null; advertiser?: string | null; image_storage_id?: string | null; image_mime?: string | null; active?: boolean; starts_on?: string | null; ends_on?: string | null; position?: number; clicks?: number }
        Relationships: []
      }
      module_access: {
        Row: {
          module_id: string
          everyone: boolean
          hidden: boolean
          roles: string[]
          specialty_slugs: string[]
          include_user_ids: string[]
          exclude_user_ids: string[]
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          module_id: string
          everyone?: boolean
          hidden?: boolean
          roles?: string[]
          specialty_slugs?: string[]
          include_user_ids?: string[]
          exclude_user_ids?: string[]
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          module_id?: string
          everyone?: boolean
          hidden?: boolean
          roles?: string[]
          specialty_slugs?: string[]
          include_user_ids?: string[]
          exclude_user_ids?: string[]
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      match_details: {
        Row: {
          event_id: string
          competition: string
          home_team: string
          home_level: string | null
          away_team: string
          away_level: string | null
          regions: string[]
          created_at: string
        }
        Insert: {
          event_id: string
          competition: string
          home_team: string
          home_level?: string | null
          away_team: string
          away_level?: string | null
          regions?: string[]
          created_at?: string
        }
        Update: {
          event_id?: string
          competition?: string
          home_team?: string
          home_level?: string | null
          away_team?: string
          away_level?: string | null
          regions?: string[]
          created_at?: string
        }
        Relationships: []
      }
      photo_missions: {
        Row: {
          id: string
          event_id: string
          status: string
          photographer_id: string | null
          publisher_id: string | null
          taken_at: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          event_id: string
          status?: string
          photographer_id?: string | null
          publisher_id?: string | null
          taken_at?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          event_id?: string
          status?: string
          photographer_id?: string | null
          publisher_id?: string | null
          taken_at?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      media_publications: {
        Row: {
          id: string
          event_file_id: string | null
          event_id: string | null
          status: string
          scheduled_at: string | null
          caption: string | null
          targets: Json
          created_by: string | null
          created_at: string
          published_at: string | null
          kind: string | null
          file_ids: string[]
          media: Json
          title: string | null
          category: string | null
          publish_info: Json | null
          published_by: string | null
          media_purged_at: string | null
        }
        Insert: {
          id?: string
          event_file_id?: string | null
          event_id?: string | null
          status?: string
          scheduled_at?: string | null
          caption?: string | null
          targets?: Json
          created_by?: string | null
          created_at?: string
          published_at?: string | null
          kind?: string | null
          file_ids?: string[]
          media?: Json
          title?: string | null
          category?: string | null
          publish_info?: Json | null
          published_by?: string | null
          media_purged_at?: string | null
        }
        Update: {
          id?: string
          event_file_id?: string | null
          event_id?: string | null
          status?: string
          scheduled_at?: string | null
          caption?: string | null
          targets?: Json
          created_by?: string | null
          created_at?: string
          published_at?: string | null
          kind?: string | null
          file_ids?: string[]
          media?: Json
          title?: string | null
          category?: string | null
          publish_info?: Json | null
          published_by?: string | null
          media_purged_at?: string | null
        }
        Relationships: []
      }
      comment_moderation: {
        Row: {
          id: string
          publication_id: string
          network: string
          comment_id: string
          author: string | null
          text: string | null
          commented_at: string | null
          verdict: string
          severity: string | null
          categories: string[]
          reason: string | null
          action: string
          action_error: string | null
          notified_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          publication_id: string
          network: string
          comment_id: string
          author?: string | null
          text?: string | null
          commented_at?: string | null
          verdict: string
          severity?: string | null
          categories?: string[]
          reason?: string | null
          action?: string
          action_error?: string | null
          notified_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          publication_id?: string
          network?: string
          comment_id?: string
          author?: string | null
          text?: string | null
          commented_at?: string | null
          verdict?: string
          severity?: string | null
          categories?: string[]
          reason?: string | null
          action?: string
          action_error?: string | null
          notified_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      board_settings: {
        Row: {
          id: boolean
          drive_connected_account_id: string | null
          habillage: Json
          publisher_ids: string[]
          registration_reply_to: string | null
          moderation_recipient_ids: string[]
          expense_manager_ids: string[]
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          id?: boolean
          drive_connected_account_id?: string | null
          habillage?: Json
          publisher_ids?: string[]
          registration_reply_to?: string | null
          moderation_recipient_ids?: string[]
          expense_manager_ids?: string[]
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          id?: boolean
          drive_connected_account_id?: string | null
          habillage?: Json
          publisher_ids?: string[]
          registration_reply_to?: string | null
          moderation_recipient_ids?: string[]
          expense_manager_ids?: string[]
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      boards: {
        Row: {
          id: string
          event_id: string | null
          title: string
          description: string | null
          created_by: string | null
          created_at: string | null
          updated_at: string | null
          archived: boolean | null
          archived_at: string | null
          archived_by: string | null
          is_open_join: boolean
        }
        Insert: {
          id?: string
          event_id?: string | null
          title: string
          description?: string | null
          created_by?: string | null
          created_at?: string | null
          updated_at?: string | null
          archived?: boolean | null
          archived_at?: string | null
          archived_by?: string | null
          is_open_join?: boolean
        }
        Update: {
          id?: string
          event_id?: string | null
          title?: string
          description?: string | null
          created_by?: string | null
          created_at?: string | null
          updated_at?: string | null
          archived?: boolean | null
          archived_at?: string | null
          archived_by?: string | null
          is_open_join?: boolean
        }
        Relationships: []
      }
      card_checklist_items: {
        Row: {
          id: string
          checklist_id: string
          content: string
          completed: boolean
          created_at: string
        }
        Insert: {
          id?: string
          checklist_id: string
          content: string
          completed?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          checklist_id?: string
          content?: string
          completed?: boolean
          created_at?: string
        }
        Relationships: []
      }
      card_checklists: {
        Row: {
          id: string
          card_id: string
          title: string
          created_at: string
          position: number | null
        }
        Insert: {
          id?: string
          card_id: string
          title?: string
          created_at?: string
          position?: number | null
        }
        Update: {
          id?: string
          card_id?: string
          title?: string
          created_at?: string
          position?: number | null
        }
        Relationships: []
      }
      card_comments: {
        Row: {
          id: string
          card_id: string | null
          user_id: string | null
          content: string
          mentions: string[] | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          card_id?: string | null
          user_id?: string | null
          content: string
          mentions?: string[] | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          card_id?: string | null
          user_id?: string | null
          content?: string
          mentions?: string[] | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      card_labels: {
        Row: {
          id: string
          card_id: string | null
          name: string
          color: Database["public"]["Enums"]["label_color"]
          created_at: string | null
        }
        Insert: {
          id?: string
          card_id?: string | null
          name: string
          color: Database["public"]["Enums"]["label_color"]
          created_at?: string | null
        }
        Update: {
          id?: string
          card_id?: string | null
          name?: string
          color?: Database["public"]["Enums"]["label_color"]
          created_at?: string | null
        }
        Relationships: []
      }
      card_member_chips: {
        Row: {
          card_id: string
          user_id: string
          assigned_at: string | null
          first_name: string | null
          last_name: string | null
          avatar_url: string | null
        }
        Insert: {
          card_id: string
          user_id: string
          assigned_at?: string | null
          first_name?: string | null
          last_name?: string | null
          avatar_url?: string | null
        }
        Update: {
          card_id?: string
          user_id?: string
          assigned_at?: string | null
          first_name?: string | null
          last_name?: string | null
          avatar_url?: string | null
        }
        Relationships: []
      }
      card_members: {
        Row: {
          id: string
          card_id: string
          user_id: string
          assigned_at: string | null
          assigned_by: string | null
        }
        Insert: {
          id?: string
          card_id: string
          user_id: string
          assigned_at?: string | null
          assigned_by?: string | null
        }
        Update: {
          id?: string
          card_id?: string
          user_id?: string
          assigned_at?: string | null
          assigned_by?: string | null
        }
        Relationships: []
      }
      cards: {
        Row: {
          id: string
          list_id: string | null
          title: string
          description: string | null
          position: number
          assigned_to: string | null
          due_date: string | null
          completed: boolean | null
          created_at: string | null
          updated_at: string | null
          cover_color: string | null
          visibility: Database["public"]["Enums"]["card_visibility"] | null
          sync_to_calendar: boolean | null
          creator_id: string | null
          mentions: string[] | null
          created_by: string | null
          board_id: string
        }
        Insert: {
          id?: string
          list_id?: string | null
          title: string
          description?: string | null
          position?: number
          assigned_to?: string | null
          due_date?: string | null
          completed?: boolean | null
          created_at?: string | null
          updated_at?: string | null
          cover_color?: string | null
          visibility?: Database["public"]["Enums"]["card_visibility"] | null
          sync_to_calendar?: boolean | null
          creator_id?: string | null
          mentions?: string[] | null
          created_by?: string | null
          board_id: string
        }
        Update: {
          id?: string
          list_id?: string | null
          title?: string
          description?: string | null
          position?: number
          assigned_to?: string | null
          due_date?: string | null
          completed?: boolean | null
          created_at?: string | null
          updated_at?: string | null
          cover_color?: string | null
          visibility?: Database["public"]["Enums"]["card_visibility"] | null
          sync_to_calendar?: boolean | null
          creator_id?: string | null
          mentions?: string[] | null
          created_by?: string | null
          board_id?: string
        }
        Relationships: []
      }
      checklist_items: {
        Row: {
          id: string
          card_id: string | null
          title: string
          completed: boolean | null
          position: number
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          card_id?: string | null
          title: string
          completed?: boolean | null
          position?: number
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          card_id?: string | null
          title?: string
          completed?: boolean | null
          position?: number
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      communication_action_events: {
        Row: {
          id: string
          action_id: string
          event_id: string
          created_at: string | null
        }
        Insert: {
          id?: string
          action_id: string
          event_id: string
          created_at?: string | null
        }
        Update: {
          id?: string
          action_id?: string
          event_id?: string
          created_at?: string | null
        }
        Relationships: []
      }
      communication_actions: {
        Row: {
          id: string
          name: string
          description: string | null
          event_type: string
          created_by: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          name: string
          description?: string | null
          event_type: string
          created_by?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          name?: string
          description?: string | null
          event_type?: string
          created_by?: string | null
          created_at?: string | null
        }
        Relationships: []
      }
      coverage_crew: {
        Row: {
          id: string
          event_id: string
          user_id: string
          role: string
          status: string
          notes: string | null
          assigned_by: string | null
          created_at: string
          responded_at: string | null
        }
        Insert: {
          id?: string
          event_id: string
          user_id: string
          role: string
          status?: string
          notes?: string | null
          assigned_by?: string | null
          created_at?: string
          responded_at?: string | null
        }
        Update: {
          id?: string
          event_id?: string
          user_id?: string
          role?: string
          status?: string
          notes?: string | null
          assigned_by?: string | null
          created_at?: string
          responded_at?: string | null
        }
        Relationships: []
      }
      coverage_requests: {
        Row: {
          id: string
          event_id: string | null
          requester_id: string | null
          status: Database["public"]["Enums"]["coverage_request_status"] | null
          details: string | null
          approved_by: string | null
          approved_at: string | null
          created_at: string | null
          updated_at: string | null
          assigned_technician_id: string | null
          assigned_technician_name: string | null
          assigned_technician_email: string | null
          assigned_technician_phone: string | null
          coverage_symbol: string | null
          technician_role: string | null
          comment: string | null
          attachments: Json | null
          active: boolean | null
          technician_response: string | null
          technician_response_date: string | null
          technician_response_notes: string | null
          technician_id: string | null
          responded_at: string | null
          refused_by_name: string | null
          cancelled_by: string | null
          cancelled_at: string | null
        }
        Insert: {
          id?: string
          event_id?: string | null
          requester_id?: string | null
          status?: Database["public"]["Enums"]["coverage_request_status"] | null
          details?: string | null
          approved_by?: string | null
          approved_at?: string | null
          created_at?: string | null
          updated_at?: string | null
          assigned_technician_id?: string | null
          assigned_technician_name?: string | null
          assigned_technician_email?: string | null
          assigned_technician_phone?: string | null
          coverage_symbol?: string | null
          technician_role?: string | null
          comment?: string | null
          attachments?: Json | null
          active?: boolean | null
          technician_response?: string | null
          technician_response_date?: string | null
          technician_response_notes?: string | null
          technician_id?: string | null
          responded_at?: string | null
          refused_by_name?: string | null
          cancelled_by?: string | null
          cancelled_at?: string | null
        }
        Update: {
          id?: string
          event_id?: string | null
          requester_id?: string | null
          status?: Database["public"]["Enums"]["coverage_request_status"] | null
          details?: string | null
          approved_by?: string | null
          approved_at?: string | null
          created_at?: string | null
          updated_at?: string | null
          assigned_technician_id?: string | null
          assigned_technician_name?: string | null
          assigned_technician_email?: string | null
          assigned_technician_phone?: string | null
          coverage_symbol?: string | null
          technician_role?: string | null
          comment?: string | null
          attachments?: Json | null
          active?: boolean | null
          technician_response?: string | null
          technician_response_date?: string | null
          technician_response_notes?: string | null
          technician_id?: string | null
          responded_at?: string | null
          refused_by_name?: string | null
          cancelled_by?: string | null
          cancelled_at?: string | null
        }
        Relationships: []
      }
      device_tokens: {
        Row: {
          id: string
          user_id: string
          token: string
          platform: string | null
          is_active: boolean
          last_seen_at: string | null
        }
        Insert: {
          id?: string
          user_id: string
          token: string
          platform?: string | null
          is_active?: boolean
          last_seen_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          token?: string
          platform?: string | null
          is_active?: boolean
          last_seen_at?: string | null
        }
        Relationships: []
      }
      director_attendance: {
        Row: {
          id: string
          event_id: string
          director_id: string | null
          comments: string | null
          created_at: string
          updated_at: string
          created_by: string | null
          updated_by: string | null
          status: string | null
        }
        Insert: {
          id?: string
          event_id: string
          director_id?: string | null
          comments?: string | null
          created_at?: string
          updated_at?: string
          created_by?: string | null
          updated_by?: string | null
          status?: string | null
        }
        Update: {
          id?: string
          event_id?: string
          director_id?: string | null
          comments?: string | null
          created_at?: string
          updated_at?: string
          created_by?: string | null
          updated_by?: string | null
          status?: string | null
        }
        Relationships: []
      }
      employees: {
        Row: {
          id: string
          first_name: string | null
          last_name: string | null
          email: string
          phone: string | null
          job_title: string | null
          active: boolean | null
          created_at: string | null
          profile_id: string | null
        }
        Insert: {
          id?: string
          first_name?: string | null
          last_name?: string | null
          email: string
          phone?: string | null
          job_title?: string | null
          active?: boolean | null
          created_at?: string | null
          profile_id?: string | null
        }
        Update: {
          id?: string
          first_name?: string | null
          last_name?: string | null
          email?: string
          phone?: string | null
          job_title?: string | null
          active?: boolean | null
          created_at?: string | null
          profile_id?: string | null
        }
        Relationships: []
      }
      event_assignments: {
        Row: {
          id: string
          event_id: string
          user_id: string
          assigned_at: string | null
        }
        Insert: {
          id?: string
          event_id: string
          user_id: string
          assigned_at?: string | null
        }
        Update: {
          id?: string
          event_id?: string
          user_id?: string
          assigned_at?: string | null
        }
        Relationships: []
      }
      event_comment_reactions: {
        Row: {
          comment_id: string
          user_id: string
          type: string
          created_at: string
        }
        Insert: {
          comment_id: string
          user_id: string
          type?: string
          created_at?: string
        }
        Update: {
          comment_id?: string
          user_id?: string
          type?: string
          created_at?: string
        }
        Relationships: []
      }
      event_comment_attachments: {
        Row: {
          id: string
          comment_id: string
          path: string
          filename: string
          content_type: string | null
          size_bytes: number | null
          kind: string
          duration_ms: number | null
          created_at: string
        }
        Insert: {
          id?: string
          comment_id: string
          path: string
          filename: string
          content_type?: string | null
          size_bytes?: number | null
          kind?: string
          duration_ms?: number | null
          created_at?: string
        }
        Update: {
          id?: string
          comment_id?: string
          path?: string
          filename?: string
          content_type?: string | null
          size_bytes?: number | null
          kind?: string
          duration_ms?: number | null
          created_at?: string
        }
        Relationships: []
      }
      event_comment_reads: {
        Row: {
          comment_id: string
          user_id: string
          read_at: string
        }
        Insert: {
          comment_id: string
          user_id: string
          read_at?: string
        }
        Update: {
          comment_id?: string
          user_id?: string
          read_at?: string
        }
        Relationships: []
      }
      event_cost_adjustments: {
        Row: {
          event_id: string
          user_id: string
          amount_eur: number
          note: string | null
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          event_id: string
          user_id: string
          amount_eur: number
          note?: string | null
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          event_id?: string
          user_id?: string
          amount_eur?: number
          note?: string | null
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      event_comments: {
        Row: {
          id: string
          event_id: string
          author_id: string
          body: string
          mentions: string[] | null
          created_at: string
          parent_id: string | null
        }
        Insert: {
          id?: string
          event_id: string
          author_id: string
          body: string
          mentions?: string[] | null
          created_at?: string
          parent_id?: string | null
        }
        Update: {
          id?: string
          event_id?: string
          author_id?: string
          body?: string
          mentions?: string[] | null
          created_at?: string
          parent_id?: string | null
        }
        Relationships: []
      }
      event_discussion_archives: {
        Row: {
          user_id: string
          event_id: string
          archived_at: string
        }
        Insert: {
          user_id: string
          event_id: string
          archived_at?: string
        }
        Update: {
          user_id?: string
          event_id?: string
          archived_at?: string
        }
        Relationships: []
      }
      event_discussion_participants: {
        Row: {
          event_id: string
          user_id: string
          created_at: string | null
        }
        Insert: {
          event_id: string
          user_id: string
          created_at?: string | null
        }
        Update: {
          event_id?: string
          user_id?: string
          created_at?: string | null
        }
        Relationships: []
      }
      event_expense_attachments: {
        Row: {
          id: string
          expense_id: string | null
          file_url: string
          file_type: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          expense_id?: string | null
          file_url: string
          file_type?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          expense_id?: string | null
          file_url?: string
          file_type?: string | null
          created_at?: string | null
        }
        Relationships: []
      }
      event_expenses: {
        Row: {
          id: string
          event_id: string | null
          user_id: string
          toll_fees: number | null
          meal_fees: number | null
          mileage_fees: number | null
          other_fees: number | null
          other_fees_description: string | null
          created_at: string
          updated_at: string
          total_amount: number | null
          transport_fees: number | null
          parking_fees: number | null
          car_rental_fees: number | null
          fuel_fees: number | null
          hotel_fees: number | null
          description: string | null
          arrival_time: string | null
          departure_time: string | null
          distance_km: number | null
          file_url: string | null
          expense_date: string | null
          merchant_name: string | null
          currency: string | null
          original_amount: number | null
          exchange_rate: number | null
          exchange_rate_date: string | null
        }
        Insert: {
          id?: string
          event_id?: string | null
          user_id: string
          toll_fees?: number | null
          meal_fees?: number | null
          mileage_fees?: number | null
          other_fees?: number | null
          other_fees_description?: string | null
          created_at?: string
          updated_at?: string
          total_amount?: number | null
          transport_fees?: number | null
          parking_fees?: number | null
          car_rental_fees?: number | null
          fuel_fees?: number | null
          hotel_fees?: number | null
          description?: string | null
          arrival_time?: string | null
          departure_time?: string | null
          distance_km?: number | null
          file_url?: string | null
          expense_date?: string | null
          merchant_name?: string | null
          currency?: string | null
          original_amount?: number | null
          exchange_rate?: number | null
          exchange_rate_date?: string | null
        }
        Update: {
          id?: string
          event_id?: string | null
          user_id?: string
          toll_fees?: number | null
          meal_fees?: number | null
          mileage_fees?: number | null
          other_fees?: number | null
          other_fees_description?: string | null
          created_at?: string
          updated_at?: string
          total_amount?: number | null
          transport_fees?: number | null
          parking_fees?: number | null
          car_rental_fees?: number | null
          fuel_fees?: number | null
          hotel_fees?: number | null
          description?: string | null
          arrival_time?: string | null
          departure_time?: string | null
          distance_km?: number | null
          file_url?: string | null
          expense_date?: string | null
          merchant_name?: string | null
          currency?: string | null
          original_amount?: number | null
          exchange_rate?: number | null
          exchange_rate_date?: string | null
        }
        Relationships: []
      }
      event_file_share_items: {
        Row: {
          id: string
          share_id: string
          file_path: string
          filename: string
          created_at: string | null
        }
        Insert: {
          id?: string
          share_id: string
          file_path: string
          filename: string
          created_at?: string | null
        }
        Update: {
          id?: string
          share_id?: string
          file_path?: string
          filename?: string
          created_at?: string | null
        }
        Relationships: []
      }
      event_file_shares: {
        Row: {
          id: string
          file_id: string | null
          token: string
          expires_at: string
          created_at: string | null
          revoked: boolean | null
          views_count: number | null
          file_path: string | null
          filename: string | null
          message: string | null
        }
        Insert: {
          id?: string
          file_id?: string | null
          token: string
          expires_at: string
          created_at?: string | null
          revoked?: boolean | null
          views_count?: number | null
          file_path?: string | null
          filename?: string | null
          message?: string | null
        }
        Update: {
          id?: string
          file_id?: string | null
          token?: string
          expires_at?: string
          created_at?: string | null
          revoked?: boolean | null
          views_count?: number | null
          file_path?: string | null
          filename?: string | null
          message?: string | null
        }
        Relationships: []
      }
      event_files: {
        Row: {
          id: string
          event_id: string
          path: string | null
          filename: string
          content_type: string | null
          size_bytes: number | null
          created_at: string
          uploaded_by: string
          publish_info: Json | null
          storage_provider: string
          drive_file_id: string | null
          drive_web_view_link: string | null
          drive_purged_at: string | null
          folder: string | null
        }
        Insert: {
          id?: string
          event_id: string
          path?: string | null
          filename: string
          content_type?: string | null
          size_bytes?: number | null
          created_at?: string
          uploaded_by?: string
          publish_info?: Json | null
          storage_provider?: string
          drive_file_id?: string | null
          drive_web_view_link?: string | null
          drive_purged_at?: string | null
          folder?: string | null
        }
        Update: {
          id?: string
          event_id?: string
          path?: string | null
          filename?: string
          content_type?: string | null
          size_bytes?: number | null
          created_at?: string
          uploaded_by?: string
          publish_info?: Json | null
          storage_provider?: string
          drive_file_id?: string | null
          drive_web_view_link?: string | null
          drive_purged_at?: string | null
          folder?: string | null
        }
        Relationships: []
      }
      event_invoice_attachments: {
        Row: {
          id: string
          invoice_id: string | null
          file_url: string
          custom_name: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          invoice_id?: string | null
          file_url: string
          custom_name?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          invoice_id?: string | null
          file_url?: string
          custom_name?: string | null
          created_at?: string | null
        }
        Relationships: []
      }
      event_invoices: {
        Row: {
          id: string
          event_id: string | null
          user_id: string | null
          amount_ttc: number
          file_url: string | null
          status: string
          admin_comment: string | null
          created_at: string | null
          updated_at: string | null
          user_comment: string | null
          prestataire_comment: string | null
          comments: string | null
          payment_status: string | null
          paid_at: string | null
          submitted_at: string | null
          paid_by: string | null
          invoice_number: string | null
          invoice_date: string | null
          label: string | null
          amount_ht: number | null
          source: string
        }
        Insert: {
          id?: string
          event_id?: string | null
          user_id?: string | null
          amount_ttc: number
          file_url?: string | null
          status?: string
          admin_comment?: string | null
          created_at?: string | null
          updated_at?: string | null
          user_comment?: string | null
          prestataire_comment?: string | null
          comments?: string | null
          payment_status?: string | null
          paid_at?: string | null
          submitted_at?: string | null
          paid_by?: string | null
          invoice_number?: string | null
          invoice_date?: string | null
          label?: string | null
          amount_ht?: number | null
          source?: string
        }
        Update: {
          id?: string
          event_id?: string | null
          user_id?: string | null
          amount_ttc?: number
          file_url?: string | null
          status?: string
          admin_comment?: string | null
          created_at?: string | null
          updated_at?: string | null
          user_comment?: string | null
          prestataire_comment?: string | null
          comments?: string | null
          payment_status?: string | null
          paid_at?: string | null
          submitted_at?: string | null
          paid_by?: string | null
          invoice_number?: string | null
          invoice_date?: string | null
          label?: string | null
          amount_ht?: number | null
          source?: string
        }
        Relationships: []
      }
      event_reminders: {
        Row: {
          id: string
          event_id: string
          user_id: string
          remind_at: string
          reminder_offset: string
          channels: string[]
          sent_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          event_id: string
          user_id: string
          remind_at: string
          reminder_offset: string
          channels?: string[]
          sent_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          event_id?: string
          user_id?: string
          remind_at?: string
          reminder_offset?: string
          channels?: string[]
          sent_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      event_team_members: {
        Row: {
          id: string
          event_id: string
          user_id: string
          role: string
          created_at: string | null
        }
        Insert: {
          id?: string
          event_id: string
          user_id: string
          role: string
          created_at?: string | null
        }
        Update: {
          id?: string
          event_id?: string
          user_id?: string
          role?: string
          created_at?: string | null
        }
        Relationships: []
      }
      registration_contact_lists: {
        Row: { id: string; name: string; created_by: string | null; created_at: string }
        Insert: { id?: string; name: string; created_by?: string | null; created_at?: string }
        Update: { id?: string; name?: string; created_by?: string | null; created_at?: string }
        Relationships: []
      }
      registration_contact_list_members: {
        Row: { id: string; list_id: string; name: string; email: string | null; club: string | null; created_at: string; first_name: string | null; last_name: string | null; civility: string | null; phone: string | null; club_number: string | null; email_secondary: string | null; address: string | null; postal_code: string | null; city: string | null; lat: number | null; lng: number | null; geocoded_at: string | null; extra: Json; search: string | null }
        Insert: { id?: string; list_id: string; name: string; email?: string | null; club?: string | null; created_at?: string; first_name?: string | null; last_name?: string | null; civility?: string | null; phone?: string | null; club_number?: string | null; email_secondary?: string | null; address?: string | null; postal_code?: string | null; city?: string | null; lat?: number | null; lng?: number | null; geocoded_at?: string | null; extra?: Json }
        Update: { id?: string; list_id?: string; name?: string; email?: string | null; club?: string | null; created_at?: string; first_name?: string | null; last_name?: string | null; civility?: string | null; phone?: string | null; club_number?: string | null; email_secondary?: string | null; address?: string | null; postal_code?: string | null; city?: string | null; lat?: number | null; lng?: number | null; geocoded_at?: string | null; extra?: Json }
        Relationships: []
      }
      event_registration_campaigns: {
        Row: {
          id: string
          event_id: string
          subject: string
          message: string
          image_url: string | null
          video_url: string | null
          links: Json
          public_token: string
          status: string
          created_by: string | null
          created_at: string
          updated_at: string
          invitation_card_url: string | null
          banner_url: string | null
          pdf_url: string | null
          pdf_filename: string | null
          parking_label: string | null
          parking_address: string | null
          signatory_name: string | null
          signatory_title: string | null
          signature_image_url: string | null
          blocks: Json
          max_attendees_per_club: number | null
        }
        Insert: {
          id?: string
          event_id: string
          subject?: string
          message?: string
          image_url?: string | null
          video_url?: string | null
          links?: Json
          public_token?: string
          status?: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          invitation_card_url?: string | null
          banner_url?: string | null
          pdf_url?: string | null
          pdf_filename?: string | null
          parking_label?: string | null
          parking_address?: string | null
          signatory_name?: string | null
          signatory_title?: string | null
          signature_image_url?: string | null
          blocks?: Json
          max_attendees_per_club?: number | null
        }
        Update: {
          id?: string
          event_id?: string
          subject?: string
          message?: string
          image_url?: string | null
          video_url?: string | null
          links?: Json
          public_token?: string
          status?: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          invitation_card_url?: string | null
          banner_url?: string | null
          pdf_url?: string | null
          pdf_filename?: string | null
          parking_label?: string | null
          parking_address?: string | null
          signatory_name?: string | null
          signatory_title?: string | null
          signature_image_url?: string | null
          blocks?: Json
          max_attendees_per_club?: number | null
        }
        Relationships: []
      }
      event_registration_recipients: {
        Row: {
          id: string
          campaign_id: string
          token: string
          contact_id: string | null
          name: string
          email: string | null
          club: string | null
          source: string
          sent_at: string | null
          response: string | null
          responded_at: string | null
          created_at: string
          first_name: string | null
          last_name: string | null
          civility: string | null
          phone: string | null
          club_number: string | null
          email_secondary: string | null
          whatsapp_sent_at: string | null
          attendees: number | null
        }
        Insert: {
          id?: string
          campaign_id: string
          token?: string
          contact_id?: string | null
          name?: string
          email?: string | null
          club?: string | null
          source?: string
          sent_at?: string | null
          response?: string | null
          responded_at?: string | null
          created_at?: string
          first_name?: string | null
          last_name?: string | null
          civility?: string | null
          phone?: string | null
          club_number?: string | null
          email_secondary?: string | null
          whatsapp_sent_at?: string | null
          attendees?: number | null
        }
        Update: {
          id?: string
          campaign_id?: string
          token?: string
          contact_id?: string | null
          name?: string
          email?: string | null
          club?: string | null
          source?: string
          sent_at?: string | null
          response?: string | null
          responded_at?: string | null
          created_at?: string
          first_name?: string | null
          last_name?: string | null
          civility?: string | null
          phone?: string | null
          club_number?: string | null
          email_secondary?: string | null
          whatsapp_sent_at?: string | null
          attendees?: number | null
        }
        Relationships: []
      }
      events: {
        Row: {
          id: string
          title: string
          description: string | null
          start_date: string
          end_date: string
          location: string | null
          organizer_id: string | null
          status: Database["public"]["Enums"]["event_status"] | null
          requires_coverage: boolean | null
          created_at: string | null
          updated_at: string | null
          event_type: Database["public"]["Enums"]["event_type"] | null
          visibility: string
          board_id: string | null
          calendar_card_id: string | null
          type: string
          created_by: string | null
          show_in_calendar: boolean | null
          event_address: string | null
          event_coordinates: Json | null
          organizer_message: string | null
          updated_by: string | null
          google_event_id: string | null
          google_calendar_id: string | null
          google_connected_account_id: string | null
          online_meeting: boolean
          registration_enabled: boolean
        }
        Insert: {
          id?: string
          title: string
          description?: string | null
          start_date: string
          end_date: string
          location?: string | null
          organizer_id?: string | null
          status?: Database["public"]["Enums"]["event_status"] | null
          requires_coverage?: boolean | null
          created_at?: string | null
          updated_at?: string | null
          event_type?: Database["public"]["Enums"]["event_type"] | null
          visibility?: string
          board_id?: string | null
          calendar_card_id?: string | null
          type?: string
          created_by?: string | null
          show_in_calendar?: boolean | null
          event_address?: string | null
          event_coordinates?: Json | null
          organizer_message?: string | null
          updated_by?: string | null
          google_event_id?: string | null
          google_calendar_id?: string | null
          google_connected_account_id?: string | null
          online_meeting?: boolean
          registration_enabled?: boolean
        }
        Update: {
          id?: string
          title?: string
          description?: string | null
          start_date?: string
          end_date?: string
          location?: string | null
          organizer_id?: string | null
          status?: Database["public"]["Enums"]["event_status"] | null
          requires_coverage?: boolean | null
          created_at?: string | null
          updated_at?: string | null
          event_type?: Database["public"]["Enums"]["event_type"] | null
          visibility?: string
          board_id?: string | null
          calendar_card_id?: string | null
          type?: string
          created_by?: string | null
          show_in_calendar?: boolean | null
          event_address?: string | null
          event_coordinates?: Json | null
          organizer_message?: string | null
          updated_by?: string | null
          google_event_id?: string | null
          google_calendar_id?: string | null
          google_connected_account_id?: string | null
          online_meeting?: boolean
          registration_enabled?: boolean
        }
        Relationships: []
      }
      events_audit: {
        Row: {
          id: number
          ts: string | null
          action: string | null
          event_id: string | null
          old_calendar_card_id: string | null
          new_calendar_card_id: string | null
          old_show_in_calendar: boolean | null
          new_show_in_calendar: boolean | null
          jwt_uid: string | null
          txid: number | null
        }
        Insert: {
          id?: number
          ts?: string | null
          action?: string | null
          event_id?: string | null
          old_calendar_card_id?: string | null
          new_calendar_card_id?: string | null
          old_show_in_calendar?: boolean | null
          new_show_in_calendar?: boolean | null
          jwt_uid?: string | null
          txid?: number | null
        }
        Update: {
          id?: number
          ts?: string | null
          action?: string | null
          event_id?: string | null
          old_calendar_card_id?: string | null
          new_calendar_card_id?: string | null
          old_show_in_calendar?: boolean | null
          new_show_in_calendar?: boolean | null
          jwt_uid?: string | null
          txid?: number | null
        }
        Relationships: []
      }
      expense_attachments: {
        Row: {
          id: string
          submission_id: string | null
          file_url: string
          file_type: string | null
          created_at: string | null
          custom_name: string | null
          expense_id: string | null
        }
        Insert: {
          id?: string
          submission_id?: string | null
          file_url: string
          file_type?: string | null
          created_at?: string | null
          custom_name?: string | null
          expense_id?: string | null
        }
        Update: {
          id?: string
          submission_id?: string | null
          file_url?: string
          file_type?: string | null
          created_at?: string | null
          custom_name?: string | null
          expense_id?: string | null
        }
        Relationships: []
      }
      expense_documents: {
        Row: {
          id: string
          expense_id: string | null
          profile_id: string | null
          event_id: string | null
          document_type: string
          file_name: string
          file_path: string
          file_size: number | null
          uploaded_by: string
          created_at: string
        }
        Insert: {
          id?: string
          expense_id?: string | null
          profile_id?: string | null
          event_id?: string | null
          document_type: string
          file_name: string
          file_path: string
          file_size?: number | null
          uploaded_by: string
          created_at?: string
        }
        Update: {
          id?: string
          expense_id?: string | null
          profile_id?: string | null
          event_id?: string | null
          document_type?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          uploaded_by?: string
          created_at?: string
        }
        Relationships: []
      }
      expense_submissions: {
        Row: {
          id: string
          user_id: string
          event_id: string | null
          expense_ids: string[]
          total_amount: number
          status: string
          comments: string | null
          submitted_at: string
          reviewed_at: string | null
          reviewed_by: string | null
          reviewer_comments: string | null
          created_at: string
          updated_at: string
          toll_fees: number | null
          meal_fees: number | null
          other_fees: number | null
          other_fees_description: string | null
          distance_km: number | null
          duration_minutes: number | null
          reviewer_comment: string | null
          notified_at: string | null
          notified_month: string | null
          period_month: string | null
          expense_id: string | null
          paid_at: string | null
          paid_by: string | null
        }
        Insert: {
          id?: string
          user_id: string
          event_id?: string | null
          expense_ids?: string[]
          total_amount?: number
          status?: string
          comments?: string | null
          submitted_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_comments?: string | null
          created_at?: string
          updated_at?: string
          toll_fees?: number | null
          meal_fees?: number | null
          other_fees?: number | null
          other_fees_description?: string | null
          distance_km?: number | null
          duration_minutes?: number | null
          reviewer_comment?: string | null
          notified_at?: string | null
          notified_month?: string | null
          period_month?: string | null
          expense_id?: string | null
          paid_at?: string | null
          paid_by?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          event_id?: string | null
          expense_ids?: string[]
          total_amount?: number
          status?: string
          comments?: string | null
          submitted_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_comments?: string | null
          created_at?: string
          updated_at?: string
          toll_fees?: number | null
          meal_fees?: number | null
          other_fees?: number | null
          other_fees_description?: string | null
          distance_km?: number | null
          duration_minutes?: number | null
          reviewer_comment?: string | null
          notified_at?: string | null
          notified_month?: string | null
          period_month?: string | null
          expense_id?: string | null
          paid_at?: string | null
          paid_by?: string | null
        }
        Relationships: []
      }
      fcm_tokens: {
        Row: {
          id: string
          user_id: string
          token: string
          device_platform: string | null
          device_model: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          user_id: string
          token: string
          device_platform?: string | null
          device_model?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          token?: string
          device_platform?: string | null
          device_model?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      fixtures_catalog_raw: {
        Row: {
          id: number
          "Poule(code)": string | null
          "Nom abrégé": string | null
          Poule: string | null
          "Numéro de journée": string | null
          "Equipe recevante(nom)": string | null
          "Equipe visiteuse(nom)": string | null
          Jour: string | null
          "Date de match": string | null
          Heure: string | null
          "Code postal": string | null
          "Localité": string | null
          "Nom de l'installation": string | null
          "Voie-rue": string | null
          Garder: string | null
          created_at: string | null
        }
        Insert: {
          id?: number
          "Poule(code)"?: string | null
          "Nom abrégé"?: string | null
          Poule?: string | null
          "Numéro de journée"?: string | null
          "Equipe recevante(nom)"?: string | null
          "Equipe visiteuse(nom)"?: string | null
          Jour?: string | null
          "Date de match"?: string | null
          Heure?: string | null
          "Code postal"?: string | null
          "Localité"?: string | null
          "Nom de l'installation"?: string | null
          "Voie-rue"?: string | null
          Garder?: string | null
          created_at?: string | null
        }
        Update: {
          id?: number
          "Poule(code)"?: string | null
          "Nom abrégé"?: string | null
          Poule?: string | null
          "Numéro de journée"?: string | null
          "Equipe recevante(nom)"?: string | null
          "Equipe visiteuse(nom)"?: string | null
          Jour?: string | null
          "Date de match"?: string | null
          Heure?: string | null
          "Code postal"?: string | null
          "Localité"?: string | null
          "Nom de l'installation"?: string | null
          "Voie-rue"?: string | null
          Garder?: string | null
          created_at?: string | null
        }
        Relationships: []
      }
      gmail_accounts: {
        Row: {
          id: string
          employee_id: string | null
          access_token: string
          refresh_token: string | null
          expires_at: string | null
          created_at: string | null
          gmail_email: string | null
        }
        Insert: {
          id?: string
          employee_id?: string | null
          access_token: string
          refresh_token?: string | null
          expires_at?: string | null
          created_at?: string | null
          gmail_email?: string | null
        }
        Update: {
          id?: string
          employee_id?: string | null
          access_token?: string
          refresh_token?: string | null
          expires_at?: string | null
          created_at?: string | null
          gmail_email?: string | null
        }
        Relationships: []
      }
      hydromatch_inscriptions: {
        Row: {
          id: string
          created_at: string | null
          club_nom: string
          affiliation: string | null
          district: string | null
          ref_nom: string | null
          ref_email: string | null
          ref_tel: string | null
          maire_nom: string | null
          maire_tel: string | null
          photo_url: string | null
          type_inscription: string | null
          maire_email: string | null
          status: string | null
          notes: string | null
          adresse: string | null
        }
        Insert: {
          id?: string
          created_at?: string | null
          club_nom: string
          affiliation?: string | null
          district?: string | null
          ref_nom?: string | null
          ref_email?: string | null
          ref_tel?: string | null
          maire_nom?: string | null
          maire_tel?: string | null
          photo_url?: string | null
          type_inscription?: string | null
          maire_email?: string | null
          status?: string | null
          notes?: string | null
          adresse?: string | null
        }
        Update: {
          id?: string
          created_at?: string | null
          club_nom?: string
          affiliation?: string | null
          district?: string | null
          ref_nom?: string | null
          ref_email?: string | null
          ref_tel?: string | null
          maire_nom?: string | null
          maire_tel?: string | null
          photo_url?: string | null
          type_inscription?: string | null
          maire_email?: string | null
          status?: string | null
          notes?: string | null
          adresse?: string | null
        }
        Relationships: []
      }
      invoices: {
        Row: {
          id: string
          event_id: string
          provider_id: string
          file_id: string
          file_name: string
          file_url: string
          status: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          event_id: string
          provider_id: string
          file_id: string
          file_name: string
          file_url: string
          status?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          event_id?: string
          provider_id?: string
          file_id?: string
          file_name?: string
          file_url?: string
          status?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      lists: {
        Row: {
          id: string
          board_id: string | null
          title: string
          position: number
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          board_id?: string | null
          title: string
          position?: number
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          board_id?: string | null
          title?: string
          position?: number
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      message_archives: {
        Row: {
          user_id: string
          event_id: string
          archived_at: string
        }
        Insert: {
          user_id: string
          event_id: string
          archived_at?: string
        }
        Update: {
          user_id?: string
          event_id?: string
          archived_at?: string
        }
        Relationships: []
      }
      message_mailbox: {
        Row: {
          user_id: string
          event_id: string
          last_comment_id: string | null
          last_message_at: string
          last_message_preview: string | null
          last_author_id: string | null
          unread_count: number
          archived: boolean
          pinned: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          event_id: string
          last_comment_id?: string | null
          last_message_at?: string
          last_message_preview?: string | null
          last_author_id?: string | null
          unread_count?: number
          archived?: boolean
          pinned?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          event_id?: string
          last_comment_id?: string | null
          last_message_at?: string
          last_message_preview?: string | null
          last_author_id?: string | null
          unread_count?: number
          archived?: boolean
          pinned?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      monthly_expense_notifications: {
        Row: {
          id: string
          user_id: string
          month: string
          notified_at: string
          created_at: string | null
        }
        Insert: {
          id?: string
          user_id: string
          month: string
          notified_at?: string
          created_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          month?: string
          notified_at?: string
          created_at?: string | null
        }
        Relationships: []
      }
      notification_logs: {
        Row: {
          id: number
          sent_at: string | null
          user_email: string | null
          subject: string | null
          status: string | null
          raw_response: Json | null
        }
        Insert: {
          id?: number
          sent_at?: string | null
          user_email?: string | null
          subject?: string | null
          status?: string | null
          raw_response?: Json | null
        }
        Update: {
          id?: number
          sent_at?: string | null
          user_email?: string | null
          subject?: string | null
          status?: string | null
          raw_response?: Json | null
        }
        Relationships: []
      }
      notification_outbox: {
        Row: {
          id: string
          type: string
          recipient: string
          event_id: string | null
          comment_id: string | null
          created_at: string
          dedupe_key: string
        }
        Insert: {
          id?: string
          type: string
          recipient: string
          event_id?: string | null
          comment_id?: string | null
          created_at?: string
          dedupe_key: string
        }
        Update: {
          id?: string
          type?: string
          recipient?: string
          event_id?: string | null
          comment_id?: string | null
          created_at?: string
          dedupe_key?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          id: string
          user_id: string | null
          type: Database["public"]["Enums"]["notification_type"]
          title: string
          message: string
          data: Json | null
          read: boolean | null
          created_at: string | null
          user_email: string | null
          user_name: string | null
          status: string | null
          event_id: string | null
          payload: Json | null
          is_deleted: boolean
          push_sent_at: string | null
          push_attempts: number | null
          push_last_status: string | null
          push_last_error: string | null
          push_enqueued_at: string | null
          actor_name: string | null
          email_status: string | null
          email_sent_at: string | null
        }
        Insert: {
          id?: string
          user_id?: string | null
          type: Database["public"]["Enums"]["notification_type"]
          title: string
          message?: string
          data?: Json | null
          read?: boolean | null
          created_at?: string | null
          user_email?: string | null
          user_name?: string | null
          status?: string | null
          event_id?: string | null
          payload?: Json | null
          is_deleted?: boolean
          push_sent_at?: string | null
          push_attempts?: number | null
          push_last_status?: string | null
          push_last_error?: string | null
          push_enqueued_at?: string | null
          actor_name?: string | null
          email_status?: string | null
          email_sent_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string | null
          type?: Database["public"]["Enums"]["notification_type"]
          title?: string
          message?: string
          data?: Json | null
          read?: boolean | null
          created_at?: string | null
          user_email?: string | null
          user_name?: string | null
          status?: string | null
          event_id?: string | null
          payload?: Json | null
          is_deleted?: boolean
          push_sent_at?: string | null
          push_attempts?: number | null
          push_last_status?: string | null
          push_last_error?: string | null
          push_enqueued_at?: string | null
          actor_name?: string | null
          email_status?: string | null
          email_sent_at?: string | null
        }
        Relationships: []
      }
      organisations: {
        Row: {
          id: string
          name: string
          slug: string
          logo_url: string | null
          primary_color: string | null
          created_at: string | null
          color: string | null
          bg_color: string | null
          show_sponsors: boolean | null
          sponsors: Json | null
          nb_licencies: number | null
          is_active: boolean | null
          structure_type: string | null
          parent_organisation_id: string | null
          specialties: Json | null
          specialty: string | null
          zone_ligue: boolean | null
          zone_all_districts: boolean | null
          zone_district_ids: Json | null
        }
        Insert: {
          id?: string
          name: string
          slug: string
          logo_url?: string | null
          primary_color?: string | null
          created_at?: string | null
          color?: string | null
          bg_color?: string | null
          show_sponsors?: boolean | null
          sponsors?: Json | null
          nb_licencies?: number | null
          is_active?: boolean | null
          structure_type?: string | null
          parent_organisation_id?: string | null
          specialties?: Json | null
          specialty?: string | null
          zone_ligue?: boolean | null
          zone_all_districts?: boolean | null
          zone_district_ids?: Json | null
        }
        Update: {
          id?: string
          name?: string
          slug?: string
          logo_url?: string | null
          primary_color?: string | null
          created_at?: string | null
          color?: string | null
          bg_color?: string | null
          show_sponsors?: boolean | null
          sponsors?: Json | null
          nb_licencies?: number | null
          is_active?: boolean | null
          structure_type?: string | null
          parent_organisation_id?: string | null
          specialties?: Json | null
          specialty?: string | null
          zone_ligue?: boolean | null
          zone_all_districts?: boolean | null
          zone_district_ids?: Json | null
        }
        Relationships: []
      }
      profile_specialties: {
        Row: {
          user_id: string
          specialty_id: string
          created_at: string
        }
        Insert: {
          user_id: string
          specialty_id: string
          created_at?: string
        }
        Update: {
          user_id?: string
          specialty_id?: string
          created_at?: string
        }
        Relationships: []
      }
      prestataire_profiles: {
        Row: {
          user_id: string
          company_name: string | null
          siret: string | null
          vat_number: string | null
          iban: string | null
          billing_address: string | null
          mail_domains: string[]
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          user_id: string
          company_name?: string | null
          siret?: string | null
          vat_number?: string | null
          iban?: string | null
          billing_address?: string | null
          mail_domains?: string[]
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          user_id?: string
          company_name?: string | null
          siret?: string | null
          vat_number?: string | null
          iban?: string | null
          billing_address?: string | null
          mail_domains?: string[]
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          id: string
          first_name: string | null
          last_name: string | null
          email: string | null
          role: Database["public"]["Enums"]["user_role"] | null
          created_at: string | null
          updated_at: string | null
          sector: Database["public"]["Enums"]["sector_type"] | null
          avatar_url: string | null
          default_calendar_view: string | null
          theme: string | null
          home_address: string | null
          address_private: boolean
          license_plate: string | null
          home_coordinates: Json | null
          employment_type: Database["public"]["Enums"]["employment_type"] | null
          has_company_car: boolean | null
          has_ged_access: boolean | null
          organisation_id: string | null
          notify_email: boolean
          notify_push: boolean
          hate_alert_email: boolean
          hate_alert_push: boolean
          notification_prefs: Json
          expense_validator_id: string | null
          home_service: string | null
          daily_digest_email: boolean
          daily_digest_sent_on: string | null
          calendar_prefs: Json
          birth_date: string | null
          birthday_announced_on: string | null
        }
        Insert: {
          id: string
          first_name?: string | null
          last_name?: string | null
          email?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          created_at?: string | null
          updated_at?: string | null
          sector?: Database["public"]["Enums"]["sector_type"] | null
          avatar_url?: string | null
          default_calendar_view?: string | null
          theme?: string | null
          home_address?: string | null
          address_private?: boolean
          license_plate?: string | null
          home_coordinates?: Json | null
          employment_type?: Database["public"]["Enums"]["employment_type"] | null
          has_company_car?: boolean | null
          has_ged_access?: boolean | null
          organisation_id?: string | null
          notify_email?: boolean
          notify_push?: boolean
          hate_alert_email?: boolean
          hate_alert_push?: boolean
          notification_prefs?: Json
          expense_validator_id?: string | null
          home_service?: string | null
          daily_digest_email?: boolean
          daily_digest_sent_on?: string | null
          calendar_prefs?: Json
          birth_date?: string | null
          birthday_announced_on?: string | null
        }
        Update: {
          id?: string
          first_name?: string | null
          last_name?: string | null
          email?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          created_at?: string | null
          updated_at?: string | null
          sector?: Database["public"]["Enums"]["sector_type"] | null
          avatar_url?: string | null
          default_calendar_view?: string | null
          theme?: string | null
          home_address?: string | null
          address_private?: boolean
          license_plate?: string | null
          home_coordinates?: Json | null
          employment_type?: Database["public"]["Enums"]["employment_type"] | null
          has_company_car?: boolean | null
          has_ged_access?: boolean | null
          organisation_id?: string | null
          notify_email?: boolean
          notify_push?: boolean
          hate_alert_email?: boolean
          hate_alert_push?: boolean
          notification_prefs?: Json
          expense_validator_id?: string | null
          home_service?: string | null
          daily_digest_email?: boolean
          daily_digest_sent_on?: string | null
          calendar_prefs?: Json
          birth_date?: string | null
          birthday_announced_on?: string | null
        }
        Relationships: []
      }
      profiles_quiz: {
        Row: {
          id: string
          first_name: string | null
          last_name: string | null
          email: string | null
          phone: string | null
          avatar_url: string | null
          quiz_role: string | null
          organisation_id: string | null
          created_at: string | null
          updated_at: string | null
          access_starts_at: string | null
          access_ends_at: string | null
          access_revoked_at: string | null
          invited_by: string | null
          invited_at: string | null
        }
        Insert: {
          id: string
          first_name?: string | null
          last_name?: string | null
          email?: string | null
          phone?: string | null
          avatar_url?: string | null
          quiz_role?: string | null
          organisation_id?: string | null
          created_at?: string | null
          updated_at?: string | null
          access_starts_at?: string | null
          access_ends_at?: string | null
          access_revoked_at?: string | null
          invited_by?: string | null
          invited_at?: string | null
        }
        Update: {
          id?: string
          first_name?: string | null
          last_name?: string | null
          email?: string | null
          phone?: string | null
          avatar_url?: string | null
          quiz_role?: string | null
          organisation_id?: string | null
          created_at?: string | null
          updated_at?: string | null
          access_starts_at?: string | null
          access_ends_at?: string | null
          access_revoked_at?: string | null
          invited_by?: string | null
          invited_at?: string | null
        }
        Relationships: []
      }
      push_outbox: {
        Row: {
          id: number
          user_id: string
          title: string
          body: string
          data: Json
          created_at: string
          dispatched_at: string | null
          last_status: number | null
          last_error: string | null
          notification_id: string | null
          type: string | null
          event_id: string | null
          card_id: string | null
          comment_id: string | null
          dedupe_key: string | null
          processing_at: string | null
        }
        Insert: {
          id?: number
          user_id: string
          title: string
          body: string
          data?: Json
          created_at?: string
          dispatched_at?: string | null
          last_status?: number | null
          last_error?: string | null
          notification_id?: string | null
          type?: string | null
          event_id?: string | null
          card_id?: string | null
          comment_id?: string | null
          dedupe_key?: string | null
          processing_at?: string | null
        }
        Update: {
          id?: number
          user_id?: string
          title?: string
          body?: string
          data?: Json
          created_at?: string
          dispatched_at?: string | null
          last_status?: number | null
          last_error?: string | null
          notification_id?: string | null
          type?: string | null
          event_id?: string | null
          card_id?: string | null
          comment_id?: string | null
          dedupe_key?: string | null
          processing_at?: string | null
        }
        Relationships: []
      }
      push_queue: {
        Row: {
          id: number
          notification_id: string
          dispatched_at: string | null
          last_status: string | null
          last_error: string | null
          created_at: string | null
        }
        Insert: {
          id?: number
          notification_id: string
          dispatched_at?: string | null
          last_status?: string | null
          last_error?: string | null
          created_at?: string | null
        }
        Update: {
          id?: number
          notification_id?: string
          dispatched_at?: string | null
          last_status?: string | null
          last_error?: string | null
          created_at?: string | null
        }
        Relationships: []
      }
      quiz_activation_tokens: {
        Row: {
          id: string
          user_id: string | null
          token: string
          expires_at: string
          used: boolean | null
          created_at: string | null
        }
        Insert: {
          id?: string
          user_id?: string | null
          token: string
          expires_at: string
          used?: boolean | null
          created_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string | null
          token?: string
          expires_at?: string
          used?: boolean | null
          created_at?: string | null
        }
        Relationships: []
      }
      quiz_adherent_requests: {
        Row: {
          id: string
          organisation_id: string
          first_name: string
          last_name: string
          email: string
          phone: string | null
          status: string
          rejection_reason: string | null
          reviewed_by: string | null
          reviewed_at: string | null
          created_at: string
          account_email: string | null
          motivation: string | null
          declared_organisation_id: string | null
          specialty: string | null
        }
        Insert: {
          id?: string
          organisation_id: string
          first_name: string
          last_name: string
          email: string
          phone?: string | null
          status?: string
          rejection_reason?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          created_at?: string
          account_email?: string | null
          motivation?: string | null
          declared_organisation_id?: string | null
          specialty?: string | null
        }
        Update: {
          id?: string
          organisation_id?: string
          first_name?: string
          last_name?: string
          email?: string
          phone?: string | null
          status?: string
          rejection_reason?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          created_at?: string
          account_email?: string | null
          motivation?: string | null
          declared_organisation_id?: string | null
          specialty?: string | null
        }
        Relationships: []
      }
      quiz_affiliation_requests: {
        Row: {
          id: string
          profile_id: string
          organisation_id: string
          message: string | null
          status: string
          reviewed_by: string | null
          reviewed_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          profile_id: string
          organisation_id: string
          message?: string | null
          status?: string
          reviewed_by?: string | null
          reviewed_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          profile_id?: string
          organisation_id?: string
          message?: string | null
          status?: string
          reviewed_by?: string | null
          reviewed_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      quiz_announcement_recipients: {
        Row: {
          id: string
          announcement_id: string
          profile_id: string | null
          email: string
          resend_message_id: string | null
          sent_at: string
          delivered_at: string | null
          opened_at: string | null
          open_count: number
        }
        Insert: {
          id?: string
          announcement_id: string
          profile_id?: string | null
          email: string
          resend_message_id?: string | null
          sent_at?: string
          delivered_at?: string | null
          opened_at?: string | null
          open_count?: number
        }
        Update: {
          id?: string
          announcement_id?: string
          profile_id?: string | null
          email?: string
          resend_message_id?: string | null
          sent_at?: string
          delivered_at?: string | null
          opened_at?: string | null
          open_count?: number
        }
        Relationships: []
      }
      quiz_announcements: {
        Row: {
          id: string
          subject: string
          body: string
          audience: string
          recipient_count: number
          sent_by: string
          sent_at: string
        }
        Insert: {
          id?: string
          subject: string
          body: string
          audience: string
          recipient_count?: number
          sent_by: string
          sent_at?: string
        }
        Update: {
          id?: string
          subject?: string
          body?: string
          audience?: string
          recipient_count?: number
          sent_by?: string
          sent_at?: string
        }
        Relationships: []
      }
      quiz_annuaire_contact_groups: {
        Row: {
          id: string
          contact_id: string
          group_id: string
        }
        Insert: {
          id?: string
          contact_id: string
          group_id: string
        }
        Update: {
          id?: string
          contact_id?: string
          group_id?: string
        }
        Relationships: []
      }
      quiz_annuaire_contacts: {
        Row: {
          id: string
          organisation_id: string
          name: string
          email: string | null
          phone: string | null
          created_at: string
          updated_at: string
          club: string | null
          club_address: string | null
        }
        Insert: {
          id?: string
          organisation_id: string
          name: string
          email?: string | null
          phone?: string | null
          created_at?: string
          updated_at?: string
          club?: string | null
          club_address?: string | null
        }
        Update: {
          id?: string
          organisation_id?: string
          name?: string
          email?: string | null
          phone?: string | null
          created_at?: string
          updated_at?: string
          club?: string | null
          club_address?: string | null
        }
        Relationships: []
      }
      quiz_annuaire_groups: {
        Row: {
          id: string
          organisation_id: string
          name: string
          created_at: string
        }
        Insert: {
          id?: string
          organisation_id: string
          name: string
          created_at?: string
        }
        Update: {
          id?: string
          organisation_id?: string
          name?: string
          created_at?: string
        }
        Relationships: []
      }
      quiz_annuaire_share_groups: {
        Row: {
          id: string
          share_id: string
          group_id: string | null
          group_name: string
        }
        Insert: {
          id?: string
          share_id: string
          group_id?: string | null
          group_name: string
        }
        Update: {
          id?: string
          share_id?: string
          group_id?: string | null
          group_name?: string
        }
        Relationships: []
      }
      quiz_annuaire_shares: {
        Row: {
          id: string
          organisation_id: string
          created_by: string
          message: string | null
          links: Json | null
          documents: Json | null
          channel_email: boolean
          channel_whatsapp: boolean
          email_attempted: number
          whatsapp_sent: number
          whatsapp_failed: number
          created_at: string
          subject: string | null
        }
        Insert: {
          id?: string
          organisation_id: string
          created_by: string
          message?: string | null
          links?: Json | null
          documents?: Json | null
          channel_email?: boolean
          channel_whatsapp?: boolean
          email_attempted?: number
          whatsapp_sent?: number
          whatsapp_failed?: number
          created_at?: string
          subject?: string | null
        }
        Update: {
          id?: string
          organisation_id?: string
          created_by?: string
          message?: string | null
          links?: Json | null
          documents?: Json | null
          channel_email?: boolean
          channel_whatsapp?: boolean
          email_attempted?: number
          whatsapp_sent?: number
          whatsapp_failed?: number
          created_at?: string
          subject?: string | null
        }
        Relationships: []
      }
      quiz_annuaire_signup_links: {
        Row: {
          id: string
          organisation_id: string
          group_id: string
          token: string
          allow_club: boolean
          allow_club_address: boolean
          submission_count: number
          last_submission_at: string | null
          created_by: string
          created_at: string
          revoked_at: string | null
        }
        Insert: {
          id?: string
          organisation_id: string
          group_id: string
          token: string
          allow_club?: boolean
          allow_club_address?: boolean
          submission_count?: number
          last_submission_at?: string | null
          created_by: string
          created_at?: string
          revoked_at?: string | null
        }
        Update: {
          id?: string
          organisation_id?: string
          group_id?: string
          token?: string
          allow_club?: boolean
          allow_club_address?: boolean
          submission_count?: number
          last_submission_at?: string | null
          created_by?: string
          created_at?: string
          revoked_at?: string | null
        }
        Relationships: []
      }
      quiz_answers: {
        Row: {
          id: string
          participant_id: string | null
          question_id: string | null
          selected_index: number
          created_at: string | null
          duration_seconds: number | null
          session_id: string | null
          is_correct: boolean | null
          answer_x: number | null
          answer_y: number | null
          answer_text: string | null
          word_slot: number | null
        }
        Insert: {
          id?: string
          participant_id?: string | null
          question_id?: string | null
          selected_index: number
          created_at?: string | null
          duration_seconds?: number | null
          session_id?: string | null
          is_correct?: boolean | null
          answer_x?: number | null
          answer_y?: number | null
          answer_text?: string | null
          word_slot?: number | null
        }
        Update: {
          id?: string
          participant_id?: string | null
          question_id?: string | null
          selected_index?: number
          created_at?: string | null
          duration_seconds?: number | null
          session_id?: string | null
          is_correct?: boolean | null
          answer_x?: number | null
          answer_y?: number | null
          answer_text?: string | null
          word_slot?: number | null
        }
        Relationships: []
      }
      quiz_library_media: {
        Row: {
          id: string
          organisation_id: string
          uploaded_by: string
          file_name: string
          file_url: string
          storage_path: string
          file_type: string
          file_size: number | null
          is_shared: boolean
          created_at: string
        }
        Insert: {
          id?: string
          organisation_id: string
          uploaded_by: string
          file_name: string
          file_url: string
          storage_path: string
          file_type: string
          file_size?: number | null
          is_shared?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          organisation_id?: string
          uploaded_by?: string
          file_name?: string
          file_url?: string
          storage_path?: string
          file_type?: string
          file_size?: number | null
          is_shared?: boolean
          created_at?: string
        }
        Relationships: []
      }
      quiz_member_requests: {
        Row: {
          id: string
          organisation_id: string
          structure_name: string
          structure_type: string
          department: string | null
          nb_licencies: number | null
          contact_email: string
          contact_first_name: string | null
          contact_last_name: string | null
          contact_phone: string | null
          logo_url: string | null
          motivation: string | null
          status: string | null
          reviewed_by: string | null
          reviewed_at: string | null
          rejection_reason: string | null
          created_at: string | null
          updated_at: string | null
          specialty: string | null
          zone_ligue: boolean | null
          zone_all_districts: boolean | null
          zone_district_ids: Json | null
        }
        Insert: {
          id?: string
          organisation_id: string
          structure_name: string
          structure_type: string
          department?: string | null
          nb_licencies?: number | null
          contact_email: string
          contact_first_name?: string | null
          contact_last_name?: string | null
          contact_phone?: string | null
          logo_url?: string | null
          motivation?: string | null
          status?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          rejection_reason?: string | null
          created_at?: string | null
          updated_at?: string | null
          specialty?: string | null
          zone_ligue?: boolean | null
          zone_all_districts?: boolean | null
          zone_district_ids?: Json | null
        }
        Update: {
          id?: string
          organisation_id?: string
          structure_name?: string
          structure_type?: string
          department?: string | null
          nb_licencies?: number | null
          contact_email?: string
          contact_first_name?: string | null
          contact_last_name?: string | null
          contact_phone?: string | null
          logo_url?: string | null
          motivation?: string | null
          status?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          rejection_reason?: string | null
          created_at?: string | null
          updated_at?: string | null
          specialty?: string | null
          zone_ligue?: boolean | null
          zone_all_districts?: boolean | null
          zone_district_ids?: Json | null
        }
        Relationships: []
      }
      quiz_notifications: {
        Row: {
          id: string
          recipient_id: string
          type: string
          title: string
          body: string | null
          link: string | null
          read_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          recipient_id: string
          type: string
          title: string
          body?: string | null
          link?: string | null
          read_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          recipient_id?: string
          type?: string
          title?: string
          body?: string | null
          link?: string | null
          read_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      quiz_organizer_requests: {
        Row: {
          id: string
          structure_name: string
          structure_type: string
          department: string | null
          nb_licencies: number | null
          contact_email: string
          contact_first_name: string | null
          contact_last_name: string | null
          contact_phone: string | null
          logo_url: string | null
          motivation: string | null
          status: string | null
          reviewed_by: string | null
          reviewed_at: string | null
          rejection_reason: string | null
          created_at: string | null
          updated_at: string | null
          account_email: string | null
          specialties: Json | null
        }
        Insert: {
          id?: string
          structure_name: string
          structure_type: string
          department?: string | null
          nb_licencies?: number | null
          contact_email: string
          contact_first_name?: string | null
          contact_last_name?: string | null
          contact_phone?: string | null
          logo_url?: string | null
          motivation?: string | null
          status?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          rejection_reason?: string | null
          created_at?: string | null
          updated_at?: string | null
          account_email?: string | null
          specialties?: Json | null
        }
        Update: {
          id?: string
          structure_name?: string
          structure_type?: string
          department?: string | null
          nb_licencies?: number | null
          contact_email?: string
          contact_first_name?: string | null
          contact_last_name?: string | null
          contact_phone?: string | null
          logo_url?: string | null
          motivation?: string | null
          status?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          rejection_reason?: string | null
          created_at?: string | null
          updated_at?: string | null
          account_email?: string | null
          specialties?: Json | null
        }
        Relationships: []
      }
      quiz_participants: {
        Row: {
          id: string
          session_id: string | null
          name: string
          score: number | null
          color: string | null
          phone: string | null
        }
        Insert: {
          id?: string
          session_id?: string | null
          name: string
          score?: number | null
          color?: string | null
          phone?: string | null
        }
        Update: {
          id?: string
          session_id?: string | null
          name?: string
          score?: number | null
          color?: string | null
          phone?: string | null
        }
        Relationships: []
      }
      quiz_phone_verifications: {
        Row: {
          id: string
          session_id: string
          phone: string
          code: string
          attempts: number
          expires_at: string
          verified_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          session_id: string
          phone: string
          code: string
          attempts?: number
          expires_at: string
          verified_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          session_id?: string
          phone?: string
          code?: string
          attempts?: number
          expires_at?: string
          verified_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      quiz_platform_ads: {
        Row: {
          id: string
          is_active: boolean | null
          host_media_url: string | null
          host_media_type: string | null
          host_storage_path: string | null
          host_layout: string | null
          player_media_url: string | null
          player_media_type: string | null
          player_storage_path: string | null
          updated_by: string | null
          updated_at: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          is_active?: boolean | null
          host_media_url?: string | null
          host_media_type?: string | null
          host_storage_path?: string | null
          host_layout?: string | null
          player_media_url?: string | null
          player_media_type?: string | null
          player_storage_path?: string | null
          updated_by?: string | null
          updated_at?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          is_active?: boolean | null
          host_media_url?: string | null
          host_media_type?: string | null
          host_storage_path?: string | null
          host_layout?: string | null
          player_media_url?: string | null
          player_media_type?: string | null
          player_storage_path?: string | null
          updated_by?: string | null
          updated_at?: string | null
          created_at?: string | null
        }
        Relationships: []
      }
      quiz_profile_affiliations: {
        Row: {
          id: string
          profile_id: string
          organisation_id: string
          created_at: string
        }
        Insert: {
          id?: string
          profile_id: string
          organisation_id: string
          created_at?: string
        }
        Update: {
          id?: string
          profile_id?: string
          organisation_id?: string
          created_at?: string
        }
        Relationships: []
      }
      quiz_questions: {
        Row: {
          id: string
          quiz_id: string | null
          question_text: string
          options: Json
          correct_option: string | null
          last_scored_session: string | null
          created_at: string | null
          position: number
          time_limit: number | null
          points: number | null
          media_url: string | null
          media_type: string | null
          media_preview_time: number | null
          media_source: string | null
          illustration_url: string | null
          question_type: string | null
          target_x: number | null
          target_y: number | null
          word_cloud_max_words: number | null
          poll_allow_multiple: boolean | null
          allow_multiple_correct: boolean | null
          correct_options: Json | null
          partial_credit: boolean | null
          explanation: string | null
        }
        Insert: {
          id?: string
          quiz_id?: string | null
          question_text: string
          options: Json
          correct_option?: string | null
          last_scored_session?: string | null
          created_at?: string | null
          position?: number
          time_limit?: number | null
          points?: number | null
          media_url?: string | null
          media_type?: string | null
          media_preview_time?: number | null
          media_source?: string | null
          illustration_url?: string | null
          question_type?: string | null
          target_x?: number | null
          target_y?: number | null
          word_cloud_max_words?: number | null
          poll_allow_multiple?: boolean | null
          allow_multiple_correct?: boolean | null
          correct_options?: Json | null
          partial_credit?: boolean | null
          explanation?: string | null
        }
        Update: {
          id?: string
          quiz_id?: string | null
          question_text?: string
          options?: Json
          correct_option?: string | null
          last_scored_session?: string | null
          created_at?: string | null
          position?: number
          time_limit?: number | null
          points?: number | null
          media_url?: string | null
          media_type?: string | null
          media_preview_time?: number | null
          media_source?: string | null
          illustration_url?: string | null
          question_type?: string | null
          target_x?: number | null
          target_y?: number | null
          word_cloud_max_words?: number | null
          poll_allow_multiple?: boolean | null
          allow_multiple_correct?: boolean | null
          correct_options?: Json | null
          partial_credit?: boolean | null
          explanation?: string | null
        }
        Relationships: []
      }
      quiz_report_shares: {
        Row: {
          id: string
          session_id: string
          token: string
          created_by: string
          created_at: string
          revoked_at: string | null
        }
        Insert: {
          id?: string
          session_id: string
          token: string
          created_by: string
          created_at?: string
          revoked_at?: string | null
        }
        Update: {
          id?: string
          session_id?: string
          token?: string
          created_by?: string
          created_at?: string
          revoked_at?: string | null
        }
        Relationships: []
      }
      quiz_sessions: {
        Row: {
          id: string
          quiz_id: string | null
          code: string
          current_question_id: string | null
          is_active: boolean | null
          created_at: string | null
          host_id: string | null
          status: string | null
          current_question_index: number | null
          answer_revealed: boolean | null
          question_started_at: string | null
          mode: string | null
          starts_at: string | null
          ends_at: string | null
          whatsapp_group_url: string | null
        }
        Insert: {
          id?: string
          quiz_id?: string | null
          code: string
          current_question_id?: string | null
          is_active?: boolean | null
          created_at?: string | null
          host_id?: string | null
          status?: string | null
          current_question_index?: number | null
          answer_revealed?: boolean | null
          question_started_at?: string | null
          mode?: string | null
          starts_at?: string | null
          ends_at?: string | null
          whatsapp_group_url?: string | null
        }
        Update: {
          id?: string
          quiz_id?: string | null
          code?: string
          current_question_id?: string | null
          is_active?: boolean | null
          created_at?: string | null
          host_id?: string | null
          status?: string | null
          current_question_index?: number | null
          answer_revealed?: boolean | null
          question_started_at?: string | null
          mode?: string | null
          starts_at?: string | null
          ends_at?: string | null
          whatsapp_group_url?: string | null
        }
        Relationships: []
      }
      quiz_shares: {
        Row: {
          id: string
          quiz_id: string
          shared_by: string
          profile_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          quiz_id: string
          shared_by: string
          profile_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          quiz_id?: string
          shared_by?: string
          profile_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      quizzes: {
        Row: {
          id: string
          title: string
          background_url: string | null
          question_duration: number | null
          created_by: string | null
          created_at: string | null
          logo_url: string | null
          primary_color: string | null
          button_color: string | null
          button_text_color: string | null
          brand_title: string | null
          category: string | null
          color: string | null
          organisation_id: string | null
          updated_at: string | null
          reveal_who_answered: boolean | null
          remote_phone_verification: boolean | null
        }
        Insert: {
          id?: string
          title: string
          background_url?: string | null
          question_duration?: number | null
          created_by?: string | null
          created_at?: string | null
          logo_url?: string | null
          primary_color?: string | null
          button_color?: string | null
          button_text_color?: string | null
          brand_title?: string | null
          category?: string | null
          color?: string | null
          organisation_id?: string | null
          updated_at?: string | null
          reveal_who_answered?: boolean | null
          remote_phone_verification?: boolean | null
        }
        Update: {
          id?: string
          title?: string
          background_url?: string | null
          question_duration?: number | null
          created_by?: string | null
          created_at?: string | null
          logo_url?: string | null
          primary_color?: string | null
          button_color?: string | null
          button_text_color?: string | null
          brand_title?: string | null
          category?: string | null
          color?: string | null
          organisation_id?: string | null
          updated_at?: string | null
          reveal_who_answered?: boolean | null
          remote_phone_verification?: boolean | null
        }
        Relationships: []
      }
      signature_applications: {
        Row: {
          id: string
          employee_id: string
          provider: string
          applied_by: string | null
          applied_at: string
          status: string
        }
        Insert: {
          id?: string
          employee_id: string
          provider: string
          applied_by?: string | null
          applied_at?: string
          status?: string
        }
        Update: {
          id?: string
          employee_id?: string
          provider?: string
          applied_by?: string | null
          applied_at?: string
          status?: string
        }
        Relationships: []
      }
      signature_cache: {
        Row: {
          employee_id: string
          html: string | null
          updated_at: string | null
        }
        Insert: {
          employee_id: string
          html?: string | null
          updated_at?: string | null
        }
        Update: {
          employee_id?: string
          html?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      signature_designs: {
        Row: {
          id: string
          name: string
          image_url: string
          is_active: boolean | null
          created_at: string | null
          position: string | null
          start_at: string | null
          end_at: string | null
          placement: string | null
          display_order: number | null
        }
        Insert: {
          id?: string
          name: string
          image_url: string
          is_active?: boolean | null
          created_at?: string | null
          position?: string | null
          start_at?: string | null
          end_at?: string | null
          placement?: string | null
          display_order?: number | null
        }
        Update: {
          id?: string
          name?: string
          image_url?: string
          is_active?: boolean | null
          created_at?: string | null
          position?: string | null
          start_at?: string | null
          end_at?: string | null
          placement?: string | null
          display_order?: number | null
        }
        Relationships: []
      }
      signature_global: {
        Row: {
          id: string
          banner_image_url: string | null
          alert_message: string | null
          updated_at: string | null
          base_html: string | null
          show_banner: boolean | null
          banner_color: string | null
          banner_padding: number | null
          name_color: string | null
          text_color: string | null
          link_color: string | null
          banner_text: string | null
          banner_link: string | null
          footer_image_url: string | null
        }
        Insert: {
          id?: string
          banner_image_url?: string | null
          alert_message?: string | null
          updated_at?: string | null
          base_html?: string | null
          show_banner?: boolean | null
          banner_color?: string | null
          banner_padding?: number | null
          name_color?: string | null
          text_color?: string | null
          link_color?: string | null
          banner_text?: string | null
          banner_link?: string | null
          footer_image_url?: string | null
        }
        Update: {
          id?: string
          banner_image_url?: string | null
          alert_message?: string | null
          updated_at?: string | null
          base_html?: string | null
          show_banner?: boolean | null
          banner_color?: string | null
          banner_padding?: number | null
          name_color?: string | null
          text_color?: string | null
          link_color?: string | null
          banner_text?: string | null
          banner_link?: string | null
          footer_image_url?: string | null
        }
        Relationships: []
      }
      signature_profiles: {
        Row: {
          employee_id: string
          first_name: string
          last_name: string
          job_title: string | null
          phone: string | null
          mobile: string | null
          updated_at: string
        }
        Insert: {
          employee_id: string
          first_name: string
          last_name: string
          job_title?: string | null
          phone?: string | null
          mobile?: string | null
          updated_at?: string
        }
        Update: {
          employee_id?: string
          first_name?: string
          last_name?: string
          job_title?: string | null
          phone?: string | null
          mobile?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      specialties: {
        Row: {
          id: string
          label: string
          slug: string
          domain: string
          created_at: string
        }
        Insert: {
          id?: string
          label: string
          slug: string
          domain: string
          created_at?: string
        }
        Update: {
          id?: string
          label?: string
          slug?: string
          domain?: string
          created_at?: string
        }
        Relationships: []
      }
      specialty_allowed_event_types: {
        Row: {
          specialty_id: string
          event_type: Database["public"]["Enums"]["event_type"]
        }
        Insert: {
          specialty_id: string
          event_type: Database["public"]["Enums"]["event_type"]
        }
        Update: {
          specialty_id?: string
          event_type?: Database["public"]["Enums"]["event_type"]
        }
        Relationships: []
      }
      specialty_event_types: {
        Row: {
          specialty_slug: string
          event_type: Database["public"]["Enums"]["event_type"]
        }
        Insert: {
          specialty_slug: string
          event_type: Database["public"]["Enums"]["event_type"]
        }
        Update: {
          specialty_slug?: string
          event_type?: Database["public"]["Enums"]["event_type"]
        }
        Relationships: []
      }
      staff_rates: {
        Row: {
          user_id: string
          amount_eur: number
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          user_id: string
          amount_eur: number
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          user_id?: string
          amount_eur?: number
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      team_boards: {
        Row: {
          id: string
          owner_id: string
          title: string
          position: number
          created_at: string
        }
        Insert: {
          id?: string
          owner_id: string
          title: string
          position?: number
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          title?: string
          position?: number
          created_at?: string
        }
        Relationships: []
      }
      team_card_comments: {
        Row: {
          id: string
          card_id: string
          user_id: string
          content: string
          created_at: string
        }
        Insert: {
          id?: string
          card_id: string
          user_id: string
          content: string
          created_at?: string
        }
        Update: {
          id?: string
          card_id?: string
          user_id?: string
          content?: string
          created_at?: string
        }
        Relationships: []
      }
      team_card_emails: {
        Row: {
          id: string
          card_id: string
          linked_by: string | null
          linked_at: string
          account_email: string
          gmail_message_id: string
          gmail_thread_id: string | null
          subject: string
          from_header: string
          to_header: string
          cc_header: string
          sent_at: string | null
          snippet: string
          body_text: string
          body_html: string
          attachments: Json
        }
        Insert: {
          id?: string
          card_id: string
          linked_by?: string | null
          linked_at?: string
          account_email: string
          gmail_message_id: string
          gmail_thread_id?: string | null
          subject?: string
          from_header?: string
          to_header?: string
          cc_header?: string
          sent_at?: string | null
          snippet?: string
          body_text?: string
          body_html?: string
          attachments?: Json
        }
        Update: {
          id?: string
          card_id?: string
          linked_by?: string | null
          linked_at?: string
          account_email?: string
          gmail_message_id?: string
          gmail_thread_id?: string | null
          subject?: string
          from_header?: string
          to_header?: string
          cc_header?: string
          sent_at?: string | null
          snippet?: string
          body_text?: string
          body_html?: string
          attachments?: Json
        }
        Relationships: []
      }
      team_card_transfers: {
        Row: {
          id: string
          card_id: string
          transfer_id: string | null
          linked_by: string | null
          linked_at: string
          code: string
          title: string
          sender_email: string
          sender_name: string
          file_count: number
          total_bytes: number
          files_copied: number
          files: Json
        }
        Insert: {
          id?: string
          card_id: string
          transfer_id?: string | null
          linked_by?: string | null
          linked_at?: string
          code: string
          title?: string
          sender_email?: string
          sender_name?: string
          file_count?: number
          total_bytes?: number
          files_copied?: number
          files?: Json
        }
        Update: {
          id?: string
          card_id?: string
          transfer_id?: string | null
          linked_by?: string | null
          linked_at?: string
          code?: string
          title?: string
          sender_email?: string
          sender_name?: string
          file_count?: number
          total_bytes?: number
          files_copied?: number
          files?: Json
        }
        Relationships: []
      }
      team_card_members: {
        Row: {
          card_id: string
          user_id: string
          status: string
          reminder_level: number
          reminded_at: string | null
          reminded_by: string | null
          assigned_by: string | null
          assigned_at: string
          seen_at: string | null
        }
        Insert: {
          card_id: string
          user_id: string
          status?: string
          reminder_level?: number
          reminded_at?: string | null
          reminded_by?: string | null
          assigned_by?: string | null
          assigned_at?: string
          seen_at?: string | null
        }
        Update: {
          card_id?: string
          user_id?: string
          status?: string
          reminder_level?: number
          reminded_at?: string | null
          reminded_by?: string | null
          assigned_by?: string | null
          assigned_at?: string
          seen_at?: string | null
        }
        Relationships: []
      }
      team_cards: {
        Row: {
          id: string
          board_id: string
          list_id: string
          title: string
          description: string
          color: string | null
          labels: Json
          due_at: string | null
          event_id: string | null
          position: number
          created_by: string | null
          created_at: string
          updated_at: string
          archived_at: string | null
        }
        Insert: {
          id?: string
          board_id: string
          list_id: string
          title: string
          description?: string
          color?: string | null
          labels?: Json
          due_at?: string | null
          event_id?: string | null
          position?: number
          created_by?: string | null
          created_at?: string
          updated_at?: string
          archived_at?: string | null
        }
        Update: {
          id?: string
          board_id?: string
          list_id?: string
          title?: string
          description?: string
          color?: string | null
          labels?: Json
          due_at?: string | null
          event_id?: string | null
          position?: number
          created_by?: string | null
          created_at?: string
          updated_at?: string
          archived_at?: string | null
        }
        Relationships: []
      }
      team_checklist_items: {
        Row: {
          id: string
          card_id: string
          content: string
          done: boolean
          position: number
          created_at: string
        }
        Insert: {
          id?: string
          card_id: string
          content: string
          done?: boolean
          position?: number
          created_at?: string
        }
        Update: {
          id?: string
          card_id?: string
          content?: string
          done?: boolean
          position?: number
          created_at?: string
        }
        Relationships: []
      }
      expense_mail_imports: {
        Row: {
          id: string
          user_id: string
          rule_id: string | null
          gmail_message_id: string
          attachment_name: string
          mail_from: string | null
          mail_subject: string | null
          mail_date: string | null
          status: string
          detail: string | null
          expense_ids: string[]
          total: number | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          rule_id?: string | null
          gmail_message_id: string
          attachment_name: string
          mail_from?: string | null
          mail_subject?: string | null
          mail_date?: string | null
          status: string
          detail?: string | null
          expense_ids?: string[]
          total?: number | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          rule_id?: string | null
          gmail_message_id?: string
          attachment_name?: string
          mail_from?: string | null
          mail_subject?: string | null
          mail_date?: string | null
          status?: string
          detail?: string | null
          expense_ids?: string[]
          total?: number | null
          created_at?: string
        }
        Relationships: []
      }
      expense_mail_rules: {
        Row: {
          id: string
          user_id: string
          account_id: string
          label: string
          from_filter: string
          subject_filter: string
          match_events: boolean
          enabled: boolean
          created_at: string
          last_checked_at: string | null
          last_error: string | null
        }
        Insert: {
          id?: string
          user_id: string
          account_id: string
          label?: string
          from_filter?: string
          subject_filter?: string
          match_events?: boolean
          enabled?: boolean
          created_at?: string
          last_checked_at?: string | null
          last_error?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          account_id?: string
          label?: string
          from_filter?: string
          subject_filter?: string
          match_events?: boolean
          enabled?: boolean
          created_at?: string
          last_checked_at?: string | null
          last_error?: string | null
        }
        Relationships: []
      }
      support_tickets: {
        Row: {
          id: string
          created_at: string
          created_by: string
          message: string
          app: string | null
          context: Json
          attachments: string[]
          status: string
          resolution: string | null
          resolved_at: string | null
          updated_at: string
        }
        Insert: {
          id?: string
          created_at?: string
          created_by: string
          message: string
          app?: string | null
          context?: Json
          attachments?: string[]
          status?: string
          resolution?: string | null
          resolved_at?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          created_at?: string
          created_by?: string
          message?: string
          app?: string | null
          context?: Json
          attachments?: string[]
          status?: string
          resolution?: string | null
          resolved_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      team_lists: {
        Row: {
          id: string
          board_id: string
          title: string
          is_done: boolean
          position: number
          created_at: string
        }
        Insert: {
          id?: string
          board_id: string
          title: string
          is_done?: boolean
          position?: number
          created_at?: string
        }
        Update: {
          id?: string
          board_id?: string
          title?: string
          is_done?: boolean
          position?: number
          created_at?: string
        }
        Relationships: []
      }
      travel_distances: {
        Row: {
          id: string
          event_id: string
          user_id: string
          from_address: string
          to_address: string
          distance_km: number
          duration_minutes: number | null
          calculated_at: string
          api_response: Json | null
        }
        Insert: {
          id?: string
          event_id: string
          user_id: string
          from_address: string
          to_address: string
          distance_km: number
          duration_minutes?: number | null
          calculated_at?: string
          api_response?: Json | null
        }
        Update: {
          id?: string
          event_id?: string
          user_id?: string
          from_address?: string
          to_address?: string
          distance_km?: number
          duration_minutes?: number | null
          calculated_at?: string
          api_response?: Json | null
        }
        Relationships: []
      }
      user_board_orders: {
        Row: {
          user_id: string
          scope: string
          board_id: string
          position: number
        }
        Insert: {
          user_id: string
          scope?: string
          board_id: string
          position?: number
        }
        Update: {
          user_id?: string
          scope?: string
          board_id?: string
          position?: number
        }
        Relationships: []
      }
      user_list_orders: {
        Row: {
          user_id: string
          board_id: string
          list_id: string
          position: number
        }
        Insert: {
          user_id: string
          board_id: string
          list_id: string
          position?: number
        }
        Update: {
          user_id?: string
          board_id?: string
          list_id?: string
          position?: number
        }
        Relationships: []
      }
      user_message_state: {
        Row: {
          user_id: string
          message_id: string
          deleted: boolean | null
          read: boolean | null
          archived: boolean | null
          updated_at: string | null
        }
        Insert: {
          user_id: string
          message_id: string
          deleted?: boolean | null
          read?: boolean | null
          archived?: boolean | null
          updated_at?: string | null
        }
        Update: {
          user_id?: string
          message_id?: string
          deleted?: boolean | null
          read?: boolean | null
          archived?: boolean | null
          updated_at?: string | null
        }
        Relationships: []
      }
      weekend_event_matches: {
        Row: {
          id: string
          event_id: string
          competition: string | null
          pool: string | null
          home_team: string | null
          away_team: string | null
          address: string | null
          city: string | null
          postal_code: string | null
          kickoff_at: string | null
          technician_id: string | null
          notes: string | null
          created_at: string
          created_by: string
          updated_at: string
          technician_response: string | null
          media_choice: string | null
          show_in_calendar: boolean | null
        }
        Insert: {
          id?: string
          event_id: string
          competition?: string | null
          pool?: string | null
          home_team?: string | null
          away_team?: string | null
          address?: string | null
          city?: string | null
          postal_code?: string | null
          kickoff_at?: string | null
          technician_id?: string | null
          notes?: string | null
          created_at?: string
          created_by?: string
          updated_at?: string
          technician_response?: string | null
          media_choice?: string | null
          show_in_calendar?: boolean | null
        }
        Update: {
          id?: string
          event_id?: string
          competition?: string | null
          pool?: string | null
          home_team?: string | null
          away_team?: string | null
          address?: string | null
          city?: string | null
          postal_code?: string | null
          kickoff_at?: string | null
          technician_id?: string | null
          notes?: string | null
          created_at?: string
          created_by?: string
          updated_at?: string
          technician_response?: string | null
          media_choice?: string | null
          show_in_calendar?: boolean | null
        }
        Relationships: []
      }
      weekend_matches: {
        Row: {
          id: string
          event_id: string
          title: string
          competition: string | null
          pool: string | null
          kickoff_at: string | null
          address: string | null
          city: string | null
          postal_code: string | null
          technician_id: string | null
          checked: boolean
          created_at: string
          technician_name: string | null
        }
        Insert: {
          id?: string
          event_id: string
          title: string
          competition?: string | null
          pool?: string | null
          kickoff_at?: string | null
          address?: string | null
          city?: string | null
          postal_code?: string | null
          technician_id?: string | null
          checked?: boolean
          created_at?: string
          technician_name?: string | null
        }
        Update: {
          id?: string
          event_id?: string
          title?: string
          competition?: string | null
          pool?: string | null
          kickoff_at?: string | null
          address?: string | null
          city?: string | null
          postal_code?: string | null
          technician_id?: string | null
          checked?: boolean
          created_at?: string
          technician_name?: string | null
        }
        Relationships: []
      }
      whatsapp_contacts: {
        Row: {
          id: string
          first_name: string
          last_name: string
          phone: string
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          first_name: string
          last_name: string
          phone: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          first_name?: string
          last_name?: string
          phone?: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      transfer_plans: {
        Row: {
          id: string
          name: string
          description: string
          max_size_bytes: number | null
          max_days: number | null
          is_default: boolean
          is_members_default: boolean
          can_archive: boolean
          position: number
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          description?: string
          max_size_bytes?: number | null
          max_days?: number | null
          is_default?: boolean
          is_members_default?: boolean
          can_archive?: boolean
          position?: number
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          description?: string
          max_size_bytes?: number | null
          max_days?: number | null
          is_default?: boolean
          is_members_default?: boolean
          can_archive?: boolean
          position?: number
          created_at?: string
        }
        Relationships: []
      }
      transfer_plan_assignments: {
        Row: {
          email: string
          plan_id: string
          valid_until: string | null
          note: string
          created_by: string | null
          created_at: string
        }
        Insert: {
          email: string
          plan_id: string
          valid_until?: string | null
          note?: string
          created_by?: string | null
          created_at?: string
        }
        Update: {
          email?: string
          plan_id?: string
          valid_until?: string | null
          note?: string
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      transfers: {
        Row: {
          id: string
          code: string
          status: "uploading" | "ready" | "expired" | "revoked"
          source: "public" | "board"
          sender_email: string
          sender_name: string
          sender_user_id: string | null
          plan_id: string | null
          title: string
          message: string
          recipients: string[]
          notify_on_download: boolean
          archived: boolean
          total_bytes: number
          file_count: number
          drive_folder_id: string | null
          download_count: number
          view_count: number
          last_download_at: string | null
          expires_at: string | null
          created_at: string
          ready_at: string | null
        }
        Insert: {
          id?: string
          code: string
          status?: "uploading" | "ready" | "expired" | "revoked"
          source?: "public" | "board"
          sender_email: string
          sender_name?: string
          sender_user_id?: string | null
          plan_id?: string | null
          title?: string
          message?: string
          recipients?: string[]
          notify_on_download?: boolean
          archived?: boolean
          total_bytes?: number
          file_count?: number
          drive_folder_id?: string | null
          download_count?: number
          view_count?: number
          last_download_at?: string | null
          expires_at?: string | null
          created_at?: string
          ready_at?: string | null
        }
        Update: {
          id?: string
          code?: string
          status?: "uploading" | "ready" | "expired" | "revoked"
          source?: "public" | "board"
          sender_email?: string
          sender_name?: string
          sender_user_id?: string | null
          plan_id?: string | null
          title?: string
          message?: string
          recipients?: string[]
          notify_on_download?: boolean
          archived?: boolean
          total_bytes?: number
          file_count?: number
          drive_folder_id?: string | null
          download_count?: number
          view_count?: number
          last_download_at?: string | null
          expires_at?: string | null
          created_at?: string
          ready_at?: string | null
        }
        Relationships: []
      }
      transfer_files: {
        Row: {
          id: string
          transfer_id: string
          name: string
          mime_type: string
          size_bytes: number
          drive_file_id: string | null
          from_board_drive: boolean
          uploaded: boolean
          download_count: number
          position: number
        }
        Insert: {
          id?: string
          transfer_id: string
          name: string
          mime_type?: string
          size_bytes?: number
          drive_file_id?: string | null
          from_board_drive?: boolean
          uploaded?: boolean
          download_count?: number
          position?: number
        }
        Update: {
          id?: string
          transfer_id?: string
          name?: string
          mime_type?: string
          size_bytes?: number
          drive_file_id?: string | null
          from_board_drive?: boolean
          uploaded?: boolean
          download_count?: number
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "transfer_files_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      transfer_downloads: {
        Row: {
          id: number
          transfer_id: string
          file_id: string | null
          visitor: string
          at: string
        }
        Insert: {
          id?: number
          transfer_id: string
          file_id?: string | null
          visitor?: string
          at?: string
        }
        Update: {
          id?: number
          transfer_id?: string
          file_id?: string | null
          visitor?: string
          at?: string
        }
        Relationships: []
      }
      transfer_forwards: {
        Row: {
          id: string
          transfer_id: string
          forwarded_by: string | null
          recipients: string[]
          note: string
          created_at: string
        }
        Insert: {
          id?: string
          transfer_id: string
          forwarded_by?: string | null
          recipients: string[]
          note?: string
          created_at?: string
        }
        Update: {
          id?: string
          transfer_id?: string
          forwarded_by?: string | null
          recipients?: string[]
          note?: string
          created_at?: string
        }
        Relationships: []
      }
      transfer_views: {
        Row: {
          id: number
          transfer_id: string
          visitor: string
          at: string
        }
        Insert: {
          id?: number
          transfer_id: string
          visitor?: string
          at?: string
        }
        Update: {
          id?: number
          transfer_id?: string
          visitor?: string
          at?: string
        }
        Relationships: []
      }
      transfer_email_codes: {
        Row: {
          email: string
          code_hash: string
          attempts: number
          expires_at: string
          sent_at: string
        }
        Insert: {
          email: string
          code_hash: string
          attempts?: number
          expires_at: string
          sent_at?: string
        }
        Update: {
          email?: string
          code_hash?: string
          attempts?: number
          expires_at?: string
          sent_at?: string
        }
        Relationships: []
      }
      transfer_ads: {
        Row: {
          id: string
          title: string
          advertiser: string
          media_type: "image" | "video"
          media_drive_file_id: string
          link_url: string | null
          format: "wallpaper" | "banner"
          placements: string[]
          starts_at: string | null
          ends_at: string | null
          active: boolean
          weight: number
          impressions: number
          clicks: number
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          title: string
          advertiser?: string
          media_type: "image" | "video"
          media_drive_file_id: string
          link_url?: string | null
          format?: "wallpaper" | "banner"
          placements?: string[]
          starts_at?: string | null
          ends_at?: string | null
          active?: boolean
          weight?: number
          impressions?: number
          clicks?: number
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          title?: string
          advertiser?: string
          media_type?: "image" | "video"
          media_drive_file_id?: string
          link_url?: string | null
          format?: "wallpaper" | "banner"
          placements?: string[]
          starts_at?: string | null
          ends_at?: string | null
          active?: boolean
          weight?: number
          impressions?: number
          clicks?: number
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      profile_managers: {
        Row: { user_id: string; manager_id: string | null; home_service: string | null; manager_override: string | null }
        Relationships: []
      }
      allowed_event_types_for_user: {
        Row: {
          user_id: string | null
          event_type: Database["public"]["Enums"]["event_type"] | null
        }
        Relationships: []
      }
      assignable_card_members: {
        Row: {
          board_id: string | null
          id: string | null
          first_name: string | null
          last_name: string | null
          email: string | null
          role: Database["public"]["Enums"]["user_role"] | null
          created_at: string | null
          updated_at: string | null
          sector: Database["public"]["Enums"]["sector_type"] | null
          avatar_url: string | null
          default_calendar_view: string | null
          theme: string | null
          home_address: string | null
          license_plate: string | null
          home_coordinates: Json | null
        }
        Relationships: []
      }
      board_member_profiles: {
        Row: {
          board_id: string | null
          user_id: string | null
          first_name: string | null
          last_name: string | null
          avatar_url: string | null
        }
        Relationships: []
      }
      board_visible_members: {
        Row: {
          board_id: string | null
          user_id: string | null
        }
        Relationships: []
      }
      boards_owned_by_me: {
        Row: {
          id: string | null
          event_id: string | null
          title: string | null
          description: string | null
          created_by: string | null
          created_at: string | null
          updated_at: string | null
          archived: boolean | null
          archived_at: string | null
          archived_by: string | null
        }
        Relationships: []
      }
      boards_shared_with_me: {
        Row: {
          id: string | null
          event_id: string | null
          title: string | null
          description: string | null
          created_by: string | null
          created_at: string | null
          updated_at: string | null
          archived: boolean | null
          archived_at: string | null
          archived_by: string | null
        }
        Relationships: []
      }
      card_member_profiles: {
        Row: {
          card_id: string | null
          user_id: string | null
          first_name: string | null
          last_name: string | null
          avatar_url: string | null
          membership_id: string | null
          assigned_by: string | null
          assigned_at: string | null
          email: string | null
        }
        Relationships: []
      }
      card_stats: {
        Row: {
          card_id: string | null
          checklist_count: number | null
          checklist_done: number | null
        }
        Relationships: []
      }
      coverage_requests_with_event: {
        Row: {
          id: string | null
          event_id: string | null
          requester_id: string | null
          status: Database["public"]["Enums"]["coverage_request_status"] | null
          details: string | null
          approved_by: string | null
          approved_at: string | null
          created_at: string | null
          updated_at: string | null
          assigned_technician_id: string | null
          assigned_technician_name: string | null
          assigned_technician_email: string | null
          assigned_technician_phone: string | null
          coverage_symbol: string | null
          comment: string | null
          attachments: Json | null
          active: boolean | null
          technician_response: string | null
          technician_response_date: string | null
          technician_response_notes: string | null
          technician_id: string | null
          responded_at: string | null
          event_title: string | null
          event_location: string | null
          event_start_date: string | null
          event_end_date: string | null
          organizer_id: string | null
          event_status: Database["public"]["Enums"]["event_status"] | null
          description: string | null
          event_created_at: string | null
          event_updated_at: string | null
        }
        Relationships: []
      }
      event_technician_info: {
        Row: {
          event_id: string | null
          technician_id: string | null
          technician_name: string | null
          technician_email: string | null
          technician_phone: string | null
          status: Database["public"]["Enums"]["coverage_request_status"] | null
          coverage_symbol: string | null
          details: string | null
          comment: string | null
          created_at: string | null
          updated_at: string | null
          approved_at: string | null
          responded_at: string | null
          technician_response: string | null
          technician_response_date: string | null
          technician_response_notes: string | null
        }
        Relationships: []
      }
      events_calendar: {
        Row: {
          id: string | null
          title: string | null
          description: string | null
          location: string | null
          event_type: Database["public"]["Enums"]["event_type"] | null
          organizer_id: string | null
          requires_coverage: boolean | null
          start_date: string | null
          end_date: string | null
          coalesce_end_or_start: string | null
          visibility: string | null
          show_in_calendar: boolean | null
          calendar_card_id: string | null
        }
        Relationships: []
      }
      events_calendar_for_user: {
        Row: {
          id: string | null
          title: string | null
          description: string | null
          start_date: string | null
          end_date: string | null
          location: string | null
          organizer_id: string | null
          status: Database["public"]["Enums"]["event_status"] | null
          requires_coverage: boolean | null
          created_at: string | null
          updated_at: string | null
          event_type: Database["public"]["Enums"]["event_type"] | null
          visibility: string | null
          board_id: string | null
          calendar_card_id: string | null
          type: string | null
          created_by: string | null
          show_in_calendar: boolean | null
          event_address: string | null
          event_coordinates: Json | null
          organizer_message: string | null
          updated_by: string | null
          coverage_status: Database["public"]["Enums"]["coverage_request_status"] | null
          coverage_assigned_technician_id: string | null
          coverage_technician_response: string | null
          coverage_updated_at: string | null
          coverage_symbol: string | null
          coalesce_end_or_start: string | null
        }
        Relationships: []
      }
      events_calendar_view: {
        Row: {
          id: string | null
          title: string | null
          description: string | null
          start_date: string | null
          end_date: string | null
          location: string | null
          organizer_id: string | null
          status: Database["public"]["Enums"]["event_status"] | null
          requires_coverage: boolean | null
          created_at: string | null
          updated_at: string | null
          event_type: Database["public"]["Enums"]["event_type"] | null
          visibility: string | null
          board_id: string | null
          calendar_card_id: string | null
          type: string | null
          created_by: string | null
          show_in_calendar: boolean | null
          event_address: string | null
          event_coordinates: Json | null
          organizer_message: string | null
          updated_by: string | null
          committee_status: string | null
          committee_director_id: string | null
        }
        Relationships: []
      }
      events_calendar_with_latest_coverage: {
        Row: {
          id: string | null
          title: string | null
          description: string | null
          location: string | null
          event_type: Database["public"]["Enums"]["event_type"] | null
          type: string | null
          organizer_id: string | null
          created_by: string | null
          start_date: string | null
          end_date: string | null
          visibility: string | null
          show_in_calendar: boolean | null
          calendar_card_id: string | null
          event_address: string | null
          event_coordinates: Json | null
          requires_coverage: boolean | null
          coverage_status: Database["public"]["Enums"]["coverage_request_status"] | null
          coverage_assigned_technician_id: string | null
          coverage_technician_response: string | null
          coverage_updated_at: string | null
          coalesce_end_or_start: string | null
        }
        Relationships: []
      }
      expense_submissions_with_details: {
        Row: {
          id: string | null
          user_id: string | null
          event_id: string | null
          expense_ids: string[] | null
          total_amount: number | null
          status: string | null
          comments: string | null
          submitted_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewer_comments: string | null
          created_at: string | null
          updated_at: string | null
          expenses: Json | null
        }
        Relationships: []
      }
      message_mailbox_for_user: {
        Row: {
          event_id: string | null
          event_title: string | null
          last_message_preview: string | null
          last_message_at: string | null
          unread_count: number | null
          archived: boolean | null
        }
        Relationships: []
      }
      message_mailbox_v: {
        Row: {
          event_id: string | null
          event_title: string | null
          last_message_preview: string | null
          last_message_at: string | null
          unread_count: number | null
          archived: boolean | null
        }
        Relationships: []
      }
      organizers_by_event_type: {
        Row: {
          user_id: string | null
          email: string | null
          first_name: string | null
          last_name: string | null
          specialty_slug: string | null
        }
        Relationships: []
      }
      v_fixtures_from_raw: {
        Row: {
          id: string | null
          competition: string | null
          pool: string | null
          home_team: string | null
          away_team: string | null
          kickoff_at: string | null
          stadium: string | null
          address: string | null
          postal_code: string | null
          city: string | null
          created_at: string | null
        }
        Relationships: []
      }
      v_is_technician_salarie: {
        Row: {
          user_id: string | null
          is_salarie: boolean | null
        }
        Relationships: []
      }
      v_my_allowed_event_types: {
        Row: {
          event_type: Database["public"]["Enums"]["event_type"] | null
        }
        Relationships: []
      }
      v_user_technician_flavor: {
        Row: {
          user_id: string | null
          any_tech: boolean | null
          salarie: boolean | null
          benevole: boolean | null
          prestataire: boolean | null
          reseau: boolean | null
          primary_flavor: string | null
        }
        Relationships: []
      }
      v_user_technician_tabs: {
        Row: {
          user_id: string | null
          show_expenses_tab: boolean | null
          show_billing_tab: boolean | null
        }
        Relationships: []
      }
    }
    Functions: {
      [key: string]: {
        Args: Record<string, unknown>
        Returns: unknown
      }
    }
    Enums: {
      card_visibility: "public" | "board" | "members" | "private"
      coverage_request_status: "pending" | "approved" | "rejected" | "denied" | "cancelled"
      employment_type: "employee" | "provider" | "volunteer"
      event_status: "pending" | "approved" | "rejected" | "completed"
      event_type: "arbitrage" | "technique" | "formation" | "communication" | "competitions" | "institutionnel" | "kanban" | "tirages_coupes" | "match_du_week_end" | "clubs" | "pem_pole_espoirs_mixte"
      invoice_status: "submitted" | "processing" | "approved" | "rejected" | "paid"
      label_color: "red" | "orange" | "yellow" | "green" | "blue" | "purple" | "pink" | "gray"
      note_member_role: "createur" | "destinataire" | "collaborateur"
      notification_type: "card_assigned" | "card_commented" | "card_mentioned" | "card_due_soon" | "board_shared" | "director_assignment" | "expense_submitted" | "account_request" | "coverage_request" | "coverage_request_created" | "coverage_approved" | "coverage_denied" | "coverage_assignment" | "coverage_rejected" | "event_deleted" | "event_mentioned" | "event_commented" | "account_request_approved" | "account_request_denied" | "assignment_created" | "assignment_updated" | "expense_approved" | "expense_rejected" | "coverage_accepted" | "coverage_accepted_admin" | "director_request" | "director_approved" | "director_denied" | "director_reassigned" | "director_invitation" | "director_accepted" | "director_declined" | "event_team_added" | "event_reminder" | "hateful_comment" | "expense_to_validate" | "registration_response" | "publication_to_publish" | "support_ticket" | "support_resolved" | "direct_message" | "tournament_message" | "card_unassigned" | "delegation"
      response_status: "accepted" | "rejected"
      sector_type: "arbitrage" | "technique" | "formation" | "communication" | "competitions"
      user_role: "user" | "technician" | "super_user" | "admin" | "organizer" | "comite_directeur_bad" | "comite_directeur"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database["public"]

export type Tables<
  PublicTableNameOrOptions extends keyof PublicSchema["Tables"] | keyof PublicSchema["Views"]
> = PublicSchema["Tables"][PublicTableNameOrOptions extends keyof PublicSchema["Tables"] ? PublicTableNameOrOptions : never]["Row"] &
  (PublicTableNameOrOptions extends keyof PublicSchema["Views"] ? PublicSchema["Views"][PublicTableNameOrOptions]["Row"] : object)

export type TablesInsert<PublicTableNameOrOptions extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][PublicTableNameOrOptions]["Insert"]

export type TablesUpdate<PublicTableNameOrOptions extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][PublicTableNameOrOptions]["Update"]

export type Enums<PublicEnumNameOrOptions extends keyof PublicSchema["Enums"]> =
  PublicSchema["Enums"][PublicEnumNameOrOptions]
