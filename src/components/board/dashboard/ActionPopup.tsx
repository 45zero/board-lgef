"use client";

import { DirectorDeclineForm } from "@/components/board/calendar/DirectorDeclineForm";
import { DeliveryDateField, saveDeliveryDate } from "@/components/board/calendar/DeliveryDateField";
import { useAuth } from "@/contexts/AuthContext";
import { useOpenTeamCard } from "@/components/board/team/TeamCardOpener";
import { MapPopup } from "@/components/board/calendar/MapPopup";
import { useEffect, useState } from "react";
import { X, Check, ChevronRight, ChevronDown, CalendarDays, MapPin, Map as MapIcon, Loader2, Send, FileText, Search, Eye, Paperclip, Clock } from "lucide-react";
import { Composer, NetworkIcon, chipLabel } from "@/components/board/screens/PublicationScreen";
import { listPendingFlaggedComments, moderateComment, type PendingModerationRow } from "@/app/actions/social";
import { getMediaPublication, type MediaPublication } from "@/lib/board/mediaPublications";
import { createClient } from "@/lib/supabase/client";
import { useLiveRefresh } from "@/components/board/live/LiveProvider";
import { StaffEventsMap, useTravelToEvent } from "@/components/board/calendar/StaffEventsMap";
import { EVENT_TYPE_TO_ORG } from "@/lib/board/calendar";
import { formatTravel } from "@/lib/board/geo";
import type { DashboardAction, DashboardActionItem } from "@/app/actions/dashboard";
import {
  declareExpenses,
  getMyExpenses,
  getSubmissionsToReview,
  notifyExpenseBatch,
  reviewSubmission,
  type MyExpenseItem,
  type SubmissionToReview,
} from "@/app/actions/expenses";
import { DeclareBar, ExpenseSheetModal, ReviewModal, declarableInBulk } from "@/components/board/screens/FraisScreen";
import { normalize } from "@/components/board/expenses/PeriodNav";
import { confirmNoExpense, formatEuros } from "@/components/board/expenses/ExpenseStatus";
import { EventArrow, useOpenEvent } from "@/components/board/calendar/EventOpener";
import { useEventCoverage } from "@/hooks/board/useEventCoverage";
import { useAvailableTechnicians, type TechnicianOption } from "@/hooks/board/useAvailableTechnicians";
import { useDirectorAttendance } from "@/hooks/board/useDirectorAttendance";
import { listAccessRequests, type AccessRequest } from "@/app/actions/account-requests";
import { AccessRequestCard } from "@/components/board/users/AccessRequestCard";
import { FiefApplicationsList } from "@/components/board/dashboard/FiefApplicationsList";
import { unwrap } from "@/lib/board/actionResult";
import { confirmMyInvoiceUpload, getInvoiceFiles, getMyInvoiceItems, getPayables, prepareMyInvoiceUpload, reviewInvoice, setPaid, notifyInvoiceBatch, notifyPaidBatch } from "@/app/actions/staff";
import { BulkBar, SelectBox, bulkReport, runBulk, useSelection } from "@/components/board/expenses/BulkSelect";
import type { Payable } from "@/lib/board/staff";
import type { InvoiceRequestItem } from "@/app/actions/invoice-public";
import { InvoiceItemCard, stateOf } from "@/components/invoice/InvoiceUploadCard";
import { ACTION_FRAIS_TAB, requestFraisTab } from "@/lib/board/fraisTab";
import { FRAIS_FLAVORS } from "@/lib/board/fraisFlavor";
import { useFraisFlavor } from "@/hooks/board/useFraisFlavor";

const fmt = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }) +
      " · " +
      new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
    : "";

const APP_LABELS: Record<string, string> = {
  calendrier: "le calendrier",
  audiovisuel: "le centre de publication",
  inscription: "Inscription",
  trello: "l'Espace Team",
  weekend: "Week-end",
  fief: "l'onglet FIEF",
};

/** Date et lieu d'un événement, avec un léger bouton « Carte » qui ouvre la carte dans une fenêtre. */
function WhenWhere({ date, location, title }: { date: string | null; location?: string | null; title?: string }) {
  const [mapOpen, setMapOpen] = useState(false);
  return (
    <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-3">
      {date && (
        <span className="flex items-center gap-1">
          <CalendarDays size={11} className="text-ink-4" /> {fmt(date)}
        </span>
      )}
      {location && (
        <span className="flex min-w-0 items-center gap-1">
          <MapPin size={11} className="shrink-0 text-ink-4" />
          <span className="truncate">{location}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMapOpen(true);
            }}
            className="shrink-0 rounded-full border border-line px-1.5 py-px text-[10px] font-semibold text-link hover:border-link hover:bg-sel-bg"
          >
            Carte
          </button>
        </span>
      )}
      {mapOpen && location && <MapPopup location={location} title={title} onClose={() => setMapOpen(false)} />}
    </div>
  );
}

function Row({
  title,
  subtitle,
  eventId,
  date,
  location,
  children,
  select,
}: {
  select?: { checked: boolean; onToggle: () => void };
  title: string;
  subtitle?: string;
  eventId?: string | null;
  /** Date + lieu (avec bouton Carte) sur une ligne dédiée. */
  date?: string | null;
  location?: string | null;
  children?: React.ReactNode;
}) {
  return (
    <div className={`flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 last:border-b-0 ${select?.checked ? "bg-sel-bg" : ""}`}>
      {select && <SelectBox checked={select.checked} onChange={select.onToggle} label={`Sélectionner ${title}`} />}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-sm font-bold text-ink">{title}</span>
          {eventId && <EventArrow eventId={eventId} className="h-6 w-6" />}
        </div>
        {(date !== undefined || location) && <WhenWhere date={date ?? null} location={location} title={title} />}
        {subtitle && <div className="truncate text-[11px] text-ink-4">{subtitle}</div>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

const btnOk = "flex items-center gap-1 rounded-btn bg-good px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50";
const btnKo = "rounded-btn border border-bad px-3 py-1.5 text-xs font-bold text-bad disabled:opacity-50";
const btnGhost = "flex items-center gap-1 rounded-btn border border-line px-3 py-1.5 text-xs font-semibold text-ink-2 hover:bg-hover disabled:opacity-50";

/** Filtre par nom (ou titre) : « Tout sélectionner » ne coche alors que ce qui est affiché. */
function NameFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="mx-3 mt-3 flex items-center gap-2 rounded-btn border border-line bg-card px-3 py-1.5">
      <Search size={13} className="shrink-0 text-ink-4" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Filtrer par nom (ex. Hugo)…"
        className="w-full bg-transparent text-sm outline-none"
      />
      {value && (
        <button onClick={() => onChange("")} aria-label="Effacer le filtre" className="text-ink-4 hover:text-ink">
          <X size={13} />
        </button>
      )}
    </div>
  );
}
const matchesName = (q: string, text: string) => !q.trim() || normalize(text).includes(normalize(q.trim()));

/* ---------- Frais à valider (N+1) ---------- */

function ValidateRow({
  sub,
  onDone,
  onDetails,
  selected,
  onToggle,
}: {
  sub: SubmissionToReview;
  onDone: () => void;
  onDetails: () => void;
  selected: boolean;
  onToggle: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const decide = async (decision: "approved" | "rejected") => {
    setBusy(true);
    const res = await reviewSubmission(sub.submissionId, decision, reason);
    setBusy(false);
    if (res.error) return setError(res.error);
    onDone();
  };
  const files = sub.lines.reduce((n, l) => n + l.attachments.length, 0);
  return (
    <div className={`border-b border-line py-2.5 pl-9 pr-4 last:border-b-0 ${selected ? "bg-sel-bg" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <SelectBox checked={selected} onChange={onToggle} label={`Sélectionner ${sub.person.name} · ${sub.event.title}`} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-ink">{sub.event.title}</span>
            {sub.event.id && <EventArrow eventId={sub.event.id} className="h-6 w-6" />}
          </div>
          <div className="truncate text-[11px] text-ink-4">
            <span className="font-bold text-ink-2">{formatEuros(sub.total)}</span> · {fmt(sub.event.start)}
            {sub.submittedAt && <> · envoyée le {new Date(sub.submittedAt).toLocaleDateString("fr-FR")}</>}
          </div>
        </div>
        <button onClick={onDetails} className={btnGhost} title="Voir les lignes et les justificatifs">
          <Eye size={12} /> Détail
          {files > 0 && (
            <span className="ml-0.5 inline-flex items-center gap-0.5 text-ink-4">
              <Paperclip size={11} />
              {files}
            </span>
          )}
        </button>
        {!refusing && (
          <>
            <button disabled={busy} onClick={() => setRefusing(true)} className={btnKo}>
              Refuser
            </button>
            <button disabled={busy} onClick={() => decide("approved")} className={btnOk}>
              <Check size={12} /> Valider
            </button>
          </>
        )}
      </div>
      {refusing && (
        <div className="mt-2 flex gap-2">
          <input
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !busy && void decide("rejected")}
            placeholder="Commentaire (facultatif)…"
            className="min-w-0 flex-1 rounded-btn border border-line px-2.5 py-1.5 text-sm outline-none"
          />
          <button onClick={() => setRefusing(false)} className={btnGhost}>
            Annuler
          </button>
          <button disabled={busy} onClick={() => decide("rejected")} className={btnKo}>
            Confirmer le refus
          </button>
        </div>
      )}
      {error && <p className="mt-1 text-xs text-bad">{error}</p>}
    </div>
  );
}

/** Facture de prestataire : voir le fichier, valider ou refuser (commentaire facultatif) sans quitter l'accueil. */
function InvoiceValidateRow({ item, onDone, selected, onToggle }: { item: DashboardActionItem; onDone: () => void; selected: boolean; onToggle: () => void }) {
  const [busy, setBusy] = useState<"view" | "approved" | "rejected" | null>(null);
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const view = async () => {
    // Fenêtre ouverte tout de suite (sinon bloquée par le navigateur), remplie à la réponse.
    const win = window.open("", "_blank");
    setBusy("view");
    const res = await getInvoiceFiles(item.id);
    setBusy(null);
    if (!res.ok || !res.data.length) {
      win?.close();
      return setError(res.ok ? "Aucun fichier joint à cette facture." : res.error);
    }
    if (win) win.location.href = res.data[0].url;
    for (const f of res.data.slice(1)) window.open(f.url, "_blank");
  };
  const decide = async (decision: "approved" | "rejected") => {
    setBusy(decision);
    setError(null);
    const res = await reviewInvoice(item.id, decision, decision === "rejected" ? reason : undefined);
    setBusy(null);
    if (!res.ok) return setError(res.error);
    onDone();
  };
  return (
    <div className={`border-b border-line px-4 py-3 last:border-b-0 ${selected ? "bg-sel-bg" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <SelectBox checked={selected} onChange={onToggle} label={`Sélectionner ${item.title}`} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-bold text-ink">
              {item.title}
              {item.detail && ` · ${item.detail}`}
            </span>
            {item.eventId && <EventArrow eventId={item.eventId} className="h-6 w-6" />}
          </div>
          {item.date && <div className="truncate text-[11px] text-ink-4">{fmt(item.date)}</div>}
        </div>
        <button disabled={!!busy} onClick={() => void view()} className={btnGhost}>
          {busy === "view" ? <Loader2 size={12} className="animate-spin" /> : <FileText size={12} />} Voir
        </button>
        {!refusing && (
          <>
            <button disabled={!!busy} onClick={() => setRefusing(true)} className={btnKo}>
              Refuser
            </button>
            <button disabled={!!busy} onClick={() => void decide("approved")} className={btnOk}>
              {busy === "approved" ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Valider
            </button>
          </>
        )}
      </div>
      {refusing && (
        <div className="mt-2 flex gap-2">
          <input
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !busy && void decide("rejected")}
            placeholder="Commentaire pour le prestataire (facultatif)…"
            className="min-w-0 flex-1 rounded-btn border border-line px-2.5 py-1.5 text-sm outline-none"
          />
          <button onClick={() => setRefusing(false)} className={btnGhost}>
            Annuler
          </button>
          <button disabled={!!busy} onClick={() => void decide("rejected")} className={btnKo}>
            Confirmer le refus
          </button>
        </div>
      )}
      {error && <p className="mt-1 text-xs text-bad">{error}</p>}
    </div>
  );
}

/**
 * Média à publier : « Publier » ouvre la même fenêtre que le centre de publication (texte, réseaux,
 * programmation, habillage…) pour aller au bout de la publication sans quitter l'accueil.
 */
function PublishRow({ item, onDone }: { item: DashboardActionItem; onDone: () => void }) {
  const [pub, setPub] = useState<MediaPublication | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // « Publier maintenant » continue en tâche de fond : la ligne part quand la publication est
  // réellement publiée ou programmée (suivi en direct), pas à la fermeture de la fenêtre.
  useLiveRefresh(["media_publications"], () => {
    void createClient()
      .from("media_publications")
      .select("status")
      .eq("id", item.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!data || data.status !== "to_publish") onDone();
      });
  });
  const open = async () => {
    setLoading(true);
    setError(null);
    try {
      const p = await getMediaPublication(item.id);
      if (!p) throw new Error("Publication introuvable : elle a peut-être déjà été publiée.");
      setPub(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ouverture impossible.");
    } finally {
      setLoading(false);
    }
  };
  return (
    <>
      <Row title={item.title} eventId={item.eventId} date={item.date}>
        <button
          onClick={() => void open()}
          disabled={loading}
          className="flex items-center gap-1 rounded-btn bg-navy px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60"
        >
          {loading ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />} Publier
        </button>
      </Row>
      {error && <p className="border-b border-line px-4 pb-2 text-xs text-bad">{error}</p>}
      {pub && (
        <Composer
          pub={pub}
          onClose={() => setPub(null)}
          onDone={() => {
            // Programmée : retirée de la liste tout de suite.
            setPub(null);
            onDone();
          }}
        />
      )}
    </>
  );
}

/** Demandes de compte en attente que je peux traiter : affecter et accepter, transmettre ou refuser. */
function AccessRequestList({ onChanged }: { onChanged: () => void }) {
  const [requests, setRequests] = useState<AccessRequest[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    listAccessRequests()
      .then((res) => setRequests(unwrap(res)))
      .catch(() => setRequests([]));
  }, []);
  if (!requests) return <p className="p-4 text-sm text-ink-4">Chargement…</p>;
  return (
    <>
      {notice && <div className="m-3 rounded-btn bg-sel-bg px-3 py-2 text-xs font-semibold text-ink">{notice}</div>}
      {requests.length === 0 ? (
        <p className="p-4 text-sm text-ink-3">Tout est traité. 👍</p>
      ) : (
        requests.map((r) => (
          <AccessRequestCard
            key={r.id}
            request={r}
            onDone={(message) => {
              setNotice(message);
              setRequests((prev) => prev?.filter((x) => x.id !== r.id) ?? null);
              onChanged();
            }}
          />
        ))
      )}
    </>
  );
}

/** Valider / Refuser d'un coup les lignes cochées : barre commune aux notes de frais et aux factures. */
function DecideBar({
  sel,
  total,
  selectableCount,
  commentFor,
  onDecide,
}: {
  sel: ReturnType<typeof useSelection>;
  total: number;
  selectableCount: number;
  /** « chaque déclarant », « chaque prestataire ». */
  commentFor: string;
  /** Applique la décision aux clés données ; renvoie les erreurs. */
  onDecide: (ids: string[], decision: "approved" | "rejected", comment: string) => Promise<string[]>;
}) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const decide = async (decision: "approved" | "rejected") => {
    const ids = [...sel.selected];
    if (!ids.length) return;
    setBusy(true);
    setMsg(null);
    const errors = await onDecide(ids, decision, decision === "rejected" ? comment : "");
    setBusy(false);
    setRejecting(false);
    setComment("");
    sel.clear();
    setMsg(bulkReport(ids.length, errors, decision === "approved" ? "validé" : "refusé"));
  };
  return (
    <BulkBar
      className="m-3"
      count={sel.selected.size}
      selectableCount={selectableCount}
      total={formatEuros(total)}
      allSelected={sel.allSelected}
      onToggleAll={sel.selectAll}
      onClear={() => {
        sel.clear();
        setRejecting(false);
      }}
      busy={busy}
      message={msg}
      actions={
        rejecting
          ? [
              { label: "Annuler", tone: "neutral", onClick: () => setRejecting(false) },
              { label: `Refuser (${sel.selected.size})`, tone: "bad", onClick: () => void decide("rejected") },
            ]
          : [
              { label: "Refuser", tone: "bad", onClick: () => setRejecting(true) },
              { label: `Valider (${sel.selected.size})`, tone: "good", icon: <Check size={12} />, onClick: () => void decide("approved") },
            ]
      }
      extra={
        rejecting && (
          <input
            autoFocus
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !busy && void decide("rejected")}
            placeholder={`Commentaire envoyé à ${commentFor} (facultatif)…`}
            className="w-full rounded-btn border border-line bg-card px-2.5 py-1.5 text-sm outline-none"
          />
        )
      }
    />
  );
}

function ValidateList({ onChanged }: { onChanged: () => void }) {
  const [subs, setSubs] = useState<SubmissionToReview[] | null>(null);
  const [details, setDetails] = useState<SubmissionToReview | null>(null);
  const [query, setQuery] = useState("");
  // Dossiers repliés (par défaut tous ouverts) ; replier ne décoche rien.
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const shown = (subs ?? [])
    .filter((s) => matchesName(query, `${s.person.name} ${s.event.title}`))
    .sort((a, b) => (b.submittedAt ?? b.event.start).localeCompare(a.submittedAt ?? a.event.start));
  const sel = useSelection(shown.map((s) => s.submissionId));
  // Un dossier par déclarant, le plus récent envoi en tête.
  const groups: { person: SubmissionToReview["person"]; subs: SubmissionToReview[] }[] = [];
  for (const s of shown) {
    const g = groups.find((x) => x.person.id === s.person.id);
    if (g) g.subs.push(s);
    else groups.push({ person: s.person, subs: [s] });
  }
  const toggleGroup = (id: string) =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  useEffect(() => {
    getSubmissionsToReview("pending", "mine")
      .then(setSubs)
      .catch(() => setSubs([]));
  }, []);
  if (!subs) return <p className="p-4 text-sm text-ink-4">Chargement…</p>;
  if (subs.length === 0) return <p className="p-4 text-sm text-ink-3">Tout est validé. 👍</p>;
  const remove = (id: string) => {
    setSubs((prev) => prev?.filter((x) => x.submissionId !== id) ?? null);
    onChanged();
  };
  return (
    <>
      <NameFilter value={query} onChange={setQuery} />
      <DecideBar
        sel={sel}
        selectableCount={shown.length}
        total={shown.filter((s) => sel.selected.has(s.submissionId)).reduce((n, s) => n + s.total, 0)}
        commentFor="chaque déclarant"
        onDecide={async (ids, decision, comment) => {
          const done = new Set<string>();
          const errors = await runBulk(ids, async (id) => {
            const res = await reviewSubmission(id, decision, comment, { silent: true });
            if (!res.error) done.add(id);
            return res.error;
          });
          // Un seul message par déclarant.
          await notifyExpenseBatch({ type: "review", decision, comment, submissionIds: [...done] });
          setSubs((prev) => prev?.filter((x) => !done.has(x.submissionId)) ?? null);
          onChanged();
          return errors;
        }}
      />
      {shown.length === 0 && <p className="p-4 text-sm text-ink-3">Aucun résultat pour « {query} ».</p>}
      {groups.map((g) => {
        const ids = g.subs.map((s) => s.submissionId);
        const picked = ids.filter((id) => sel.selected.has(id)).length;
        const open = !closed.has(g.person.id);
        return (
          <div key={g.person.id} className="border-b border-line last:border-b-0">
            <div className="flex items-center gap-2 bg-hover/60 px-4 py-2">
              <SelectBox
                checked={picked === ids.length}
                partial={picked > 0}
                onChange={() => sel.toggleMany(ids)}
                label={`Sélectionner toutes les notes de ${g.person.name}`}
              />
              <button onClick={() => toggleGroup(g.person.id)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left" aria-expanded={open}>
                <ChevronDown size={14} className={`shrink-0 text-ink-4 transition-transform ${open ? "" : "-rotate-90"}`} />
                <span className="truncate text-sm font-bold text-ink">{g.person.name}</span>
                <span className="shrink-0 text-[11px] text-ink-4">
                  {g.subs.length} note{g.subs.length > 1 ? "s" : ""} · {formatEuros(g.subs.reduce((n, s) => n + s.total, 0))}
                </span>
              </button>
            </div>
            {open &&
              g.subs.map((s) => (
                <ValidateRow
                  key={s.submissionId}
                  sub={s}
                  selected={sel.selected.has(s.submissionId)}
                  onToggle={() => sel.toggle(s.submissionId)}
                  onDetails={() => setDetails(s)}
                  onDone={() => remove(s.submissionId)}
                />
              ))}
          </div>
        );
      })}
      {details && (
        <ReviewModal
          sub={details}
          onClose={() => setDetails(null)}
          onDone={() => {
            remove(details.submissionId);
            setDetails(null);
          }}
        />
      )}
    </>
  );
}

/** Factures de prestataires à valider : une à une ou en lot (cases à cocher). */
function InvoiceValidateList({ items, onDone }: { items: DashboardActionItem[]; onDone: (ids: string[]) => void }) {
  const [query, setQuery] = useState("");
  // Titre « Prénom Nom · Événement ».
  const shown = items.filter((i) => matchesName(query, i.title));
  const sel = useSelection(shown.map((i) => i.id));
  return (
    <>
      <NameFilter value={query} onChange={setQuery} />
      <DecideBar
        sel={sel}
        selectableCount={shown.length}
        total={shown.filter((i) => sel.selected.has(i.id)).reduce((n, i) => n + (i.amount ?? 0), 0)}
        commentFor="chaque prestataire"
        onDecide={async (ids, decision, comment) => {
          const done: string[] = [];
          const errors = await runBulk(ids, async (id) => {
            const res = await reviewInvoice(id, decision, decision === "rejected" ? comment : undefined, { silent: true });
            if (!res.ok) return res.error;
            done.push(id);
            return null;
          });
          // Un seul message (et e-mail) par prestataire.
          if (done.length) await notifyInvoiceBatch({ decision, comment, invoiceIds: done });
          if (done.length) onDone(done);
          return errors;
        }}
      />
      {shown.length === 0 && <p className="p-4 text-sm text-ink-3">Aucun résultat pour « {query} ».</p>}
      {shown.map((i) => (
        <InvoiceValidateRow key={i.id} item={i} selected={sel.selected.has(i.id)} onToggle={() => sel.toggle(i.id)} onDone={() => onDone([i.id])} />
      ))}
    </>
  );
}

/* ---------- À payer (compta) ---------- */

const todayISO = () => new Date().toISOString().slice(0, 10);

/** Factures et notes de frais validées non réglées : marquer payé, une à une ou en lot, à la date choisie. */
function PayList({ onChanged }: { onChanged: () => void }) {
  const [items, setItems] = useState<Payable[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paidOn, setPaidOn] = useState(todayISO);
  const [busy, setBusy] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const keyOf = (p: Payable) => `${p.kind}:${p.id}`;
  const shown = (items ?? []).filter((p) => matchesName(query, `${p.personName} ${p.title}`));
  const sel = useSelection(shown.map(keyOf));
  useEffect(() => {
    getPayables(new Date().getFullYear())
      .then((res) => {
        if (!res.ok) {
          setError(res.error);
          return setItems([]);
        }
        // Comme le compteur du tableau de bord : non payées, notes de frais à montant positif.
        setItems(res.data.filter((p) => !p.paidAt && (p.kind === "invoice" || p.amount > 0)).sort((a, b) => a.date.localeCompare(b.date)));
      })
      .catch(() => setItems([]));
  }, []);
  if (!items) return <p className="p-4 text-sm text-ink-4">Chargement…</p>;
  const drop = (keys: string[]) => {
    const gone = new Set(keys);
    setItems((prev) => prev?.filter((p) => !gone.has(keyOf(p))) ?? null);
    onChanged();
  };
  const markOne = async (p: Payable) => {
    setBusy(keyOf(p));
    setError(null);
    const res = await setPaid(p.kind, p.id, paidOn);
    setBusy(null);
    if (!res.ok) return setError(res.error);
    drop([keyOf(p)]);
  };
  const picked = shown.filter((p) => sel.selected.has(keyOf(p)));
  const markPicked = async () => {
    if (!picked.length || !paidOn) return;
    setBulkBusy(true);
    setMsg(null);
    const done: string[] = [];
    const paid: { kind: Payable["kind"]; id: string }[] = [];
    const errors = await runBulk(picked, async (p) => {
      const res = await setPaid(p.kind, p.id, paidOn, { silent: true });
      if (!res.ok) return res.error;
      done.push(keyOf(p));
      paid.push({ kind: p.kind, id: p.id });
      return null;
    });
    // Un seul message par personne.
    if (paid.length) await notifyPaidBatch({ paidOn, items: paid });
    setBulkBusy(false);
    sel.clear();
    setMsg(bulkReport(picked.length, errors, "marqué payé"));
    drop(done);
  };
  const paidOnLabel = paidOn ? new Date(`${paidOn}T12:00:00`).toLocaleDateString("fr-FR") : "";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <span className="text-xs text-ink-3">
          {shown.length} élément{shown.length > 1 ? "s" : ""}
          {query.trim() ? ` pour « ${query.trim()} »` : ""} · <strong className="text-ink">{formatEuros(shown.reduce((n, p) => n + p.amount, 0))}</strong>
        </span>
        <label className="flex items-center gap-2 text-xs font-semibold text-ink-3">
          Payé le
          <input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className="rounded-btn border border-line bg-card px-2 py-1 text-sm outline-none" />
        </label>
      </div>
      {items.length > 0 && <NameFilter value={query} onChange={setQuery} />}
      {items.length === 0 && !msg ? (
        <p className="p-4 text-sm text-ink-3">Tout ce qui est validé est payé. 👍</p>
      ) : (
        <BulkBar
          className="m-3"
          count={sel.selected.size}
          selectableCount={shown.length}
          total={formatEuros(picked.reduce((n, p) => n + p.amount, 0))}
          allSelected={sel.allSelected}
          onToggleAll={sel.selectAll}
          onClear={sel.clear}
          busy={bulkBusy}
          message={msg}
          actions={paidOn ? [{ label: `Payé le ${paidOnLabel} (${picked.length})`, tone: "good", icon: <Check size={12} />, onClick: () => void markPicked() }] : []}
        />
      )}
      {error && <p className="px-4 pb-2 text-xs text-bad">{error}</p>}
      {items.length > 0 && shown.length === 0 && <p className="p-4 text-sm text-ink-3">Aucun résultat pour « {query} ».</p>}
      {shown.map((p) => (
        <div key={keyOf(p)} className={`flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 last:border-b-0 ${sel.selected.has(keyOf(p)) ? "bg-sel-bg" : ""}`}>
          <SelectBox checked={sel.selected.has(keyOf(p))} onChange={() => sel.toggle(keyOf(p))} label={`Sélectionner ${p.personName} · ${p.title}`} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className={`shrink-0 rounded-chip px-1.5 py-0.5 text-[10px] font-bold ${p.kind === "invoice" ? "bg-warn-bg text-warn" : "bg-sel-bg text-link"}`}>
                {p.kind === "invoice" ? "Facture" : "Frais"}
              </span>
              <span className="truncate text-sm font-bold text-ink">
                {p.personName} · {formatEuros(p.amount)}
              </span>
              {p.eventId && <EventArrow eventId={p.eventId} className="h-6 w-6" />}
            </div>
            <div className="truncate text-[11px] text-ink-4">
              {p.title} · {new Date(p.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}
            </div>
          </div>
          <button disabled={busy === keyOf(p) || bulkBusy || !paidOn} onClick={() => void markOne(p)} className={btnOk}>
            {busy === keyOf(p) ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} {p.kind === "invoice" ? "Payée" : "Remboursé"}
          </button>
        </div>
      ))}
    </>
  );
}

/* ---------- Mes factures à déposer / refusées (prestataire) ---------- */

/** Interventions passées sans facture (ou refusée) : dépôt direct, comme dans « Mes factures ». */
function InvoiceDepositList({ refused, onChanged }: { refused: boolean; onChanged: () => void }) {
  const [items, setItems] = useState<InvoiceRequestItem[] | null>(null);
  const [sent, setSent] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    const year = new Date().getFullYear();
    Promise.all([getMyInvoiceItems(year), getMyInvoiceItems(year - 1)])
      .then((res) => {
        const all = res.flatMap((r) => (r.ok ? r.data : []));
        const since = Date.now() - 365 * 86_400_000;
        setItems(
          all
            .filter((i) => new Date(i.eventStart).getTime() < Date.now() && new Date(i.eventStart).getTime() >= since)
            .filter((i) => (refused ? stateOf(i) === "rejected" : stateOf(i) === "todo"))
            .sort((a, b) => b.eventStart.localeCompare(a.eventStart))
        );
      })
      .catch(() => setItems([]));
  }, [refused]);
  if (!items) return <p className="p-4 text-sm text-ink-4">Chargement…</p>;
  if (items.length === 0) return <p className="p-4 text-sm text-ink-3">Toutes vos factures sont déposées. 👍</p>;
  return (
    <div className="space-y-2 p-3">
      {items.map((i) => (
        <InvoiceItemCard
          key={i.eventId}
          item={i}
          state={sent.has(i.eventId) ? "sent" : stateOf(i)}
          upload={{
            prepare: (f) => prepareMyInvoiceUpload(i.eventId, f.name, f.type, f.size),
            confirm: (path, amount, comment) => confirmMyInvoiceUpload(i.eventId, path, amount, comment),
          }}
          onSent={() => {
            setSent((s) => new Set(s).add(i.eventId));
            onChanged();
          }}
        />
      ))}
    </div>
  );
}

/* ---------- Mes frais à déclarer / refusés ---------- */

function DeclareList({ statuses, onChanged }: { statuses: MyExpenseItem["status"][]; onChanged: () => void }) {
  const [items, setItems] = useState<MyExpenseItem[] | null>(null);
  const [open, setOpen] = useState<MyExpenseItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const sel = useSelection((items ?? []).filter(declarableInBulk).map((i) => i.key));
  useEffect(() => {
    getMyExpenses()
      .then((all) => setItems(all.filter((i) => statuses.includes(i.status) && !i.upcoming)))
      .catch(() => setItems([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);
  if (!items) return <p className="p-4 text-sm text-ink-4">Chargement…</p>;
  if (items.length === 0) return <p className="p-4 text-sm text-ink-3">Rien à déclarer. 👍</p>;
  const refresh = () => {
    setVersion((v) => v + 1);
    onChanged();
  };
  return (
    <>
      <DeclareBar items={items} sel={sel} onDone={refresh} className="m-3" />
      {items.map((i) => (
        <Row
          key={i.key}
          select={declarableInBulk(i) ? { checked: sel.selected.has(i.key), onToggle: () => sel.toggle(i.key) } : undefined}
          title={i.title}
          eventId={i.eventId}
          subtitle={`${i.eventId ? `${fmt(i.start)} · ${i.roles.join(", ")}` : "Hors événement"}${i.lineCount ? ` · ${formatEuros(i.total)}` : ""}${
            i.reviewerComment ? ` · Motif : ${i.reviewerComment}` : ""
          }`}
        >
          {i.eventId && (i.status === "rejected" || i.lineCount === 0) && (
            <button
              disabled={busy === i.key}
              onClick={async () => {
                if (!confirmNoExpense(i.lineCount)) return;
                setBusy(i.key);
                const res = await declareExpenses({ eventId: i.eventId! }, true);
                setBusy(null);
                if (res.error) return alert(res.error);
                refresh();
              }}
              className={btnGhost}
            >
              Pas de frais
            </button>
          )}
          <button onClick={() => setOpen(i)} className="rounded-btn bg-red px-3 py-1.5 text-xs font-bold text-white shadow-btn-red">
            {i.status === "rejected" ? "Corriger" : "Déclarer"}
          </button>
        </Row>
      ))}
      {open && (
        <ExpenseSheetModal
          item={open}
          onClose={() => {
            setOpen(null);
            refresh();
          }}
          onChanged={refresh}
        />
      )}
    </>
  );
}

/* ---------- Captations et présences ---------- */

function CoverageRow({ item, onDone }: { item: DashboardActionItem; onDone: () => void }) {
  const cov = useEventCoverage(item.eventId ?? undefined);
  const [busy, setBusy] = useState(false);
  // Accepter : on demande d'abord la date de remise des fichiers (réglage des administrateurs).
  const [accepting, setAccepting] = useState(false);
  const [day, setDay] = useState("");
  const respond = async (r: "accepted" | "rejected") => {
    setBusy(true);
    const ok = await cov.respondToCoverage(r);
    if (ok && r === "accepted" && item.eventId) await saveDeliveryDate(item.eventId, day);
    setBusy(false);
    if (ok) onDone();
  };
  return (
    <>
      <Row title={item.title} eventId={item.eventId} date={item.date} location={item.location} subtitle={item.detail}>
        <button disabled={busy || !cov.request} onClick={() => (accepting ? setAccepting(false) : respond("rejected"))} className={btnKo}>
          {accepting ? "Annuler" : "Refuser"}
        </button>
        <button disabled={busy || !cov.request || (accepting && !day)} onClick={() => (accepting ? respond("accepted") : setAccepting(true))} className={btnOk}>
          <Check size={12} /> {accepting ? "Confirmer" : "Accepter"}
        </button>
      </Row>
      {accepting && item.eventId && (
        <div className="border-b border-line px-4 pb-3">
          <DeliveryDateField eventId={item.eventId} role={cov.request?.technician_role ?? null} value={day} onChange={setDay} />
        </div>
      )}
    </>
  );
}

function AttendanceRow({ item, onDone }: { item: DashboardActionItem; onDone: () => void }) {
  const att = useDirectorAttendance(item.eventId ?? undefined);
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState(false);
  const respond = async (r: "approved" | "denied", comment?: string) => {
    setBusy(true);
    const ok = await att.respondToAttendance(r, comment);
    setBusy(false);
    if (ok) onDone();
  };
  return (
    <>
      <Row title={item.title} eventId={item.eventId} date={item.date} location={item.location}>
        <button disabled={busy || !att.mine} onClick={() => setDeclining(true)} className={btnKo}>
          Absent
        </button>
        <button disabled={busy || !att.mine} onClick={() => respond("approved")} className={btnOk}>
          <Check size={12} /> Présent
        </button>
      </Row>
      {declining && (
        <div className="border-b border-line px-4 pb-3">
          <DirectorDeclineForm
            directors={att.freeDirectors}
            selfId={user?.id ?? null}
            onDecline={(comment) => respond("denied", comment)}
            onForward={async (id, comment) => {
              if (await att.forwardAttendance(id, comment)) onDone();
            }}
            onCancel={() => setDeclining(false)}
          />
        </div>
      )}
    </>
  );
}

/* ---------- Demandes de captation à attribuer (admin) ---------- */

function AssignRow({ item, technicians, onDone }: { item: DashboardActionItem; technicians: TechnicianOption[]; onDone: () => void }) {
  const cov = useEventCoverage(item.eventId ?? undefined);
  const [techId, setTechId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tech = technicians.find((t) => t.id === techId);
  const travel = useTravelToEvent(item.eventId, technicians.length ? technicians.map((t) => t.id) : undefined);
  // Les plus proches d'abord ; ceux sans trajet calculable (adresse manquante) à la fin.
  const sorted = [...technicians].sort((a, b) => (travel[a.id]?.minutes ?? Infinity) - (travel[b.id]?.minutes ?? Infinity));
  const assign = async (direct: boolean) => {
    if (!tech) return;
    setBusy(true);
    setError(null);
    const ok = direct
      ? await cov.assignTechnician(tech)
      : await cov.assignPending(tech);
    setBusy(false);
    if (ok) onDone();
    else setError("L'assignation a échoué.");
  };
  const details = cov.request?.details ?? item.detail;
  return (
    <div className="border-b border-line px-4 py-3 last:border-b-0">
      <div className="flex items-center gap-1.5">
        <span className="truncate text-sm font-bold text-ink">{item.title}</span>
        {item.eventId && <EventArrow eventId={item.eventId} className="h-6 w-6" />}
      </div>
      <WhenWhere date={item.date} location={item.location} title={item.title} />
      {/* Couverture refusée : qui a refusé (et pourquoi), en rouge au-dessus de la demande d'origine. */}
      {item.detail?.startsWith("Refusée") && <div className="text-[11px] font-semibold text-bad">{item.detail}</div>}
      {details && details !== item.detail && <div className="truncate text-[11px] text-ink-4">{details}</div>}
      {item.waitingFor && (
        <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-warn-bg px-2 py-0.5 text-[11px] font-semibold text-warn">
          <Clock size={11} /> Proposée à {item.waitingFor} — en attente de sa réponse
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select
          value={techId}
          onChange={(e) => setTechId(e.target.value)}
          className="min-w-0 flex-1 rounded-btn border border-line bg-card px-2 py-1.5 text-sm outline-none"
        >
          <option value="">{item.waitingFor ? "Proposer à quelqu'un d'autre…" : "Choisir un membre TeamMedias…"}</option>
          {sorted.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {travel[t.id] ? ` — ${formatTravel(travel[t.id])}` : ""}
            </option>
          ))}
        </select>
        <button disabled={busy || !tech} onClick={() => assign(false)} title="La personne reçoit la mission et doit l'accepter" className={btnGhost}>
          Proposer
        </button>
        <button disabled={busy || !tech} onClick={() => assign(true)} title="Mission validée immédiatement" className={btnOk}>
          <Check size={12} /> Désigner
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-bad">{error}</p>}
    </div>
  );
}

function AssignList({ items, onDone }: { items: DashboardActionItem[]; onDone: (id: string) => void }) {
  const { technicians } = useAvailableTechnicians();
  const { open } = useOpenEvent();
  const [mapOpen, setMapOpen] = useState(false);
  const mapEvents = items
    .filter((i) => i.eventId && i.location)
    .map((i) => ({ id: i.eventId!, title: i.title, org: i.eventType ? EVENT_TYPE_TO_ORG[i.eventType] : ("red" as const), start: i.date, location: i.location }));
  return (
    <>
      {mapEvents.length > 0 && (
        <div className="border-b border-line px-4 py-2.5">
          <button
            onClick={() => setMapOpen((o) => !o)}
            className="flex items-center gap-1.5 rounded-btn border border-line px-2.5 py-1.5 text-xs font-semibold text-link hover:bg-hover"
          >
            <MapIcon size={13} /> {mapOpen ? "Masquer la carte" : "Carte des demandes et de la TeamMedias"}
          </button>
          {mapOpen && <StaffEventsMap events={mapEvents} onOpenEvent={(id) => void open(id)} className="mt-2 h-[340px]" />}
        </div>
      )}
      {items.map((i) => (
        <AssignRow key={i.id} item={i} technicians={technicians} onDone={() => onDone(i.id)} />
      ))}
    </>
  );
}

/* ---------- Popup ---------- */

/** Carte de l'Espace Team : ouverte en popup (fiche complète), comme depuis le calendrier. */
function CardRow({ item, onOpen }: { item: DashboardActionItem; onOpen: () => void }) {
  const { open } = useOpenTeamCard();
  const late = item.detail?.includes("en retard");
  return (
    <button
      onClick={() => {
        onOpen();
        open(item.id);
      }}
      className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-b-0 hover:bg-hover"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold text-ink">{item.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-ink-3">
          {item.detail && <span className={late ? "font-semibold text-bad" : ""}>{item.detail}</span>}
          {item.date && <span>Échéance {new Date(item.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</span>}
        </span>
      </span>
      <ChevronRight size={15} className="shrink-0 text-ink-4" />
    </button>
  );
}

/**
 * Commentaires signalés par la modération, encore à trancher : on lit le commentaire et la raison
 * du signalement, puis on décide sur place (masquer, rétablir, supprimer, non haineux). Chaque
 * décision le retire de la liste, comme du compteur de l'accueil.
 */
function FlaggedCommentList({ onChanged }: { onChanged: () => void }) {
  const [rows, setRows] = useState<PendingModerationRow[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    listPendingFlaggedComments()
      .then(setRows)
      .catch(() => setRows([]));
  }, []);

  const decide = async (row: PendingModerationRow, decision: Parameters<typeof moderateComment>[1]) => {
    if (decision === "delete" && !confirm("Supprimer définitivement ce commentaire sur le réseau ?")) return;
    setBusyId(row.id);
    const res = await moderateComment(row.id, decision).catch((e: unknown) => ({ error: e instanceof Error ? e.message : "Erreur inattendue." }));
    setBusyId(null);
    if (res.error) {
      setErrors((prev) => ({ ...prev, [row.id]: res.error! }));
      return;
    }
    setRows((prev) => (prev ?? []).filter((r) => r.id !== row.id));
    onChanged();
  };

  if (rows === null)
    return (
      <div className="flex items-center justify-center p-6 text-ink-4">
        <Loader2 size={18} className="animate-spin" />
      </div>
    );
  if (rows.length === 0) return null;

  const link = "font-semibold hover:underline disabled:opacity-50";
  return (
    <>
      {rows.map((r) => {
        const busy = busyId === r.id;
        return (
          <div key={r.id} className="border-b border-line px-4 py-3 last:border-b-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-4">
              <NetworkIcon networkKey={r.network} size={12} />
              <span>{chipLabel(r.network)}</span>
              <span className={`rounded-full px-1.5 py-0.5 font-bold ${r.verdict === "hateful" ? "bg-bad-bg text-bad" : "bg-warn-bg text-warn"}`}>
                {r.verdict === "hateful" ? "Haineux" : "À vérifier"}
              </span>
              {r.action === "hidden" && <span>Masqué en attendant</span>}
              {r.action === "hide_failed" && <span className="text-bad">Masquage impossible</span>}
              {r.commented_at && <span>· {fmt(r.commented_at)}</span>}
            </div>
            <div className="mt-1 truncate text-[11px] font-semibold text-ink-3">{r.publicationTitle}</div>
            <p className="mt-1.5 whitespace-pre-wrap rounded-btn bg-subtle px-3 py-2 text-sm text-ink-2">
              <strong className="text-ink">{r.author ?? "Anonyme"}</strong> : {r.text || <em className="text-ink-4">(sans texte)</em>}
            </p>
            {r.reason && <p className="mt-1 text-[11px] italic text-ink-3">{r.reason}</p>}
            {(errors[r.id] || r.action_error) && <p className="mt-1 text-[11px] text-bad">{errors[r.id] ?? r.action_error}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs">
              {busy && <Loader2 size={13} className="animate-spin text-ink-4" />}
              {r.action === "hidden" ? (
                <>
                  <button disabled={busy} onClick={() => void decide(r, "hide")} className={`${link} text-link`}>
                    Laisser masqué
                  </button>
                  <button disabled={busy} onClick={() => void decide(r, "unhide")} className={`${link} text-link`}>
                    Rétablir
                  </button>
                </>
              ) : (
                <button disabled={busy} onClick={() => void decide(r, "hide")} className={`${link} text-link`}>
                  Masquer
                </button>
              )}
              <button disabled={busy} onClick={() => void decide(r, "delete")} className={`${link} text-bad`}>
                Supprimer
              </button>
              <button disabled={busy} onClick={() => void decide(r, "not_hateful")} className={`${link} text-ink-3`}>
                Non haineux
              </button>
            </div>
          </div>
        );
      })}
    </>
  );
}

/**
 * Popup d'une action du tableau de bord : on traite directement (valider/refuser des frais,
 * accepter une captation, confirmer une présence…) sans quitter l'accueil ; le module complet
 * reste accessible en bas.
 */
export function ActionPopup({
  action,
  onClose,
  onNavigate,
  onChanged,
}: {
  action: DashboardAction;
  onClose: () => void;
  onNavigate?: (app: string) => void;
  onChanged: () => void;
}) {
  const [items, setItems] = useState<DashboardActionItem[]>(action.items ?? []);
  const fraisFlavor = useFraisFlavor();
  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    onChanged();
  };

  let body: React.ReactNode;
  switch (action.id) {
    case "frais-valider":
      body = <ValidateList onChanged={onChanged} />;
      break;
    case "demandes-acces":
      body = <AccessRequestList onChanged={onChanged} />;
      break;
    case "fief-demandes":
      body = <FiefApplicationsList onChanged={onChanged} />;
      break;
    case "frais-declarer":
      body = <DeclareList statuses={["a_declarer"]} onChanged={onChanged} />;
      break;
    case "frais-refuses":
      body = <DeclareList statuses={["rejected"]} onChanged={onChanged} />;
      break;
    case "factures-deposer":
      body = <InvoiceDepositList refused={false} onChanged={onChanged} />;
      break;
    case "factures-refusees":
      body = <InvoiceDepositList refused onChanged={onChanged} />;
      break;
    case "factures-valider":
      body = items.length ? (
        <InvoiceValidateList
          items={items}
          onDone={(ids) => {
            setItems((prev) => prev.filter((i) => !ids.includes(i.id)));
            onChanged();
          }}
        />
      ) : null;
      break;
    case "a-payer":
      body = <PayList onChanged={onChanged} />;
      break;
    case "captation-repondre":
      body = items.length ? items.map((i) => <CoverageRow key={i.id} item={i} onDone={() => removeItem(i.id)} />) : null;
      break;
    case "presence":
      body = items.length ? items.map((i) => <AttendanceRow key={i.id} item={i} onDone={() => removeItem(i.id)} />) : null;
      break;
    case "captation-attribuer":
    case "couverture-refusee":
      body = items.length ? <AssignList items={items} onDone={removeItem} /> : null;
      break;
    case "cartes":
      body = items.length ? items.map((i) => <CardRow key={i.id} item={i} onOpen={onClose} />) : null;
      break;
    case "commentaires":
      body = <FlaggedCommentList onChanged={onChanged} />;
      break;
    case "publier":
      body = items.length ? items.map((i) => <PublishRow key={i.id} item={i} onDone={() => removeItem(i.id)} />) : null;
      break;
    default:
      body = <p className="p-4 text-sm text-ink-3">{action.detail}</p>;
  }
  if (body === null) body = <p className="p-4 text-sm text-ink-3">Tout est traité. 👍</p>;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-modal bg-card shadow-modal" onClick={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-start justify-between gap-3 bg-navy px-5 py-4 text-white">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-white/70">Action rapide</div>
            <h3 className="mt-1 text-base font-extrabold">{action.title}</h3>
            <div className="text-xs text-white/80">{action.detail}</div>
          </div>
          <button onClick={onClose} className="rounded-full p-1 text-white/80 hover:bg-white/10">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">{body}</div>
        {onNavigate && action.id !== "demandes-acces" && (
          <div className="flex shrink-0 justify-end border-t border-line px-5 py-3">
            <button
              onClick={() => {
                onClose();
                const tab = ACTION_FRAIS_TAB[action.id];
                if (tab) requestFraisTab(tab);
                onNavigate(action.app);
              }}
              className="flex items-center gap-1 text-xs font-semibold text-link hover:underline"
            >
              {action.id === "factures-valider" ? "Valider dans la GED" : action.id === "a-payer" ? "Ouvrir les paiements" : `Ouvrir ${action.app === "frais" ? FRAIS_FLAVORS[fraisFlavor].label : (APP_LABELS[action.app] ?? action.app)}`} <ChevronRight size={13} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
