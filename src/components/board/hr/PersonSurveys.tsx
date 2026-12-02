"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { getPersonSurveys, type MyAnswer } from "@/app/actions/hr-surveys";
import { LEVELS, avg, levelOf } from "@/lib/hr/surveys";
import { kicker } from "@/components/board/hr/ui";
import { AnswerList, LevelStyle, ScoreBadge, lv } from "@/components/board/hr/surveyUi";

// Dossier du salarié → « Enquêtes » : ses réponses aux enquêtes RH (la personne, sa hiérarchie, les RH),
// courbe de ses notes et détail de chaque réponse.

export function PersonSurveys({ personId, isSelf }: { personId: string; isSelf: boolean }) {
  const [list, setList] = useState<MyAnswer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void getPersonSurveys(personId).then((r) => {
      if (!alive) return;
      if (r.ok) setList(r.data);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
  }, [personId]);

  const scores = useMemo(() => (list ?? []).filter((r) => r.score !== null).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [list]);

  if (!list) return <div className="flex justify-center py-16 text-sm text-ink-4">{error ?? <Loader2 size={18} className="animate-spin" />}</div>;
  if (!list.length)
    return (
      <div className="flex flex-col items-center gap-2 py-16 text-center">
        <span className="text-[40px]">📊</span>
        <p className="text-sm font-bold text-ink-2">{isSelf ? "Vous n'avez pas encore répondu à une enquête." : "Pas encore de réponse aux enquêtes RH."}</p>
      </div>
    );

  const all = scores.map((r) => r.score!);
  const mean = avg(all);
  const recentMean = avg(all.slice(-5));

  return (
    <div className="hr-levels space-y-5">
      <LevelStyle />
      <div className="grid gap-3 sm:grid-cols-3">
        <Tile label="Moyenne" value={mean} hint={`${all.length} réponse${all.length > 1 ? "s" : ""} notée${all.length > 1 ? "s" : ""}`} />
        <Tile label="5 dernières" value={recentMean} hint={recentMean !== null && mean !== null ? (recentMean - mean >= 0.3 ? "en hausse ↗" : mean - recentMean >= 0.3 ? "en baisse ↘" : "stable") : ""} />
        <div className="rounded-card border border-line bg-card p-4">
          <p className={kicker}>Dernière réponse</p>
          <p className="mt-2 truncate text-[14px] font-extrabold text-ink">{list[0].surveyTitle}</p>
          <p className="text-[11px] text-ink-4 first-letter:uppercase">{list[0].periodLabel}</p>
        </div>
      </div>

      {all.length >= 2 && (
        <div className="rounded-card border border-line bg-card p-4">
          <p className={`${kicker} mb-2`}>Évolution des notes</p>
          <Timeline points={scores.map((r) => ({ id: r.id, score: r.score!, label: `${r.surveyTitle} · ${r.periodLabel}` }))} />
        </div>
      )}

      <div className="space-y-2">
        {list.map((h) => (
          <div key={h.id} className="overflow-hidden rounded-card border border-line bg-card">
            <button onClick={() => setOpen(open === h.id ? null : h.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-hover">
              <span className="text-[20px]">{h.score !== null ? levelOf(h.score).emoji : "💬"}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold text-ink">{h.surveyTitle}</p>
                <p className="truncate text-[11px] text-ink-4 first-letter:uppercase">{h.periodLabel}</p>
              </div>
              <ScoreBadge score={h.score} size="sm" />
              <ChevronDown size={15} className={`text-ink-4 transition-transform ${open === h.id ? "rotate-180" : ""}`} />
            </button>
            {open === h.id && (
              <div className="border-t border-line px-4 py-3">
                <AnswerList questions={h.questions} answers={h.answers} compact />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: number | null; hint: string }) {
  return (
    <div className="rounded-card border border-line bg-card p-4">
      <p className={kicker}>{label}</p>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="text-[24px] leading-none">{value !== null ? levelOf(value).emoji : "·"}</span>
        <span className="text-[28px] font-extrabold leading-none tabular-nums text-ink">{value !== null ? value.toLocaleString("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: 1 }) : "—"}</span>
        <span className="text-xs font-bold text-ink-4">/ 5</span>
      </div>
      <p className="mt-1.5 text-[11px] text-ink-4">{hint}</p>
    </div>
  );
}

/** Notes successives, une colonne par réponse (survol : laquelle). */
function Timeline({ points }: { points: { id: string; score: number; label: string }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = points.slice(-60);
  const H = 90;
  const y = (v: number) => 6 + ((5 - v) / 4) * (H - 12);
  return (
    <div className="relative">
      <div className="flex h-[90px] items-stretch gap-[2px]" onMouseLeave={() => setHover(null)}>
        {shown.map((p, i) => (
          <div key={p.id} className="relative flex-1" onMouseEnter={() => setHover(i)}>
            <span className="absolute inset-x-0 bottom-0 rounded-t-[3px] opacity-25" style={{ top: y(p.score), background: lv(p.score) }} />
            <span className="absolute inset-x-0 h-[3px] rounded-full" style={{ top: y(p.score) - 1, background: lv(p.score) }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-ink-4">
        {LEVELS.map((l) => (
          <span key={l.value} className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-[2px]" style={{ background: lv(l.value) }} />
            {l.emoji} {l.label}
          </span>
        ))}
      </div>
      {hover !== null && (
        <div className="pointer-events-none absolute -top-2 right-0 z-10 max-w-[260px] rounded-btn border border-line bg-card px-3 py-2 text-[11px] shadow-card">
          <p className="font-bold text-ink">
            {levelOf(shown[hover].score).emoji} {shown[hover].score.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 5
          </p>
          <p className="text-ink-3">{shown[hover].label}</p>
        </div>
      )}
    </div>
  );
}
