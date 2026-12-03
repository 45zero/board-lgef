-- FIEF → onglet « Annuaire » : messages groupés par e-mail aux contacts des annuaires
-- (ex. annonce de Claire à toutes les femmes du football du Grand Est pour rejoindre FIEF).
--
-- 1. fief_mailings : historique des envois (objet, message, bouton, annuaires utilisés, nombre de
--    destinataires et d'e-mails partis, qui a envoyé, quand).
-- 2. email_unsubscribes : adresses qui ont cliqué « Ne plus recevoir ces e-mails » (lien en pied de
--    chaque message groupé, obligatoire pour un envoi en nombre). Elles sont écartées des envois
--    suivants. Une adresse par ligne, en minuscules.
--
-- Droits : RLS activée SANS règle : tout passe par les server actions (src/app/actions/fief-mailing.ts)
-- qui vérifient fief_is_manager(), et par la page publique /fief/desabonnement (lien signé).
-- Ajouts seulement, rien n'est modifié dans l'existant.

begin;

create table if not exists public.fief_mailings (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  body text not null,
  button_label text,
  button_url text,
  list_ids uuid[] not null default '{}',
  recipient_count integer not null default 0,
  sent_count integer not null default 0,
  sent_by uuid references public.profiles(id) on delete set null,
  sent_at timestamptz not null default now()
);

create index if not exists fief_mailings_sent_at_idx on public.fief_mailings (sent_at desc);

alter table public.fief_mailings enable row level security;

create table if not exists public.email_unsubscribes (
  email text primary key check (email = lower(email)),
  scope text not null default 'fief',
  mailing_id uuid references public.fief_mailings(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.email_unsubscribes enable row level security;

commit;
