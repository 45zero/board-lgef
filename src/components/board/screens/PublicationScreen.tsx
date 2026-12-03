"use client";

import { InstagramMentionField } from "@/components/board/publication/InstagramMentionField";
import { CaptionAssistant, localPreviewImages } from "@/components/board/publication/CaptionAssistant";
import { PublicationSettings } from "@/components/board/publication/PublicationSettings";
import { useCanPublish } from "@/hooks/board/useCanPublish";
import { useLiveRefresh } from "@/components/board/live/LiveProvider";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useUserRole } from "@/hooks/board/useUserRole";
import { EventArrow } from "@/components/board/calendar/EventOpener";
import { AssigneePicker } from "@/components/board/publication/AssigneePicker";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Send,
  Clock,
  CheckCircle2,
  Video,
  Image as ImageIcon,
  Images,
  FileText,
  X,
  Calendar,
  Play,
  Share2,
  ExternalLink,
  Eye,
  Heart,
  MessageCircle,
  Repeat2,
  Users,
  RefreshCw,
  Trash2,
  Plus,
  Settings,
  Search,
  AlertTriangle,
  BellRing,
  Pencil,
  Replace,
} from "lucide-react";
import {
  listMediaPublications,
  countMediaPublications,
  scheduleMediaPublication,
  cancelScheduledPublication,
  markMediaPublished,
  markMediaToPublish,
  createPublication,
  setPublicationFiles,
  claimFilesForPublication,
  deletePublication,
  publishPublicationToYoutube,
  publicationTitle,
  publicationCategory,
  publicationKind,
  type MediaPublication,
  type PublicationStatus,
  type PublicationTargets,
} from "@/lib/board/mediaPublications";
import {
  getEventFileViewUrl,
  createEventFileShareUrl,
  uploadEventFiles,
  uploadStandaloneMedia,
  type EventFile,
} from "@/lib/board/eventFiles";
import { shareBoardDriveFile } from "@/app/actions/drive-share";
import { getDriveStreamUrl } from "@/app/actions/media-stream";
import { FileViewer } from "@/components/board/FileViewer";
import {
  publishSocial,
  finishInstagram,
  replySocialComment,
  editSocialCaption,
  replaceSocialMedia,
  refreshSocialStats,
  getSocialComments,
  deleteSocialComment,
  deleteSocialPosts,
  resolveFacebookMention,
  searchFacebookPages,
  listFlaggedComments,
  moderateComment,
  notifyToPublish,
  type ModerationRow,
} from "@/app/actions/social";
import {
  FACEBOOK_REGIONS,
  NETWORK_KEYS,
  COMPETITION_TAGS,
  PUBLICATION_KIND_LABELS,
  competitionTag,
  describeFailures,
  describeWarnings,
  type FacebookMention,
  normalizeInstagramUsernames,
  getNetworkEntry,
  isInstagramCompatible,
  networkLabel,
  type CompetitionTag,
  type NetworkKey,
  type PublicationKind,
  type SocialComment,
  type SocialPublishTarget,
  type SocialTargetKey,
} from "@/lib/social/targets";
import { EVENT_TYPE_TO_ORG, ORG_TO_EVENT_TYPE, CALENDAR_ORG_KEYS, type DbEventType } from "@/lib/board/calendar";
import { ORG_LABELS, ORG_COLORS } from "@/lib/board/tokens";
import { useAuth } from "@/contexts/AuthContext";
import { useBackgroundTasks } from "@/contexts/BackgroundTasksContext";
import { pdfToJpegFiles } from "@/lib/board/pdfToImages";
import { createClient } from "@/lib/supabase/client";
import { ParticipantsField, personName } from "@/components/board/calendar/EventTabs";
import { useOversizedVideo, readVideoSize, INSTAGRAM_MAX_VIDEO_PX } from "@/hooks/board/useOversizedVideo";
import { AlbumEditor } from "@/components/board/publication/AlbumEditor";
import { YoutubeIcon, FacebookIcon, TiktokIcon, InstagramIcon } from "@/components/board/publication/BrandIcons";

const TABS: { id: PublicationStatus; label: string; icon: typeof Send }[] = [
  { id: "to_publish", label: "À publier", icon: Send },
  { id: "scheduled", label: "Programmés", icon: Clock },
  { id: "published", label: "Publiés", icon: CheckCircle2 },
];

const KIND_ICONS: Record<PublicationKind, typeof Video> = { video: Video, photo: ImageIcon, gallery: Images, text: FileText };

const compactFormatter = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });
const numberFormatter = new Intl.NumberFormat("fr-FR");

/** Au-delà de ce délai, les stats d'une publication sont rafraîchies automatiquement à l'ouverture de l'onglet « Publiés ». */
const STATS_STALE_MS = 60 * 60_000;
const AUTO_REFRESH_LIMIT = 20;

type By = { first_name: string | null; last_name: string | null } | null;

function categoryLabel(type: DbEventType | null): string {
  return type ? ORG_LABELS[EVENT_TYPE_TO_ORG[type]] : "Sans catégorie";
}

function publishedEntries(pub: MediaPublication) {
  return NETWORK_KEYS.map((key) => ({ key, info: getNetworkEntry(pub.publish_info, key) })).filter(
    (e): e is { key: NetworkKey; info: SocialPublishTarget } => !!e.info?.published
  );
}

function isStale(entry: SocialPublishTarget) {
  const fetchedAt = entry.stats?.fetchedAt ? Date.parse(entry.stats.fetchedAt) : 0;
  return Date.now() - fetchedAt > STATS_STALE_MS;
}

/** « 26/09/2026 à 21:10 ». */
function formatDateTime(iso: string) {
  const d = new Date(iso);
  return `${d.toLocaleDateString("fr-FR")} à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
}

function timeAgo(iso: string) {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  return `le ${new Date(iso).toLocaleDateString("fr-FR")}`;
}

export function NetworkIcon({ networkKey, size }: { networkKey: NetworkKey; size: number }) {
  if (networkKey === "youtube") return <YoutubeIcon size={size} />;
  if (networkKey === "instagram") return <InstagramIcon size={size} />;
  return <FacebookIcon size={size} />;
}

export function chipLabel(key: NetworkKey) {
  if (key === "youtube") return "YouTube";
  if (key === "instagram") return "Instagram";
  return FACEBOOK_REGIONS.find((r) => r.key === key)?.label ?? key;
}

const CHIP_STYLES: Record<"youtube" | "instagram" | "facebook", string> = {
  youtube: "bg-bad-bg text-bad",
  instagram: "bg-subtle text-ink-2",
  facebook: "bg-sel-bg text-link",
};

function MediaThumb({ pub }: { pub: MediaPublication }) {
  const [url, setUrl] = useState<string | null>(null);
  const kind = publicationKind(pub);
  const first = pub.files[0];
  const firstIsImage = (first?.content_type ?? "").startsWith("image") && first?.storage_provider !== "drive";
  const count = pub.files.length || pub.media.length;

  useEffect(() => {
    if (!first || !firstIsImage) return;
    getEventFileViewUrl(first).then(setUrl);
  }, [first, firstIsImage]);

  const Icon = KIND_ICONS[kind];
  return (
    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-btn bg-subtle">
      {firstIsImage && url ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, pas un asset statique optimisable
        <img src={url} alt={first.filename} className="h-full w-full object-cover" />
      ) : (
        <Icon size={20} className="text-ink-4" />
      )}
      {kind === "gallery" && count > 1 && (
        <span className="absolute bottom-0.5 right-0.5 rounded-full bg-navy px-1.5 text-[9px] font-bold text-white">{count}</span>
      )}
    </div>
  );
}

function StatTile({ icon: Icon, label, value }: { icon: typeof Eye; label: string; value: number | undefined }) {
  return (
    <div className="min-w-0 rounded-btn bg-subtle px-2 py-1.5 md:min-w-[78px] md:px-2.5">
      <div className="flex items-center gap-1 truncate text-[10px] font-mono uppercase tracking-[0.08em] text-ink-4">
        <Icon size={10} className="shrink-0" /> {label}
      </div>
      <div className="text-sm font-bold text-ink">{value === undefined ? "—" : numberFormatter.format(value)}</div>
    </div>
  );
}

/** Remet chaque réponse juste sous son commentaire parent (les plateformes renvoient une liste à plat). */
function threaded(comments: SocialComment[]): SocialComment[] {
  const tops = comments.filter((c) => !c.parentId || !comments.some((p) => p.id === c.parentId));
  return tops.flatMap((t) => [t, ...comments.filter((c) => c.parentId === t.id)]);
}

/** Commentaires lus en direct sur la plateforme à l'ouverture (jamais stockés) : réponse au nom de la page et suppression depuis le board. */
function CommentsSection({ publicationId, networkKey, count }: { publicationId: string; networkKey: NetworkKey; count?: number }) {
  // Ouverts d'emblée : chargés dès que le détail du réseau est déplié, repliables ensuite.
  const [open, setOpen] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [comments, setComments] = useState<SocialComment[] | null>(null);
  const [replyTo, setReplyTo] = useState<SocialComment | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  // YouTube : l'Edge Function youtube-manage n'a pas d'action de réponse.
  const canReply = networkKey !== "youtube";

  useEffect(() => {
    let alive = true;
    getSocialComments(publicationId, networkKey).then((res) => {
      if (!alive) return;
      setError(res.error);
      setComments(res.comments);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [publicationId, networkKey]);

  const shown = comments?.length ?? count ?? 0;
  const toggle = () => setOpen((v) => !v);

  const remove = async (commentId: string) => {
    if (!confirm("Supprimer ce commentaire sur le réseau ? Action irréversible.")) return;
    const res = await deleteSocialComment(networkKey, commentId);
    if (res.error) setError(res.error);
    else setComments((prev) => prev?.filter((c) => c.id !== commentId) ?? null);
  };

  const sendReply = async () => {
    if (!replyTo || !reply.trim()) return;
    setSending(true);
    const res = await replySocialComment(networkKey, { id: replyTo.id, parentId: replyTo.parentId }, reply);
    setSending(false);
    if (res.error || !res.id) return setError(res.error ?? "Réponse non envoyée.");
    setError(null);
    // Affichée tout de suite sous le fil (Instagram rattache toujours la réponse au commentaire de premier niveau).
    const parentId = replyTo.parentId ?? replyTo.id;
    setComments((prev) => [
      ...(prev ?? []),
      { id: res.id!, author: networkKey === "instagram" ? "lgefofficiel" : "Page LGEF", text: reply.trim(), createdAt: new Date().toISOString(), parentId },
    ]);
    setReply("");
    setReplyTo(null);
  };

  return (
    <div>
      <button onClick={toggle} className="flex items-center gap-1 text-[11px] font-semibold text-link hover:underline">
        <MessageCircle size={12} />
        {open ? `Replier les commentaires${shown ? ` (${shown})` : ""}` : `Afficher les commentaires${shown ? ` (${shown})` : ""}`}
      </button>
      {open && (
        <div className="mt-1.5 space-y-1">
          {loading && <p className="text-[11px] text-ink-4">Chargement…</p>}
          {error && <p className="text-[11px] text-bad">{error}</p>}
          {comments && comments.length === 0 && !loading && <p className="text-[11px] text-ink-4">Aucun commentaire.</p>}
          {threaded(comments ?? []).map((c) => (
            <div key={c.id} className={c.parentId ? "ml-5" : ""}>
              <div className="flex items-start justify-between gap-2 rounded-btn bg-subtle px-2.5 py-1.5 text-[11px]">
                <span className="min-w-0 text-ink-2">
                  {c.parentId && <span className="text-ink-4">↳ réponse · </span>}
                  <strong className="text-ink">{c.author}</strong>
                  {c.createdAt && <span className="text-ink-4"> · {new Date(c.createdAt).toLocaleDateString("fr-FR")}</span>}
                  <br />
                  {c.text}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {canReply && (
                    <button
                      onClick={() => {
                        setReplyTo(replyTo?.id === c.id ? null : c);
                        setReply("");
                      }}
                      title="Répondre"
                      className="font-semibold text-ink-4 hover:text-link"
                    >
                      Répondre
                    </button>
                  )}
                  <button onClick={() => remove(c.id)} title="Supprimer" className="text-ink-4 hover:text-bad">
                    <Trash2 size={12} />
                  </button>
                </span>
              </div>
              {replyTo?.id === c.id && (
                <div className="mt-1 flex gap-1.5">
                  <input
                    autoFocus
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        sendReply();
                      }
                    }}
                    placeholder={`Répondre à ${c.author}…`}
                    className="min-w-0 flex-1 rounded-btn border border-line px-2.5 py-1 text-[11px] outline-none"
                  />
                  <button
                    onClick={sendReply}
                    disabled={sending || !reply.trim()}
                    className="flex items-center gap-1 rounded-btn bg-navy px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-50"
                  >
                    <Send size={11} /> {sending ? "…" : "Envoyer"}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Solution de secours tant que Meta n'a pas accordé « Page Mentions » en accès avancé (sans lui,
 * Facebook retire les mentions @[id] en silence) : copie les noms des Pages et ouvre le post pour
 * les ajouter à la main (« Modifier la publication », puis @Nom → Facebook propose la Page).
 */
function ManualMentions({ mentions, info }: { mentions: FacebookMention[]; info: SocialPublishTarget }) {
  const [copied, setCopied] = useState(false);
  const url = info.permalink ?? (info.postId || info.videoId ? `https://www.facebook.com/${info.postId ?? info.videoId}` : null);

  const open = async () => {
    try {
      await navigator.clipboard.writeText(mentions.map((m) => `@${m.name}`).join(" "));
      setCopied(true);
    } catch {
      setCopied(false);
    }
    if (url) window.open(url, "_blank", "noreferrer");
  };

  return (
    <div className="space-y-1 rounded-btn bg-subtle px-2.5 py-2">
      <button onClick={open} className="flex items-center gap-1 text-[11px] font-semibold text-link hover:underline">
        <ExternalLink size={11} /> Ajouter les mentions sur Facebook ({mentions.map((m) => `@${m.name}`).join(", ")})
      </button>
      {copied && (
        <p className="text-[10px] text-ink-3">
          Noms copiés. Sur Facebook : « … » → « Modifier la publication », tapez @ puis le début du nom et choisissez la Page
          proposée, puis « Enregistrer ».
        </p>
      )}
    </div>
  );
}

function SocialDetail({
  pub,
  networkKey,
  info,
  onChanged,
}: {
  pub: MediaPublication;
  networkKey: NetworkKey;
  info: SocialPublishTarget;
  onChanged: () => void;
}) {
  const stats = info.stats;
  const isFacebook = networkKey !== "instagram" && networkKey !== "youtube";
  const by = info.by ? personName({ ...info.by, email: null }) : null;
  const [deleting, setDeleting] = useState(false);

  const removeFromNetwork = async () => {
    if (!confirm(`Supprimer cette publication de ${networkLabel(networkKey)} ? Action publique et irréversible.`)) return;
    setDeleting(true);
    try {
      const failures = describeFailures(await deleteSocialPosts(pub.id, [networkKey]));
      if (failures) alert(failures);
      onChanged();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mt-2 space-y-2 border-t border-dashed border-line pt-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-3">
        <span className="font-semibold text-ink-2">{networkLabel(networkKey)}</span>
        {info.at && (
          <span>
            publié le {new Date(info.at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
            {by && by !== "—" ? ` par ${by}` : ""}
          </span>
        )}
        <span className="ml-auto flex items-center gap-3">
          {info.permalink && (
            <a href={info.permalink} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-semibold text-link hover:underline">
              <ExternalLink size={11} /> Voir la publication
            </a>
          )}
          <button onClick={removeFromNetwork} disabled={deleting} className="flex items-center gap-1 font-semibold text-ink-4 hover:text-bad disabled:opacity-50">
            <Trash2 size={11} /> {deleting ? "Suppression…" : "Supprimer du réseau"}
          </button>
        </span>
      </div>

      {/* Les chiffres sont déjà dans la pastille du réseau : ici, seulement leur fraîcheur. */}
      {stats ? (
        <p className="text-[10px] text-ink-4">Stats mises à jour {timeAgo(stats.fetchedAt)}</p>
      ) : (
        <p className="text-[11px] italic text-ink-4">Stats pas encore récupérées — cliquez sur « Rafraîchir les stats ».</p>
      )}

      {isFacebook && (pub.targets.fbMentions?.length ?? 0) > 0 && <ManualMentions mentions={pub.targets.fbMentions!} info={info} />}

      {(info.videoId || info.postId) && <CommentsSection publicationId={pub.id} networkKey={networkKey} count={stats?.comments} />}
    </div>
  );
}

const ACTION_LABELS: Record<string, string> = {
  hidden: "Masqué automatiquement",
  unhidden: "Rétabli",
  deleted: "Supprimé",
  hide_failed: "Masquage impossible",
  none: "Visible",
};

/**
 * Commentaires signalés par Claude (haineux ou à vérifier) sur cette publication, avec les décisions
 * possibles : masquer, rétablir, supprimer sur le réseau, ou « non haineux ».
 */
function FlaggedComments({ rows, onChanged }: { rows: ModerationRow[]; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (rows.length === 0) return null;
  const hateful = rows.filter((r) => r.verdict === "hateful").length;

  const decide = async (row: ModerationRow, decision: Parameters<typeof moderateComment>[1]) => {
    if (decision === "delete" && !confirm("Supprimer définitivement ce commentaire sur le réseau ?")) return;
    setBusyId(row.id);
    const res = await moderateComment(row.id, decision);
    setError(res.error);
    setBusyId(null);
    onChanged();
  };

  return (
    <div className="mt-2">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-1 text-[11px] font-bold text-bad hover:underline">
        <AlertTriangle size={12} />
        {hateful > 0 ? `${hateful} commentaire${hateful > 1 ? "s" : ""} haineux` : ""}
        {hateful > 0 && rows.length > hateful ? " · " : ""}
        {rows.length > hateful ? `${rows.length - hateful} à vérifier` : ""}
      </button>
      {open && (
        <div className="mt-1.5 space-y-1.5">
          {error && <p className="text-[11px] text-bad">{error}</p>}
          {rows.map((r) => (
            <div key={r.id} className="rounded-btn border border-line bg-subtle px-2.5 py-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5 text-ink-4">
                <NetworkIcon networkKey={r.network} size={11} />
                <span className={`rounded-full px-1.5 py-0.5 font-bold ${r.verdict === "hateful" ? "bg-bad-bg text-bad" : "bg-warn-bg text-warn"}`}>
                  {r.verdict === "hateful" ? "Haineux" : "À vérifier"}
                </span>
                <span>{ACTION_LABELS[r.action] ?? r.action}</span>
                {r.commented_at && <span>· {formatDateTime(r.commented_at)}</span>}
              </div>
              <p className="mt-1 text-ink-2">
                <strong className="text-ink">{r.author ?? "Anonyme"}</strong> : « {r.text} »
              </p>
              {r.reason && <p className="mt-0.5 italic text-ink-3">{r.reason}</p>}
              {r.action_error && <p className="mt-0.5 text-bad">{r.action_error}</p>}
              <div className="mt-1.5 flex flex-wrap gap-3 font-semibold">
                {r.action !== "hidden" && r.action !== "deleted" && (
                  <button disabled={busyId === r.id} onClick={() => decide(r, "hide")} className="text-link hover:underline disabled:opacity-50">
                    Masquer
                  </button>
                )}
                {r.action === "hidden" && (
                  <button disabled={busyId === r.id} onClick={() => decide(r, "unhide")} className="text-link hover:underline disabled:opacity-50">
                    Rétablir
                  </button>
                )}
                {r.action !== "deleted" && (
                  <button disabled={busyId === r.id} onClick={() => decide(r, "delete")} className="text-bad hover:underline disabled:opacity-50">
                    Supprimer
                  </button>
                )}
                {r.action !== "deleted" && (
                  <button disabled={busyId === r.id} onClick={() => decide(r, "not_hateful")} className="text-ink-3 hover:underline disabled:opacity-50">
                    Non haineux
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Une pastille par réseau/page publié, avec vues et commentaires visibles sans clic — cliquer ouvre le détail. */
/**
 * Modification du texte d'une publication en ligne : pages Facebook uniquement (l'API Instagram ne
 * permet pas de changer une légende, et l'Edge Function YouTube n'expose pas cette action).
 */
function CaptionEditor({ pub, onChanged }: { pub: MediaPublication; onChanged: () => void }) {
  const fbKeys = publishedEntries(pub)
    .map((e) => e.key)
    .filter((k) => k !== "youtube" && k !== "instagram");
  const others = publishedEntries(pub).filter((e) => e.key === "youtube" || e.key === "instagram");
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(pub.caption ?? "");
  const [keys, setKeys] = useState<NetworkKey[]>(fbKeys);
  const [saving, setSaving] = useState(false);

  if (fbKeys.length === 0) return null;

  if (!open) {
    return (
      <button
        onClick={() => {
          setText(pub.caption ?? "");
          setKeys(fbKeys);
          setOpen(true);
        }}
        className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-link hover:underline"
      >
        <FileText size={11} /> Modifier le texte
      </button>
    );
  }

  const save = async () => {
    if (keys.length === 0) return;
    setSaving(true);
    try {
      const failures = describeFailures(await editSocialCaption(pub.id, keys, text));
      if (failures) alert(failures);
      setOpen(false);
      onChanged();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-2 space-y-2 rounded-btn border border-line p-2.5">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        className="w-full rounded-btn border border-line px-2.5 py-1.5 text-xs outline-none"
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-2">
        {fbKeys.map((k) => (
          <label key={k} className="flex cursor-pointer items-center gap-1">
            <input
              type="checkbox"
              checked={keys.includes(k)}
              onChange={(e) => setKeys((prev) => (e.target.checked ? [...prev, k] : prev.filter((x) => x !== k)))}
            />
            <FacebookIcon size={11} /> {chipLabel(k)}
          </label>
        ))}
      </div>
      {others.length > 0 && (
        <p className="text-[10px] text-ink-4">
          {others.map((e) => chipLabel(e.key)).join(" et ")} : texte non modifiable depuis le board
          {others.some((e) => e.key === "instagram") ? " — à changer dans l’app Instagram (« … » → Modifier)." : "."}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button onClick={() => setOpen(false)} className="rounded-btn border border-line px-3 py-1 text-[11px] text-ink-2">
          Annuler
        </button>
        <button
          onClick={save}
          disabled={saving || keys.length === 0}
          className="rounded-btn bg-navy px-3 py-1 text-[11px] font-bold text-white disabled:opacity-50"
        >
          {saving ? "Enregistrement…" : "Enregistrer sur Facebook"}
        </button>
      </div>
    </div>
  );
}

/** Réseaux compatibles avec les médias d'une publication (même règles au compositeur et en « Publier ailleurs »). */
function networkRules(contentTypes: string[]) {
  const count = contentTypes.length;
  const videos = contentTypes.filter((ct) => ct.startsWith("video")).length;
  const photos = count - videos;
  const n = (k: number, word: string) => `${k} ${word}${k > 1 ? "s" : ""}`;
  return {
    count,
    videos,
    // Photos et vidéos mêlées : chaque réseau reçoit ce qu'il accepte (voir publisher.ts).
    canYoutube: videos > 0,
    canFacebook: true,
    /** Ce qui part sur chaque réseau quand ce n'est pas un simple média. */
    plan: {
      facebook:
        count <= 1
          ? null
          : videos === 0
            ? `Album de ${photos} photos`
            : `${photos > 1 ? `Album de ${photos} photos + ` : photos === 1 ? "1 photo + " : ""}${n(videos, "vidéo")} à part`,
      youtube: videos > 0 && count > 1 ? `${n(videos, "vidéo")}${photos ? " (photos ignorées)" : ""}` : null,
      instagram: count > 1 ? `Carrousel de ${Math.min(count, 10)} médias` : null,
    },
    // Sans média, Instagram reçoit un visuel généré à partir du texte (voir /api/media/text-card).
    // Au-delà de 10 médias, Instagram (carrousel limité à 10) reçoit les 10 premiers de l'album.
    canInstagram: contentTypes.slice(0, 10).every((ct) => isInstagramCompatible(ct)),
  };
}

/**
 * Publie une publication déjà en ligne sur d'autres réseaux (« Publier sur un autre réseau ») ou la
 * republie après remplacement de son média, avec le même texte. Attend un Reel Instagram encore en
 * traitement comme le compositeur (5 min max, ensuite le cron prend le relais).
 */
async function publishOnNetworks(
  pub: MediaPublication,
  keys: NetworkKey[],
  text: string,
  me: By,
  setProgress: (fraction: number | undefined, label?: string) => void,
  youtubeTitle = publicationTitle(pub)
): Promise<{ anyOk: boolean; failures: string[] }> {
  const failures: string[] = [];
  let anyOk = false;
  if (keys.includes("youtube")) {
    setProgress(undefined, "Envoi de la vidéo à YouTube…");
    try {
      await publishPublicationToYoutube(pub, { title: youtubeTitle, description: text }, me);
      anyOk = true;
    } catch (e) {
      failures.push(`YouTube : ${e instanceof Error ? e.message : "échec"}`);
    }
  }

  const social = keys.filter((k): k is SocialTargetKey => k !== "youtube").map((key) => ({ key, caption: text }));
  let igPending = false;
  if (social.length > 0) {
    setProgress(undefined, "Publication sur Facebook / Instagram…");
    try {
      const results = await publishSocial(pub.id, social, me, { igUserTags: pub.targets.igTags, fbMentions: pub.targets.fbMentions });
      anyOk ||= results.some((r) => r.ok);
      igPending = results.some((r) => r.key === "instagram" && r.pending);
      const socialFailures = describeFailures(results);
      if (socialFailures) failures.push(socialFailures);
      const warnings = describeWarnings(results);
      if (warnings) failures.push(`Attention — ${warnings}`);
    } catch (e) {
      failures.push(e instanceof Error ? e.message : "Échec de la publication Facebook/Instagram.");
    }
  }
  if (!anyOk) return { anyOk, failures };

  const igDeadline = Date.now() + 5 * 60_000;
  while (igPending && Date.now() < igDeadline) {
    setProgress(undefined, "Instagram traite la vidéo…");
    const [res] = await finishInstagram([pub.id]).catch(() => []);
    if (!res || res.state === "published") igPending = false;
    else if (res.state === "failed") {
      igPending = false;
      failures.push(`Instagram : ${res.error ?? "échec"}`);
    } else await new Promise((r) => setTimeout(r, 5000));
  }
  if (igPending) failures.push("Instagram : la vidéo est encore en traitement — elle sera mise en ligne automatiquement (quelques minutes).");
  return { anyOk, failures };
}

/**
 * Publie après coup une publication déjà en ligne sur un réseau de plus (ex. vidéo sortie sur
 * YouTube et Facebook, poussée ensuite sur Instagram). Les réseaux déjà publiés sont conservés.
 */
function PublishElsewhere({ pub, onChanged }: { pub: MediaPublication; onChanged: () => void }) {
  const { me } = useMe();
  const { runTask } = useBackgroundTasks();
  const [open, setOpen] = useState(false);
  const [caption, setCaption] = useState(pub.caption ?? "");
  const [selected, setSelected] = useState<NetworkKey[]>([]);

  const contentTypes = pub.media.length > 0 ? pub.media.map((m) => m.content_type ?? "") : pub.files.map((f) => f.content_type ?? "");
  const rules = networkRules(contentTypes);
  const oversized = useOversizedVideo(pub.files, pub.media, open);
  const done = new Set(publishedEntries(pub).map((e) => e.key));
  const available = NETWORK_KEYS.filter((k) => {
    if (done.has(k)) return false;
    if (k === "youtube") return rules.canYoutube;
    if (k === "instagram") return rules.canInstagram && !pub.publish_info?.instagram?.pending;
    return rules.canFacebook;
  });

  if (available.length === 0) return null;

  if (!open) {
    return (
      <button
        onClick={() => {
          setCaption(pub.caption ?? "");
          setSelected([]);
          setOpen(true);
        }}
        className="flex items-center gap-1 text-[11px] font-semibold text-link hover:underline"
      >
        <Plus size={11} /> Publier sur un autre réseau
      </button>
    );
  }

  const publish = () => {
    if (selected.length === 0) return;
    if (rules.count === 0 && !caption.trim()) return alert("Écrivez le texte de la publication.");
    if (!confirm(`Publier maintenant sur ${selected.map(chipLabel).join(", ")} ? Action publique et non réversible.`)) return;
    const keys = selected;
    const text = caption;
    setOpen(false);

    void runTask(
      `Publication — ${publicationTitle(pub)}`,
      async ({ setProgress }) => {
        const { anyOk, failures } = await publishOnNetworks(pub, keys, text, me, setProgress);
        if (!anyOk) throw new Error(failures.join("\n") || "Échec de la publication.");
        onChanged();
        return failures;
      },
      { success: (failures) => (failures.length ? `Publié partiellement.\n${failures.join("\n")}` : "Publié.") }
    );
  };

  return (
    <div className="mt-2 w-full space-y-2 rounded-btn border border-line p-2.5">
      <div className="text-[10px] font-mono uppercase tracking-[0.1em] text-ink-4">Publier aussi sur</div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-2">
        {available.map((k) => (
          <label key={k} className={`flex items-center gap-1 ${k === "instagram" && oversized ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>
            <input
              type="checkbox"
              disabled={k === "instagram" && !!oversized}
              checked={selected.includes(k) && !(k === "instagram" && oversized)}
              onChange={(e) => setSelected((prev) => (e.target.checked ? [...prev, k] : prev.filter((x) => x !== k)))}
            />
            <NetworkIcon networkKey={k} size={11} /> {chipLabel(k)}
          </label>
        ))}
      </div>
      {oversized && (
        <p className="text-[10px] text-bad">
          Instagram : vidéo trop grande ({oversized.width}×{oversized.height}, « {oversized.name} ») — Instagram accepte 1920 px max.
          Exportez-la en 1080p puis ajoutez-la à la publication.
        </p>
      )}
      {selected.includes("instagram") && rules.count > 10 && (
        <p className="text-[10px] text-ink-4">Instagram : les 10 premiers médias de l&rsquo;album seulement.</p>
      )}
      <InstagramMentionField
        multiline
        toolbar
        value={caption}
        onChange={setCaption}
        rows={3}
        placeholder="Texte de la publication…"
        className="w-full rounded-btn border border-line px-2.5 py-1.5 text-xs outline-none"
      />
      <CaptionAssistant source={{ publicationId: pub.id }} value={caption} onChange={setCaption} networks={selected} />
      <div className="flex justify-end gap-2">
        <button onClick={() => setOpen(false)} className="rounded-btn border border-line px-3 py-1 text-[11px] text-ink-2">
          Annuler
        </button>
        <button
          onClick={publish}
          disabled={selected.length === 0}
          className="rounded-btn bg-navy px-3 py-1 text-[11px] font-bold text-white disabled:opacity-50"
        >
          Publier
        </button>
      </div>
    </div>
  );
}

/**
 * Remplace la vidéo (ou les photos) d'une publication en ligne. Aucun réseau ne permet de changer le
 * média d'un post publié : l'ancien est supprimé sur chaque réseau, puis le nouveau est publié avec
 * le même texte — vues, réactions et commentaires repartent de zéro, le lien change.
 */
function ReplaceMedia({ pub, onChanged }: { pub: MediaPublication; onChanged: () => void }) {
  const { me } = useMe();
  const { runTask } = useBackgroundTasks();
  const inputRef = useRef<HTMLInputElement>(null);
  const keys = publishedEntries(pub).map((e) => e.key);
  const isVideo = publicationKind(pub) === "video";

  if (keys.length === 0) return null;

  const start = async (files: File[]) => {
    if (files.length === 0) return;
    if (pub.publish_info?.instagram?.pending) return alert("Instagram traite encore la publication : attendez sa mise en ligne avant de remplacer le média.");
    const rules = networkRules(files.map((f) => f.type));
    if (keys.includes("youtube") && !rules.canYoutube) return alert("La publication est sur YouTube, qui ne prend que des vidéos : choisissez au moins une vidéo.");
    if (keys.includes("instagram")) {
      if (!rules.canInstagram) return alert("Instagram n'accepte pas ce format (HEIC…) : exportez le média en JPEG ou en vidéo MP4.");
      for (const f of files.slice(0, 10).filter((f) => f.type.startsWith("video"))) {
        const url = URL.createObjectURL(f);
        const size = await readVideoSize(url);
        URL.revokeObjectURL(url);
        if (size && Math.max(size.width, size.height) > INSTAGRAM_MAX_VIDEO_PX) {
          return alert(`Instagram : vidéo trop grande (${size.width}×${size.height}, « ${f.name} ») — Instagram accepte 1920 px max. Exportez-la en 1080p.`);
        }
      }
    }
    const where = keys.map(chipLabel).join(", ");
    if (
      !confirm(
        `Remplacer le média sur ${where} ?\n\nLes réseaux ne permettent pas de changer une vidéo publiée : l'ancienne publication sera supprimée, puis la nouvelle publiée avec le même texte. Vues, réactions et commentaires seront perdus et le lien changera.`
      )
    )
      return;

    const text = pub.caption ?? "";
    const youtubeTitle = pub.publish_info?.youtube?.title ?? publicationTitle(pub);
    void runTask(
      `Remplacement du média — ${publicationTitle(pub)}`,
      async ({ setProgress }) => {
        const media = await uploadStandaloneMedia(files, (sent, total, current) =>
          setProgress(total ? sent / total : undefined, `${current} — ${Math.round((sent / Math.max(total, 1)) * 100)} %`)
        );
        setProgress(undefined, "Suppression de l'ancienne publication…");
        const { error, results, deleted } = await replaceSocialMedia(pub.id, media);
        if (error) throw new Error(error);
        const failures: string[] = [];
        const notDeleted = describeFailures(results);
        if (notDeleted) failures.push(`Ancienne publication conservée — ${notDeleted}`);
        if (deleted.length === 0) throw new Error(failures.join("\n") || "Suppression impossible.");

        const published = await publishOnNetworks({ ...pub, media, files: [] }, deleted, text, me, setProgress, youtubeTitle);
        failures.push(...published.failures);
        // Rien de republié et plus rien en ligne : la publication revient dans « À publier ».
        if (!published.anyOk && deleted.length === keys.length) await markMediaToPublish(pub.id);
        onChanged();
        if (!published.anyOk) throw new Error(`Ancienne publication supprimée, mais la nouvelle n'a pas pu être publiée.\n${failures.join("\n")}`);
        return failures;
      },
      { success: (failures) => (failures.length ? `Média remplacé partiellement.\n${failures.join("\n")}` : "Média remplacé sur tous les réseaux.") }
    );
  };

  return (
    <>
      <button
        onClick={() => inputRef.current?.click()}
        className="flex items-center gap-1 text-[11px] font-semibold text-link hover:underline"
      >
        <Replace size={11} /> {isVideo ? "Remplacer la vidéo" : "Remplacer le média"}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          void start(files);
        }}
      />
    </>
  );
}

function PublishedStatsRow({ pub, onChanged }: { pub: MediaPublication; onChanged: () => void }) {
  const [openKey, setOpenKey] = useState<NetworkKey | null>(null);
  const entries = publishedEntries(pub);
  const open = entries.find((e) => e.key === openKey);

  return (
    <div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {entries.map((e) => {
          const stats = e.info.stats;
          const style = e.key === "youtube" ? CHIP_STYLES.youtube : e.key === "instagram" ? CHIP_STYLES.instagram : CHIP_STYLES.facebook;
          return (
            <button
              key={e.key}
              onClick={() => setOpenKey((prev) => (prev === e.key ? null : e.key))}
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 transition-colors ${style} ${
                openKey === e.key ? "ring-current" : "ring-transparent"
              }`}
            >
              <NetworkIcon networkKey={e.key} size={11} /> {chipLabel(e.key)}
              {stats && (
                <span className="ml-0.5 flex items-center gap-1 font-semibold opacity-80">
                  ·
                  {/* Toutes les stats du détail, en abrégé (portée : Instagram ; partages : Facebook). */}
                  {(
                    [
                      { icon: Eye, value: stats.views, title: "Vues" },
                      { icon: Users, value: stats.reach, title: "Portée" },
                      { icon: Heart, value: stats.likes, title: e.key === "youtube" || e.key === "instagram" ? "J'aime" : "Réactions" },
                      { icon: MessageCircle, value: stats.comments, title: "Commentaires" },
                      { icon: Repeat2, value: stats.shares, title: "Partages" },
                    ] as const
                  )
                    .filter((s) => s.value !== undefined)
                    .map(({ icon: Icon, value, title }) => (
                      <span key={title} title={title} className="flex items-center gap-0.5">
                        <Icon size={10} /> {compactFormatter.format(value!)}
                      </span>
                    ))}
                </span>
              )}
            </button>
          );
        })}
        {pub.publish_info?.instagram?.pending && (
          <span
            title="Instagram traite encore la vidéo — mise en ligne automatique dès qu'elle est prête."
            className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${CHIP_STYLES.instagram}`}
          >
            <NetworkIcon networkKey="instagram" size={11} /> Instagram
            <span className="ml-0.5 flex items-center gap-0.5 font-semibold opacity-80">
              · <RefreshCw size={10} className="animate-spin" /> en cours
            </span>
          </span>
        )}
      </div>
      <CaptionEditor pub={pub} onChanged={onChanged} />
      <div className="mt-1.5 flex flex-wrap items-start gap-x-4 gap-y-1">
        <ReplaceMedia pub={pub} onChanged={onChanged} />
        <PublishElsewhere pub={pub} onChanged={onChanged} />
      </div>
      {pub.publish_info?.lastError && (
        <p className="mt-1.5 flex items-start gap-1 text-[11px] text-bad">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" />
          <span className="whitespace-pre-line">{pub.publish_info.lastError.message}</span>
        </p>
      )}
      {open && <SocialDetail pub={pub} networkKey={open.key} info={open.info} onChanged={onChanged} />}
    </div>
  );
}

/** Vues / j'aime / commentaires / partages cumulés de tous les réseaux où ces publications sont en ligne. */
function sumStats(items: MediaPublication[]) {
  const t = { views: 0, likes: 0, comments: 0, shares: 0, posts: 0, lastFetch: null as string | null };
  for (const pub of items) {
    for (const e of publishedEntries(pub)) {
      t.posts += 1;
      const s = e.info.stats;
      if (!s) continue;
      t.views += s.views ?? 0;
      t.likes += s.likes;
      t.comments += s.comments;
      t.shares += s.shares ?? 0;
      if (!t.lastFetch || s.fetchedAt > t.lastFetch) t.lastFetch = s.fetchedAt;
    }
  }
  return t;
}

/** Totaux d'une publication, tous réseaux confondus — en haut à droite de sa ligne (onglet « Publiés »). */
function PublicationTotals({ pub }: { pub: MediaPublication }) {
  const t = sumStats([pub]);
  if (t.posts === 0 || !t.lastFetch) return null;
  const items: [typeof Eye, number, string][] = [
    [Eye, t.views, "Vues"],
    [Heart, t.likes, "J'aime"],
    [MessageCircle, t.comments, "Commentaires"],
    [Repeat2, t.shares, "Partages"],
  ];
  return (
    <span
      title={`Total sur ${t.posts} réseau${t.posts > 1 ? "x" : ""}`}
      className="ml-auto flex shrink-0 items-center gap-2 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-bold text-ink-2"
    >
      {items.map(([Icon, n, label]) => (
        <span key={label} className="flex items-center gap-0.5" aria-label={label}>
          <Icon size={11} className="text-ink-4" /> {n.toLocaleString("fr-FR")}
        </span>
      ))}
    </span>
  );
}

/** Totaux de l'onglet « Publiés » (sur la sélection filtrée) + rafraîchissement manuel des stats. */
function StatsToolbar({ items, refreshing, onRefresh }: { items: MediaPublication[]; refreshing: boolean; onRefresh: () => void }) {
  const totals = useMemo(() => sumStats(items), [items]);

  if (totals.posts === 0) return null;

  return (
    <div className="mb-3 grid grid-cols-4 gap-1.5 rounded-panel border border-line bg-card p-3 md:flex md:flex-wrap md:items-center md:gap-2">
      <StatTile icon={Eye} label="Vues" value={totals.views} />
      <StatTile icon={Heart} label="J'aime" value={totals.likes} />
      <StatTile icon={MessageCircle} label="Comm." value={totals.comments} />
      <StatTile icon={Repeat2} label="Partages" value={totals.shares} />
      <div className="col-span-4 flex items-center justify-between gap-1 md:ml-auto md:flex-col md:items-end">
        <button
          onClick={onRefresh}
          disabled={refreshing}
          className="flex items-center gap-1.5 rounded-btn border border-line px-3 py-1.5 text-xs font-semibold text-ink-2 hover:bg-hover disabled:opacity-50"
        >
          <RefreshCw size={12} className={refreshing ? "animate-spin" : ""} />
          {refreshing ? "Actualisation…" : "Rafraîchir les stats"}
        </button>
        <span className="text-[10px] text-ink-4">
          {totals.posts} publication{totals.posts > 1 ? "s" : ""} en ligne
          {totals.lastFetch ? ` · maj ${timeAgo(totals.lastFetch)}` : ""}
        </span>
      </div>
    </div>
  );
}

/* ---------- Filtres ---------- */

type Filters = { category: DbEventType | "all"; competition: CompetitionTag | "all"; kind: PublicationKind | "all" };

function FilterChip({
  active,
  onClick,
  children,
  color,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  color?: { base: string; bg: string; ink: string };
}) {
  return (
    <button
      onClick={onClick}
      style={active && color ? { background: color.base, color: "#fff" } : !active && color ? { background: color.bg, color: color.ink } : undefined}
      className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
        color ? "" : active ? "bg-navy text-white" : "bg-subtle text-ink-3 hover:bg-hover"
      }`}
    >
      {children}
    </button>
  );
}

/** Les matchs du week-end sont filtrés avec les compétitions : mêmes championnats (R1, R2…) tirés du titre. */
const filterCategory = (p: MediaPublication): DbEventType | null => {
  const cat = publicationCategory(p);
  return cat === "match_du_week_end" ? "competitions" : cat;
};

function FiltersBar({ items, filters, onChange }: { items: MediaPublication[]; filters: Filters; onChange: (f: Filters) => void }) {
  const counts = useMemo(() => {
    const byCategory = new Map<DbEventType | null, number>();
    const byTag = new Map<CompetitionTag, number>();
    const byKind = new Map<PublicationKind, number>();
    for (const p of items) {
      const cat = filterCategory(p);
      byCategory.set(cat, (byCategory.get(cat) ?? 0) + 1);
      byKind.set(publicationKind(p), (byKind.get(publicationKind(p)) ?? 0) + 1);
      if (cat === "competitions") {
        const tag = competitionTag(publicationTitle(p));
        byTag.set(tag, (byTag.get(tag) ?? 0) + 1);
      }
    }
    return { byCategory, byTag, byKind };
  }, [items]);

  const categories = CALENDAR_ORG_KEYS.map((org) => ORG_TO_EVENT_TYPE[org]).filter((t) => counts.byCategory.has(t));

  return (
    <div className="mb-3 space-y-2 rounded-panel border border-line bg-card p-3">
      {/* Téléphone : chaque rangée défile à l'horizontale au lieu de s'empiler. */}
      <div className="-mx-3 flex items-center gap-1.5 overflow-x-auto px-3 md:mx-0 md:flex-wrap md:px-0">
        <FilterChip active={filters.category === "all"} onClick={() => onChange({ ...filters, category: "all", competition: "all" })}>
          Tous ({items.length})
        </FilterChip>
        {categories.map((cat) => (
          <FilterChip
            key={cat}
            active={filters.category === cat}
            color={ORG_COLORS[EVENT_TYPE_TO_ORG[cat]]}
            onClick={() => onChange({ ...filters, category: cat, competition: "all" })}
          >
            {categoryLabel(cat)} ({counts.byCategory.get(cat)})
          </FilterChip>
        ))}
      </div>

      {filters.category === "competitions" && (
        <div className="-mx-3 flex items-center gap-1.5 overflow-x-auto border-t border-dashed border-line px-3 pt-2 md:mx-0 md:flex-wrap md:px-0">
          <FilterChip active={filters.competition === "all"} onClick={() => onChange({ ...filters, competition: "all" })}>
            Tous
          </FilterChip>
          {COMPETITION_TAGS.filter((t) => counts.byTag.has(t.key)).map((t) => (
            <FilterChip key={t.key} active={filters.competition === t.key} onClick={() => onChange({ ...filters, competition: t.key })}>
              {t.label} ({counts.byTag.get(t.key)})
            </FilterChip>
          ))}
        </div>
      )}

      <div className="-mx-3 flex items-center gap-1.5 overflow-x-auto border-t border-dashed border-line px-3 pt-2 md:mx-0 md:flex-wrap md:px-0">
        <FilterChip active={filters.kind === "all"} onClick={() => onChange({ ...filters, kind: "all" })}>
          Tous les types
        </FilterChip>
        {(Object.keys(PUBLICATION_KIND_LABELS) as PublicationKind[])
          .filter((k) => counts.byKind.has(k))
          .map((k) => {
            const Icon = KIND_ICONS[k];
            return (
              <FilterChip key={k} active={filters.kind === k} onClick={() => onChange({ ...filters, kind: k })}>
                <span className="flex items-center gap-1">
                  <Icon size={11} /> {PUBLICATION_KIND_LABELS[k]} ({counts.byKind.get(k)})
                </span>
              </FilterChip>
            );
          })}
      </div>
    </div>
  );
}

function applyFilters(items: MediaPublication[], f: Filters) {
  return items.filter((p) => {
    const cat = filterCategory(p);
    if (f.category !== "all" && cat !== f.category) return false;
    if (f.category === "competitions" && f.competition !== "all" && competitionTag(publicationTitle(p)) !== f.competition) return false;
    if (f.kind !== "all" && publicationKind(p) !== f.kind) return false;
    return true;
  });
}

/* ---------- Compositeur ---------- */

function useMe() {
  const { user } = useAuth();
  const [me, setMe] = useState<By>(null);
  useEffect(() => {
    if (!user?.id) return;
    const supabase = createClient();
    supabase.from("profiles").select("first_name, last_name").eq("id", user.id).single().then(({ data }) => setMe(data ?? null));
  }, [user?.id]);
  return { me, userId: user?.id ?? null };
}

export function Composer({ pub, onClose, onDone }: { pub: MediaPublication; onClose: () => void; onDone: () => void }) {
  const { me } = useMe();
  const { runTask } = useBackgroundTasks();
  // Brouillon du texte gardé sur l'appareil : rien n'est perdu si la fenêtre se ferme ou se recharge.
  const draftKey = `lgef-board:pub-draft:${pub.id}`;
  const [caption, setCaptionState] = useState(() => {
    try {
      return localStorage.getItem(draftKey) ?? pub.caption ?? "";
    } catch {
      return pub.caption ?? "";
    }
  });
  const setCaption = (v: string) => {
    setCaptionState(v);
    try {
      if (v === (pub.caption ?? "")) localStorage.removeItem(draftKey);
      else localStorage.setItem(draftKey, v);
    } catch {
      // stockage indisponible : le texte reste dans la fenêtre
    }
  };
  const clearDraft = () => {
    try {
      localStorage.removeItem(draftKey);
    } catch {
      // rien à effacer
    }
  };
  const [files, setFiles] = useState<EventFile[]>(pub.files);
  const [albumChanged, setAlbumChanged] = useState(false);
  // Fermer après avoir modifié l'album recharge la liste (vignette, nombre de médias). Texte modifié :
  // confirmation, puis le brouillon est abandonné.
  const close = () => {
    if (caption !== (pub.caption ?? "") && !confirm("Fermer sans publier ? Le texte saisi sera perdu.")) return;
    clearDraft();
    (albumChanged ? onDone : onClose)();
  };
  // Fond cliqué : seulement si le clic y a aussi commencé (une sélection de texte qui se termine
  // hors de la fenêtre ne la ferme pas).
  const backdropDown = useRef(false);

  /** Chaque modification de l'album est enregistrée tout de suite (pas seulement à la publication). */
  // Les enregistrements passent l'un après l'autre : deux déplacements rapides ne s'écrasent pas dans le désordre.
  const albumSaves = useRef<Promise<void>>(Promise.resolve());
  const changeAlbum = (next: EventFile[], added: EventFile[]) => {
    setFiles(next);
    setAlbumChanged(true);
    albumSaves.current = albumSaves.current.then(async () => {
      try {
        await setPublicationFiles(pub.id, next);
        await claimFilesForPublication(pub.id, added.map((f) => f.id));
      } catch (e) {
        alert(e instanceof Error ? e.message : "Impossible d'enregistrer l'album.");
      }
    });
  };
  const [youtube, setYoutube] = useState(!!pub.targets.youtube);
  const [fb, setFb] = useState({
    lorraine: !!pub.targets.facebook?.lorraine,
    champagne_ardenne: !!pub.targets.facebook?.champagne_ardenne,
    alsace: !!pub.targets.facebook?.alsace,
  });
  const [instagram, setInstagram] = useState(!!pub.targets.instagram);
  const [igTagsInput, setIgTagsInput] = useState((pub.targets.igTags ?? []).map((u) => `@${u}`).join(" "));
  const igTags = normalizeInstagramUsernames(igTagsInput);
  const [fbMentions, setFbMentions] = useState<FacebookMention[]>(pub.targets.fbMentions ?? []);
  const [mentionRef, setMentionRef] = useState("");
  const [mentionState, setMentionState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });

  // Suggestions de l'annuaire des Pages (« fc metz » → Pages trouvées) pendant la saisie d'un nom.
  const [pageSuggestions, setPageSuggestions] = useState<FacebookMention[]>([]);
  const [pageHighlight, setPageHighlight] = useState(0);
  useEffect(() => {
    const q = mentionRef.trim().replace(/^@/, "");
    if (q.length < 2 || /facebook\.com|fb\.com|^\d+$/i.test(q)) {
      const t = window.setTimeout(() => setPageSuggestions([]), 0);
      return () => window.clearTimeout(t);
    }
    let cancelled = false;
    const t = window.setTimeout(() => {
      void searchFacebookPages(q).then((pages) => !cancelled && setPageSuggestions(pages.filter((p) => !fbMentions.some((m) => m.id === p.id))));
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [mentionRef, fbMentions]);
  const pickPage = (page: FacebookMention) => {
    setFbMentions((prev) => (prev.some((m) => m.id === page.id) ? prev : [...prev, page]));
    setMentionRef("");
    setPageSuggestions([]);
    setMentionState({ loading: false, error: null });
  };

  const addMention = async () => {
    if (!mentionRef.trim()) return;
    setMentionState({ loading: true, error: null });
    const ref = mentionRef.trim();
    const res = await resolveFacebookMention(ref);
    if (res.page) {
      const page = res.page;
      setFbMentions((prev) => (prev.some((m) => m.id === page.id) ? prev : [...prev, page]));
      setMentionRef("");
      setMentionState({ loading: false, error: null });
      return;
    }
    // Simple nom (pas un lien ni un identifiant) : mention à ajouter à la main sur Facebook après publication.
    if (!/facebook\.com|fb\.com|^\d+$/i.test(ref)) {
      const name = ref.replace(/^@/, "");
      setFbMentions((prev) => (prev.some((m) => m.name === name) ? prev : [...prev, { id: "", name }]));
      setMentionRef("");
      setMentionState({ loading: false, error: null });
      return;
    }
    setMentionState({ loading: false, error: res.error });
  };
  // Publication déjà programmée : on reprend sa date (champ datetime-local, heure locale).
  const [scheduledAt, setScheduledAt] = useState(() => {
    if (!pub.scheduled_at) return "";
    const d = new Date(pub.scheduled_at);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });
  const [busy, setBusy] = useState(false);

  // Types des médias réellement publiés (galerie composée ici pour une publication d'événement).
  const contentTypes = pub.media.length > 0 ? pub.media.map((m) => m.content_type ?? "") : files.map((f) => f.content_type ?? "");
  const { count, videos, canYoutube, canFacebook, canInstagram: igFormatOk, plan } = networkRules(contentTypes);
  // Vidéo filmée en 4K (ou plus) : refusée par l'API Instagram, inutile d'attendre l'échec.
  const oversized = useOversizedVideo(files, pub.media);
  const canInstagram = igFormatOk && !oversized;
  const kindLabel = count === 0 ? "Texte" : count > 1 ? `Galerie (${count})` : videos ? "Vidéo" : "Photo";

  const fbReason = plan.facebook;
  const igReason = oversized
    ? `Vidéo ${oversized.width}×${oversized.height} : 1920 px max — exportez en 1080p`
    : !canInstagram ? "Format non pris en charge (HEIC)" : count > 10 ? "Les 10 premiers seulement" : count === 0 ? "Visuel généré depuis le texte" : plan.instagram;
  const ytReason = !canYoutube ? "Vidéo uniquement" : plan.youtube;

  const anyTarget = (canYoutube && youtube) || (canFacebook && (fb.lorraine || fb.champagne_ardenne || fb.alsace)) || (canInstagram && instagram);
  const targets: PublicationTargets = {
    youtube: canYoutube && youtube,
    facebook: canFacebook ? fb : {},
    instagram: canInstagram && instagram,
    igTags: canInstagram && instagram ? igTags : [],
    fbMentions: canFacebook ? fbMentions : [],
  };

  const persistFiles = async (selected: EventFile[] = files) => {
    const changed = selected.map((f) => f.id).join() !== pub.files.map((f) => f.id).join();
    if (changed) await setPublicationFiles(pub.id, selected);
  };

  /**
   * Publication en tâche de fond (BackgroundTasksContext) : le compositeur se ferme tout de suite,
   * la progression s'affiche en bas à droite et on peut continuer à travailler ailleurs dans le board.
   */
  const publishNow = async () => {
    if (count === 0 && !caption.trim()) return alert("Écrivez le texte de la publication.");
    if (!confirm("Publier maintenant sur les réseaux sélectionnés ? Action publique et non réversible.")) return;
    const snapshot = { targets, caption, files };
    clearDraft();
    onClose();

    void runTask(
      `Publication — ${publicationTitle(pub)}`,
      async ({ setProgress }) => {
        const failures: string[] = [];
        let anyOk = false;
        let igPending = false;
        await persistFiles(snapshot.files);
        if (snapshot.targets.youtube) {
          setProgress(undefined, "Envoi de la vidéo à YouTube…");
          try {
            await publishPublicationToYoutube(
              { id: pub.id, files: snapshot.files, media: pub.media },
              { title: publicationTitle(pub), description: snapshot.caption },
              me
            );
            anyOk = true;
          } catch (e) {
            failures.push(`YouTube : ${e instanceof Error ? e.message : "échec"}`);
          }
        }

        const socialTargets: { key: SocialTargetKey; caption: string }[] = [
          ...FACEBOOK_REGIONS.filter((r) => snapshot.targets.facebook?.[r.key]).map((r) => ({ key: r.key as SocialTargetKey, caption: snapshot.caption })),
          ...(snapshot.targets.instagram ? [{ key: "instagram" as SocialTargetKey, caption: snapshot.caption }] : []),
        ];
        if (socialTargets.length > 0) {
          setProgress(undefined, "Publication sur Facebook / Instagram…");
          try {
            const results = await publishSocial(pub.id, socialTargets, me, {
              igUserTags: snapshot.targets.igTags,
              fbMentions: snapshot.targets.fbMentions,
            });
            anyOk ||= results.some((r) => r.ok);
            igPending = results.some((r) => r.key === "instagram" && r.pending);
            const socialFailures = describeFailures(results);
            if (socialFailures) failures.push(socialFailures);
            const warnings = describeWarnings(results);
            if (warnings) failures.push(`Attention — ${warnings}`);
          } catch (e) {
            failures.push(e instanceof Error ? e.message : "Échec de la publication Facebook/Instagram.");
          }
        }

        if (!anyOk) throw new Error(failures.join("\n") || "Échec de la publication.");
        await markMediaPublished(pub.id, snapshot.caption, snapshot.targets);

        // Reel encore en traitement chez Instagram : on attend ici (5 min max, la tâche reste en bas à
        // droite) ; au-delà, le cron le met en ligne dès qu'il est prêt.
        const igDeadline = Date.now() + 5 * 60_000;
        while (igPending && Date.now() < igDeadline) {
          setProgress(undefined, "Instagram traite la vidéo…");
          const [res] = await finishInstagram([pub.id]).catch(() => []);
          if (!res || res.state === "published") igPending = false;
          else if (res.state === "failed") {
            igPending = false;
            failures.push(`Instagram : ${res.error ?? "échec"}`);
          } else await new Promise((r) => setTimeout(r, 5000));
        }
        if (igPending) failures.push("Instagram : la vidéo est encore en traitement — elle sera mise en ligne automatiquement (quelques minutes).");
        return failures;
      },
      {
        success: (failures) => {
          const manual = (snapshot.targets.fbMentions ?? []).length > 0 ? "\nPensez à ajouter les mentions Facebook (onglet Publiés)." : "";
          return (failures.length ? `Publié partiellement.\n${failures.join("\n")}` : "Publié.") + manual;
        },
      }
    );
  };

  const schedule = async () => {
    if (!scheduledAt) return;
    setBusy(true);
    try {
      await persistFiles();
      await scheduleMediaPublication(pub.id, { caption, targets, scheduledAt: new Date(scheduledAt).toISOString() });
      clearDraft();
      onDone();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Échec de la programmation.");
    } finally {
      setBusy(false);
    }
  };

  const networkRow = (
    key: "youtube" | "instagram",
    enabled: boolean,
    checked: boolean,
    onToggle: (v: boolean) => void,
    reason: string | null,
    extra?: React.ReactNode
  ) => (
    <label
      className={`flex items-center gap-2 rounded-btn border border-line px-3 py-2 text-sm font-semibold ${
        enabled ? "cursor-pointer text-ink" : "cursor-not-allowed text-ink-4 opacity-50"
      }`}
    >
      <input type="checkbox" disabled={!enabled} checked={enabled && checked} onChange={(e) => onToggle(e.target.checked)} />
      <NetworkIcon networkKey={key} size={16} /> {key === "youtube" ? "YouTube" : "Instagram"} {extra}
      {reason && <span className="ml-auto text-[10px] font-normal">{reason}</span>}
    </label>
  );

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => (backdropDown.current = e.target === e.currentTarget)}
      onClick={(e) => {
        if (e.target === e.currentTarget && backdropDown.current) close();
        backdropDown.current = false;
      }}
    >
      <div
        className="max-h-[85vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-modal border border-line bg-card p-5 shadow-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-ink">{publicationTitle(pub)}</h3>
          <button onClick={close} className="text-ink-4 hover:text-ink">
            <X size={16} />
          </button>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-ink-4">
          {pub.events ? `Événement · ${pub.events.title}` : "Publication directe"} · {categoryLabel(publicationCategory(pub))} · {kindLabel}
          {pub.event_id && <EventArrow eventId={pub.event_id} className="h-6 w-6" />}
        </p>

        {pub.event_id && files.length > 0 && <AlbumEditor eventId={pub.event_id} files={files} onChange={changeAlbum} />}
        {pub.media.length > 0 && (
          <ul className="space-y-0.5 text-xs text-ink-3">
            {pub.media.map((m) => (
              <li key={m.drive_file_id} className="flex items-center gap-1.5 truncate">
                {(m.content_type ?? "").startsWith("video") ? <Video size={12} /> : <ImageIcon size={12} />} {m.filename}
              </li>
            ))}
          </ul>
        )}

        <InstagramMentionField
          multiline
          toolbar
          value={caption}
          onChange={setCaption}
          rows={4}
          placeholder="Texte de la publication…"
          className="w-full rounded-btn border border-line px-3 py-2 text-sm outline-none"
        />
        <CaptionAssistant
          source={{ publicationId: pub.id }}
          value={caption}
          onChange={setCaption}
          autoStart={pub.status === "to_publish"}
          networks={[
            ...(youtube ? ["youtube"] : []),
            ...FACEBOOK_REGIONS.filter((r) => fb[r.key]).map((r) => r.key),
            ...(instagram ? ["instagram"] : []),
          ]}
        />

        <div className="space-y-2">
          <div className="text-[10px] font-mono uppercase tracking-[0.1em] text-ink-4">Réseaux</div>

          {networkRow("youtube", canYoutube, youtube, setYoutube, ytReason)}

          <div className={`space-y-1.5 rounded-btn border border-line px-3 py-2 ${canFacebook ? "" : "opacity-50"}`}>
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <FacebookIcon size={16} /> Facebook
              {fbReason && <span className="ml-auto text-[10px] font-normal text-ink-4">{fbReason}</span>}
            </div>
            {FACEBOOK_REGIONS.map((r) => (
              <label key={r.key} className={`flex items-center gap-2 pl-1 text-xs ${canFacebook ? "cursor-pointer text-ink-2" : "cursor-not-allowed text-ink-4"}`}>
                <input
                  type="checkbox"
                  disabled={!canFacebook}
                  checked={canFacebook && fb[r.key]}
                  onChange={(e) => setFb((prev) => ({ ...prev, [r.key]: e.target.checked }))}
                />
                {r.label}
              </label>
            ))}
            {canFacebook && (fb.lorraine || fb.champagne_ardenne || fb.alsace) && (
              <div className="space-y-1.5 border-t border-dashed border-line pt-2">
                <div className="text-[10px] font-mono uppercase tracking-[0.1em] text-ink-4">Mentionner des Pages Facebook</div>
                <div className="relative flex gap-1.5">
                  <input
                    value={mentionRef}
                    onChange={(e) => {
                      setMentionRef(e.target.value);
                      setPageHighlight(0);
                    }}
                    onKeyDown={(e) => {
                      if (pageSuggestions.length > 0 && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
                        e.preventDefault();
                        setPageHighlight((h) => (h + (e.key === "ArrowDown" ? 1 : pageSuggestions.length - 1)) % pageSuggestions.length);
                        return;
                      }
                      if (e.key === "Escape") setPageSuggestions([]);
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (pageSuggestions.length > 0) pickPage(pageSuggestions[Math.min(pageHighlight, pageSuggestions.length - 1)]);
                        else addMention();
                      }
                    }}
                    placeholder="Tapez un nom (fc metz…), un lien facebook.com/… ou un identifiant"
                    className="min-w-0 flex-1 rounded-btn border border-line px-2.5 py-1.5 text-xs outline-none"
                  />
                  {pageSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-btn border border-line bg-card shadow-modal">
                      <div className="border-b border-line px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-ink-4">Pages Facebook trouvées</div>
                      {pageSuggestions.map((p, i) => (
                        <button
                          key={p.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            pickPage(p);
                          }}
                          className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs ${i === pageHighlight ? "bg-sel-bg text-navy" : "text-ink-2 hover:bg-subtle"}`}
                        >
                          <FacebookIcon size={13} />
                          <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                          {p.detail && <span className="shrink-0 text-[10px] text-ink-4">{p.detail}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    onClick={addMention}
                    disabled={mentionState.loading || !mentionRef.trim()}
                    className="rounded-btn border border-line px-2.5 py-1.5 text-xs font-semibold text-ink-2 disabled:opacity-50"
                  >
                    {mentionState.loading ? "…" : "Ajouter"}
                  </button>
                </div>
                {mentionState.error && <p className="text-[11px] text-bad">{mentionState.error}</p>}
                {fbMentions.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {fbMentions.map((m) => (
                      <span
                        key={m.id || m.name}
                        title={m.id ? "Mention automatique" : "À ajouter à la main sur Facebook après publication"}
                        className="flex items-center gap-1 rounded-full bg-sel-bg px-2 py-0.5 text-[11px] font-semibold text-link"
                      >
                        @{m.name}
                        {!m.id && <span className="font-normal opacity-70">(manuelle)</span>}
                        <button onClick={() => setFbMentions((prev) => prev.filter((x) => x !== m))} className="hover:text-bad">
                          <X size={10} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <p className="text-[10px] text-ink-4">
                  Les Pages choisies sont mentionnées à la fin du texte et prévenues par Facebook. Une Page absente des
                  suggestions : collez son lien ou son identifiant (sur la Page : À propos → Transparence) — elle sera proposée
                  ensuite. Un simple nom non trouvé reste à ajouter à la main sur Facebook.
                </p>
              </div>
            )}
          </div>

          {networkRow(
            "instagram",
            canInstagram,
            instagram,
            setInstagram,
            igReason,
            <span className="text-xs font-normal text-ink-3">@lgefofficiel</span>
          )}

          {canInstagram && instagram && (videos < count || count === 0) && (
            <div className="space-y-1 rounded-btn border border-line px-3 py-2">
              <label className="text-[10px] font-mono uppercase tracking-[0.1em] text-ink-4">
                Identifier des comptes Instagram sur la photo
              </label>
              <InstagramMentionField
                value={igTagsInput}
                onChange={setIgTagsInput}
                placeholder="@club_exemple @autre_compte"
                className="w-full rounded-btn border border-line px-2.5 py-1.5 text-sm outline-none"
              />
              <p className="text-[10px] text-ink-4">
                {igTags.length > 0 ? `${igTags.length} compte${igTags.length > 1 ? "s" : ""} identifié${igTags.length > 1 ? "s" : ""} — ` : ""}
                notifiés sur Instagram (comptes publics). Pour une simple mention, écrivez aussi @compte dans le texte.
              </p>
            </div>
          )}

          <div className="flex items-center gap-2 rounded-btn border border-dashed border-line px-3 py-2 text-sm font-semibold text-ink-4 opacity-60">
            <TiktokIcon size={16} /> TikTok <span className="ml-auto text-[10px] font-normal">Bientôt disponible</span>
          </div>

          {canInstagram && instagram && videos > 0 && (
            <p className="text-[11px] italic text-ink-4">
              Instagram traite les vidéos côté Meta : la publication peut prendre jusqu&rsquo;à une minute.
            </p>
          )}
        </div>

        <div className="space-y-2 rounded-btn border border-line p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.1em] text-ink-4">
            <Calendar size={12} /> Programmer (optionnel)
          </div>
          <input
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            className="w-full rounded-btn border border-line px-2.5 py-1.5 text-sm outline-none"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button onClick={close} className="rounded-btn border border-line px-4 py-2 text-sm text-ink-2">
            Annuler
          </button>
          <button
            onClick={schedule}
            disabled={busy || !scheduledAt || !anyTarget}
            className="rounded-btn border border-line px-4 py-2 text-sm font-bold text-ink-2 disabled:opacity-50"
          >
            {pub.status === "scheduled" ? "Enregistrer la programmation" : "Programmer"}
          </button>
          <button
            onClick={publishNow}
            disabled={busy || !anyTarget}
            className="rounded-btn bg-red px-4 py-2 text-sm font-bold text-white shadow-btn-red disabled:opacity-50"
          >
            {busy ? "…" : "Publier maintenant"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Notifier ---------- */

/** Prévenir une ou plusieurs personnes que des médias attendent dans le centre (cloche + e-mail). */
function NotifyDialog({ onClose }: { onClose: () => void }) {
  const [people, setPeople] = useState<{ id: string; name: string; role: "membre" }[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const send = async () => {
    setBusy(true);
    const res = await notifyToPublish(
      people.map((p) => p.id),
      message
    );
    setBusy(false);
    if (res.error) return alert(res.error);
    setDone(`${res.sent} personne${res.sent > 1 ? "s" : ""} prévenue${res.sent > 1 ? "s" : ""}.`);
    window.setTimeout(onClose, 1200);
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md space-y-3 rounded-modal bg-card p-5 shadow-modal" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-ink">Notifier quelqu&rsquo;un</h3>
            <p className="mt-0.5 text-xs text-ink-3">Il reçoit une notification (et un e-mail selon ses réglages) qui ouvre le centre de publication.</p>
          </div>
          <button onClick={onClose} className="text-ink-4 hover:text-ink" aria-label="Fermer">
            <X size={16} />
          </button>
        </div>
        <ParticipantsField
          members={people}
          canManage
          onAdd={(p) => setPeople((list) => (list.some((x) => x.id === p.id) ? list : [...list, { id: p.id, name: personName(p), role: "membre" }]))}
          onRemove={(m) => setPeople((list) => list.filter((x) => x.id !== m.id))}
          onSetResponsable={() => undefined}
        />
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={3}
          placeholder="Message (optionnel) — ex. Les photos du match R1 sont prêtes, tu peux les publier ?"
          className="w-full rounded-btn border border-line px-3 py-2 text-sm outline-none"
        />
        {done ? (
          <p className="text-right text-sm font-semibold text-good">{done}</p>
        ) : (
          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="rounded-btn border border-line px-4 py-2 text-sm text-ink-2">
              Annuler
            </button>
            <button
              onClick={send}
              disabled={busy || people.length === 0}
              className="flex items-center gap-1.5 rounded-btn bg-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
            >
              <BellRing size={14} /> {busy ? "Envoi…" : "Notifier"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Nouvelle publication ---------- */

type EventOption = { id: string; title: string; start_date: string; event_type: DbEventType | null };

function EventSearch({ onPick }: { onPick: (e: EventOption) => void }) {
  const [query, setQuery] = useState("");
  const [events, setEvents] = useState<EventOption[]>([]);

  useEffect(() => {
    const handle = setTimeout(async () => {
      const supabase = createClient();
      let req = supabase
        .from("events")
        .select("id, title, start_date, event_type")
        .not("event_type", "is", null)
        .order("start_date", { ascending: false })
        .limit(15);
      req = query.trim()
        ? req.ilike("title", `%${query.trim()}%`)
        : req.lte("start_date", new Date(Date.now() + 14 * 86_400_000).toISOString());
      const { data } = await req;
      setEvents((data as EventOption[] | null) ?? []);
    }, 250);
    return () => clearTimeout(handle);
  }, [query]);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 rounded-btn border border-line px-2.5 py-1.5">
        <Search size={13} className="text-ink-4" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un événement du planning…"
          className="w-full bg-transparent text-sm outline-none"
        />
      </div>
      <div className="max-h-56 overflow-y-auto rounded-btn border border-line">
        {events.length === 0 && <p className="p-3 text-xs text-ink-4">Aucun événement trouvé.</p>}
        {events.map((e) => (
          <button key={e.id} onClick={() => onPick(e)} className="flex w-full items-center gap-2 border-b border-line px-3 py-2 text-left last:border-b-0 hover:bg-hover">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: e.event_type ? ORG_COLORS[EVENT_TYPE_TO_ORG[e.event_type]].base : undefined }}
            />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{e.title}</span>
            <span className="shrink-0 text-[11px] text-ink-4">{new Date(e.start_date).toLocaleDateString("fr-FR")}</span>
            <EventArrow eventId={e.id} className="h-6 w-6" />
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * « Nouvelle publication » : on demande d'abord si elle appartient à un événement du planning —
 * oui : les fichiers deviennent des pièces jointes de l'événement ; non : publication autonome
 * (titre + catégorie, médias sur le Drive du board). Sans fichier, c'est un post texte. Crée la
 * publication dans « À publier » puis ouvre le compositeur (réseaux, publier/programmer).
 */
export function NewPublicationDialog({
  onClose,
  onCreated,
  initialFiles = [],
  proposal = false,
}: {
  onClose: () => void;
  onCreated?: (pubId: string) => void;
  /** Médias déjà choisis (dépôt depuis le tableau de bord). */
  initialFiles?: File[];
  /** Déposé par quelqu'un qui ne publie pas : la publication attend l'équipe de publication. */
  proposal?: boolean;
}) {
  const { userId } = useMe();
  const { runTask } = useBackgroundTasks();
  const [step, setStep] = useState<"ask" | "event" | "content">("ask");
  const [event, setEvent] = useState<EventOption | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<DbEventType>("communication");
  const [caption, setCaption] = useState("");
  const [files, setFiles] = useState<File[]>(initialFiles);
  const [converting, setConverting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  /** Envoi des médias en tâche de fond : la fenêtre se ferme tout de suite, le compositeur s'ouvre quand tout est prêt. */
  const create = () => {
    if (!event && !title.trim()) return alert("Donnez un titre à la publication.");
    if (files.length === 0 && !caption.trim()) return alert("Ajoutez un texte ou des médias.");
    const snapshot = { event, title: title.trim(), category, caption, files };
    onClose();

    void runTask(
      `Nouvelle publication — ${snapshot.event?.title ?? snapshot.title}`,
      async ({ setProgress }) => {
        const onProgress = (sent: number, total: number, current: string) =>
          setProgress(total ? sent / total : undefined, `${current} — ${Math.round((sent / Math.max(total, 1)) * 100)} %`);
        let fileIds: string[] = [];
        let media: Awaited<ReturnType<typeof uploadStandaloneMedia>> = [];
        if (snapshot.files.length > 0 && snapshot.event) {
          const results = await uploadEventFiles(snapshot.event.id, snapshot.files, onProgress);
          const failed = results.filter((r) => !r.ok);
          if (failed.length) throw new Error(`Échec de l'envoi : ${failed.map((f) => f.name).join(", ")}`);
          fileIds = results.map((r) => r.id).filter((id): id is string => !!id);
        } else if (snapshot.files.length > 0) {
          media = await uploadStandaloneMedia(snapshot.files, onProgress);
        }
        setProgress(undefined, "Création de la publication…");
        return createPublication(
          {
            eventId: snapshot.event?.id ?? null,
            fileIds,
            media,
            title: snapshot.event ? null : snapshot.title,
            category: snapshot.event ? null : snapshot.category,
            caption: snapshot.caption,
          },
          userId
        );
      },
      {
        success: () =>
          proposal ? "Envoyée à l'équipe de publication — merci !" : "Prête dans « À publier » — choisissez les réseaux pour la publier.",
      }
    ).then((id) => {
      if (id) onCreated?.(id);
    });
  };

  const kind = files.length === 0 ? "Texte" : files.length > 1 ? `Galerie (${files.length})` : files[0].type.startsWith("video") ? "Vidéo" : "Photo";

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="max-h-[85vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-modal border border-line bg-card p-5 shadow-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-ink">Nouvelle publication</h3>
          <button onClick={onClose} className="text-ink-4 hover:text-ink">
            <X size={16} />
          </button>
        </div>

        {step === "ask" && (
          <div className="space-y-3">
            <p className="text-sm text-ink-2">Cette publication appartient-elle à un événement du planning ?</p>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setStep("event")} className="rounded-btn border border-line p-3 text-left hover:bg-hover">
                <div className="flex items-center gap-1.5 text-sm font-bold text-ink">
                  <Calendar size={14} /> Oui
                </div>
                <div className="mt-1 text-[11px] text-ink-4">Les médias sont ajoutés aux pièces jointes de l&rsquo;événement.</div>
              </button>
              <button onClick={() => setStep("content")} className="rounded-btn border border-line p-3 text-left hover:bg-hover">
                <div className="flex items-center gap-1.5 text-sm font-bold text-ink">
                  <Send size={14} /> Non
                </div>
                <div className="mt-1 text-[11px] text-ink-4">
                  {proposal ? "Les médias sont envoyés à l'équipe de publication." : "Publication directe depuis le centre de publication."}
                </div>
              </button>
            </div>
          </div>
        )}

        {step === "event" && (
          <EventSearch
            onPick={(e) => {
              setEvent(e);
              setStep("content");
            }}
          />
        )}

        {step === "content" && (
          <div className="space-y-3">
            {event ? (
              <div className="flex items-center justify-between rounded-btn bg-subtle px-3 py-2 text-xs">
                <span className="min-w-0 truncate">
                  <strong className="text-ink">{event.title}</strong>{" "}
                  <span className="text-ink-4">· {new Date(event.start_date).toLocaleDateString("fr-FR")} · {categoryLabel(event.event_type)}</span>
                </span>
                <button onClick={() => setStep("event")} className="shrink-0 font-semibold text-link hover:underline">
                  Changer
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Titre (ex. R1 — J5 : résultats)"
                  className="rounded-btn border border-line px-3 py-2 text-sm outline-none"
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as DbEventType)}
                  className="rounded-btn border border-line px-2 py-2 text-sm outline-none"
                >
                  {CALENDAR_ORG_KEYS.filter((o) => o !== "perso").map((org) => (
                    <option key={org} value={ORG_TO_EVENT_TYPE[org]}>
                      {ORG_LABELS[org]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <InstagramMentionField
              multiline
              toolbar
              value={caption}
              onChange={setCaption}
              rows={4}
              placeholder="Texte de la publication…"
              className="w-full rounded-btn border border-line px-3 py-2 text-sm outline-none"
            />
            <CaptionAssistant
              source={{
                draft: {
                  eventId: event?.id ?? null,
                  title,
                  category: event ? null : category,
                  photos: files.filter((f) => !f.type.startsWith("video")).length,
                  videos: files.filter((f) => f.type.startsWith("video")).length,
                },
              }}
              value={caption}
              onChange={setCaption}
              networks={[]}
              getImages={() => localPreviewImages(files)}
            />

            <div className="space-y-1.5">
              <input
                ref={inputRef}
                type="file"
                multiple
                accept="image/*,video/*,application/pdf"
                className="hidden"
                onChange={async (e) => {
                  const picked = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  if (picked.length === 0) return;
                  setConverting(true);
                  try {
                    // Un PDF devient une galerie : une photo JPEG par page (10 max).
                    const expanded: File[] = [];
                    for (const f of picked) {
                      if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) expanded.push(...(await pdfToJpegFiles(f)));
                      else expanded.push(f);
                    }
                    setFiles((prev) => [...prev, ...expanded]);
                  } catch (err) {
                    alert(err instanceof Error ? `PDF illisible : ${err.message}` : "PDF illisible.");
                  } finally {
                    setConverting(false);
                  }
                }}
              />
              <button
                onClick={() => inputRef.current?.click()}
                disabled={converting}
                className="flex w-full items-center gap-1.5 rounded-btn border border-dashed border-line px-3 py-2 text-xs font-semibold text-ink-3 hover:bg-hover disabled:opacity-50"
              >
                <Plus size={13} />{" "}
                {converting ? "Conversion du PDF…" : "Ajouter photos (JPEG, PNG), vidéo ou PDF — facultatif, sans média : post texte"}
              </button>
              {files.map((f, i) => (
                <div key={`${f.name}-${i}`} className="flex items-center gap-2 text-xs text-ink-2">
                  {f.type.startsWith("video") ? <Video size={12} /> : <ImageIcon size={12} />}
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <button onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))} className="text-ink-4 hover:text-bad">
                    <X size={12} />
                  </button>
                </div>
              ))}
              <p className="text-[11px] text-ink-4">Type : {kind}</p>
            </div>

            <div className="flex justify-between gap-2">
              <button onClick={() => setStep("ask")} className="rounded-btn border border-line px-4 py-2 text-sm text-ink-2">
                Retour
              </button>
              <button onClick={create} disabled={converting} className="rounded-btn bg-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                {proposal ? "Envoyer" : "Continuer vers la publication"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Liste ---------- */

function PublicationCard({
  pub,
  tab,
  onOpenComposer,
  onCancelSchedule,
  onChanged,
  flagged,
}: {
  pub: MediaPublication;
  tab: PublicationStatus;
  onOpenComposer: () => void;
  onCancelSchedule: () => void;
  onChanged: () => void;
  flagged: ModerationRow[];
}) {
  const [sharing, setSharing] = useState(false);
  const first = pub.files[0] ?? null;
  const standalone = pub.media[0] ?? null;
  const isDrive = first ? first.storage_provider === "drive" : !!standalone;
  const kind = publicationKind(pub);
  const category = publicationCategory(pub);
  const orgColor = category ? ORG_COLORS[EVENT_TYPE_TO_ORG[category]] : null;
  // Ajouté par : l'uploadeur du média d'événement, sinon le créateur de la publication (centre).
  const addedBy = first?.uploaded_by_profile ? personName(first.uploaded_by_profile) : pub.creator ? personName(pub.creator) : null;
  const addedAt = first?.created_at ?? pub.created_at;
  // Publié par : qui a cliqué « Publier », sinon le premier réseau publié (publications antérieures).
  const firstEntry = publishedEntries(pub).sort((a, b) => (a.info.at ?? "").localeCompare(b.info.at ?? ""))[0];
  const publishedBy = pub.publisher
    ? personName(pub.publisher)
    : firstEntry?.info.by
      ? personName({ ...firstEntry.info.by, email: null })
      : null;
  const publishedAt = pub.published_at ?? firstEntry?.info.at ?? null;
  const hasMedia = !!first || !!standalone;

  const [viewing, setViewing] = useState(false);
  const openMedia = () => setViewing(true);

  const share = async () => {
    setSharing(true);
    try {
      let url: string | null = null;
      const driveId = first?.drive_file_id ?? standalone?.drive_file_id;
      if (isDrive && driveId) {
        await shareBoardDriveFile(driveId);
        url = first?.drive_web_view_link ?? standalone?.web_view_link ?? null;
      } else if (first?.path) {
        url = await createEventFileShareUrl(first.path);
      }
      if (!url) throw new Error("Lien indisponible.");
      await navigator.clipboard.writeText(url);
      alert("Lien de partage copié dans le presse-papiers.");
    } catch (e) {
      alert(e instanceof Error ? e.message : "Échec du partage.");
    } finally {
      setSharing(false);
    }
  };

  const remove = async () => {
    const msg = pub.event_id
      ? "Retirer cette publication du centre ? Les fichiers restent dans l'événement."
      : "Supprimer cette publication ? (Rien n'est retiré des réseaux.)";
    if (!confirm(msg)) return;
    await deletePublication(pub.id);
    onChanged();
  };

  const KindIcon = KIND_ICONS[kind];

  return (
    <div className="flex flex-wrap items-start gap-3 border-b border-line bg-card px-3 py-3 last:border-b-0 hover:bg-hover md:flex-nowrap md:px-4">
      <MediaThumb pub={pub} />

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-sm font-bold text-ink">{publicationTitle(pub)}</span>
          {isDrive && hasMedia && <span className="shrink-0 rounded-full bg-subtle px-1.5 py-0.5 text-[10px] font-semibold text-ink-3">Drive</span>}
          {tab === "published" && <PublicationTotals pub={pub} />}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-4">
          {orgColor && (
            <span className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold" style={{ background: orgColor.bg, color: orgColor.ink }}>
              {categoryLabel(category)}
            </span>
          )}
          <span className="flex items-center gap-1">
            <KindIcon size={11} /> {PUBLICATION_KIND_LABELS[kind]}
            {kind === "gallery" && ` (${pub.files.length || pub.media.length})`}
          </span>
          <span>·</span>
          <span className="flex items-center gap-1">
            {pub.events ? `Événement · ${pub.events.title}` : "Publication directe"}
            {pub.event_id && <EventArrow eventId={pub.event_id} className="h-5 w-5" />}
          </span>

          {tab === "scheduled" && pub.scheduled_at && (
            <span className="font-semibold text-link">
              {new Date(pub.scheduled_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
            </span>
          )}
        </div>
        <div className="mt-0.5 text-[11px] text-ink-4">
          Ajouté{addedBy && addedBy !== "—" ? ` par ${addedBy}` : ""} le {formatDateTime(addedAt)}
          {tab === "published" && publishedAt && (
            <>
              {" "}· <span className="text-ink-3">Publié{publishedBy && publishedBy !== "—" ? ` par ${publishedBy}` : ""} le {formatDateTime(publishedAt)}</span>
            </>
          )}
        </div>
        {tab !== "published" && <AssigneePicker pubId={pub.id} value={pub.assigned_to} className="mt-1" />}
        {kind === "text" && pub.caption && <p className="mt-1 line-clamp-2 text-xs text-ink-3">{pub.caption}</p>}
        {tab !== "published" && pub.publish_info?.lastError && (
          <p className="mt-1 flex items-start gap-1 text-[11px] text-bad">
            <AlertTriangle size={12} className="mt-0.5 shrink-0" />
            <span className="whitespace-pre-line">Échec de l&rsquo;envoi programmé : {pub.publish_info.lastError.message}</span>
          </p>
        )}
        {tab === "published" && <PublishedStatsRow pub={pub} onChanged={onChanged} />}
        {tab === "published" && <FlaggedComments rows={flagged} onChanged={onChanged} />}
      </div>

      {/* Téléphone : actions sous le contenu, bouton Publier à droite. */}
      <div className="flex w-full shrink-0 items-center gap-3 self-center empty:hidden md:w-auto">
        {hasMedia && (
          <button onClick={openMedia} className="flex items-center gap-1 text-[11px] font-semibold text-ink-3 hover:text-ink">
            {kind === "video" ? <Play size={12} /> : <Eye size={12} />}
            {kind === "video" ? "Lire" : "Voir"}
          </button>
        )}
        {viewing && (first || standalone) && (
          <FileViewer
            name={first?.filename ?? standalone!.filename}
            contentType={first?.content_type ?? standalone!.content_type}
            getUrl={(downloadAs) =>
              first ? getEventFileViewUrl(first, downloadAs) : getDriveStreamUrl("publication", standalone!.drive_file_id, downloadAs)
            }
            onClose={() => setViewing(false)}
          />
        )}
        {hasMedia && (
          <button
            onClick={share}
            disabled={sharing}
            className="flex items-center gap-1 text-[11px] font-semibold text-ink-3 hover:text-ink disabled:opacity-50"
          >
            <Share2 size={12} /> {sharing ? "…" : "Partager"}
          </button>
        )}
        {tab === "to_publish" && (
          <>
            <button onClick={remove} title="Retirer" aria-label="Retirer" className="p-1 text-ink-4 hover:text-bad md:p-0">
              <Trash2 size={13} />
            </button>
            <button onClick={onOpenComposer} className="ml-auto rounded-btn bg-navy px-4 py-2 text-xs font-bold text-white md:ml-0 md:px-3 md:py-1.5">
              Publier / Programmer
            </button>
          </>
        )}
        {tab === "scheduled" && (
          <>
            <button onClick={onCancelSchedule} className="ml-auto rounded-btn border border-line px-3 py-1.5 text-xs font-semibold text-ink-2 md:ml-0">
              Annuler
            </button>
            {/* Revoir ce qui a été choisi (texte, réseaux, date) et le modifier. */}
            <button onClick={onOpenComposer} className="flex items-center gap-1 rounded-btn bg-navy px-3 py-1.5 text-xs font-bold text-white">
              <Pencil size={12} /> Voir / modifier
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function PublicationScreen() {
  const role = useUserRole();
  const mobile = useIsMobile();
  const canPublish = useCanPublish();
  // Paramètres (administrateurs) : deux sous-menus, Publication (qui peut publier) et Habillages.
  const [settingsSection, setSettingsSection] = useState<"publication" | "habillages" | null>(null);
  const settingsOpen = settingsSection !== null;
  const [tab, setTab] = useState<PublicationStatus>("to_publish");
  const [items, setItems] = useState<MediaPublication[]>([]);
  const [counts, setCounts] = useState<Record<PublicationStatus, number>>({ to_publish: 0, scheduled: 0, published: 0 });
  const [loading, setLoading] = useState(true);
  const [composerFor, setComposerFor] = useState<MediaPublication | null>(null);
  const [creating, setCreating] = useState(false);
  const [notifying, setNotifying] = useState(false);
  const [refreshingStats, setRefreshingStats] = useState(false);
  const [filters, setFilters] = useState<Filters>({ category: "all", competition: "all", kind: "all" });
  const { completions } = useBackgroundTasks();
  const [flaggedRows, setFlaggedRows] = useState<ModerationRow[]>([]);
  const tabRef = useRef(tab);
  useEffect(() => {
    tabRef.current = tab;
  }, [tab]);

  const visible = useMemo(() => applyFilters(items, filters), [items, filters]);

  const refetch = async (quiet = false) => {
    if (!quiet) setLoading(true);
    const [list, countRes] = await Promise.all([listMediaPublications(tabRef.current), countMediaPublications()]);
    setItems(list);
    setCounts(countRes);
    setLoading(false);
    // Commentaires signalés par la modération : seulement utiles dans « Publiés ».
    if (tabRef.current === "published") listFlaggedComments(list.map((p) => p.id)).then(setFlaggedRows).catch(() => setFlaggedRows([]));
    return list;
  };

  /** Relit les stats sur les plateformes puis recharge la liste sans repasser par l'écran de chargement. */
  const refreshStats = async (ids: string[]) => {
    if (ids.length === 0) return;
    setRefreshingStats(true);
    try {
      const res = await refreshSocialStats(ids);
      if (res.youtubeError) console.warn("[PublicationScreen] stats YouTube :", res.youtubeError);
      const list = await listMediaPublications("published");
      // L'utilisateur a pu changer d'onglet pendant l'appel : ne pas écraser l'autre liste.
      if (tabRef.current === "published") setItems(list);
    } catch (e) {
      console.error("[PublicationScreen.refreshStats]", e);
    } finally {
      setRefreshingStats(false);
    }
  };

  // En direct : une publication ajoutée, programmée, publiée ou modérée ailleurs (autre poste, robot de
  // publication) met la liste à jour sans recharger l'écran ; au retour après une absence aussi.
  useLiveRefresh(["media_publications", "comment_moderation", "resume"], () => void refetch(true), 800);

  // Une tâche de fond vient de se terminer (publication, nouvelle publication…) : on recharge la liste.
  useEffect(() => {
    if (completions > 0) queueMicrotask(() => void refetch(true));
  }, [completions]);

  useEffect(() => {
    refetch().then((list) => {
      if (tab !== "published") return;
      const stale = list.filter((p) => publishedEntries(p).some((e) => isStale(e.info))).slice(0, AUTO_REFRESH_LIMIT);
      refreshStats(stale.map((p) => p.id));
      // Reels Instagram restés en traitement : on tente de les mettre en ligne maintenant.
      const pendingIg = list.filter((p) => p.publish_info?.instagram?.pending).map((p) => p.id);
      if (pendingIg.length) finishInstagram(pendingIg).then(() => refetch(true)).catch(() => {});
    });
  }, [tab]);

  if (canPublish === false) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-ink-3">
        Le centre de publication est réservé aux personnes habilitées à publier. Demandez l&rsquo;accès à un administrateur.
      </div>
    );
  }

  // Liste de l'onglet courant (ou paramètres), commune au bureau et au téléphone.
  const content = settingsSection ? (
    <PublicationSettings section={settingsSection} />
    ) : loading ? (
    <div className="flex h-full items-center justify-center text-ink-4">Chargement…</div>
    ) : items.length === 0 ? (
    <div className="flex h-full items-center justify-center rounded-panel border border-dashed border-line text-sm text-ink-4">
      Rien ici pour l&rsquo;instant.
    </div>
    ) : (
    <>
      <FiltersBar items={items} filters={filters} onChange={setFilters} />
      {tab === "published" && (
        <StatsToolbar
          items={visible}
          refreshing={refreshingStats}
          onRefresh={() => refreshStats(visible.filter((p) => publishedEntries(p).length > 0).map((p) => p.id))}
        />
      )}
      {visible.length === 0 ? (
        <div className="rounded-panel border border-dashed border-line p-8 text-center text-sm text-ink-4">
          Aucune publication pour ces filtres.
        </div>
      ) : (
        <div className="overflow-hidden rounded-panel border border-line">
          {visible.map((pub) => (
            <PublicationCard
              key={pub.id}
              pub={pub}
              tab={tab}
              onOpenComposer={() => setComposerFor(pub)}
              onCancelSchedule={async () => {
                await cancelScheduledPublication(pub.id);
                refetch();
              }}
              onChanged={() => refetch(true)}
              flagged={flaggedRows.filter((r) => r.publication_id === pub.id)}
            />
          ))}
        </div>
      )}
    </>
    );

  // Fenêtres du centre : compositeur et nouvelle publication.
  const dialogs = (
    <>
      {composerFor && (
        <Composer
          pub={composerFor}
          onClose={() => setComposerFor(null)}
          onDone={() => {
            setComposerFor(null);
            refetch();
          }}
        />
      )}

      {notifying && <NotifyDialog onClose={() => setNotifying(false)} />}
      {creating && (
        <NewPublicationDialog
          onClose={() => setCreating(false)}
          onCreated={async (id) => {
            // Appelé à la fin de la tâche de fond : si l'utilisateur est toujours sur cet écran,
            // on lui ouvre directement le compositeur de la nouvelle publication.
            setTab("to_publish");
            tabRef.current = "to_publish";
            const list = await refetch();
            const created = list.find((p) => p.id === id);
            // Un compositeur déjà ouvert (saisie en cours) n'est jamais remplacé.
            if (created) setComposerFor((open) => open ?? created);
          }}
        />
      )}
    </>
  );

  // Téléphone : onglets en haut sur toute la largeur, liste en dessous. On crée depuis Caméra /
  // Galerie de l'écran Publication réseaux ; la gestion des habillages est ouverte aux administrateurs.
  if (mobile) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex shrink-0 gap-1.5 px-3 pt-3">
          <div className="grid min-w-0 flex-1 grid-cols-3 gap-1 rounded-panel border border-line bg-card p-1">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id && !settingsOpen;
              return (
                <button
                  key={t.id}
                  onClick={() => {
                    setTab(t.id);
                    setSettingsSection(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-btn px-1 py-2 text-xs font-bold transition-colors ${
                    active ? "bg-navy text-white" : "text-ink-2"
                  }`}
                >
                  <Icon size={14} className="shrink-0" />
                  <span className="truncate">{t.label}</span>
                  <span className={`rounded-full px-1.5 text-[10px] ${active ? "bg-white/20 text-white" : "bg-subtle text-ink-3"}`}>
                    {counts[t.id]}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            onClick={() => setNotifying(true)}
            className="flex w-11 shrink-0 items-center justify-center rounded-panel border border-line bg-card text-ink-2"
            aria-label="Notifier quelqu'un"
            title="Notifier quelqu'un"
          >
            <BellRing size={17} />
          </button>
          {role.isSuperUser && (
            <button
              onClick={() => setSettingsSection((s) => (s ? null : "habillages"))}
              className={`flex w-11 shrink-0 items-center justify-center rounded-panel border ${settingsOpen ? "border-navy bg-navy text-white" : "border-line bg-card text-ink-2"}`}
              aria-label="Habillages"
              title="Habillages"
            >
              <Settings size={17} />
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3">{content}</div>
        {dialogs}
      </div>
    );
  }

  return (
    <div className="flex h-full gap-4 p-4">
      <aside className="w-[220px] shrink-0 rounded-panel border border-line bg-card p-3">
        <div className="mb-3 px-1 text-sm font-extrabold text-ink">Centre de publication</div>
        <button
          onClick={() => setCreating(true)}
          className="mb-3 flex w-full items-center justify-center gap-1.5 rounded-btn bg-red px-3 py-2 text-sm font-bold text-white shadow-btn-red"
        >
          <Plus size={15} /> Nouvelle publication
        </button>
        <button
          onClick={() => setNotifying(true)}
          className="mb-3 flex w-full items-center justify-center gap-1.5 rounded-btn border border-line px-3 py-2 text-sm font-semibold text-ink-2 hover:bg-hover"
        >
          <BellRing size={15} /> Notifier quelqu&rsquo;un
        </button>
        <div className="space-y-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setTab(t.id);
                  setSettingsSection(null);
                }}
                className={`flex w-full items-center justify-between gap-2.5 rounded-btn px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                  tab === t.id && !settingsOpen ? "bg-navy text-white" : "text-ink-2 hover:bg-hover"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon size={16} /> {t.label}
                </span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${tab === t.id && !settingsOpen ? "bg-white/20 text-white" : "bg-subtle text-ink-3"}`}>
                  {counts[t.id]}
                </span>
              </button>
            );
          })}
        </div>
        {role.isSuperUser && (
          <div className="mt-3 border-t border-line pt-2">
            <button
              onClick={() => setSettingsSection((s) => s ?? "habillages")}
              className={`flex w-full items-center gap-2.5 rounded-btn px-3 py-2.5 text-left text-sm font-semibold ${settingsOpen ? "text-navy" : "text-ink-2 hover:bg-hover"}`}
            >
              <Settings size={16} /> Paramètres
            </button>
            {settingsOpen && (
              <div className="ml-4 space-y-0.5 border-l border-line pl-2">
                {(
                  [
                    ["habillages", "Habillages"],
                    ["publication", "Publication"],
                  ] as const
                ).map(([id, text]) => (
                  <button
                    key={id}
                    onClick={() => setSettingsSection(id)}
                    className={`block w-full rounded-btn px-3 py-2 text-left text-sm font-semibold ${settingsSection === id ? "bg-navy text-white" : "text-ink-2 hover:bg-hover"}`}
                  >
                    {text}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </aside>

      <div className="min-h-0 flex-1 overflow-y-auto">{content}</div>

      {dialogs}
    </div>
  );
}
