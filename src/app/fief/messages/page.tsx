"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MessageCircle, PenSquare } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ComingSoon, useFiefHref, type FiefMe } from "@/components/fief/ui";
import { MemberGate } from "@/components/fief/shell";
import { Avatar, ago, type FeedAuthor } from "@/components/fief/feed";
import { ChatThread, PeoplePicker, type Conversation } from "@/components/fief/chat";

// Messagerie privée FIEF (conversations à deux, sql/2026-11-13_fief_social.sql) : liste, nouvelle
// conversation (annuaire des membres), fil de messages en direct (Realtime, filtré par la RLS).
// ?c=<conversation> ouvre une conversation ; ?to=<membre> ouvre (ou prépare) celle avec cette membre.

interface DirectoryEntry {
  user_id: string;
  first_name: string;
  last_name: string;
  club_name: string | null;
}

function Messages({ me }: { me: FiefMe }) {
  const href = useFiefHref();
  const router = useRouter();
  const params = useSearchParams();
  const convParam = params.get("c");
  const toParam = params.get("to");
  const [convs, setConvs] = useState<Conversation[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [draftTo, setDraftTo] = useState<FeedAuthor | null>(null);

  const loadConvs = useCallback(async () => {
    const { data } = await createClient().rpc("fief_my_conversations");
    const list = (data ?? []) as Conversation[];
    setConvs(list);
    return list;
  }, []);

  useEffect(() => {
    let alive = true;
    void createClient()
      .rpc("fief_my_conversations")
      .then(async ({ data }) => {
        const list = (data ?? []) as Conversation[];
        if (!alive) return;
        setConvs(list);
        if (!toParam) return;
        const existing = list.find((c) => c.other.id === toParam);
        if (existing) return router.replace(href(`/messages?c=${existing.id}`));
        const { data: dir } = await createClient().rpc("fief_directory");
        const person = ((dir ?? []) as DirectoryEntry[]).find((d) => d.user_id === toParam);
        if (alive && person)
          setDraftTo({
            id: person.user_id,
            name: `${person.first_name} ${person.last_name}`,
            club: person.club_name,
            team: false,
          });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- href change d'identité à chaque rendu ; seul ?to= compte
  }, [toParam, router]);

  const open = convs?.find((c) => c.id === convParam) ?? null;
  const showThread = !!open || !!draftTo;
  const startWith = (person: FeedAuthor) => {
    setPicking(false);
    const existing = convs?.find((c) => c.other.id === person.id);
    if (existing) {
      setDraftTo(null);
      router.push(href(`/messages?c=${existing.id}`));
    } else {
      setDraftTo(person);
      router.push(href(`/messages?to=${person.id}`));
    }
  };

  return (
    <div className="space-y-4">
      <div className={`flex items-center justify-between ${showThread ? "hidden md:flex" : ""}`}>
        <h1 className="text-2xl font-extrabold">Messages</h1>
        <button onClick={() => setPicking(true)} className="flex items-center gap-2 rounded-xl bg-f-accent px-3.5 py-2 text-sm font-bold text-white">
          <PenSquare size={16} /> Nouveau message
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-[320px_1fr]">
        <div className={`space-y-2 ${showThread ? "hidden md:block" : ""}`}>
          {convs === null && <p className="text-sm text-f-muted">Chargement…</p>}
          {convs?.length === 0 && (
            <ComingSoon
              icon={MessageCircle}
              title="Aucune conversation"
              text="Écrivez à une autre membre depuis « Nouveau message », ou en touchant son nom dans le fil d'actu."
            />
          )}
          {convs?.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setDraftTo(null);
                router.push(href(`/messages?c=${c.id}`));
              }}
              className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left border border-f-border ${
                c.id === convParam ? "bg-f-accent text-white" : "bg-f-surface hover:ring-2 hover:ring-f-accent/15"
              }`}
            >
              <Avatar author={c.other} size={44} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-bold">{c.other.name}</span>
                  <span className={`shrink-0 text-[11px] ${c.id === convParam ? "text-white/70" : "text-f-faint"}`}>{ago(c.last_at)}</span>
                </span>
                <span
                  className={`block truncate text-sm ${c.id === convParam ? "text-white/80" : c.unread ? "font-semibold text-f-text" : "text-f-muted"}`}
                >
                  {c.last_mine ? "Vous : " : ""}
                  {c.last_body ?? "Nouvelle conversation"}
                </span>
              </span>
              {c.unread > 0 && c.id !== convParam && <span className="rounded-full bg-[#D7262E] px-2 text-xs font-bold leading-5 text-white">{c.unread}</span>}
            </button>
          ))}
        </div>

        {showThread ? (
          <ChatThread
            key={open?.id ?? `to-${draftTo?.id}`}
            meId={me.userId}
            conversation={open}
            draftTo={open ? null : draftTo}
            onBack={() => {
              setDraftTo(null);
              router.push(href("/messages"));
            }}
            onSent={(conversationId) => {
              void loadConvs();
              if (!open) {
                setDraftTo(null);
                router.replace(href(`/messages?c=${conversationId}`));
              }
            }}
            onRead={() => setConvs((prev) => (prev ?? []).map((c) => (c.id === open?.id ? { ...c, unread: 0 } : c)))}
          />
        ) : (
          <div className="hidden items-center justify-center rounded-3xl bg-f-surface p-10 text-center text-f-muted border border-f-border md:flex">
            Choisissez une conversation.
          </div>
        )}
      </div>

      {picking && <PeoplePicker meId={me.userId} onPick={startWith} onClose={() => setPicking(false)} />}
    </div>
  );
}

export default function FiefMessagesPage() {
  return (
    <MemberGate>
      {(me) => (
        <Suspense fallback={null}>
          <Messages me={me} />
        </Suspense>
      )}
    </MemberGate>
  );
}
