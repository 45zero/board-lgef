"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { LEVELS, isRated, levelOf, type Answers, type Question } from "@/lib/hr/surveys";

// Briques des enquêtes RH : palette des 5 niveaux (divergente, gris au milieu, clair / sombre),
// saisie étoiles ou smileys, lecture d'une réponse. Utilisées par SurveysTab, SurveyStats,
// HrPulsePrompt et l'onglet « Enquêtes » du dossier.

/** Couleurs des niveaux 1 à 5 : var(--lv1) … var(--lv5) sous .hr-levels (pas de couleur seule : emoji + libellé). */
export function LevelStyle() {
  return (
    <style>{`
.hr-levels{--lv1:#dc3c3d;--lv2:#f19c9c;--lv3:#b8b8b8;--lv4:#84b9f3;--lv5:#1b64be;--lv-line:#1b64be}
[data-theme="dark"] .hr-levels{--lv1:#eb6263;--lv2:#9c4a4a;--lv3:#5a5a5a;--lv4:#2c68b0;--lv5:#6aabf1;--lv-line:#6aabf1}
`}</style>
  );
}
export const lv = (n: number) => `var(--lv${Math.min(5, Math.max(1, Math.round(n)))})`;

export function ScoreBadge({ score, size = "md" }: { score: number | null; size?: "sm" | "md" }) {
  if (score === null) return <span className="text-xs text-ink-4">—</span>;
  const l = levelOf(score);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border border-line bg-card font-bold text-ink ${size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"}`}>
      <span className={size === "sm" ? "text-[13px]" : "text-[15px]"}>{l.emoji}</span>
      {score.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}
      <span className="h-2 w-2 rounded-full" style={{ background: lv(score) }} />
    </span>
  );
}

export function SmileyInput({ value, onChange }: { value: number | undefined; onChange: (n: number) => void }) {
  return (
    <div className="grid grid-cols-5 gap-2">
      {LEVELS.map((l) => {
        const on = value === l.value;
        return (
          <button
            key={l.value}
            type="button"
            onClick={() => onChange(l.value)}
            aria-pressed={on}
            className={`group flex flex-col items-center gap-1.5 rounded-card border-2 px-1 py-3 transition-all duration-200 ${
              on ? "-translate-y-1 bg-card shadow-card" : "border-transparent bg-panel hover:-translate-y-0.5 hover:bg-card"
            }`}
            style={on ? { borderColor: lv(l.value) } : undefined}
          >
            <span className={`text-[34px] leading-none transition-all duration-200 ${on ? "scale-125" : value ? "opacity-40 grayscale" : "group-hover:scale-110"}`}>{l.emoji}</span>
            <span className={`text-[11px] font-bold ${on ? "text-ink" : "text-ink-4"}`}>{l.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function StarInput({ value, onChange }: { value: number | undefined; onChange: (n: number) => void }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value || 0;
  return (
    <div className="flex items-center gap-3">
      <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
        {LEVELS.map((l) => (
          <button key={l.value} type="button" onMouseEnter={() => setHover(l.value)} onClick={() => onChange(l.value)} aria-label={`${l.value} étoile${l.value > 1 ? "s" : ""} — ${l.label}`} className="p-0.5 transition-transform hover:scale-110">
            <Star size={32} strokeWidth={1.6} className={l.value <= shown ? "fill-[#f5b301] text-[#f5b301]" : "text-line-strong"} />
          </button>
        ))}
      </div>
      <span className={`text-[13px] font-bold transition-opacity ${shown ? "text-ink-2 opacity-100" : "opacity-0"}`}>{shown ? `${LEVELS[shown - 1].emoji} ${LEVELS[shown - 1].label}` : "·"}</span>
    </div>
  );
}

export function ChoiceInput({ options, value, onChange }: { options: string[]; value: string | undefined; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          className={`rounded-full border px-4 py-2 text-[13px] font-semibold transition-all ${value === o ? "border-navy bg-navy text-white shadow-sm" : "border-line bg-card text-ink-2 hover:border-line-strong"}`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/** Lecture d'une réponse : chaque question, sa réponse (note en emoji + étoiles). */
export function AnswerList({ questions, answers, compact = false }: { questions: Question[]; answers: Answers; compact?: boolean }) {
  return (
    <dl className={compact ? "space-y-2" : "space-y-3"}>
      {questions.map((q) => {
        const a = answers[q.id];
        return (
          <div key={q.id} className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
            <dt className="text-[12px] text-ink-3 sm:w-[46%] sm:shrink-0">{q.label}</dt>
            <dd className="text-[13px] font-semibold text-ink">
              {a === undefined || a === "" ? (
                <span className="font-normal text-ink-4">—</span>
              ) : isRated(q) ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-[16px]">{levelOf(Number(a)).emoji}</span>
                  {q.type === "stars" ? (
                    <span className="flex">
                      {LEVELS.map((l) => (
                        <Star key={l.value} size={12} className={l.value <= Number(a) ? "fill-[#f5b301] text-[#f5b301]" : "text-line-strong"} />
                      ))}
                    </span>
                  ) : (
                    levelOf(Number(a)).label
                  )}
                </span>
              ) : q.type === "text" ? (
                <span className="whitespace-pre-wrap font-normal italic text-ink-2">« {String(a)} »</span>
              ) : (
                String(a)
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
