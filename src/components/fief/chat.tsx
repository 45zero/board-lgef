"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Archive, ArchiveRestore, ArrowLeft, Ban, Copy, Flag, Loader2, MoreHorizontal, Reply, Search, Send, ThumbsUp, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { loadDirectory, type DirectoryEntry } from "@/components/fief/directory";
import { Avatar, ago, type FeedAuthor } from "@/components/fief/feed";

// Conversation privée FIEF (sql/2026-11-13_fief_social.sql, sql/2026-12-09_fief_messages_documents.sql) :
// messages en direct (Realtime, filtrés par la RLS), envoi par /api/fief/messages, réponse à un message,
// pouce 👍, suppression (pour moi / pour tout le monde par l'expéditrice), signalement. Ordinateur : barre
// d'actions au survol d'un message. Téléphone : appui long → panneau d'actions, double appui → pouce.
// Utilisée par la page Messages et par la fenêtre de chat en bas à droite (`compact`).

export interface Conversation {
  id: string;
  other: FeedAuthor;
  last_body: string | null;
  last_at: string;
  last_mine: boolean;
  unread: number;
  archived?: boolean;
}

export interface Message {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
  mine: boolean;
  deleted?: boolean;
  reply_to?: string | null;
  reply_body?: string | null;
  reply_mine?: boolean | null;
  likes?: number;
  liked?: boolean;
}

export async function postMessage(body: unknown) {
  const res = await fetch("/api/fief/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({ ok: false, error: "Réponse illisible." }));
  if (!res.ok || !json.ok) throw new Error(json.error ?? "Action impossible.");
  return json as { conversationId?: string; id?: string; createdAt?: string };
}

const DELETED = "Message supprimé";
const time = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/**
 * Appui long (0,45 s) et double appui sur écran tactile. Le doigt qui bouge (défilement) annule l'appui
 * long ; la souris n'est pas concernée (ordinateur : barre d'actions au survol).
 */
function useTouchGestures(onLongPress: () => void, onDoubleTap?: () => void) {
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const lastTap = useRef(0);
  const cancel = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType !== "touch") return;
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      cancel();
      timer.current = window.setTimeout(() => {
        fired.current = true;
        timer.current = null;
        navigator.vibrate?.(25);
        onLongPress();
      }, 450);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel();
    },
    onPointerUp: (e: React.PointerEvent) => {
      cancel();
      if (e.pointerType !== "touch" || fired.current || !onDoubleTap) return;
      const now = Date.now();
      if (now - lastTap.current < 300) {
        lastTap.current = 0;
        onDoubleTap();
      } else lastTap.current = now;
    },
    onPointerCancel: cancel,
    onContextMenu: (e: React.MouseEvent) => {
      // Pas de menu du navigateur après un appui long sur téléphone.
      if (fired.current || timer.current !== null) e.preventDefault();
    },
    /** Après un appui long, le clic qui suit le relâchement est ignoré. */
    consumedLongPress: () => {
      const was = fired.current;
      fired.current = false;
      return was;
    },
  };
}

/** Panneau du bas (téléphone) : actions sur un message ou une discussion. */
function ActionSheet({ title, onClose, children }: { title?: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-t-3xl bg-f-surface px-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 text-f-text shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-f-border" />
        {title && <div className="px-3 pb-2">{title}</div>}
        {children}
      </div>
    </div>
  );
}

function SheetButton({ icon: Icon, label, danger = false, onClick }: { icon: typeof Reply; label: string; danger?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3.5 text-left text-[15px] font-semibold active:bg-f-subtle ${danger ? "text-f-danger" : ""}`}>
      <Icon size={20} /> {label}
    </button>
  );
}

export function ChatThread({
  meId,
  conversation,
  draftTo,
  onBack,
  onSent,
  onRead,
  compact = false,
  header,
}: {
  meId: string;
  conversation: Pick<Conversation, "id" | "other"> | null;
  draftTo: FeedAuthor | null;
  onBack?: () => void;
  onSent: (conversationId: string) => void;
  onRead?: () => void;
  /** Fenêtre de chat (bulle en bas à droite) : remplit son conteneur. */
  compact?: boolean;
  /** En-tête remplacé (fenêtre de chat : boutons agrandir / fermer). */
  header?: ReactNode;
}) {
  const other = conversation?.other ?? draftTo!;
  const firstName = other.name.split(" ")[0];
  const [messages, setMessages] = useState<Message[] | null>(conversation ? null : []);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  // Téléphone : message dont le panneau d'actions est ouvert. Ordinateur : message dont le menu « … » est ouvert.
  const [sheetFor, setSheetFor] = useState<Message | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);
  const convId = conversation?.id ?? null;
  const onReadRef = useRef(onRead);
  useEffect(() => {
    onReadRef.current = onRead;
  });
  const idsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    idsRef.current = new Set((messages ?? []).map((m) => m.id));
  }, [messages]);

  const reload = useCallback(async () => {
    if (!convId) return;
    const { data } = await createClient().rpc("fief_conversation_messages", { p_conversation: convId });
    setMessages(((data ?? []) as Message[]).slice().reverse());
  }, [convId]);

  useEffect(() => {
    if (!convId) return;
    let alive = true;
    const supabase = createClient();
    supabase.rpc("fief_conversation_messages", { p_conversation: convId }).then(({ data }) => {
      if (alive) setMessages(((data ?? []) as Message[]).slice().reverse());
    });
    void postMessage({ action: "read", conversationId: convId })
      .then(() => onReadRef.current?.())
      .catch(() => {});
    // En direct (la RLS ne laisse passer que cette conversation) : nouveaux messages, suppressions, pouces.
    const channel = supabase
      .channel(`fief-conv-${convId}-${compact ? "bulle" : "page"}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "fief_messages", filter: `conversation_id=eq.${convId}` }, (payload) => {
        const m = payload.new as { id: string; sender_id: string; body: string; created_at: string; reply_to: string | null };
        setMessages((prev) => {
          if (prev?.some((x) => x.id === m.id)) return prev;
          const quoted = m.reply_to ? prev?.find((x) => x.id === m.reply_to) : undefined;
          const next: Message = {
            ...m,
            mine: m.sender_id === meId,
            reply_body: quoted ? (quoted.deleted ? DELETED : quoted.body.slice(0, 200)) : null,
            reply_mine: quoted?.mine ?? null,
            likes: 0,
            liked: false,
          };
          return [...(prev ?? []), next];
        });
        if (m.sender_id !== meId) void postMessage({ action: "read", conversationId: convId }).catch(() => {});
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "fief_messages", filter: `conversation_id=eq.${convId}` }, (payload) => {
        const m = payload.new as { id: string; deleted_at: string | null };
        if (!m.deleted_at) return;
        setMessages((prev) =>
          (prev ?? []).map((x) =>
            x.id === m.id ? { ...x, deleted: true, body: "", likes: 0, liked: false } : x.reply_to === m.id ? { ...x, reply_body: DELETED } : x
          )
        );
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "fief_message_reactions" }, (payload) => {
        const row = (payload.new && "message_id" in payload.new ? payload.new : payload.old) as { message_id?: string };
        if (row?.message_id && idsRef.current.has(row.message_id)) void reload();
      })
      .subscribe();
    return () => {
      alive = false;
      void supabase.removeChannel(channel);
    };
  }, [convId, meId, compact, reload]);

  // On reste collé au bas de la conversation, sauf si on est remonté lire plus haut.
  useEffect(() => {
    if (stickToBottom.current) bottom.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const startReply = (m: Message) => {
    setSheetFor(null);
    setMenuFor(null);
    setReplyTo(m);
    input.current?.focus();
  };

  const send = async () => {
    const text = body.trim();
    if (!text) return;
    setBusy(true);
    setError(null);
    const quoted = replyTo;
    try {
      const r = await postMessage(
        convId
          ? { action: "send", conversationId: convId, body: text, ...(quoted ? { replyTo: quoted.id } : {}) }
          : { action: "send", to: other.id, body: text }
      );
      setBody("");
      setReplyTo(null);
      stickToBottom.current = true;
      if (r.id && r.createdAt) {
        const sent: Message = {
          id: r.id,
          sender_id: meId,
          body: text,
          created_at: r.createdAt,
          mine: true,
          reply_to: quoted?.id ?? null,
          reply_body: quoted ? (quoted.deleted ? DELETED : quoted.body.slice(0, 200)) : null,
          reply_mine: quoted?.mine ?? null,
          likes: 0,
          liked: false,
        };
        setMessages((prev) => (prev?.some((x) => x.id === sent.id) ? prev : [...(prev ?? []), sent]));
      }
      onSent(r.conversationId!);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Message non envoyé.");
    }
    setBusy(false);
  };

  const toggleLike = async (m: Message) => {
    if (m.deleted) return;
    setSheetFor(null);
    const on = !m.liked;
    const patch = (liked: boolean) =>
      setMessages((prev) => (prev ?? []).map((x) => (x.id === m.id ? { ...x, liked, likes: Math.max(0, (x.likes ?? 0) + (liked ? 1 : -1)) } : x)));
    patch(on);
    try {
      await postMessage({ action: "react", messageId: m.id, on });
    } catch (e) {
      patch(!on);
      setError(e instanceof Error ? e.message : "Action impossible.");
    }
  };

  const remove = async (m: Message, scope: "all" | "me") => {
    setSheetFor(null);
    setMenuFor(null);
    const question = scope === "all" ? "Supprimer ce message pour tout le monde ?" : "Supprimer ce message pour vous ? L'autre personne le verra toujours.";
    if (!window.confirm(question)) return;
    const before = messages;
    setMessages((prev) =>
      scope === "me"
        ? (prev ?? []).filter((x) => x.id !== m.id)
        : (prev ?? []).map((x) => (x.id === m.id ? { ...x, deleted: true, body: "", likes: 0, liked: false } : x.reply_to === m.id ? { ...x, reply_body: DELETED } : x))
    );
    if (replyTo?.id === m.id) setReplyTo(null);
    try {
      await postMessage({ action: "delete", messageId: m.id, scope });
      if (convId) onSent(convId);
    } catch (e) {
      setMessages(before);
      setError(e instanceof Error ? e.message : "Suppression impossible.");
    }
  };

  const copy = (m: Message) => {
    setSheetFor(null);
    setMenuFor(null);
    void navigator.clipboard?.writeText(m.body).catch(() => {});
  };

  const report = async (m: Message) => {
    setSheetFor(null);
    setMenuFor(null);
    const reason = window.prompt("Pourquoi signalez-vous ce message à l'équipe FIEF ? (facultatif)");
    if (reason === null) return;
    const res = await fetch("/api/fief/feed", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "report", messageId: m.id, reason }) });
    window.alert(res.ok ? "Merci : l'équipe FIEF va regarder." : "Signalement impossible.");
  };

  const jumpTo = (id: string) => {
    const el = document.getElementById(`fief-msg-${id}`);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    setFlash(id);
    window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 1200);
  };

  // Fermer le menu « … » au clic ailleurs.
  useEffect(() => {
    if (!menuFor) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest("[data-msg-menu]")) setMenuFor(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menuFor]);

  return (
    <div
      className={
        compact
          ? "flex h-full flex-col overflow-hidden bg-f-surface"
          : "flex h-[calc(100dvh-11rem)] flex-col overflow-hidden rounded-3xl border border-f-border bg-f-surface md:h-[calc(100dvh-9rem)]"
      }
    >
      {header ?? (
        <div className="flex items-center gap-3 border-b border-f-subtle px-4 py-3">
          {onBack && (
            <button onClick={onBack} aria-label="Retour" className="rounded-full p-1.5 hover:bg-f-subtle md:hidden">
              <ArrowLeft size={20} />
            </button>
          )}
          <Avatar author={other} size={38} />
          <div className="min-w-0">
            <p className="truncate font-bold">{other.name}</p>
            {other.club && <p className="truncate text-xs text-f-muted">{other.club}</p>}
          </div>
        </div>
      )}
      <div
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className={`flex-1 space-y-1 overflow-y-auto overflow-x-hidden bg-f-bg ${compact ? "px-2.5 py-3" : "px-3 py-4 sm:px-4"}`}
      >
        {messages === null && (
          <div className="flex justify-center py-8 text-f-muted">
            <Loader2 className="animate-spin" />
          </div>
        )}
        {messages?.length === 0 && <p className="py-8 text-center text-sm text-f-muted">Écrivez votre premier message à {firstName}.</p>}
        {messages?.map((m, i) => {
          const prev = messages[i - 1];
          const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
          return (
            <div key={m.id}>
              {newDay && (
                <p className="py-2 text-center text-[11px] font-semibold uppercase text-f-faint">
                  {new Date(m.created_at).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
                </p>
              )}
              <Bubble
                m={m}
                compact={compact}
                firstName={firstName}
                flash={flash === m.id}
                menuOpen={menuFor === m.id}
                onMenu={() => setMenuFor((id) => (id === m.id ? null : m.id))}
                onSheet={() => setSheetFor(m)}
                onReply={() => startReply(m)}
                onLike={() => void toggleLike(m)}
                onCopy={() => copy(m)}
                onDelete={(scope) => void remove(m, scope)}
                onReport={() => void report(m)}
                onJump={jumpTo}
              />
            </div>
          );
        })}
        <div ref={bottom} />
      </div>
      {error && <p className="px-4 pt-2 text-sm text-f-danger">{error}</p>}
      {replyTo && (
        <div className="flex items-center gap-2 border-t border-f-subtle bg-f-surface px-3 pt-2">
          <div className="min-w-0 flex-1 border-l-[3px] border-f-accent pl-2.5">
            <p className="text-xs font-bold text-f-accent">Réponse à {replyTo.mine ? "vous-même" : firstName}</p>
            <p className="truncate text-sm text-f-muted">{replyTo.deleted ? DELETED : replyTo.body}</p>
          </div>
          <button onClick={() => setReplyTo(null)} aria-label="Annuler la réponse" className="rounded-full p-1.5 text-f-muted hover:bg-f-subtle">
            <X size={16} />
          </button>
        </div>
      )}
      <div className={`flex items-end gap-2 p-2.5 ${replyTo ? "" : "border-t border-f-subtle"}`}>
        <textarea
          ref={input}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            } else if (e.key === "Escape" && replyTo) setReplyTo(null);
          }}
          rows={1}
          maxLength={4000}
          placeholder="Aa"
          className="max-h-32 min-h-[40px] flex-1 resize-none rounded-full bg-f-subtle px-4 py-2.5 text-[15px] text-f-text outline-none"
        />
        <button onClick={() => void send()} disabled={busy || !body.trim()} aria-label="Envoyer" className="rounded-full p-2.5 text-f-accent hover:bg-f-subtle disabled:opacity-40">
          <Send size={20} />
        </button>
      </div>

      {sheetFor && (
        <ActionSheet onClose={() => setSheetFor(null)} title={<p className="line-clamp-2 text-sm text-f-muted">{sheetFor.deleted ? DELETED : sheetFor.body}</p>}>
          {!sheetFor.deleted && (
            <>
              <SheetButton icon={Reply} label="Répondre" onClick={() => startReply(sheetFor)} />
              <SheetButton icon={ThumbsUp} label={sheetFor.liked ? "Retirer mon pouce" : "J'aime 👍"} onClick={() => void toggleLike(sheetFor)} />
              <SheetButton icon={Copy} label="Copier le texte" onClick={() => copy(sheetFor)} />
            </>
          )}
          <SheetButton icon={Trash2} label="Supprimer pour moi" danger onClick={() => void remove(sheetFor, "me")} />
          {sheetFor.mine && !sheetFor.deleted && <SheetButton icon={Trash2} label="Supprimer pour tout le monde" danger onClick={() => void remove(sheetFor, "all")} />}
          {!sheetFor.mine && !sheetFor.deleted && <SheetButton icon={Flag} label="Signaler à l'équipe FIEF" onClick={() => void report(sheetFor)} />}
        </ActionSheet>
      )}
    </div>
  );
}

function Bubble({
  m,
  compact,
  firstName,
  flash,
  menuOpen,
  onMenu,
  onSheet,
  onReply,
  onLike,
  onCopy,
  onDelete,
  onReport,
  onJump,
}: {
  m: Message;
  compact: boolean;
  firstName: string;
  flash: boolean;
  menuOpen: boolean;
  onMenu: () => void;
  onSheet: () => void;
  onReply: () => void;
  onLike: () => void;
  onCopy: () => void;
  onDelete: (scope: "all" | "me") => void;
  onReport: () => void;
  onJump: (id: string) => void;
}) {
  const { consumedLongPress, ...gestures } = useTouchGestures(onSheet, m.deleted ? undefined : onLike);
  const likes = m.likes ?? 0;

  // Ordinateur : réponse, pouce et menu au survol, du côté intérieur de la bulle.
  const actions = (
    <div
      data-msg-menu
      className={`relative hidden shrink-0 items-center gap-0.5 self-center transition-opacity md:flex ${menuOpen ? "opacity-100" : "opacity-0 focus-within:opacity-100 group-hover:opacity-100"} ${m.mine ? "flex-row-reverse" : ""}`}
    >
      {!m.deleted && (
        <>
          <button onClick={onReply} aria-label="Répondre" title="Répondre" className="rounded-full p-1.5 text-f-muted hover:bg-f-subtle hover:text-f-text">
            <Reply size={15} />
          </button>
          <button
            onClick={onLike}
            aria-label={m.liked ? "Retirer mon pouce" : "J'aime"}
            title="J'aime"
            className={`rounded-full p-1.5 hover:bg-f-subtle ${m.liked ? "text-f-accent" : "text-f-muted hover:text-f-text"}`}
          >
            <ThumbsUp size={15} />
          </button>
        </>
      )}
      <button onClick={onMenu} aria-label="Plus d'actions" title="Plus" className="rounded-full p-1.5 text-f-muted hover:bg-f-subtle hover:text-f-text">
        <MoreHorizontal size={15} />
      </button>
      {menuOpen && (
        <div
          className={`absolute bottom-full z-20 mb-1 w-56 overflow-hidden rounded-xl border border-f-border bg-f-surface py-1 text-sm font-semibold text-f-text shadow-xl ${m.mine ? "right-0" : "left-0"}`}
        >
          {!m.deleted && (
            <button onClick={onCopy} className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-f-subtle">
              <Copy size={15} /> Copier le texte
            </button>
          )}
          <button onClick={() => onDelete("me")} className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-f-danger hover:bg-f-subtle">
            <Trash2 size={15} /> Supprimer pour moi
          </button>
          {m.mine && !m.deleted && (
            <button onClick={() => onDelete("all")} className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-f-danger hover:bg-f-subtle">
              <Trash2 size={15} /> Supprimer pour tout le monde
            </button>
          )}
          {!m.mine && !m.deleted && (
            <button onClick={onReport} className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-f-subtle">
              <Flag size={15} /> Signaler
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div id={`fief-msg-${m.id}`} className={`group flex items-end gap-1 ${m.mine ? "justify-end" : "justify-start"} ${likes > 0 ? "pb-3" : ""}`}>
      {m.mine && actions}
      <div
        {...gestures}
        className={`relative max-w-[80%] touch-manipulation select-none rounded-2xl px-3.5 py-2 transition-shadow md:select-text ${compact ? "text-sm" : "text-[15px]"} ${
          m.deleted
            ? "border border-f-border bg-f-surface text-f-muted"
            : m.mine
              ? "rounded-br-md bg-f-accent text-white"
              : "rounded-bl-md border border-f-border bg-f-surface text-f-text"
        } ${flash ? "ring-4 ring-f-accent/40" : ""}`}
        style={{ WebkitTouchCallout: "none" }}
      >
        {m.reply_to && !m.deleted && (
          <button
            onClick={() => !consumedLongPress() && onJump(m.reply_to!)}
            className={`mb-1.5 block w-full rounded-lg border-l-[3px] px-2 py-1 text-left text-xs ${m.mine ? "border-white/70 bg-white/15 text-white/90" : "border-f-accent bg-f-subtle text-f-muted"}`}
          >
            <span className="block font-bold">{m.reply_mine ? "Vous" : firstName}</span>
            <span className="line-clamp-2">{m.reply_body ?? DELETED}</span>
          </button>
        )}
        {m.deleted ? (
          <p className="flex items-center gap-1.5 italic">
            <Ban size={14} /> {m.mine ? "Vous avez supprimé ce message" : DELETED}
          </p>
        ) : (
          <p className="whitespace-pre-line break-words">{m.body}</p>
        )}
        <p className={`mt-0.5 text-right text-[10px] ${m.mine && !m.deleted ? "text-white/60" : "text-f-faint"}`}>{time(m.created_at)}</p>
        {likes > 0 && (
          <button
            onClick={() => !consumedLongPress() && onLike()}
            aria-label={m.liked ? "Retirer mon pouce" : "J'aime"}
            className={`absolute -bottom-3 flex items-center gap-0.5 rounded-full border border-f-border bg-f-surface px-1.5 py-0.5 text-xs shadow-sm ${m.mine ? "right-2" : "left-2"} ${m.liked ? "text-f-accent" : "text-f-text"}`}
          >
            👍{likes > 1 && <span className="font-semibold">{likes}</span>}
          </button>
        )}
      </div>
      {!m.mine && actions}
    </div>
  );
}

/**
 * Ligne d'une discussion dans une liste (page Messages, fenêtre Discussions). Ordinateur : « Archiver » et
 * « Supprimer » au survol. Téléphone : appui long → panneau avec les mêmes actions.
 */
export function ConversationRow({
  c,
  active = false,
  size = 44,
  variant = "card",
  onOpen,
  onChanged,
}: {
  c: Conversation;
  active?: boolean;
  size?: number;
  /** « card » : page Messages ; « plain » : fenêtre Discussions. */
  variant?: "card" | "plain";
  onOpen: () => void;
  /** Archivage / suppression (mise à jour immédiate de la liste, puis rechargement). */
  onChanged: (change: { id: string; removed?: boolean; archived?: boolean }) => void;
}) {
  const [sheet, setSheet] = useState(false);
  const { consumedLongPress, ...gestures } = useTouchGestures(() => setSheet(true));
  const archive = async () => {
    setSheet(false);
    const next = !c.archived;
    onChanged({ id: c.id, archived: next });
    await postMessage({ action: "archive", conversationId: c.id, archived: next }).catch(() => onChanged({ id: c.id, archived: !next }));
  };
  const clear = async () => {
    setSheet(false);
    const first = c.other.name.split(" ")[0];
    if (!window.confirm(`Supprimer la discussion avec ${c.other.name} ? L'historique disparaît pour vous ; ${first} garde le sien.`)) return;
    onChanged({ id: c.id, removed: true });
    await postMessage({ action: "clear", conversationId: c.id }).catch(() => {});
  };
  const card = variant === "card";
  return (
    <div className="group relative">
      <button
        {...gestures}
        onClick={() => !consumedLongPress() && onOpen()}
        style={{ WebkitTouchCallout: "none" }}
        className={`flex w-full select-none items-center gap-3 text-left ${
          card
            ? `rounded-2xl border border-f-border p-3 ${active ? "bg-f-accent text-white" : "bg-f-surface hover:ring-2 hover:ring-f-accent/15"}`
            : "rounded-xl px-2 py-2 hover:bg-f-subtle"
        }`}
      >
        <Avatar author={c.other} size={size} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`truncate text-[15px] ${c.unread && !active ? "font-extrabold" : "font-bold"}`}>{c.other.name}</span>
            <span className={`shrink-0 text-[11px] transition-opacity md:group-hover:opacity-0 ${active ? "text-white/70" : "text-f-faint"}`}>{ago(c.last_at)}</span>
          </span>
          <span className={`block truncate text-[13px] ${active ? "text-white/80" : c.unread ? "font-semibold text-f-text" : "text-f-muted"}`}>
            {c.last_mine ? "Vous : " : ""}
            {c.last_body ?? "Nouvelle conversation"}
          </span>
        </span>
        {c.unread > 0 && !active && <span className="rounded-full bg-[#D7262E] px-2 text-xs font-bold leading-5 text-white md:group-hover:opacity-0">{c.unread}</span>}
      </button>
      {/* Accès rapides au survol (ordinateur). */}
      <div className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 items-center gap-1 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 md:flex">
        <button
          onClick={() => void archive()}
          aria-label={c.archived ? "Désarchiver" : "Archiver"}
          title={c.archived ? "Désarchiver" : "Archiver"}
          className="rounded-full border border-f-border bg-f-surface p-2 text-f-text shadow-sm hover:bg-f-subtle"
        >
          {c.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
        </button>
        <button
          onClick={() => void clear()}
          aria-label="Supprimer la discussion"
          title="Supprimer"
          className="rounded-full border border-f-border bg-f-surface p-2 text-f-danger shadow-sm hover:bg-f-danger-bg"
        >
          <Trash2 size={15} />
        </button>
      </div>
      {sheet && (
        <ActionSheet onClose={() => setSheet(false)} title={<p className="font-bold">{c.other.name}</p>}>
          <SheetButton icon={c.archived ? ArchiveRestore : Archive} label={c.archived ? "Désarchiver" : "Archiver"} onClick={() => void archive()} />
          <SheetButton icon={Trash2} label="Supprimer la discussion" danger onClick={() => void clear()} />
        </ActionSheet>
      )}
    </div>
  );
}

/** Applique un archivage / une suppression à une liste de discussions (mise à jour immédiate). */
export function applyConversationChange<T extends Pick<Conversation, "id" | "archived">>(list: T[], change: { id: string; removed?: boolean; archived?: boolean }) {
  if (change.removed) return list.filter((c) => c.id !== change.id);
  return list.map((c) => (c.id === change.id ? { ...c, archived: change.archived } : c));
}

/** Choix de la destinataire d'un nouveau message (annuaire des membres, recherche nom ou club). */
export function PeoplePicker({ meId, onPick, onClose }: { meId: string; onPick: (p: FeedAuthor) => void; onClose: () => void }) {
  const [people, setPeople] = useState<DirectoryEntry[] | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    void loadDirectory().then((list) => setPeople(list.filter((p) => p.user_id !== meId)));
  }, [meId]);
  const shown = useMemo(() => {
    const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
    return (people ?? []).filter((p) => !q.trim() || fold(`${p.first_name} ${p.last_name} ${p.club_name ?? ""}`).includes(fold(q.trim())));
  }, [people, q]);
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div className="flex max-h-[80dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-f-surface sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 pb-2 pt-5">
          <h2 className="text-lg font-extrabold">Nouveau message</h2>
          <button onClick={onClose} aria-label="Fermer" className="rounded-full p-1.5 hover:bg-f-subtle">
            <X size={20} />
          </button>
        </div>
        <div className="px-5 pb-3">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Nom ou club"
              className="w-full rounded-xl border border-f-border py-2.5 pl-10 pr-3 text-[15px] outline-none focus:border-f-accent"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          {people === null && <p className="px-3 py-4 text-sm text-f-muted">Chargement…</p>}
          {people && shown.length === 0 && <p className="px-3 py-4 text-sm text-f-muted">Aucune membre trouvée.</p>}
          {shown.map((p) => {
            const author = {
              id: p.user_id,
              name: `${p.first_name} ${p.last_name}`,
              club: p.club_name,
              team: false,
            };
            return (
              <button key={p.user_id} onClick={() => onPick(author)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-f-bg">
                <Avatar author={author} size={38} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{author.name}</span>
                  {p.club_name && <span className="block truncate text-xs text-f-muted">{p.club_name}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
