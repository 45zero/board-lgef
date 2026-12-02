"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Check, CloudUpload, FileDown, Loader2, MessageSquareWarning, Plus, RotateCcw, Send, ShieldCheck, Trash2, X } from "lucide-react";
import { deleteInterview, getInterview, recallInterview, requestInterviewChanges, saveInterview, sendInterview, signInterview } from "@/app/actions/hr";
import { unwrap } from "@/lib/board/actionResult";
import {
  ANNUAL_TYPES,
  CATEGORIES,
  DIRECTIONS,
  KIND_LABELS,
  PRO_NATURES,
  emptyIdentity,
  rowsOf,
  sectionProgress,
  sectionsOf,
  textOf,
  themesOf,
  type Column,
  type Field as FormField,
  type Identity,
  type InterviewData,
  type Row,
} from "@/lib/hr/forms";
import type { InterviewFull, Signature } from "@/lib/hr/types";
import { AutoText, Chips, EmojiScale, Field, SignaturePad, Steps, inputCls, kicker, useToast } from "@/components/board/hr/ui";

// Compte rendu d'entretien : saisie par le N+1 (enregistrement automatique), relecture + commentaire +
// signature par le salarié, contresignature du N+1. Rubriques : src/lib/hr/forms.ts.

type SaveState = "idle" | "dirty" | "saving" | "saved" | "error";

const hasValue = (r: Row) => Object.values(r).some((x) => typeof x === "string" && x.trim());

export function InterviewEditor({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const [iv, setIv] = useState<InterviewFull | null>(null);
  const [data, setData] = useState<InterviewData>({});
  const [dates, setDates] = useState<{ interviewDate: string; convocationDate: string; year: number }>({ interviewDate: "", convocationDate: "", year: new Date().getFullYear() });
  const [save, setSave] = useState<SaveState>("idle");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const scroller = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const fresh = unwrap(await getInterview(id));
      setIv(fresh);
      setData(fresh.data ?? {});
      setDates({ interviewDate: fresh.interviewDate ?? "", convocationDate: fresh.convocationDate ?? "", year: fresh.year });
      setSave("idle");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Entretien indisponible.");
    }
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement réseau, état posé après la réponse
    void load();
  }, [load]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);

  const canEdit = !!iv?.rights.edit;
  const canEmployee = !!iv?.rights.employee;
  const writable = canEdit || canEmployee;

  // Enregistrement automatique, 0,9 s après la dernière frappe.
  const latest = useRef({ data, dates });
  useEffect(() => {
    latest.current = { data, dates };
  }, [data, dates]);
  const { show } = toast;
  const flush = useCallback(async () => {
    if (!writable) return true;
    setSave("saving");
    const { data: d, dates: ds } = latest.current;
    const r = await saveInterview(id, { data: d, interviewDate: ds.interviewDate || null, convocationDate: ds.convocationDate || null, year: ds.year });
    if (!r.ok) {
      setSave("error");
      show(r.error);
      return false;
    }
    setSave("saved");
    return true;
  }, [id, writable, show]);
  useEffect(() => {
    if (save !== "dirty") return;
    const t = window.setTimeout(() => void flush(), 900);
    return () => window.clearTimeout(t);
  }, [save, data, dates, flush]);

  const patch = (key: string, value: unknown) => {
    setData((d) => ({ ...d, [key]: value }));
    setSave("dirty");
  };
  const patchIdentity = (key: keyof Identity, value: string) => {
    setData((d) => ({ ...d, identity: { ...emptyIdentity(), ...(d.identity ?? {}), [key]: value } }));
    setSave("dirty");
  };
  const patchDates = (p: Partial<typeof dates>) => {
    setDates((d) => ({ ...d, ...p }));
    setSave("dirty");
  };

  const sections = useMemo(() => (iv ? sectionsOf(iv.kind) : []), [iv]);
  const progress = useMemo(() => {
    const all = sections.map((s) => sectionProgress(s, data));
    const total = all.reduce((n, p) => n + p.total, 0);
    return total ? Math.round((all.reduce((n, p) => n + p.done, 0) / total) * 100) : 0;
  }, [sections, data]);

  const act = async (label: string, fn: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) => {
    setBusy(label);
    if (!(await flush())) return setBusy(null);
    const r = await fn();
    setBusy(null);
    if (!r.ok) return show(r.error);
    onChanged();
    if (after) after();
    else await load();
  };

  if (!iv) {
    return (
      <Shell onClose={onClose}>
        <div className="flex flex-1 items-center justify-center text-sm text-ink-4">{error ?? <Loader2 size={20} className="animate-spin" />}</div>
      </Shell>
    );
  }

  const identity: Identity = { ...emptyIdentity(), ...(data.identity ?? {}) };
  const goTo = (sid: string) => scroller.current?.querySelector(`#sec-${sid}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const firstName = iv.personName.split(" ")[0];

  return (
    <Shell onClose={onClose}>
      {/* Barre du haut */}
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-card px-5 py-3">
        <button onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full border border-line text-ink-3 hover:bg-hover" aria-label="Retour">
          <ArrowLeft size={16} />
        </button>
        <div className="min-w-0 flex-1">
          <p className={kicker}>
            {KIND_LABELS[iv.kind]} · {iv.year}
          </p>
          <p className="truncate text-lg font-extrabold text-ink">{iv.personName}</p>
        </div>
        <div className="hidden lg:block">
          <Steps status={iv.status} />
        </div>
        <SaveBadge state={save} writable={writable} />
        {iv.status !== "draft" && (
          <a href={`/api/hr/interview-pdf?id=${iv.id}`} target="_blank" rel="noopener" className="flex items-center gap-1.5 rounded-btn border border-line px-3 py-2 text-xs font-semibold text-ink-2 hover:bg-hover">
            <FileDown size={14} /> PDF
          </a>
        )}
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Sommaire */}
        <nav className="hidden w-[250px] shrink-0 flex-col gap-1 overflow-y-auto border-r border-line bg-card/50 p-3 md:flex">
          <div className="mb-2 rounded-card border border-line bg-card p-3">
            <div className="flex items-center justify-between text-[11px] font-bold text-ink-3">
              <span>Avancement</span>
              <span className="text-ink">{progress}%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-track">
              <div className="h-full rounded-full bg-gradient-to-r from-navy to-link transition-all duration-500" style={{ width: `${progress}%` }} />
            </div>
          </div>
          <NavItem emoji="🪪" label="Identité" onClick={() => goTo("identite")} done />
          {sections.map((s) => {
            const p = sectionProgress(s, data);
            return <NavItem key={s.id} emoji={s.emoji} label={s.title} onClick={() => goTo(s.id)} done={p.total > 0 && p.done === p.total} partial={p.done > 0 && p.done < p.total} />;
          })}
          <NavItem emoji="🖋️" label="Signatures" onClick={() => goTo("signatures")} done={iv.status === "done"} />
        </nav>

        {/* Contenu */}
        <div ref={scroller} className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[860px] space-y-5 px-4 py-6 pb-24 sm:px-8">
            {iv.changeRequest && iv.status === "draft" && canEdit && (
              <div className="flex gap-3 rounded-card border border-warn/40 bg-warn-bg p-4">
                <MessageSquareWarning size={18} className="mt-0.5 shrink-0 text-warn" />
                <div>
                  <p className="text-sm font-bold text-warn">Modification demandée par {iv.personName}</p>
                  <p className="mt-0.5 whitespace-pre-wrap text-sm text-ink-2">{iv.changeRequest}</p>
                </div>
              </div>
            )}
            {canEmployee && (
              <div className="flex gap-3 rounded-card border border-link/30 bg-sel-bg p-4">
                <span className="text-2xl">👋</span>
                <div>
                  <p className="text-sm font-bold text-ink">À vous : relisez votre compte rendu</p>
                  <p className="mt-0.5 text-sm text-ink-3">
                    Ajoutez votre commentaire en bas de page puis signez. Si quelque chose ne vous convient pas, demandez une modification à {iv.interviewerName ?? "votre N+1"}.
                  </p>
                </div>
              </div>
            )}
            {iv.status === "done" && (
              <div className="flex items-center gap-3 rounded-card border border-good/40 bg-good-bg p-4">
                <span className="text-2xl">🎉</span>
                <p className="flex-1 text-sm font-bold text-good">Entretien signé par les deux parties, rangé dans le dossier {iv.year}.</p>
              </div>
            )}

            {/* Identité */}
            <Card id="identite" emoji="🪪" title="Entretien & identité">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-3">
                  <Field label={iv.kind === "annuel" ? "Type d'entretien" : "Nature de l'entretien"}>
                    <Chips options={iv.kind === "annuel" ? ANNUAL_TYPES : PRO_NATURES} value={textOf(data, "type")} onChange={(v) => patch("type", v)} disabled={!canEdit} />
                  </Field>
                </div>
                <Field label="Date de l'entretien">
                  <input type="date" disabled={!canEdit} value={dates.interviewDate} onChange={(e) => patchDates({ interviewDate: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Date de la convocation">
                  <input type="date" disabled={!canEdit} value={dates.convocationDate} onChange={(e) => patchDates({ convocationDate: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Rangé dans l'année">
                  <input type="number" disabled={!canEdit} value={dates.year} onChange={(e) => patchDates({ year: Number(e.target.value) || dates.year })} className={inputCls} />
                </Field>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <div className="rounded-card border border-line bg-panel/60 p-4">
                  <p className={`${kicker} mb-3`}>Le collaborateur</p>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Nom">
                      <input disabled={!canEdit} value={identity.lastName} onChange={(e) => patchIdentity("lastName", e.target.value)} className={inputCls} />
                    </Field>
                    <Field label="Prénom">
                      <input disabled={!canEdit} value={identity.firstName} onChange={(e) => patchIdentity("firstName", e.target.value)} className={inputCls} />
                    </Field>
                    <div className="col-span-2">
                      <Field label="Direction">
                        <input list="hr-directions" disabled={!canEdit} value={identity.direction} onChange={(e) => patchIdentity("direction", e.target.value)} className={inputCls} />
                      </Field>
                    </div>
                    <div className="col-span-2">
                      <Field label="Poste occupé">
                        <input disabled={!canEdit} value={identity.jobTitle} onChange={(e) => patchIdentity("jobTitle", e.target.value)} className={inputCls} />
                      </Field>
                    </div>
                    {iv.kind === "pro" && (
                      <>
                        <Field label="Poste depuis le">
                          <input type="date" disabled={!canEdit} value={identity.jobSince} onChange={(e) => patchIdentity("jobSince", e.target.value)} className={inputCls} />
                        </Field>
                        <Field label="Responsable">
                          <input disabled={!canEdit} value={identity.managerName} onChange={(e) => patchIdentity("managerName", e.target.value)} className={inputCls} />
                        </Field>
                        <Field label="Catégorie">
                          <Chips options={CATEGORIES} value={identity.category} onChange={(v) => patchIdentity("category", v)} disabled={!canEdit} />
                        </Field>
                        <Field label="Catégorie depuis le">
                          <input type="date" disabled={!canEdit} value={identity.categorySince} onChange={(e) => patchIdentity("categorySince", e.target.value)} className={inputCls} />
                        </Field>
                      </>
                    )}
                  </div>
                </div>
                <div className="rounded-card border border-line bg-panel/60 p-4">
                  <p className={`${kicker} mb-3`}>{iv.kind === "annuel" ? "Le supérieur hiérarchique" : "Personne qui conduit l'entretien"}</p>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Nom">
                      <input disabled={!canEdit} value={identity.interviewerLastName} onChange={(e) => patchIdentity("interviewerLastName", e.target.value)} className={inputCls} />
                    </Field>
                    <Field label="Prénom">
                      <input disabled={!canEdit} value={identity.interviewerFirstName} onChange={(e) => patchIdentity("interviewerFirstName", e.target.value)} className={inputCls} />
                    </Field>
                    <div className="col-span-2">
                      <Field label="Poste occupé">
                        <input disabled={!canEdit} value={identity.interviewerJobTitle} onChange={(e) => patchIdentity("interviewerJobTitle", e.target.value)} className={inputCls} />
                      </Field>
                    </div>
                  </div>
                </div>
              </div>
              <datalist id="hr-directions">
                {DIRECTIONS.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </Card>

            {sections.map((s) => (
              <Card key={s.id} id={s.id} emoji={s.emoji} title={s.title} subtitle={s.subtitle} progress={sectionProgress(s, data)}>
                <div className="space-y-5">
                  {s.fields.map((f) => {
                    const mine = f.kind === "text" && !!f.employee;
                    return <FieldBlock key={f.key} field={f} data={data} onChange={patch} editable={mine ? canEmployee : canEdit} highlight={mine && canEmployee} />;
                  })}
                </div>
              </Card>
            ))}

            <Card id="signatures" emoji="🖋️" title="Signatures">
              <SignatureBlock
                iv={iv}
                busy={busy}
                onSign={(png) => void act("sign", () => signInterview(iv.id, png))}
                onRequest={(msg) => void act("request", () => requestInterviewChanges(iv.id, msg), onClose)}
              />
            </Card>
          </div>
        </div>
      </div>

      {/* Actions du N+1 */}
      {(canEdit || (iv.status === "employee" && !canEmployee)) && (
        <footer className="flex flex-wrap items-center gap-2 border-t border-line bg-card px-5 py-3">
          {iv.rights.delete && (
            <button
              disabled={!!busy}
              onClick={() => {
                if (window.confirm("Supprimer ce brouillon d'entretien ?")) void act("delete", () => deleteInterview(iv.id), onClose);
              }}
              className="flex items-center gap-1.5 rounded-btn px-3 py-2 text-xs font-semibold text-bad hover:bg-bad-bg disabled:opacity-50"
            >
              <Trash2 size={14} /> Supprimer
            </button>
          )}
          <span className="flex-1" />
          {canEdit && (
            <>
              <span className="hidden text-xs text-ink-4 sm:inline">Entretien mené ? Envoyez-le : {firstName} le relira et le signera.</span>
              <button
                disabled={!!busy}
                onClick={() => void act("send", () => sendInterview(iv.id))}
                className="flex items-center gap-2 rounded-btn bg-navy px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-navy-600 disabled:opacity-50"
              >
                {busy === "send" ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Envoyer à {firstName} pour signature
              </button>
            </>
          )}
          {iv.status === "employee" && !canEmployee && (
            <>
              <span className="text-xs text-ink-4">En attente de la signature de {iv.personName}.</span>
              <button
                disabled={!!busy}
                onClick={() => void act("recall", () => recallInterview(iv.id))}
                className="flex items-center gap-1.5 rounded-btn border border-line px-3 py-2 text-xs font-semibold text-ink-2 hover:bg-hover disabled:opacity-50"
              >
                <RotateCcw size={13} /> Reprendre pour modifier
              </button>
            </>
          )}
        </footer>
      )}
      {toast.node}
    </Shell>
  );
}

function Shell({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[80] flex bg-[rgba(6,14,28,0.55)] backdrop-blur-sm sm:p-4" onMouseDown={onClose}>
      <div onMouseDown={(e) => e.stopPropagation()} className="mx-auto flex h-full w-full max-w-[1240px] flex-col overflow-hidden bg-panel shadow-modal sm:rounded-sheet">
        {children}
      </div>
    </div>
  );
}

function SaveBadge({ state, writable }: { state: SaveState; writable: boolean }) {
  if (!writable)
    return (
      <span className="flex items-center gap-1 rounded-full bg-chip-bg px-2.5 py-1 text-[11px] font-semibold text-ink-3">
        <ShieldCheck size={12} /> Lecture seule
      </span>
    );
  const map: Record<SaveState, { icon: React.ReactNode; text: string; cls: string }> = {
    idle: { icon: <Check size={12} />, text: "À jour", cls: "text-ink-4" },
    dirty: { icon: <CloudUpload size={12} />, text: "Modifications…", cls: "text-ink-3" },
    saving: { icon: <Loader2 size={12} className="animate-spin" />, text: "Enregistrement…", cls: "text-ink-3" },
    saved: { icon: <Check size={12} />, text: "Enregistré", cls: "text-good" },
    error: { icon: <AlertTriangle size={12} />, text: "Non enregistré", cls: "text-bad" },
  };
  const m = map[state];
  return (
    <span className={`flex items-center gap-1 text-[11px] font-semibold ${m.cls}`}>
      {m.icon} {m.text}
    </span>
  );
}

function NavItem({ emoji, label, onClick, done, partial }: { emoji: string; label: string; onClick: () => void; done?: boolean; partial?: boolean }) {
  return (
    <button onClick={onClick} className="group flex items-center gap-2.5 rounded-btn px-2.5 py-2 text-left text-[12px] font-semibold text-ink-2 transition-colors hover:bg-card">
      <span className="text-base leading-none transition-transform group-hover:scale-110">{emoji}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className={`h-2 w-2 shrink-0 rounded-full ${done ? "bg-good" : partial ? "bg-warn" : "bg-line-strong"}`} />
    </button>
  );
}

function Card({ id, emoji, title, subtitle, progress, children }: { id: string; emoji: string; title: string; subtitle?: string; progress?: { done: number; total: number }; children: React.ReactNode }) {
  return (
    <section id={`sec-${id}`} className="scroll-mt-4 rounded-panel border border-line bg-card p-5 sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-panel text-xl">{emoji}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[14px] font-extrabold uppercase tracking-wide text-ink">{title}</h2>
          {subtitle && <p className="text-xs text-ink-4">{subtitle}</p>}
        </div>
        {progress && progress.total > 0 && (
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${progress.done === progress.total ? "bg-good-bg text-good" : "bg-chip-bg text-ink-4"}`}>
            {progress.done}/{progress.total}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

function FieldBlock({ field, data, onChange, editable, highlight }: { field: FormField; data: InterviewData; onChange: (k: string, v: unknown) => void; editable: boolean; highlight?: boolean }) {
  if (field.kind === "text") {
    return (
      <div className={highlight ? "rounded-card border-2 border-link/40 bg-sel-bg/40 p-3" : ""}>
        <Field label={field.label} hint={field.hint}>
          <AutoText value={textOf(data, field.key)} onChange={(v) => onChange(field.key, v)} disabled={!editable} minRows={3} placeholder="Saisir…" />
        </Field>
      </div>
    );
  }
  if (field.kind === "yesno") {
    const v = textOf(data, field.key);
    return (
      <Field label={field.label}>
        <div className="flex gap-2">
          {[
            { value: "oui", label: "Oui", emoji: "👍" },
            { value: "non", label: "Non", emoji: "✏️" },
          ].map((o) =>
            !editable && v !== o.value ? null : (
              <button
                key={o.value}
                type="button"
                disabled={!editable}
                onClick={() => onChange(field.key, v === o.value ? "" : o.value)}
                className={`flex items-center gap-2 rounded-btn border px-4 py-2 text-sm font-bold transition-all ${v === o.value ? "border-navy bg-navy text-white" : "border-line bg-card text-ink-3 hover:border-line-strong"}`}
              >
                <span>{o.emoji}</span> {o.label}
              </button>
            )
          )}
          {!editable && !v && <span className="text-xs text-ink-4">—</span>}
        </div>
      </Field>
    );
  }
  if (field.kind === "table") {
    const stored = rowsOf(data, field.key);
    // En saisie : au moins autant de lignes que sur la fiche papier ; en lecture : les lignes remplies.
    const rows: Row[] = editable ? [...stored, ...Array.from({ length: Math.max(0, field.rows - stored.length) }, () => ({}))] : stored.filter(hasValue);
    const set = (i: number, key: string, value: string) => onChange(field.key, rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
    return (
      <div>
        {field.label && <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-ink-4">{field.label}</p>}
        <div className="space-y-2.5">
          {rows.length === 0 && <p className="text-xs text-ink-4">—</p>}
          {rows.map((r, i) => (
            <div key={i} className="group rounded-card border border-line bg-panel/50 p-3 transition-colors focus-within:border-navy/40 focus-within:bg-card">
              <div className="flex items-start gap-3">
                <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-card text-[11px] font-extrabold text-ink-3 ring-1 ring-line">{i + 1}</span>
                <div className="grid min-w-0 flex-1 gap-2.5">
                  {field.columns.map((c) => (
                    <CellInput key={c.key} column={c} value={r[c.key] ?? ""} onChange={(v) => set(i, c.key, v)} editable={editable} />
                  ))}
                </div>
                {editable && i >= field.rows && (
                  <button
                    type="button"
                    onClick={() => onChange(field.key, rows.filter((_, j) => j !== i))}
                    className="rounded-full p-1 text-ink-4 opacity-0 transition hover:bg-hover hover:text-bad group-hover:opacity-100"
                    aria-label="Retirer la ligne"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        {editable && (
          <button type="button" onClick={() => onChange(field.key, [...rows, {}])} className="mt-2 flex items-center gap-1.5 rounded-btn px-2 py-1.5 text-xs font-bold text-link hover:bg-sel-bg">
            <Plus size={13} /> {field.addLabel ?? "Ajouter une ligne"}
          </button>
        )}
      </div>
    );
  }
  // Thèmes à lignes fixes
  const values = themesOf(data, field.key);
  return (
    <div className="space-y-2.5">
      {field.themes.map((t) => {
        const row = values[t.key] ?? {};
        if (!editable && !hasValue(row)) {
          return (
            <div key={t.key} className="flex items-center justify-between rounded-card border border-line px-4 py-2.5">
              <span className="text-[13px] font-bold text-ink-2">{t.label}</span>
              <span className="text-xs text-ink-4">—</span>
            </div>
          );
        }
        return (
          <div key={t.key} className="rounded-card border border-line bg-panel/50 p-3.5 transition-colors focus-within:border-navy/40 focus-within:bg-card">
            <p className="mb-2.5 text-[13px] font-extrabold text-ink">{t.label}</p>
            <div className="grid gap-2.5">
              {field.columns.map((c) => (
                <CellInput key={c.key} column={c} value={row[c.key] ?? ""} onChange={(v) => onChange(field.key, { ...values, [t.key]: { ...row, [c.key]: v } })} editable={editable} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CellInput({ column, value, onChange, editable }: { column: Column; value: string; onChange: (v: string) => void; editable: boolean }) {
  const label = <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-ink-4">{column.label}</span>;
  if (column.type === "scale" && column.scale)
    return (
      <div>
        {label}
        <EmojiScale scale={column.scale} value={value} onChange={onChange} disabled={!editable} />
      </div>
    );
  if (column.type === "choice")
    return (
      <div>
        {label}
        <Chips options={column.options ?? []} value={value} onChange={onChange} disabled={!editable} />
      </div>
    );
  if (column.type === "longtext")
    return (
      <div>
        {label}
        <AutoText value={value} onChange={onChange} disabled={!editable} minRows={1} placeholder="…" />
      </div>
    );
  if (column.key === "title")
    return editable ? (
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={column.label}
        className="w-full border-0 border-b border-transparent bg-transparent pb-1 text-[14px] font-bold text-ink outline-none placeholder:font-semibold placeholder:text-ink-4 focus:border-navy"
      />
    ) : (
      <p className="text-[14px] font-bold text-ink">{value || "—"}</p>
    );
  return (
    <div>
      {label}
      {editable ? (
        <input type={column.type === "date" ? "date" : "text"} value={value} onChange={(e) => onChange(e.target.value)} className={inputCls} />
      ) : (
        <p className="text-[13px] text-ink-2">{(column.type === "date" && value ? new Date(`${value}T12:00:00`).toLocaleDateString("fr-FR") : value) || "—"}</p>
      )}
    </div>
  );
}

function SignatureBlock({ iv, busy, onSign, onRequest }: { iv: InterviewFull; busy: string | null; onSign: (png: string) => void; onRequest: (msg: string) => void }) {
  const [png, setPng] = useState<string | null>(null);
  const [read, setRead] = useState(false);
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState("");
  const mySign = iv.rights.employee || iv.rights.managerSign;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <SignatureCard title="Signature du collaborateur" sig={iv.employeeSignature} waiting={iv.status === "employee"} />
        <SignatureCard title={iv.kind === "annuel" ? "Signature du supérieur hiérarchique" : "Signature de la personne chargée de l'entretien"} sig={iv.managerSignature} waiting={iv.status === "manager"} />
      </div>
      {iv.status === "draft" && <p className="text-xs text-ink-4">Les signatures s&apos;ouvrent quand le compte rendu est envoyé au salarié.</p>}
      {mySign && (
        <div className="rounded-card border-2 border-navy/20 bg-panel/60 p-4">
          <p className="mb-2 text-sm font-extrabold text-ink">{iv.rights.employee ? "Votre signature" : "Votre contresignature"}</p>
          <SignaturePad onChange={setPng} />
          <label className="mt-3 flex items-start gap-2 text-[13px] text-ink-2">
            <input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} className="mt-0.5" />
            J&apos;ai lu le compte rendu{iv.rights.employee ? "" : " et la signature du collaborateur"} et je le signe électroniquement.
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {iv.rights.employee && !asking && (
              <button type="button" onClick={() => setAsking(true)} className="flex items-center gap-1.5 rounded-btn px-3 py-2 text-xs font-semibold text-ink-3 hover:bg-hover">
                <MessageSquareWarning size={14} /> Demander une modification
              </button>
            )}
            <span className="flex-1" />
            <button
              type="button"
              disabled={!png || !read || !!busy}
              onClick={() => png && onSign(png)}
              className="flex items-center gap-2 rounded-btn bg-good px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-40"
            >
              {busy === "sign" ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} strokeWidth={3} />} Signer
            </button>
          </div>
          {asking && (
            <div className="mt-3 space-y-2 rounded-card border border-warn/40 bg-warn-bg p-3">
              <AutoText value={msg} onChange={setMsg} placeholder="Qu'aimeriez-vous voir corrigé ?" minRows={2} />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAsking(false)} className="rounded-btn px-3 py-1.5 text-xs font-semibold text-ink-3 hover:bg-hover">
                  Annuler
                </button>
                <button type="button" disabled={!msg.trim() || !!busy} onClick={() => onRequest(msg)} className="rounded-btn bg-warn px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
                  {busy === "request" ? "Envoi…" : "Renvoyer au N+1"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SignatureCard({ title, sig, waiting }: { title: string; sig: Signature | null; waiting: boolean }) {
  return (
    <div className={`rounded-card border p-4 ${sig ? "border-good/40 bg-good-bg/40" : waiting ? "border-warn/40 bg-warn-bg/40" : "border-line bg-panel/40"}`}>
      <p className="text-[10px] font-bold uppercase tracking-wide text-ink-4">{title}</p>
      {sig ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- signature dessinée (PNG en data URL) */}
          <img src={sig.image} alt={`Signature de ${sig.name}`} className="my-2 h-16 w-auto max-w-full rounded-btn bg-white object-contain" />
          <p className="text-sm font-bold text-ink">{sig.name}</p>
          <p className="text-[11px] text-ink-3">Signé le {new Date(sig.signedAt).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}</p>
          <p className="mt-1 truncate font-mono text-[9px] text-ink-4" title={sig.hash}>
            Empreinte {sig.hash.slice(0, 20)}…
          </p>
        </>
      ) : (
        <p className="mt-3 flex items-center gap-1.5 text-sm text-ink-4">
          {waiting && <span className="h-2 w-2 animate-pulse rounded-full bg-warn" />}
          {waiting ? "En attente" : "—"}
        </p>
      )}
    </div>
  );
}
