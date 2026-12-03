"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, BarChart3, BellRing, ClipboardList, Inbox, Loader2, Pencil, Plus, Power, Search, Settings2, Trash2, X } from "lucide-react";
import {
  deleteSurvey,
  getSurveyInbox,
  getSurveyStats,
  listSurveyTargets,
  listSurveys,
  notifySurveyUser,
  saveSurvey,
  type SurveyInbox,
  type SurveyListItem,
  type PendingSurvey,
  type SurveyStatsData,
  type SurveyTarget,
} from "@/app/actions/hr-surveys";
import { unwrap } from "@/lib/board/actionResult";
import {
  AUDIENCE_LABELS,
  QUESTION_TYPES,
  RECURRENCE_LABELS,
  TEMPLATES,
  currentPeriod,
  isOpen,
  newQuestion,
  parisDay,
  periodLabel,
  type Audience,
  type Question,
  type Recurrence,
  type SurveyDraft,
} from "@/lib/hr/surveys";
import { PersonAvatar, inputCls, kicker, useToast } from "@/components/board/hr/ui";
import { AnswerList, LevelStyle, ScoreBadge } from "@/components/board/hr/surveyUi";
import { SurveyAnswerCard } from "@/components/board/hr/HrPulsePrompt";
import { SurveyStats } from "@/components/board/hr/SurveyStats";

// Effectif → « Enquêtes » : répondre (tout le monde), statistiques (Accès RH : tout l'effectif ;
// N+1 : son équipe), gérer les enquêtes (Accès RH : modèles, questions étoiles / smileys / choix /
// texte, récurrence, public, ouverture et clôture).

type View = "repondre" | "stats" | "gerer";

export function SurveysTab() {
  const [inbox, setInbox] = useState<SurveyInbox | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("repondre");
  const [refresh, setRefresh] = useState(0);

  const load = useCallback(async () => {
    try {
      setInbox(unwrap(await getSurveyInbox()));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible.");
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement réseau, état posé après la réponse
    void load();
  }, [load, refresh]);

  if (!inbox) return <div className="flex h-full items-center justify-center rounded-panel border border-line bg-card text-sm text-ink-4">{error ?? <Loader2 size={18} className="animate-spin" />}</div>;

  const views: { id: View; label: string; icon: typeof Inbox; show: boolean }[] = [
    { id: "repondre", label: inbox.pending.length ? `À remplir · ${inbox.pending.length}` : "Mes enquêtes", icon: Inbox, show: true },
    { id: "stats", label: "Statistiques", icon: BarChart3, show: inbox.isRh || inbox.hasReports },
    { id: "gerer", label: "Gérer", icon: Settings2, show: inbox.isRh },
  ];

  return (
    <section className="hr-levels flex h-full min-h-0 flex-col overflow-hidden rounded-panel border border-line bg-card">
      <LevelStyle />
      <header className="flex flex-wrap items-end gap-3 border-b border-line px-6 pb-4 pt-5 sm:px-7">
        <div className="min-w-0 flex-1">
          <p className={kicker}>Effectif · enquêtes de satisfaction</p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-tight text-ink">Le pouls de la Ligue</h1>
          <p className="mt-1 text-sm text-ink-3">Comment chacun se sent, en étoiles et en smileys, jour après jour.</p>
        </div>
        <div className="flex rounded-btn border border-line bg-panel p-0.5 text-xs font-semibold">
          {views
            .filter((v) => v.show)
            .map((v) => (
              <button key={v.id} onClick={() => setView(v.id)} className={`flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 ${view === v.id ? "bg-navy text-white" : "text-ink-3 hover:text-ink"}`}>
                <v.icon size={13} /> {v.label}
              </button>
            ))}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto bg-panel/40 px-6 py-5 sm:px-7">
        {view === "repondre" && <AnswerView inbox={inbox} onAnswered={() => setRefresh((n) => n + 1)} />}
        {view === "stats" && <StatsView canAll={inbox.isRh} canTeam={inbox.hasReports} />}
        {view === "gerer" && <ManageView />}
      </div>
    </section>
  );
}

/* ---------- Répondre ---------- */

function AnswerView({ inbox, onAnswered }: { inbox: SurveyInbox; onAnswered: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {inbox.pending.length > 0 ? (
        <div className="space-y-4">
          <p className={kicker}>À remplir maintenant</p>
          {inbox.pending.map((p) => (
            <SurveyAnswerCard key={`${p.survey.id}|${p.period}`} pending={p} framed={false} onDone={onAnswered} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-card border border-line bg-card px-6 py-12 text-center">
          <span className="text-[44px]">🎉</span>
          <p className="text-sm font-bold text-ink-2">Vous êtes à jour : aucune enquête à remplir.</p>
          <p className="text-xs text-ink-4">Une notification vous prévient quand les RH en lancent une.</p>
        </div>
      )}

      <div className="space-y-2">
        <p className={kicker}>Mes réponses</p>
        {inbox.history.length === 0 && inbox.anonymousDone.length === 0 ? (
          <p className="py-6 text-center text-xs text-ink-4">Pas encore de réponse.</p>
        ) : (
          inbox.history.map((h) => (
            <div key={h.id} className="overflow-hidden rounded-card border border-line bg-card">
              <button onClick={() => setOpen(open === h.id ? null : h.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-hover">
                <ClipboardList size={16} className="shrink-0 text-ink-4" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-bold text-ink">{h.surveyTitle}</p>
                  <p className="truncate text-[11px] text-ink-4 first-letter:uppercase">{h.periodLabel}</p>
                </div>
                <ScoreBadge score={h.score} size="sm" />
              </button>
              {open === h.id && (
                <div className="border-t border-line px-4 py-3">
                  <AnswerList questions={h.questions} answers={h.answers} compact />
                </div>
              )}
            </div>
          ))
        )}
        {inbox.anonymousDone.map((a) => (
          <div key={`${a.surveyId}|${a.period}`} className="flex items-center gap-3 rounded-card border border-dashed border-line-strong bg-card px-4 py-3">
            <span className="text-[16px]">🕶️</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-bold text-ink">{a.surveyTitle}</p>
              <p className="truncate text-[11px] text-ink-4 first-letter:uppercase">{a.periodLabel}</p>
            </div>
            <span className="text-[11px] text-ink-4">Répondu · anonyme, rien n&rsquo;est gardé à votre nom</span>
          </div>
        ))}
        <p className="pt-2 text-center text-[11px] text-ink-4">🔒 Les réponses aux enquêtes nominatives sont rangées dans votre dossier (vous, votre hiérarchie, les RH). Les enquêtes anonymes ne gardent aucun nom.</p>
      </div>
    </div>
  );
}

/* ---------- Statistiques ---------- */

function StatsView({ canAll, canTeam }: { canAll: boolean; canTeam: boolean }) {
  const [scope, setScope] = useState<"all" | "team">(canAll ? "all" : "team");
  const [data, setData] = useState<SurveyStatsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void getSurveyStats(scope).then((r) => {
      if (!alive) return;
      if (r.ok) setData(r.data);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
  }, [scope]);
  return (
    <div className="space-y-3">
      {canAll && canTeam && (
        <div className="flex w-fit rounded-btn border border-line bg-card p-0.5 text-xs font-semibold">
          {(["all", "team"] as const).map((s) => (
            <button key={s} onClick={() => setScope(s)} className={`rounded-[9px] px-3 py-1.5 ${scope === s ? "bg-navy text-white" : "text-ink-3 hover:text-ink"}`}>
              {s === "all" ? "Tout l'effectif" : "Mes N-1"}
            </button>
          ))}
        </div>
      )}
      {data && data.scope === scope ? (
        data.surveys.length === 0 ? (
          <p className="py-16 text-center text-sm text-ink-4">Aucune enquête pour l&rsquo;instant.</p>
        ) : (
          <SurveyStats key={scope} data={data} />
        )
      ) : (
        <div className="flex justify-center py-16 text-sm text-ink-4">{error ?? <Loader2 size={18} className="animate-spin" />}</div>
      )}
    </div>
  );
}

/* ---------- Gérer ---------- */

function statusOf(s: SurveyListItem, today: string) {
  if (!s.active) return { label: "Fermée", cls: "bg-chip-bg text-ink-3" };
  if (s.startsOn > today) return { label: "Programmée", cls: "bg-warn-bg text-warn" };
  if (s.endsOn && s.endsOn < today) return { label: "Terminée", cls: "bg-chip-bg text-ink-3" };
  return { label: "En cours", cls: "bg-good-bg text-good" };
}

function ManageView() {
  const [list, setList] = useState<SurveyListItem[] | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; draft: SurveyDraft; responses?: number } | null>(null);
  const [picking, setPicking] = useState(false);
  const [notifying, setNotifying] = useState<SurveyListItem | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [today] = useState(() => parisDay());
  const { show, node } = useToast();

  useEffect(() => {
    let alive = true;
    void listSurveys().then((r) => {
      if (!alive) return;
      setList(r.ok ? r.data : []);
      if (!r.ok) show(r.error);
    });
    return () => {
      alive = false;
    };
  }, [refresh, show]);

  const blank = (): SurveyDraft => ({ title: "", description: "", questions: [newQuestion("smileys")], audience: "salaries", recurrence: "once", startsOn: today, endsOn: null, active: true, anonymous: false });

  const toggle = async (s: SurveyListItem) => {
    const r = await saveSurvey(s.id, { ...s, active: !s.active });
    if (!r.ok) return show(r.error);
    show(s.active ? "Enquête fermée." : "Enquête rouverte.");
    setRefresh((n) => n + 1);
  };
  const remove = async (s: SurveyListItem) => {
    if (!window.confirm(`Supprimer « ${s.title} » et ses ${s.responses} réponse${s.responses > 1 ? "s" : ""} ? C'est définitif — pour l'arrêter sans rien perdre, fermez-la.`)) return;
    const r = await deleteSurvey(s.id);
    if (!r.ok) return show(r.error);
    setRefresh((n) => n + 1);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex items-center gap-3">
        <p className={`${kicker} flex-1`}>Enquêtes</p>
        <button onClick={() => setPicking(true)} className="flex items-center gap-2 rounded-btn bg-red px-4 py-2 text-[13px] font-bold text-white shadow-btn-red transition hover:scale-[1.02]">
          <Plus size={15} /> Nouvelle enquête
        </button>
      </div>

      {list === null ? (
        <div className="flex justify-center py-16">
          <Loader2 size={18} className="animate-spin text-ink-4" />
        </div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-line-strong bg-card px-6 py-14 text-center">
          <span className="text-[40px]">📊</span>
          <p className="text-sm font-bold text-ink-2">Lancez votre première enquête.</p>
          <p className="max-w-sm text-xs text-ink-4">La « Météo du jour » est un bon départ : un smiley par jour, et vous suivez le moral de l&rsquo;équipe en continu.</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((s) => {
            const st = statusOf(s, today);
            return (
              <div key={s.id} className="flex flex-col gap-3 rounded-card border border-line bg-card p-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-extrabold text-ink">{s.title}</p>
                    <p className="mt-0.5 text-[11px] text-ink-4">
                      {RECURRENCE_LABELS[s.recurrence]} · {AUDIENCE_LABELS[s.audience].toLowerCase()} · {s.questions.length} question{s.questions.length > 1 ? "s" : ""}
                    </p>
                  </div>
                  {s.anonymous && <span className="shrink-0 rounded-full bg-sel-bg px-2 py-0.5 text-[10px] font-bold text-navy" title="Réponses sans nom">🕶️ Anonyme</span>}
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {s.questions.slice(0, 6).map((q) => (
                    <span key={q.id} title={q.label} className="rounded-full bg-panel px-2 py-0.5 text-[11px] text-ink-3">
                      {QUESTION_TYPES.find((t) => t.type === q.type)?.emoji} {q.label.length > 28 ? `${q.label.slice(0, 28)}…` : q.label}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-2 border-t border-line pt-3 text-[11px] text-ink-4">
                  <span>
                    <b className="text-ink">{s.responses}</b> réponse{s.responses > 1 ? "s" : ""}
                  </span>
                  <span>· du {new Date(`${s.startsOn}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</span>
                  {s.endsOn && <span>au {new Date(`${s.endsOn}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</span>}
                  <span className="ml-auto flex gap-1">
                    <IconBtn title="Modifier" onClick={() => setEditing({ id: s.id, draft: { title: s.title, description: s.description, questions: s.questions, audience: s.audience, recurrence: s.recurrence, startsOn: s.startsOn, endsOn: s.endsOn, active: s.active, anonymous: s.anonymous }, responses: s.responses })}>
                      <Pencil size={13} />
                    </IconBtn>
                    <IconBtn title="Notifier une personne" onClick={() => setNotifying(s)}>
                      <BellRing size={13} />
                    </IconBtn>
                    <IconBtn title={s.active ? "Fermer" : "Rouvrir"} onClick={() => void toggle(s)}>
                      <Power size={13} className={s.active && isOpen(s, today) ? "text-good" : ""} />
                    </IconBtn>
                    <IconBtn title="Supprimer" onClick={() => void remove(s)}>
                      <Trash2 size={13} />
                    </IconBtn>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {picking && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4" onClick={() => setPicking(false)}>
          <div className="w-full max-w-2xl rounded-modal bg-card p-6 shadow-modal" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center">
              <h2 className="flex-1 text-lg font-extrabold text-ink">Partir d&rsquo;un modèle</h2>
              <button onClick={() => setPicking(false)} className="rounded-full p-1 text-ink-4 hover:bg-hover" aria-label="Fermer">
                <X size={18} />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {TEMPLATES.map((t) => (
                <button
                  key={t.key}
                  onClick={() => {
                    setPicking(false);
                    setEditing({ id: null, draft: { ...t.build(), startsOn: today, endsOn: null, active: true } });
                  }}
                  className="group flex flex-col gap-1 rounded-card border border-line p-4 text-left transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-card"
                >
                  <span className="text-[28px] transition-transform group-hover:scale-110">{t.emoji}</span>
                  <span className="text-[14px] font-extrabold text-ink">{t.title}</span>
                  <span className="text-[12px] text-ink-3">{t.text}</span>
                </button>
              ))}
              <button
                onClick={() => {
                  setPicking(false);
                  setEditing({ id: null, draft: blank() });
                }}
                className="flex flex-col gap-1 rounded-card border border-dashed border-line-strong p-4 text-left transition hover:border-navy"
              >
                <span className="text-[28px]">✏️</span>
                <span className="text-[14px] font-extrabold text-ink">Page blanche</span>
                <span className="text-[12px] text-ink-3">Vos propres questions, de zéro.</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {notifying && <NotifyDialog survey={notifying} onClose={() => setNotifying(null)} onSent={show} />}
      {editing && (
        <SurveyBuilder
          id={editing.id}
          initial={editing.draft}
          locked={(editing.responses ?? 0) > 0}
          today={today}
          onClose={() => setEditing(null)}
          onChanged={() => setRefresh((n) => n + 1)}
          onSaved={(msg) => {
            setEditing(null);
            show(msg);
            setRefresh((n) => n + 1);
          }}
        />
      )}
      {node}
    </div>
  );
}

function IconBtn({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button title={title} aria-label={title} onClick={onClick} className="rounded-btn border border-line p-1.5 text-ink-3 transition hover:border-line-strong hover:text-ink">
      {children}
    </button>
  );
}

/* ---------- Éditeur d'enquête ---------- */

const fieldLabel = "mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-ink-4";

function SurveyBuilder({
  id,
  initial,
  today,
  locked,
  onClose,
  onSaved,
  onChanged,
}: {
  id: string | null;
  initial: SurveyDraft;
  today: string;
  locked: boolean;
  onClose: () => void;
  onSaved: (msg: string) => void;
  onChanged: () => void;
}) {
  const [d, setD] = useState<SurveyDraft>(initial);
  // Enquête créée par « Tester sur moi » (fermée) : la suite l'enregistre au lieu d'en créer une autre.
  const [savedId, setSavedId] = useState<string | null>(id);
  const [preview, setPreview] = useState<PendingSurvey | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof SurveyDraft>(k: K, v: SurveyDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const setQ = (i: number, patch: Partial<Question>) => setD((x) => ({ ...x, questions: x.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) }));
  const move = (i: number, dir: -1 | 1) =>
    setD((x) => {
      const qs = [...x.questions];
      const j = i + dir;
      if (j < 0 || j >= qs.length) return x;
      [qs[i], qs[j]] = [qs[j], qs[i]];
      return { ...x, questions: qs };
    });

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = unwrap(await saveSurvey(savedId, d));
      onSaved(id ? "Enquête enregistrée." : r.notified ? `Enquête lancée : ${r.notified} personne${r.notified > 1 ? "s" : ""} prévenue${r.notified > 1 ? "s" : ""}.` : "Enquête créée.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
      setBusy(false);
    }
  };

  // « Tester sur moi » : enregistre (fermée si elle est nouvelle, sans notifier personne) puis ouvre la
  // vraie fenêtre de réponse en aperçu, sans rien enregistrer ni compter.
  const test = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = unwrap(await saveSurvey(savedId, id ? d : { ...d, active: false }));
      setSavedId(r.id);
      onChanged();
      setPreview({ survey: { ...d, id: r.id, createdAt: "" }, period: currentPeriod(d, today), periodLabel: periodLabel(d, currentPeriod(d, today)) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-stretch justify-center bg-black/45 p-0 sm:p-6" onClick={onClose}>
      {preview && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4" onClick={(e) => (e.stopPropagation(), setPreview(null))}>
          <div className="relative w-full max-w-lg overflow-hidden rounded-modal bg-card shadow-modal" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setPreview(null)} className="absolute right-3 top-3 z-10 rounded-full p-1.5 text-white/70 hover:bg-white/10 hover:text-white" aria-label="Fermer l'aperçu">
              <X size={18} />
            </button>
            <SurveyAnswerCard pending={preview} preview onDone={() => setPreview(null)} onLater={() => setPreview(null)} />
          </div>
        </div>
      )}
      <div className="flex w-full max-w-3xl flex-col overflow-hidden bg-card shadow-modal sm:rounded-modal" onClick={(e) => e.stopPropagation()}>
        <header className="flex items-center gap-3 border-b border-line px-6 py-4">
          <div className="min-w-0 flex-1">
            <p className={kicker}>{id ? "Modifier l'enquête" : "Nouvelle enquête"}</p>
            <input value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="Titre de l'enquête" className="mt-1 w-full bg-transparent text-[22px] font-extrabold text-ink outline-none placeholder:text-ink-4" />
          </div>
          <button onClick={onClose} className="rounded-full p-1.5 text-ink-4 hover:bg-hover" aria-label="Fermer">
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <textarea value={d.description} onChange={(e) => set("description", e.target.value)} rows={2} placeholder="Un mot d'introduction (facultatif)" className={`${inputCls} resize-none`} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className={fieldLabel}>Qui répond ?</span>
              <Pills<Audience> value={d.audience} onChange={(v) => set("audience", v)} items={Object.entries(AUDIENCE_LABELS) as [Audience, string][]} />
            </div>
            <div>
              <span className={fieldLabel}>À quelle fréquence ?</span>
              <Pills<Recurrence> value={d.recurrence} onChange={(v) => set("recurrence", v)} items={Object.entries(RECURRENCE_LABELS) as [Recurrence, string][]} />
            </div>
            <label className="block">
              <span className={fieldLabel}>Ouverture</span>
              <input type="date" value={d.startsOn} onChange={(e) => set("startsOn", e.target.value)} className={inputCls} />
            </label>
            <label className="block">
              <span className={fieldLabel}>Clôture (facultatif)</span>
              <input type="date" value={d.endsOn ?? ""} min={d.startsOn} onChange={(e) => set("endsOn", e.target.value || null)} className={inputCls} />
            </label>
          </div>

          <AnonymityToggle value={d.anonymous} locked={locked} onChange={(v) => set("anonymous", v)} />

          <div className="space-y-3">
            <span className={fieldLabel}>Questions</span>
            {d.questions.map((q, i) => (
              <div key={q.id} className="rounded-card border border-line bg-panel/50 p-3">
                <div className="flex items-start gap-2">
                  <span className="mt-2.5 w-6 shrink-0 font-mono text-[11px] text-ink-4">{String(i + 1).padStart(2, "0")}</span>
                  <div className="min-w-0 flex-1 space-y-2">
                    <input value={q.label} onChange={(e) => setQ(i, { label: e.target.value })} placeholder="Votre question…" className={`${inputCls} font-semibold`} />
                    <div className="flex flex-wrap items-center gap-1.5">
                      {QUESTION_TYPES.map((t) => (
                        <button
                          key={t.type}
                          onClick={() => setQ(i, { type: t.type, options: t.type === "choice" ? (q.options?.length ? q.options : ["", ""]) : undefined })}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${q.type === t.type ? "border-navy bg-navy text-white" : "border-line bg-card text-ink-3 hover:text-ink"}`}
                        >
                          {t.emoji} {t.label}
                        </button>
                      ))}
                      <label className="ml-auto flex items-center gap-1.5 text-[11px] font-semibold text-ink-3">
                        <input type="checkbox" checked={!!q.required} onChange={(e) => setQ(i, { required: e.target.checked })} /> Obligatoire
                      </label>
                    </div>
                    {q.type === "choice" && (
                      <div className="space-y-1.5">
                        {(q.options ?? []).map((o, k) => (
                          <div key={k} className="flex items-center gap-2">
                            <span className="h-3 w-3 shrink-0 rounded-full border-2 border-line-strong" />
                            <input value={o} onChange={(e) => setQ(i, { options: (q.options ?? []).map((x, m) => (m === k ? e.target.value : x)) })} placeholder={`Réponse ${k + 1}`} className={`${inputCls} py-1.5`} />
                            <button onClick={() => setQ(i, { options: (q.options ?? []).filter((_, m) => m !== k) })} className="text-ink-4 hover:text-bad" aria-label="Retirer la réponse">
                              <X size={14} />
                            </button>
                          </div>
                        ))}
                        <button onClick={() => setQ(i, { options: [...(q.options ?? []), ""] })} className="text-[12px] font-semibold text-link">
                          + Ajouter une réponse
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col gap-1">
                    <button onClick={() => move(i, -1)} disabled={i === 0} className="rounded p-1 text-ink-4 hover:text-ink disabled:opacity-30" aria-label="Monter">
                      <ArrowUp size={13} />
                    </button>
                    <button onClick={() => move(i, 1)} disabled={i === d.questions.length - 1} className="rounded p-1 text-ink-4 hover:text-ink disabled:opacity-30" aria-label="Descendre">
                      <ArrowDown size={13} />
                    </button>
                    <button onClick={() => set("questions", d.questions.filter((_, j) => j !== i))} className="rounded p-1 text-ink-4 hover:text-bad" aria-label="Supprimer la question">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              {QUESTION_TYPES.map((t) => (
                <button key={t.type} onClick={() => set("questions", [...d.questions, newQuestion(t.type)])} className="flex items-center gap-1.5 rounded-btn border border-dashed border-line-strong px-3 py-2 text-[12px] font-semibold text-ink-3 transition hover:border-navy hover:text-ink">
                  <Plus size={13} /> {t.emoji} {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <footer className="flex flex-wrap items-center gap-3 border-t border-line bg-panel/60 px-6 py-4">
          <p className="min-w-0 flex-1 text-[11px] text-ink-4">
            {id ? "Les réponses déjà reçues sont conservées." : savedId ? "Enregistrée fermée pour le test : « Lancer » l'ouvre et prévient le public." : d.startsOn <= today ? "À l'enregistrement, chaque personne concernée reçoit une notification." : "L'enquête s'ouvrira à la date choisie (invitation au lancement du board)."}
          </p>
          {error && <p className="w-full text-xs font-semibold text-bad">{error}</p>}
          <button onClick={onClose} className="rounded-btn px-3 py-2 text-[13px] font-semibold text-ink-3 hover:text-ink">
            Annuler
          </button>
          <button onClick={() => void test()} disabled={busy} className="flex items-center gap-1.5 rounded-btn border border-line bg-card px-3.5 py-2.5 text-[13px] font-bold text-ink-2 transition hover:border-line-strong hover:text-ink disabled:opacity-50" title="Voir la fenêtre exactement comme le public, sans notifier personne ni enregistrer votre réponse">
            🧪 Tester sur moi
          </button>
          <button onClick={save} disabled={busy} className="flex items-center gap-2 rounded-btn bg-red px-5 py-2.5 text-[13px] font-bold text-white shadow-btn-red transition hover:scale-[1.02] disabled:opacity-50">
            {busy && <Loader2 size={14} className="animate-spin" />}
            {id ? "Enregistrer" : "Lancer l'enquête"}
          </button>
        </footer>
      </div>
    </div>
  );
}

function Pills<T extends string>({ items, value, onChange }: { items: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map(([k, label]) => (
        <button key={k} onClick={() => onChange(k)} className={`rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${value === k ? "border-navy bg-navy text-white" : "border-line bg-card text-ink-3 hover:text-ink"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Choix nominative / anonyme, figé dès la première réponse (promesse faite aux répondants). */
function AnonymityToggle({ value, locked, onChange }: { value: boolean; locked: boolean; onChange: (v: boolean) => void }) {
  const options = [
    { v: false, emoji: "👤", title: "Nominative", text: "Chaque réponse est rangée dans le dossier du salarié, visible par lui, sa hiérarchie et les RH. Suivi individuel et points de vigilance." },
    { v: true, emoji: "🕶️", title: "Anonyme", text: "Aucun nom n'est enregistré, pas même pour les RH. Statistiques seulement, par groupes d'au moins 5 réponses ; rien dans les dossiers." },
  ];
  return (
    <div>
      <span className={fieldLabel}>Confidentialité{locked ? " · figée, des réponses ont été reçues" : ""}</span>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => {
          const on = value === o.v;
          return (
            <button
              key={String(o.v)}
              type="button"
              disabled={locked && !on}
              onClick={() => !locked && onChange(o.v)}
              aria-pressed={on}
              className={`flex gap-3 rounded-card border-2 p-3 text-left transition ${on ? "border-navy bg-sel-bg" : "border-line bg-card hover:border-line-strong"} ${locked && !on ? "cursor-not-allowed opacity-40" : ""} ${locked ? "cursor-default" : ""}`}
            >
              <span className="text-[24px] leading-none">{o.emoji}</span>
              <span className="min-w-0">
                <span className="block text-[13px] font-extrabold text-ink">{o.title}</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-ink-3">{o.text}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Envoyer l'invitation à une personne précise (tester, relancer). */
function NotifyDialog({ survey, onClose, onSent }: { survey: SurveyListItem; onClose: () => void; onSent: (msg: string) => void }) {
  const [targets, setTargets] = useState<SurveyTarget[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void listSurveyTargets(survey.id).then((r) => {
      if (!alive) return;
      if (r.ok) setTargets(r.data);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
  }, [survey.id]);

  const send = async (t: SurveyTarget) => {
    setBusy(t.id);
    setError(null);
    const r = await notifySurveyUser(survey.id, t.id);
    setBusy(null);
    if (!r.ok) return setError(r.error);
    onSent(`Invitation envoyée à ${t.name}.`);
    onClose();
  };

  const needle = query.trim().toLowerCase();
  const shown = (targets ?? []).filter((t) => !needle || t.name.toLowerCase().includes(needle));

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-modal bg-card shadow-modal" onClick={(e) => e.stopPropagation()}>
        <header className="flex items-start gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <p className={kicker}>Notifier une personne</p>
            <p className="mt-0.5 truncate text-[15px] font-extrabold text-ink">{survey.title}</p>
            <p className="text-[11px] text-ink-4">Notification, push et fenêtre de réponse à sa prochaine page.</p>
          </div>
          <button onClick={onClose} className="rounded-full p-1 text-ink-4 hover:bg-hover" aria-label="Fermer">
            <X size={18} />
          </button>
        </header>
        <div className="border-b border-line px-5 py-3">
          <div className="flex items-center gap-2 rounded-btn border border-line bg-panel px-3 py-2">
            <Search size={14} className="text-ink-4" />
            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher une personne…" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" />
          </div>
          {error && <p className="mt-2 text-xs font-semibold text-bad">{error}</p>}
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {targets === null ? (
            <li className="flex justify-center py-10">{error ? null : <Loader2 size={18} className="animate-spin text-ink-4" />}</li>
          ) : (
            shown.map((t) => (
              <li key={t.id}>
                <button
                  disabled={!t.inAudience || busy !== null}
                  onClick={() => void send(t)}
                  className="flex w-full items-center gap-3 rounded-btn px-3 py-2 text-left transition hover:bg-hover disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
                >
                  <PersonAvatar id={t.id} name={t.name} url={t.avatarUrl} size={30} />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">{t.name}</span>
                  {!t.inAudience ? (
                    <span className="text-[10px] text-ink-4">hors du public</span>
                  ) : t.answered ? (
                    <span className="rounded-full bg-good-bg px-2 py-0.5 text-[10px] font-bold text-good">a répondu</span>
                  ) : null}
                  {busy === t.id ? <Loader2 size={14} className="animate-spin text-ink-4" /> : t.inAudience && <BellRing size={14} className="text-ink-4" />}
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
