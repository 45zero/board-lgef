-- FIEF : messagerie façon WhatsApp et droits d'ajout de documents partagés.
--
-- Messages
--   · répondre à un message précis (reply_to) ;
--   · supprimer : « pour tout le monde » (l'expéditrice : le texte est effacé, il reste « Message
--     supprimé ») ou « pour moi » (fief_message_hidden) ;
--   · pouce 👍 sur un message (fief_message_reactions, en direct) ;
--   · discussion archivée (archived_at, sort des archives au prochain message reçu) ou supprimée pour
--     soi (cleared_at : l'historique d'avant disparaît pour soi seule, l'autre personne garde le sien).
--   Écritures par /api/fief/messages (clé service) ; lectures par les deux fonctions ci-dessous.
--
-- Documents
--   · fief_settings.doc_members_share : toutes les membres peuvent ajouter des documents partagés ;
--   · fief_settings.doc_sharer_ids : membres nommées autorisées même quand c'est désactivé (ex. une
--     salariée de la Ligue qui n'a pas de compte board) ;
--   · fief_can_share_docs() : la personne connectée peut-elle partager ? (équipe FIEF : toujours).
--   « Mes documents » (gardés pour soi) reste ouvert à toutes, comme aujourd'hui.

begin;

-- 1. Messages ----------------------------------------------------------------------------------------

alter table public.fief_messages
  add column if not exists reply_to uuid references public.fief_messages (id) on delete set null,
  add column if not exists deleted_at timestamptz;

alter table public.fief_messages drop constraint if exists fief_messages_body_check;
alter table public.fief_messages
  add constraint fief_messages_body_check check (length(body) <= 4000 and (deleted_at is not null or length(body) >= 1));

create table if not exists public.fief_message_hidden (
  message_id uuid not null references public.fief_messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (message_id, user_id)
);

create table if not exists public.fief_message_reactions (
  message_id uuid not null references public.fief_messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

alter table public.fief_conversation_members
  add column if not exists archived_at timestamptz,
  add column if not exists cleared_at timestamptz;

alter table public.fief_message_hidden enable row level security;
alter table public.fief_message_reactions enable row level security;

drop policy if exists fief_message_hidden_own on public.fief_message_hidden;
create policy fief_message_hidden_own on public.fief_message_hidden for select to authenticated
  using (user_id = (select auth.uid()));

-- Pouces visibles des participantes de la conversation (filtre aussi le direct).
drop policy if exists fief_message_reactions_read on public.fief_message_reactions;
create policy fief_message_reactions_read on public.fief_message_reactions for select to authenticated
  using (exists (select 1 from public.fief_messages m where m.id = message_id and public.fief_in_conversation(m.conversation_id)));

-- Conversations : + archived ; une discussion supprimée pour soi réapparaît au prochain message.
drop function if exists public.fief_my_conversations();
create function public.fief_my_conversations()
returns table (id uuid, other jsonb, last_body text, last_at timestamptz, last_mine boolean, unread int, archived boolean)
language sql
stable
security definer
set search_path = public
as $$
  select c.id,
         public.fief_author(o.user_id, false),
         case when lm.deleted_at is not null then 'Message supprimé' else lm.body end,
         c.last_message_at,
         lm.sender_id = auth.uid(),
         (select count(*)::int from public.fief_messages x
          where x.conversation_id = c.id and x.sender_id <> auth.uid() and x.deleted_at is null
            and x.created_at > greatest(me.last_read_at, coalesce(me.cleared_at, '-infinity'))),
         me.archived_at is not null
  from public.fief_conversation_members me
  join public.fief_conversations c on c.id = me.conversation_id
  join public.fief_conversation_members o on o.conversation_id = c.id and o.user_id <> me.user_id
  left join lateral (
    select m.body, m.sender_id, m.deleted_at from public.fief_messages m
    where m.conversation_id = c.id
      and (me.cleared_at is null or m.created_at > me.cleared_at)
      and not exists (select 1 from public.fief_message_hidden h where h.message_id = m.id and h.user_id = me.user_id)
    order by m.created_at desc limit 1
  ) lm on true
  where me.user_id = auth.uid()
    and (me.cleared_at is null or c.last_message_at > me.cleared_at)
  order by c.last_message_at desc
  limit 200
$$;

revoke execute on function public.fief_my_conversations() from public, anon;
grant execute on function public.fief_my_conversations() to authenticated;

-- Messages : + suppression, réponse (extrait du message cité), pouces.
drop function if exists public.fief_conversation_messages(uuid, timestamptz);
create function public.fief_conversation_messages(p_conversation uuid, p_before timestamptz default null)
returns table (
  id uuid, sender_id uuid, body text, created_at timestamptz, mine boolean, deleted boolean,
  reply_to uuid, reply_body text, reply_mine boolean,
  likes int, liked boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, m.sender_id,
         case when m.deleted_at is null then m.body else '' end,
         m.created_at, m.sender_id = auth.uid(), m.deleted_at is not null,
         m.reply_to,
         case when r.id is null then null when r.deleted_at is not null then 'Message supprimé' else left(r.body, 200) end,
         r.sender_id = auth.uid(),
         (select count(*)::int from public.fief_message_reactions x where x.message_id = m.id),
         exists (select 1 from public.fief_message_reactions x where x.message_id = m.id and x.user_id = auth.uid())
  from public.fief_messages m
  join public.fief_conversation_members me on me.conversation_id = m.conversation_id and me.user_id = auth.uid()
  left join public.fief_messages r on r.id = m.reply_to
  where m.conversation_id = p_conversation
    and (me.cleared_at is null or m.created_at > me.cleared_at)
    and not exists (select 1 from public.fief_message_hidden h where h.message_id = m.id and h.user_id = auth.uid())
    and (p_before is null or m.created_at < p_before)
  order by m.created_at desc
  limit 100
$$;

revoke execute on function public.fief_conversation_messages(uuid, timestamptz) from public, anon;
grant execute on function public.fief_conversation_messages(uuid, timestamptz) to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.fief_message_reactions;
exception when duplicate_object then null;
end
$$;

-- 2. Documents partagés par les membres ----------------------------------------------------------------

alter table public.fief_settings
  add column if not exists doc_members_share boolean not null default false,
  add column if not exists doc_sharer_ids uuid[] not null default '{}';

create or replace function public.fief_can_share_docs()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.fief_is_manager()
      or (public.fief_is_member()
          and exists (select 1 from public.fief_settings s where s.id and (s.doc_members_share or auth.uid() = any (s.doc_sharer_ids))))
$$;

revoke execute on function public.fief_can_share_docs() from public, anon;
grant execute on function public.fief_can_share_docs() to authenticated;

commit;
