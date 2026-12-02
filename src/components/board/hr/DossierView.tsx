"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Eye, FileDown, FileText, Loader2, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { putFileToDriveViaRelay } from "@/lib/board/eventFiles";
import { unwrap } from "@/lib/board/actionResult";
import { cancelHrUpload, confirmHrUpload, createInterview, deleteHrDocument, getDossier, saveHrProfile, startHrUpload } from "@/app/actions/hr";
import { KIND_LABELS, DIRECTIONS, CATEGORIES, type InterviewKind } from "@/lib/hr/forms";
import {
  CONTRACT_TYPES,
  MONTHS_LONG,
  MONTHS_SHORT,
  PERMANENT_KINDS,
  fileSize,
  kindEmoji,
  kindLabel,
  proDue,
  type DocCategory,
  type Dossier,
  type HrDocument,
  type HrProfile,
  type InterviewSummary,
} from "@/lib/hr/types";
import { Field, PersonAvatar, StatusPill, Steps, inputCls, kicker, useToast } from "@/components/board/hr/ui";
import { PersonSurveys } from "@/components/board/hr/PersonSurveys";

// Dossier d'une personne : fiche RH, classement par année, documents permanents, fiches de paie,
// entretiens. Droits calculés côté serveur (Dossier.rights) ; fichiers envoyés directement au
// stockage privé par lien signé (startHrUpload → envoi → confirmHrUpload).

type Tab = "annees" | "permanents" | "paie" | "entretiens" | "enquetes";

const fmtDay = (d: string | null) => (d ? new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");

/** Mois et année d'une fiche de paie d'après le nom du fichier (2026-03, 03_2026, mars 2026…). */
export function guessMonth(name: string): { year: number; month: number } | null {
  const n = name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  let m = n.match(/(20\d{2})[-_. ]?(0[1-9]|1[0-2])(?!\d)/);
  if (m) return { year: Number(m[1]), month: Number(m[2]) };
  m = n.match(/(?<!\d)(0[1-9]|1[0-2])[-_. ]?(20\d{2})/);
  if (m) return { year: Number(m[2]), month: Number(m[1]) };
  const names = ["janv", "fev", "mars", "avr", "mai", "juin", "juil", "aout", "sept", "oct", "nov", "dec"];
  const i = names.findIndex((k) => n.includes(k));
  const y = n.match(/20\d{2}/);
  if (i >= 0 && y) return { year: Number(y[0]), month: i + 1 };
  return null;
}

async function uploadOne(personId: string, file: File, meta: { category: DocCategory; kind: string | null; title: string; year: number; month: number | null }) {
  const target = unwrap(await startHrUpload(personId, { ...meta, fileName: file.name, mimeType: file.type || "application/octet-stream", size: file.size }));
  let driveId: string;
  try {
    // Drive du board, par morceaux (même relais que les pièces jointes de l'Espace Team).
    driveId = (await putFileToDriveViaRelay(DRIVE_RELAY, target.uploadUrl, file)).id;
  } catch (e) {
    await cancelHrUpload(target.id);
    throw new Error(`Envoi de « ${file.name} » impossible : ${e instanceof Error ? e.message : "réseau coupé"}`);
  }
  unwrap(await confirmHrUpload(target.id, driveId));
}

const DRIVE_RELAY = "/api/publications/drive/chunk";

/** Fichier du dossier (Drive du board, relayé après contrôle des droits). */
const openDoc = (id: string, download = false) => window.open(`/api/hr/file?id=${id}${download ? "&dl=1" : ""}`, "_blank", "noopener");

export function DossierView({ personId, onBack, onOpenInterview, refreshKey }: { personId: string; onBack?: () => void; onOpenInterview: (id: string) => void; refreshKey: number }) {
  const [dossier, setDossier] = useState<Dossier | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);
  const [upload, setUpload] = useState<{ category: DocCategory; kind?: string; year?: number; month?: number } | null>(null);
  const [editProfile, setEditProfile] = useState(false);
  const [creating, setCreating] = useState<InterviewKind | null>(null);
  const [now] = useState(() => Date.now());
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      setDossier(unwrap(await getDossier(personId)));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dossier indisponible.");
    }
  }, [personId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement réseau, état posé après la réponse
    void load();
  }, [load, refreshKey]);

  if (!dossier) {
    return <div className="flex h-full items-center justify-center rounded-panel border border-line bg-card text-sm text-ink-4">{error ?? <Loader2 size={18} className="animate-spin" />}</div>;
  }

  const { person, profile, rights, documents, interviews } = dossier;
  const shownTab: Tab = tab ?? (rights.createInterview ? "entretiens" : "annees");
  const permanents = documents.filter((d) => d.category === "permanent");
  const pays = documents.filter((d) => d.category === "paie");
  const lastProDone = interviews.filter((i) => i.kind === "pro" && i.status === "done").map((i) => i.completedAt ?? "")[0] ?? null;
  const due = proDue(lastProDone, profile.hiredOn || null);

  const newInterview = async (kind: InterviewKind) => {
    setCreating(kind);
    const r = await createInterview(person.id, kind, new Date().getFullYear());
    setCreating(null);
    if (!r.ok) return toast.show(r.error);
    onOpenInterview(r.data.id);
    void load();
  };

  const tabs: { id: Tab; label: string; count?: number; show: boolean }[] = [
    { id: "annees", label: "Par année", show: true },
    { id: "permanents", label: "Documents permanents", count: permanents.length, show: true },
    { id: "paie", label: "Fiches de paie", count: pays.length, show: rights.seePay },
    { id: "entretiens", label: "Entretiens", count: interviews.length, show: true },
    { id: "enquetes", label: "Enquêtes", show: true },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-panel border border-line bg-card">
      {/* En-tête */}
      <div className="relative overflow-hidden bg-navy px-6 pb-5 pt-5 text-white sm:px-8">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-white/[0.06]" />
        <div className="pointer-events-none absolute -bottom-28 right-40 h-56 w-56 rounded-full bg-red/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center gap-4">
          {onBack && (
            <button onClick={onBack} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Retour">
              <ArrowLeft size={16} />
            </button>
          )}
          <PersonAvatar id={person.id} name={person.name} url={person.avatarUrl} size={64} className="ring-4 ring-white/15" />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/60">{rights.isSelf ? "Mon dossier" : "Dossier salarié"}</p>
            <h1 className="truncate text-[26px] font-extrabold leading-tight">{person.name}</h1>
            <p className="mt-0.5 text-sm text-white/75">{[profile.jobTitle, profile.direction].filter(Boolean).join(" · ") || (rights.editProfile ? "Poste et direction à renseigner" : "")}</p>
          </div>
          {rights.editProfile && (
            <button onClick={() => setEditProfile(true)} className="flex items-center gap-1.5 rounded-btn bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20">
              <Pencil size={13} /> Fiche
            </button>
          )}
        </div>
        <div className="relative mt-4 flex flex-wrap gap-2">
          {person.managerName && <HeroChip label="N+1" value={person.managerName} />}
          {profile.contractType && <HeroChip label="Contrat" value={profile.contractType} />}
          {profile.hiredOn && <HeroChip label="Arrivée" value={fmtDay(profile.hiredOn)} />}
          {profile.category && <HeroChip label="Catégorie" value={profile.category} />}
          {person.employee && due && <HeroChip label="Prochain entretien pro" value={due.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })} alert={due.getTime() < now} />}
        </div>
      </div>

      {/* Onglets */}
      <div className="flex gap-1 overflow-x-auto border-b border-line px-4 sm:px-6">
        {tabs
          .filter((t) => t.show)
          .map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`relative whitespace-nowrap px-3 py-3 text-[13px] font-bold transition-colors ${shownTab === t.id ? "text-ink" : "text-ink-4 hover:text-ink-2"}`}>
              {t.label}
              {!!t.count && <span className="ml-1.5 rounded-full bg-chip-bg px-1.5 py-0.5 text-[10px] text-ink-3">{t.count}</span>}
              {shownTab === t.id && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-red" />}
            </button>
          ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-panel/40 px-4 py-5 sm:px-6">
        {shownTab === "annees" && <YearsTab dossier={dossier} onOpenInterview={onOpenInterview} onError={toast.show} />}
        {shownTab === "permanents" && (
          <PermanentTab docs={permanents} others={documents.filter((d) => d.category === "autre")} rights={rights} onAdd={(category, kind) => setUpload({ category, kind })} onChanged={load} onError={toast.show} />
        )}
        {shownTab === "paie" && <PayTab docs={pays} canUpload={rights.uploadPay} onAdd={(year, month) => setUpload({ category: "paie", year, month })} personId={person.id} onChanged={load} onError={toast.show} />}
        {shownTab === "entretiens" && (
          <InterviewsTab interviews={interviews} canCreate={rights.createInterview} isSelf={rights.isSelf} employee={person.employee} due={due} creating={creating} onCreate={(k) => void newInterview(k)} onOpen={onOpenInterview} />
        )}
        {shownTab === "enquetes" && <PersonSurveys personId={person.id} isSelf={rights.isSelf} />}
      </div>

      {upload && (
        <UploadDialog
          personId={person.id}
          preset={upload}
          rights={rights}
          onClose={() => setUpload(null)}
          onDone={() => {
            setUpload(null);
            void load();
          }}
        />
      )}
      {editProfile && (
        <ProfileDialog
          personId={person.id}
          name={person.name}
          initial={profile}
          onClose={() => setEditProfile(false)}
          onSaved={() => {
            setEditProfile(false);
            void load();
          }}
        />
      )}
      {toast.node}
    </div>
  );
}

function HeroChip({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return (
    <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] ${alert ? "bg-red text-white" : "bg-white/10 text-white/90"}`}>
      <span className="font-mono text-[9px] uppercase tracking-wider opacity-70">{label}</span>
      <span className="font-bold">{value}</span>
    </span>
  );
}

/* ---------- Par année ---------- */

function YearsTab({ dossier, onOpenInterview, onError }: { dossier: Dossier; onOpenInterview: (id: string) => void; onError: (m: string) => void }) {
  const years = useMemo(() => {
    const set = new Set<number>([...dossier.documents.filter((d) => d.category !== "permanent").map((d) => d.year), ...dossier.interviews.map((i) => i.year)]);
    return [...set].sort((a, b) => b - a);
  }, [dossier]);
  if (!years.length) return <Empty emoji="🗂️" title="Rien de classé pour l'instant" text="Fiches de paie, entretiens et documents apparaîtront ici, rangés par année." />;
  return (
    <div className="space-y-6">
      {years.map((y) => {
        const pays = dossier.documents.filter((d) => d.category === "paie" && d.year === y);
        const others = dossier.documents.filter((d) => d.category === "autre" && d.year === y);
        const ivs = dossier.interviews.filter((i) => i.year === y);
        return (
          <section key={y} className="relative pl-8">
            <span className="absolute left-0 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-navy text-[9px] font-extrabold text-white">{String(y).slice(2)}</span>
            <span className="absolute bottom-0 left-3 top-8 w-px bg-line" />
            <h3 className="mb-3 text-lg font-extrabold text-ink">{y}</h3>
            <div className="grid gap-3 lg:grid-cols-3">
              <div className="rounded-card border border-line bg-card p-4">
                <p className={`${kicker} mb-2`}>Entretiens</p>
                {ivs.length === 0 && <p className="text-xs text-ink-4">Aucun</p>}
                {ivs.map((i) => (
                  <button key={i.id} onClick={() => onOpenInterview(i.id)} className="mb-1.5 flex w-full items-center gap-2 rounded-btn px-2 py-1.5 text-left hover:bg-hover">
                    <span className="text-lg">{i.kind === "annuel" ? "🎯" : "🧭"}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-ink">{KIND_LABELS[i.kind]}</span>
                    <StatusPill status={i.status} />
                  </button>
                ))}
              </div>
              {dossier.rights.seePay && (
                <div className="rounded-card border border-line bg-card p-4">
                  <p className={`${kicker} mb-2`}>Fiches de paie · {new Set(pays.map((d) => d.month)).size}/12</p>
                  <div className="grid grid-cols-6 gap-1">
                    {MONTHS_SHORT.map((m, i) => {
                      const doc = pays.find((d) => d.month === i + 1);
                      return (
                        <button
                          key={m}
                          disabled={!doc}
                          onClick={() => doc && openDoc(doc.id)}
                          title={doc ? `Ouvrir ${doc.title}` : `${MONTHS_LONG[i]} : pas de fiche`}
                          className={`rounded-md py-1.5 text-[9px] font-bold ${doc ? "bg-good-bg text-good hover:ring-1 hover:ring-good" : "bg-chip-bg text-ink-4"}`}
                        >
                          {m.replace(".", "")}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="rounded-card border border-line bg-card p-4">
                <p className={`${kicker} mb-2`}>Autres documents</p>
                {others.length === 0 && <p className="text-xs text-ink-4">Aucun</p>}
                {others.map((d) => (
                  <DocLine key={d.id} doc={d} onError={onError} compact />
                ))}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* ---------- Documents permanents ---------- */

const OPTIONAL_KINDS = new Set(["autre", "titre_sejour", "passeport", "avenant"]);

function PermanentTab({
  docs,
  others,
  rights,
  onAdd,
  onChanged,
  onError,
}: {
  docs: HrDocument[];
  others: HrDocument[];
  rights: Dossier["rights"];
  onAdd: (category: DocCategory, kind?: string) => void;
  onChanged: () => Promise<void>;
  onError: (m: string) => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <div className="mb-3 flex items-end justify-between gap-2">
          <div>
            <p className={kicker}>Pièces permanentes</p>
            <p className="text-xs text-ink-4">Pièce d&apos;identité, permis, contrat, RIB… valables d&apos;une année sur l&apos;autre.</p>
          </div>
          {rights.uploadPermanent && (
            <button onClick={() => onAdd("permanent")} className="flex items-center gap-1.5 rounded-btn bg-navy px-3 py-2 text-xs font-bold text-white hover:bg-navy-600">
              <Plus size={14} /> Ajouter
            </button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {PERMANENT_KINDS.map((k) => {
            const list = docs.filter((d) => (d.kind ?? "autre") === k.key);
            if (!list.length && (!rights.uploadPermanent || OPTIONAL_KINDS.has(k.key))) return null;
            return (
              <div key={k.key} className={`group rounded-card border p-4 transition-all ${list.length ? "border-line bg-card hover:shadow-[0_10px_30px_rgba(11,29,60,0.08)]" : "border-dashed border-line-strong bg-transparent"}`}>
                <div className="flex items-center gap-3">
                  <span className={`flex h-11 w-11 items-center justify-center rounded-btn text-2xl ${list.length ? "bg-panel" : "bg-chip-bg grayscale"}`}>{k.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-extrabold text-ink">{k.label}</p>
                    <p className="text-[11px] text-ink-4">{list.length ? `${list.length} fichier${list.length > 1 ? "s" : ""}` : "À déposer"}</p>
                  </div>
                  {rights.uploadPermanent && (
                    <button onClick={() => onAdd("permanent", k.key)} className="rounded-full p-1.5 text-ink-4 hover:bg-hover hover:text-ink" aria-label={`Ajouter : ${k.label}`}>
                      <Plus size={15} />
                    </button>
                  )}
                </div>
                {list.length > 0 && (
                  <div className="mt-3 space-y-1 border-t border-line pt-2">
                    {list.map((d) => (
                      <DocLine key={d.id} doc={d} onError={onError} onDeleted={onChanged} compact />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {!docs.length && !rights.uploadPermanent && <p className="text-xs text-ink-4">Aucun document permanent.</p>}
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-end justify-between gap-2">
          <div>
            <p className={kicker}>Autres documents</p>
            <p className="text-xs text-ink-4">Attestations, courriers, avenants ponctuels… rangés par année.</p>
          </div>
          {rights.uploadOther && (
            <button onClick={() => onAdd("autre")} className="flex items-center gap-1.5 rounded-btn border border-line bg-card px-3 py-2 text-xs font-bold text-ink-2 hover:bg-hover">
              <Plus size={14} /> Ajouter
            </button>
          )}
        </div>
        {others.length === 0 ? (
          <p className="rounded-card border border-dashed border-line-strong px-4 py-6 text-center text-xs text-ink-4">Aucun document.</p>
        ) : (
          <div className="divide-y divide-line rounded-card border border-line bg-card">
            {others.map((d) => (
              <div key={d.id} className="px-4 py-2.5">
                <DocLine doc={d} onError={onError} onDeleted={onChanged} showYear />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function DocLine({ doc, onError, onDeleted, compact, showYear }: { doc: HrDocument; onError: (m: string) => void; onDeleted?: () => Promise<void>; compact?: boolean; showYear?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="group flex items-center gap-2">
      <FileText size={compact ? 13 : 15} className="shrink-0 text-ink-4" />
      <button onClick={() => openDoc(doc.id)} className="min-w-0 flex-1 text-left" title={doc.fileName}>
        <span className={`block truncate font-semibold text-ink-2 hover:text-link hover:underline ${compact ? "text-[12px]" : "text-[13px]"}`}>{doc.title}</span>
        {!compact && (
          <span className="block truncate text-[11px] text-ink-4">
            {showYear && `${doc.year} · `}
            {fileSize(doc.size)}
            {doc.uploadedByName && ` · déposé par ${doc.uploadedByName}`} · {new Date(doc.createdAt).toLocaleDateString("fr-FR")}
          </span>
        )}
      </button>
      <button onClick={() => openDoc(doc.id, true)} className="rounded-full p-1 text-ink-4 opacity-0 hover:bg-hover hover:text-ink group-hover:opacity-100" aria-label="Télécharger">
        <Download size={13} />
      </button>
      {doc.canDelete && onDeleted && (
        <button
          disabled={busy}
          onClick={async () => {
            if (!window.confirm(`Supprimer « ${doc.title} » du dossier ?`)) return;
            setBusy(true);
            const r = await deleteHrDocument(doc.id);
            setBusy(false);
            if (!r.ok) return onError(r.error);
            await onDeleted();
          }}
          className="rounded-full p-1 text-ink-4 opacity-0 hover:bg-bad-bg hover:text-bad group-hover:opacity-100"
          aria-label="Supprimer"
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
        </button>
      )}
    </div>
  );
}

/* ---------- Fiches de paie ---------- */

function PayTab({
  docs,
  canUpload,
  onAdd,
  personId,
  onChanged,
  onError,
}: {
  docs: HrDocument[];
  canUpload: boolean;
  onAdd: (year: number, month: number) => void;
  personId: string;
  onChanged: () => Promise<void>;
  onError: (m: string) => void;
}) {
  const [year, setYear] = useState(() => Math.max(docs[0]?.year ?? 0, new Date().getFullYear()));
  const [dropping, setDropping] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const input = useRef<HTMLInputElement>(null);
  const yearDocs = docs.filter((d) => d.year === year);
  const covered = new Set(yearDocs.map((d) => d.month)).size;

  const bulk = async (files: File[]) => {
    const list = files.filter((f) => f.size > 0);
    let done = 0;
    const unknown: string[] = [];
    for (const f of list) {
      const guess = guessMonth(f.name);
      if (!guess) {
        unknown.push(f.name);
        continue;
      }
      setProgress(`Envoi ${done + 1}/${list.length}…`);
      try {
        await uploadOne(personId, f, { category: "paie", kind: null, title: "", year: guess.year, month: guess.month });
        done++;
      } catch (e) {
        onError(e instanceof Error ? e.message : "Envoi impossible.");
      }
    }
    setProgress(null);
    if (unknown.length) onError(`Mois introuvable dans le nom de : ${unknown.join(", ")}. Déposez-les mois par mois.`);
    if (done) await onChanged();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-btn border border-line bg-card px-1 py-0.5">
          <button onClick={() => setYear((y) => y - 1)} aria-label="Année précédente" className="rounded-md p-1.5 text-ink-3 hover:bg-hover">
            <ChevronLeft size={15} />
          </button>
          <span className="w-14 text-center text-base font-extrabold text-ink">{year}</span>
          <button onClick={() => setYear((y) => y + 1)} aria-label="Année suivante" className="rounded-md p-1.5 text-ink-3 hover:bg-hover">
            <ChevronRight size={15} />
          </button>
        </div>
        <div className="min-w-[160px] flex-1">
          <div className="h-2 overflow-hidden rounded-full bg-track">
            <div className="h-full rounded-full bg-good transition-all" style={{ width: `${(covered / 12) * 100}%` }} />
          </div>
          <p className="mt-1 text-[11px] text-ink-4">{covered} mois sur 12</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {MONTHS_LONG.map((m, i) => {
          const list = yearDocs.filter((d) => d.month === i + 1);
          const future = new Date(year, i, 1).getTime() > now;
          return (
            <div
              key={m}
              className={`group relative flex min-h-[104px] flex-col justify-between rounded-card border p-3 transition-all ${
                list.length ? "border-good/30 bg-card hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(11,29,60,0.10)]" : future ? "border-dashed border-line bg-transparent opacity-50" : "border-dashed border-line-strong bg-transparent"
              }`}
            >
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-extrabold capitalize text-ink">{m}</span>
                {list.length > 0 && <span className="flex h-5 w-5 items-center justify-center rounded-full bg-good text-[10px] font-bold text-white">✓</span>}
              </div>
              {list.length ? (
                <div className="space-y-1">
                  {list.map((d) => (
                    <div key={d.id} className="flex items-center gap-1">
                      <button onClick={() => openDoc(d.id)} className="flex min-w-0 flex-1 items-center gap-1 text-left text-[11px] font-bold text-link hover:underline">
                        <Eye size={12} /> <span className="truncate">{list.length > 1 ? d.fileName : "Voir"}</span>
                      </button>
                      <button onClick={() => openDoc(d.id, true)} className="rounded p-0.5 text-ink-4 hover:text-ink" aria-label="Télécharger">
                        <Download size={12} />
                      </button>
                      {d.canDelete && (
                        <button
                          onClick={async () => {
                            if (!window.confirm(`Supprimer la fiche de paie de ${m} ${year} ?`)) return;
                            const r = await deleteHrDocument(d.id);
                            if (!r.ok) return onError(r.error);
                            await onChanged();
                          }}
                          className="rounded p-0.5 text-ink-4 opacity-0 hover:text-bad group-hover:opacity-100"
                          aria-label="Supprimer"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : canUpload && !future ? (
                <button onClick={() => onAdd(year, i + 1)} className="flex items-center gap-1 text-[11px] font-bold text-ink-4 hover:text-link">
                  <Plus size={12} /> Déposer
                </button>
              ) : (
                <span className="text-[11px] text-ink-4">—</span>
              )}
            </div>
          );
        })}
      </div>

      {canUpload && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDropping(true);
          }}
          onDragLeave={() => setDropping(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDropping(false);
            void bulk([...e.dataTransfer.files]);
          }}
          className={`flex flex-col items-center justify-center gap-1 rounded-card border-2 border-dashed px-4 py-6 text-center transition-colors ${dropping ? "border-link bg-sel-bg" : "border-line-strong"}`}
        >
          {progress ? <Loader2 size={20} className="animate-spin text-link" /> : <Upload size={20} className="text-ink-4" />}
          <p className="text-sm font-bold text-ink-2">{progress ?? "Glissez plusieurs fiches de paie d'un coup"}</p>
          <p className="text-[11px] text-ink-4">Le mois est lu dans le nom du fichier (ex. « paie_2026-03.pdf », « mars 2026.pdf »).</p>
          <button onClick={() => input.current?.click()} className="mt-1 text-[11px] font-bold text-link hover:underline">
            ou choisir les fichiers
          </button>
          <input
            ref={input}
            type="file"
            multiple
            accept="application/pdf,image/*"
            className="hidden"
            onChange={(e) => {
              void bulk([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
        </div>
      )}
    </div>
  );
}

/* ---------- Entretiens ---------- */

function InterviewsTab({
  interviews,
  canCreate,
  isSelf,
  employee,
  due,
  creating,
  onCreate,
  onOpen,
}: {
  interviews: InterviewSummary[];
  canCreate: boolean;
  isSelf: boolean;
  employee: boolean;
  due: Date | null;
  creating: InterviewKind | null;
  onCreate: (k: InterviewKind) => void;
  onOpen: (id: string) => void;
}) {
  const [now] = useState(() => Date.now());
  const year = new Date(now).getFullYear();
  const annualThisYear = interviews.find((i) => i.kind === "annuel" && i.year === year);
  const proOpen = interviews.find((i) => i.kind === "pro" && i.status !== "done");
  const years = [...new Set(interviews.map((i) => i.year))].sort((a, b) => b - a);
  return (
    <div className="space-y-6">
      {canCreate && (
        <div className="grid gap-3 md:grid-cols-2">
          <CreateCard
            emoji="🎯"
            title={`Entretien annuel ${year}`}
            text={annualThisYear ? `Déjà commencé — ${annualThisYear.status === "done" ? "signé" : "en cours"}.` : "Bilan de l'année, objectifs, compétences, formations. Les objectifs fixés l'an dernier sont repris."}
            action={annualThisYear ? "Ouvrir" : "Commencer l'entretien"}
            busy={creating === "annuel"}
            onClick={() => (annualThisYear ? onOpen(annualThisYear.id) : onCreate("annuel"))}
            tone="from-navy to-[#2F52B0]"
          />
          <CreateCard
            emoji="🧭"
            title="Entretien professionnel"
            text={
              proOpen
                ? "Un entretien professionnel est en cours."
                : due
                  ? `Tous les 2 ans. Prochain dû : ${due.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}${due.getTime() < now ? " (dépassé)" : ""}.`
                  : "Perspectives d'évolution, formations, projets. À mener tous les 2 ans."
            }
            action={proOpen ? "Ouvrir" : "Commencer l'entretien"}
            busy={creating === "pro"}
            onClick={() => (proOpen ? onOpen(proOpen.id) : onCreate("pro"))}
            tone="from-[#0E7490] to-[#2C7A5B]"
          />
        </div>
      )}
      {!canCreate && !interviews.length && (
        <Empty
          emoji="💬"
          title="Aucun entretien pour l'instant"
          text={isSelf ? "Quand votre N+1 vous enverra un compte rendu, il apparaîtra ici pour que vous le signiez." : employee ? "Les entretiens sont menés par le N+1." : "Les entretiens concernent les salariés."}
        />
      )}
      {years.map((y) => (
        <section key={y}>
          <p className={`${kicker} mb-2`}>{y}</p>
          <div className="grid gap-3 lg:grid-cols-2">
            {interviews
              .filter((i) => i.year === y)
              .map((i) => (
                <div
                  key={i.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpen(i.id)}
                  onKeyDown={(e) => e.key === "Enter" && onOpen(i.id)}
                  className="group flex cursor-pointer flex-col gap-3 rounded-card border border-line bg-card p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-[0_14px_34px_rgba(11,29,60,0.10)]"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-btn bg-panel text-2xl transition-transform group-hover:scale-105">{i.kind === "annuel" ? "🎯" : "🧭"}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-extrabold text-ink">{KIND_LABELS[i.kind]}</p>
                      <p className="truncate text-[11px] text-ink-4">{[i.type, i.interviewDate && fmtDay(i.interviewDate), i.interviewerName && `avec ${i.interviewerName}`].filter(Boolean).join(" · ")}</p>
                    </div>
                    <StatusPill status={i.status} />
                  </div>
                  <div className="flex items-center justify-between">
                    <Steps status={i.status} compact />
                    {i.status === "done" ? (
                      <a href={`/api/hr/interview-pdf?id=${i.id}`} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()} className="flex items-center gap-1 text-[11px] font-bold text-link hover:underline">
                        <FileDown size={12} /> PDF signé
                      </a>
                    ) : (
                      <span className="text-[11px] font-bold text-link opacity-0 transition group-hover:opacity-100">Ouvrir →</span>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function CreateCard({ emoji, title, text, action, onClick, busy, tone }: { emoji: string; title: string; text: string; action: string; onClick: () => void; busy: boolean; tone: string }) {
  return (
    <div className={`relative overflow-hidden rounded-panel bg-gradient-to-br ${tone} p-5 text-white`}>
      <span className="pointer-events-none absolute -right-4 -top-6 text-[96px] opacity-15">{emoji}</span>
      <p className="text-3xl">{emoji}</p>
      <p className="mt-2 text-lg font-extrabold">{title}</p>
      <p className="mt-1 max-w-sm text-[12px] text-white/80">{text}</p>
      <button onClick={onClick} disabled={busy} className="mt-4 flex items-center gap-1.5 rounded-btn bg-white px-4 py-2 text-xs font-extrabold text-navy shadow-sm transition hover:scale-[1.02] disabled:opacity-60">
        {busy && <Loader2 size={13} className="animate-spin" />} {action}
      </button>
    </div>
  );
}

function Empty({ emoji, title, text }: { emoji: string; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-card border border-dashed border-line-strong px-6 py-12 text-center">
      <span className="text-4xl">{emoji}</span>
      <p className="text-sm font-extrabold text-ink-2">{title}</p>
      <p className="max-w-sm text-xs text-ink-4">{text}</p>
    </div>
  );
}

/* ---------- Dialogues ---------- */

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(6,14,28,0.45)] p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div onMouseDown={(e) => e.stopPropagation()} className="flex max-h-[90vh] w-full max-w-[520px] flex-col overflow-hidden rounded-modal bg-card shadow-modal">
        <div className="flex items-center gap-2 border-b border-line px-5 py-4">
          <p className="flex-1 text-base font-extrabold text-ink">{title}</p>
          <button onClick={onClose} aria-label="Fermer" className="rounded-full p-1 text-ink-3 hover:bg-hover">
            <X size={16} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

function UploadDialog({
  personId,
  preset,
  rights,
  onClose,
  onDone,
}: {
  personId: string;
  preset: { category: DocCategory; kind?: string; year?: number; month?: number };
  rights: Dossier["rights"];
  onClose: () => void;
  onDone: () => void;
}) {
  const now = new Date();
  const [category, setCategory] = useState<DocCategory>(preset.category);
  const [kind, setKind] = useState(preset.kind ?? "cni");
  const [title, setTitle] = useState("");
  const [year, setYear] = useState(preset.year ?? now.getFullYear());
  const [month, setMonth] = useState(preset.month ?? (now.getMonth() === 0 ? 12 : now.getMonth()));
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const categories = (
    [
      ["permanent", "Document permanent", rights.uploadPermanent],
      ["paie", "Fiche de paie", rights.uploadPay],
      ["autre", "Autre document", rights.uploadOther],
    ] as const
  ).filter(([, , ok]) => ok);

  const pick = (list: File[]) => {
    setFiles(list);
    if (category === "paie" && list[0]) {
      const g = guessMonth(list[0].name);
      if (g) {
        setYear(g.year);
        setMonth(g.month);
      }
    }
  };

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      for (const f of files)
        await uploadOne(personId, f, {
          category,
          kind: category === "permanent" ? kind : null,
          title: files.length === 1 ? title || (category === "permanent" ? kindLabel(kind) : "") : "",
          year,
          month: category === "paie" ? month : null,
        });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Envoi impossible.");
      setBusy(false);
    }
  };

  return (
    <Modal title="Ajouter au dossier" onClose={onClose}>
      <div className="space-y-4">
        {categories.length > 1 && (
          <div className="flex rounded-btn border border-line bg-panel p-0.5 text-xs font-bold">
            {categories.map(([id, label]) => (
              <button key={id} onClick={() => setCategory(id)} className={`flex-1 rounded-[9px] px-3 py-1.5 ${category === id ? "bg-navy text-white" : "text-ink-3 hover:text-ink"}`}>
                {label}
              </button>
            ))}
          </div>
        )}
        {category === "permanent" && (
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {PERMANENT_KINDS.map((k) => (
              <button
                key={k.key}
                onClick={() => setKind(k.key)}
                className={`flex items-center gap-2 rounded-btn border px-2.5 py-2 text-left text-[12px] font-semibold transition ${kind === k.key ? "border-navy bg-sel-bg text-ink" : "border-line text-ink-3 hover:border-line-strong"}`}
              >
                <span className="text-base">{k.emoji}</span> {k.label}
              </button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          {category === "paie" && (
            <Field label="Mois">
              <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className={inputCls}>
                {MONTHS_LONG.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Année">
            <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value) || year)} className={inputCls} />
          </Field>
          {category !== "paie" && files.length <= 1 && (
            <Field label="Intitulé (facultatif)">
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={category === "permanent" ? `${kindEmoji(kind)} ${kindLabel(kind)}` : "Nom du fichier"} className={inputCls} />
            </Field>
          )}
        </div>
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            pick([...e.dataTransfer.files]);
          }}
          onClick={() => input.current?.click()}
          className="flex cursor-pointer flex-col items-center gap-1 rounded-card border-2 border-dashed border-line-strong px-4 py-7 text-center transition hover:border-link hover:bg-sel-bg/40"
        >
          <Upload size={20} className="text-ink-4" />
          {files.length ? (
            <p className="text-sm font-bold text-ink-2">{files.map((f) => f.name).join(", ")}</p>
          ) : (
            <>
              <p className="text-sm font-bold text-ink-2">Glissez le fichier ici</p>
              <p className="text-[11px] text-ink-4">ou cliquez pour le choisir · PDF ou photo · 25 Mo max</p>
            </>
          )}
          <input ref={input} type="file" multiple={category !== "paie"} accept="application/pdf,image/*" className="hidden" onChange={(e) => pick([...(e.target.files ?? [])])} />
        </div>
        {category === "paie" && <p className="text-[11px] text-ink-4">La personne est prévenue dès que sa fiche de paie est disponible.</p>}
        {error && <p className="rounded-btn bg-bad-bg px-3 py-2 text-xs text-bad">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="rounded-btn px-3 py-2 text-xs font-semibold text-ink-3 hover:bg-hover">
            Annuler
          </button>
          <button disabled={!files.length || busy} onClick={() => void send()} className="flex items-center gap-1.5 rounded-btn bg-navy px-4 py-2 text-xs font-bold text-white hover:bg-navy-600 disabled:opacity-50">
            {busy && <Loader2 size={13} className="animate-spin" />} Ajouter
          </button>
        </div>
      </div>
    </Modal>
  );
}

function ProfileDialog({ personId, name, initial, onClose, onSaved }: { personId: string; name: string; initial: HrProfile; onClose: () => void; onSaved: () => void }) {
  const [p, setP] = useState<HrProfile>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof HrProfile, v: string) => setP((x) => ({ ...x, [k]: v }));
  return (
    <Modal title={`Fiche de ${name}`} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Field label="Poste occupé">
            <input value={p.jobTitle} onChange={(e) => set("jobTitle", e.target.value)} className={inputCls} />
          </Field>
        </div>
        <div className="col-span-2">
          <Field label="Direction">
            <input list="hr-directions-profile" value={p.direction} onChange={(e) => set("direction", e.target.value)} className={inputCls} />
            <datalist id="hr-directions-profile">
              {DIRECTIONS.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </Field>
        </div>
        <Field label="Poste depuis le">
          <input type="date" value={p.jobSince} onChange={(e) => set("jobSince", e.target.value)} className={inputCls} />
        </Field>
        <Field label="Date d'arrivée">
          <input type="date" value={p.hiredOn} onChange={(e) => set("hiredOn", e.target.value)} className={inputCls} />
        </Field>
        <Field label="Catégorie">
          <select value={p.category} onChange={(e) => set("category", e.target.value)} className={inputCls}>
            <option value="">—</option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Catégorie depuis le">
          <input type="date" value={p.categorySince} onChange={(e) => set("categorySince", e.target.value)} className={inputCls} />
        </Field>
        <div className="col-span-2">
          <Field label="Contrat">
            <div className="flex flex-wrap gap-1.5">
              {CONTRACT_TYPES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => set("contractType", p.contractType === c ? "" : c)}
                  className={`rounded-full border px-3 py-1 text-[12px] font-semibold ${p.contractType === c ? "border-navy bg-navy text-white" : "border-line text-ink-3 hover:border-line-strong"}`}
                >
                  {c}
                </button>
              ))}
            </div>
          </Field>
        </div>
      </div>
      {error && <p className="mt-3 rounded-btn bg-bad-bg px-3 py-2 text-xs text-bad">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onClose} className="rounded-btn px-3 py-2 text-xs font-semibold text-ink-3 hover:bg-hover">
          Annuler
        </button>
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await saveHrProfile(personId, p);
            setBusy(false);
            if (!r.ok) return setError(r.error);
            onSaved();
          }}
          className="flex items-center gap-1.5 rounded-btn bg-navy px-4 py-2 text-xs font-bold text-white hover:bg-navy-600 disabled:opacity-50"
        >
          {busy && <Loader2 size={13} className="animate-spin" />} Enregistrer
        </button>
      </div>
    </Modal>
  );
}
