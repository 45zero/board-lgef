"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Lock, X } from "lucide-react";
import { getPendingSurveys, submitSurveyResponse, type PendingSurvey } from "@/app/actions/hr-surveys";
import { unwrap } from "@/lib/board/actionResult";
import { OPEN_SURVEY } from "@/lib/board/deepLink";
import { levelOf, RECURRENCE_LABELS, scoreOf, type Answers } from "@/lib/hr/surveys";
import { ChoiceInput, LevelStyle, SmileyInput, StarInput } from "@/components/board/hr/surveyUi";

// Enquêtes RH : formulaire de réponse (aussi dans Effectif → Enquêtes) et fenêtre d'invitation au
// lancement du board, pour tout le monde (l'enquête peut viser des personnes sans accès à Effectif).
// Insistante tant que la personne n'a pas répondu : elle s'ouvre à chaque chargement du board et à
// chaque changement de module ; fermée (« Plus tard »), elle revient 5 minutes après. Une notification
// « hr_survey » ou le lien /?openSurvey=<id> ouvre l'enquête directement (événement OPEN_SURVEY).

const SNOOZE_MS = 5 * 60 * 1000;

/** preview : « Tester sur moi » — même fenêtre, réponse vérifiée mais NI enregistrée NI comptée. */
export function SurveyAnswerCard({ pending, onDone, onLater, framed = true, preview = false }: { pending: PendingSurvey; onDone: (score: number | null) => void; onLater?: () => void; framed?: boolean; preview?: boolean }) {
  const { survey } = pending;
  const [answers, setAnswers] = useState<Answers>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [thanks, setThanks] = useState<number | null | undefined>(undefined);

  const required = survey.questions.filter((q) => q.required);
  const filled = survey.questions.filter((q) => answers[q.id] !== undefined && answers[q.id] !== "").length;
  const ready = required.every((q) => answers[q.id] !== undefined && answers[q.id] !== "");
  const set = (id: string, v: string | number) => setAnswers((a) => ({ ...a, [id]: v }));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const { score } = preview ? { score: scoreOf(survey.questions, answers) } : unwrap(await submitSurveyResponse(survey.id, answers));
      setThanks(score);
      window.setTimeout(() => onDone(score), 1600);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Envoi impossible.");
      setBusy(false);
    }
  };

  if (thanks !== undefined) {
    return (
      <div className={`flex flex-col items-center gap-3 px-6 py-14 text-center ${framed ? "" : "rounded-card border border-line bg-card"}`}>
        <span className="animate-bounce text-[56px] leading-none">{thanks !== null ? levelOf(thanks).emoji : "🙏"}</span>
        <p className="text-xl font-extrabold text-ink">Merci !</p>
        <p className="max-w-xs text-sm text-ink-3">Votre réponse est enregistrée. {survey.recurrence !== "once" ? `On se retrouve ${survey.recurrence === "daily" ? "demain" : survey.recurrence === "weekly" ? "la semaine prochaine" : "le mois prochain"}.` : ""}</p>
      </div>
    );
  }

  return (
    <div className={`hr-levels flex flex-col ${framed ? "" : "overflow-hidden rounded-card border border-line bg-card"}`}>
      <LevelStyle />
      <div className="relative overflow-hidden bg-navy px-6 pb-5 pt-6 text-white">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/[0.06]" />
        <div className="pointer-events-none absolute -bottom-20 right-24 h-40 w-40 rounded-full bg-red/30 blur-2xl" />
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/60">
          Enquête RH · {RECURRENCE_LABELS[survey.recurrence].toLowerCase()} · {pending.periodLabel}
          {survey.anonymous && " · anonyme"}
        </p>
        <h2 className="mt-1.5 text-[22px] font-extrabold leading-tight">{survey.title}</h2>
        {survey.description && <p className="mt-1 text-[13px] text-white/75">{survey.description}</p>}
        <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-white transition-all duration-500" style={{ width: `${(filled / Math.max(1, survey.questions.length)) * 100}%` }} />
        </div>
      </div>

      <div className="max-h-[60vh] space-y-6 overflow-y-auto px-6 py-6">
        {survey.questions.map((q, i) => (
          <div key={q.id} className="space-y-2.5">
            <p className="text-[15px] font-bold text-ink">
              <span className="mr-1.5 font-mono text-[11px] text-ink-4">{String(i + 1).padStart(2, "0")}</span>
              {q.label}
              {q.required && <span className="ml-1 text-red">*</span>}
            </p>
            {q.type === "smileys" && <SmileyInput value={answers[q.id] as number | undefined} onChange={(n) => set(q.id, n)} />}
            {q.type === "stars" && <StarInput value={answers[q.id] as number | undefined} onChange={(n) => set(q.id, n)} />}
            {q.type === "choice" && <ChoiceInput options={q.options ?? []} value={answers[q.id] as string | undefined} onChange={(v) => set(q.id, v)} />}
            {q.type === "text" && (
              <textarea
                value={(answers[q.id] as string) ?? ""}
                onChange={(e) => set(q.id, e.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="Votre réponse…"
                className="w-full resize-none rounded-btn border border-line bg-panel px-3 py-2.5 text-[13px] text-ink outline-none transition focus:border-navy focus:bg-card"
              />
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line bg-panel/60 px-6 py-4">
        <p className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] text-ink-4">
          {preview ? (
            <>
              <span className="text-[13px]">🧪</span> <b className="text-ink-2">Aperçu</b> : votre réponse ne sera ni enregistrée ni comptée.
            </>
          ) : survey.anonymous ? (
            <>
              <span className="text-[13px]">🕶️</span> <b className="text-ink-2">Anonyme</b> : votre nom n&rsquo;est pas enregistré avec la réponse, pas même pour les RH.
            </>
          ) : (
            <>
              <Lock size={12} className="shrink-0" /> Réponse nominative : visible par vous, votre hiérarchie et les RH.
            </>
          )}
        </p>
        {error && <p className="w-full text-xs font-semibold text-bad">{error}</p>}
        {onLater && (
          <button onClick={onLater} className="rounded-btn px-3 py-2 text-[13px] font-semibold text-ink-3 hover:text-ink">
            Plus tard
          </button>
        )}
        <button
          onClick={submit}
          disabled={!ready || busy}
          className="flex items-center gap-2 rounded-btn bg-red px-5 py-2.5 text-[13px] font-bold text-white shadow-btn-red transition hover:scale-[1.02] disabled:scale-100 disabled:opacity-40 disabled:shadow-none"
        >
          {busy && <Loader2 size={14} className="animate-spin" />}
          Envoyer
        </button>
      </div>
    </div>
  );
}

/** Fenêtre d'invitation : enquêtes à remplir, l'une après l'autre. */
export function HrPulsePrompt({ app }: { app?: string }) {
  const [queue, setQueue] = useState<PendingSurvey[]>([]);

  const snoozedUntil = useRef(0);
  const timer = useRef<number | null>(null);

  const load = useCallback(async (only?: string) => {
    const r = await getPendingSurveys().catch(() => null);
    if (!r?.ok) return; // non connecté, erreur passagère… : rien à proposer
    setQueue(r.data.filter((p) => !only || p.survey.id === only));
  }, []);

  useEffect(() => {
    const param = new URL(window.location.href).searchParams.get("openSurvey");
    const linked = param && /^[0-9a-f-]{36}$/i.test(param) ? param : undefined;
    if (linked) {
      const url = new URL(window.location.href);
      url.searchParams.delete("openSurvey");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
    // Laisse le board (et les autres invitations) s'afficher d'abord.
    const first = window.setTimeout(() => void load(linked), linked ? 300 : 4000);
    const onOpen = (e: Event) => void load((e as CustomEvent<string>).detail);
    window.addEventListener(OPEN_SURVEY, onOpen);
    return () => {
      window.clearTimeout(first);
      if (timer.current) window.clearTimeout(timer.current);
      window.removeEventListener(OPEN_SURVEY, onOpen);
    };
  }, [load]);

  // Changement de module : nouvelle invitation, sauf si elle vient d'être fermée (moins de 5 minutes).
  const firstApp = useRef(true);
  useEffect(() => {
    if (firstApp.current) {
      firstApp.current = false;
      return;
    }
    if (Date.now() >= snoozedUntil.current) void load();
  }, [app, load]);

  const current = queue[0];
  if (!current) return null;
  const next = () => setQueue((q) => q.slice(1));
  const later = () => {
    setQueue([]);
    snoozedUntil.current = Date.now() + SNOOZE_MS;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void load(), SNOOZE_MS);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]" onClick={later}>
      <div className="relative w-full max-w-lg overflow-hidden rounded-modal bg-card shadow-modal" onClick={(e) => e.stopPropagation()}>
        <button onClick={later} className="absolute right-3 top-3 z-10 rounded-full p-1.5 text-white/70 hover:bg-white/10 hover:text-white" aria-label="Plus tard">
          <X size={18} />
        </button>
        <SurveyAnswerCard key={`${current.survey.id}|${current.period}`} pending={current} onDone={next} onLater={later} />
        {queue.length > 1 && <p className="border-t border-line px-6 py-2 text-center text-[11px] text-ink-4">Encore {queue.length - 1} enquête{queue.length > 2 ? "s" : ""} ensuite</p>}
      </div>
    </div>
  );
}
