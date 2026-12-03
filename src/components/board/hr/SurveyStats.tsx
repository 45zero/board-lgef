"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Minus, Table2 } from "lucide-react";
import type { StatPerson, SurveyStatsData } from "@/app/actions/hr-surveys";
import {
  ANON_MIN,
  LEVELS,
  avg,
  bucketLabel,
  bucketOf,
  buckets,
  distribution,
  isRated,
  levelOf,
  mondayOf,
  monthOf,
  parisDay,
  satisfactionIndex,
  shiftDays,
  type Granularity,
  type SurveyResponse,
} from "@/lib/hr/surveys";
import { PersonAvatar, kicker } from "@/components/board/hr/ui";
import { LevelStyle, ScoreBadge, lv } from "@/components/board/hr/surveyUi";

// Tableau de bord des enquêtes RH (Effectif → Enquêtes → Statistiques). Tout est calculé ici à partir
// des réponses brutes : filtres instantanés (enquête, période, granularité jour / semaine / mois,
// direction, équipe d'un N+1). Une seule échelle par graphique ; les 5 niveaux en palette divergente
// (gris au milieu) toujours doublée d'un emoji et d'un libellé ; survol = info-bulle ; vue tableau.

/** dir / mgr : direction et N+1 direct (fiche de la personne, ou instantané d'une réponse anonyme). */
type Row = SurveyResponse & { day: string; person: StatPerson | undefined; dir: string; mgr: string | null };
type Range = 7 | 30 | 90 | 365 | 0;
const RANGES: { id: Range; label: string }[] = [
  { id: 7, label: "7 j" },
  { id: 30, label: "30 j" },
  { id: 90, label: "3 mois" },
  { id: 365, label: "12 mois" },
  { id: 0, label: "Tout" },
];
const GRAINS: { id: Granularity; label: string }[] = [
  { id: "day", label: "Jour" },
  { id: "week", label: "Semaine" },
  { id: "month", label: "Mois" },
];
const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const fmt = (n: number | null, d = 1) => (n === null ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: d }));
const pct = (n: number) => `${Math.round(n * 100)} %`;
const dayOfCreated = (iso: string) => parisDay(new Date(iso));
const scored = (xs: Row[]) => xs.map((r) => r.score).filter((s): s is number => s !== null);

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/* ---------- Habillage ---------- */

function Card({ title, sub, children, right, className = "" }: { title: string; sub?: string; children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <section className={`rounded-card border border-line bg-card p-5 ${className}`}>
      <header className="mb-4 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-extrabold text-ink">{title}</h3>
          {sub && <p className="mt-0.5 text-[11px] text-ink-4">{sub}</p>}
        </div>
        {right}
      </header>
      {children}
    </section>
  );
}

function Seg<T extends string | number>({ items, value, onChange }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-btn border border-line bg-panel p-0.5 text-[12px] font-semibold">
      {items.map((i) => (
        <button key={String(i.id)} onClick={() => onChange(i.id)} className={`rounded-[9px] px-2.5 py-1 transition-colors ${value === i.id ? "bg-navy text-white" : "text-ink-3 hover:text-ink"}`}>
          {i.label}
        </button>
      ))}
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-3">
      {LEVELS.map((l) => (
        <span key={l.value} className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: lv(l.value) }} />
          {l.emoji} {l.label}
        </span>
      ))}
    </div>
  );
}

function Tip({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) {
  const left = Math.min(Math.max(8, x + 14), Math.max(8, w - 216));
  return (
    <div className="pointer-events-none absolute z-10 w-[200px] rounded-btn border border-line bg-card px-3 py-2 text-[11px] text-ink-2 shadow-card" style={{ left, top: Math.max(0, y - 10) }}>
      {children}
    </div>
  );
}

function DistLine({ dist }: { dist: number[] }) {
  const total = dist.reduce((a, b) => a + b, 0) || 1;
  return (
    <div className="mt-1.5 space-y-0.5">
      {LEVELS.slice()
        .reverse()
        .map((l) => (
          <div key={l.value} className="flex items-center gap-1.5">
            <span className="w-4 text-center">{l.emoji}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-track">
              <span className="block h-full rounded-full" style={{ width: `${(dist[l.value - 1] / total) * 100}%`, background: lv(l.value) }} />
            </span>
            <span className="w-6 text-right tabular-nums text-ink-3">{dist[l.value - 1]}</span>
          </div>
        ))}
    </div>
  );
}

/* ---------- KPI ---------- */

function Kpi({ label, value, unit, delta, deltaUnit = "", hint, emoji }: { label: string; value: string; unit?: string; delta?: number | null; deltaUnit?: string; hint?: string; emoji?: string }) {
  const tone = delta === null || delta === undefined || Math.abs(delta) < 0.05 ? "flat" : delta > 0 ? "up" : "down";
  return (
    <div className="relative overflow-hidden rounded-card border border-line bg-card p-4">
      <p className={kicker}>{label}</p>
      <div className="mt-2 flex items-baseline gap-1.5">
        {emoji && <span className="text-[26px] leading-none">{emoji}</span>}
        <span className="text-[32px] font-extrabold leading-none tracking-tight text-ink tabular-nums">{value}</span>
        {unit && <span className="text-sm font-bold text-ink-4">{unit}</span>}
      </div>
      <div className="mt-2 flex items-center gap-2 text-[11px]">
        {delta !== undefined && (
          <span className={`flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-bold ${tone === "up" ? "bg-good-bg text-good" : tone === "down" ? "bg-bad-bg text-bad" : "bg-chip-bg text-ink-3"}`}>
            {tone === "up" ? <ArrowUpRight size={12} /> : tone === "down" ? <ArrowDownRight size={12} /> : <Minus size={12} />}
            {delta === null ? "—" : `${delta > 0 ? "+" : ""}${fmt(delta, deltaUnit ? 0 : 1)}${deltaUnit}`}
          </span>
        )}
        {hint && <span className="truncate text-ink-4">{hint}</span>}
      </div>
    </div>
  );
}

/* ---------- Évolution de la note ---------- */

type Point = { b: string; avg: number | null; n: number; dist: number[]; masked?: boolean };

function ScoreTrend({ points, g }: { points: Point[]; g: Granularity }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const H = 230,
    BH = 64,
    padL = 34,
    padR = 12,
    padT = 12,
    padB = 22;
  const iw = Math.max(10, w - padL - padR);
  const step = points.length > 1 ? iw / (points.length - 1) : 0;
  const x = (i: number) => padL + (points.length > 1 ? i * step : iw / 2);
  const y = (v: number) => padT + ((5 - v) / 4) * (H - padT - padB);
  const maxN = Math.max(1, ...points.map((p) => p.n));
  const barW = Math.max(2, Math.min(22, (points.length > 1 ? step : iw) - 2));

  // Trait plein entre périodes consécutives ; pointillé par-dessus les périodes sans réponse (week-ends…).
  const runs: { x: number; y: number }[][] = [];
  let run: { x: number; y: number }[] = [];
  points.forEach((p, i) => {
    if (p.avg === null) {
      if (run.length) runs.push(run);
      run = [];
    } else run.push({ x: x(i), y: y(p.avg) });
  });
  if (run.length) runs.push(run);
  const all = runs.flat();
  const lineOf = (r: { x: number; y: number }[]) => r.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("");
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(iw / 70))));

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = points.length > 1 ? Math.round((e.clientX - r.left - padL) / step) : 0;
    setHover(Math.min(points.length - 1, Math.max(0, i)));
  };
  const hp = hover !== null ? points[hover] : null;

  return (
    <div ref={ref} className="relative">
      {w > 0 && (
        <>
          <svg width={w} height={H} onMouseMove={onMove} onMouseLeave={() => setHover(null)} className="block">
            <defs>
              <linearGradient id="hr-area" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--lv-line)" stopOpacity="0.22" />
                <stop offset="100%" stopColor="var(--lv-line)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {LEVELS.map((l) => (
              <g key={l.value}>
                <line x1={padL} x2={w - padR} y1={y(l.value)} y2={y(l.value)} stroke="var(--line)" strokeDasharray={l.value === 3 ? undefined : "3 4"} />
                <text x={padL - 8} y={y(l.value) + 5} textAnchor="end" fontSize="14">
                  {l.emoji}
                </text>
              </g>
            ))}
            {all.length > 0 && <path d={`${lineOf(all)}L${all[all.length - 1].x},${H - padB}L${all[0].x},${H - padB}Z`} fill="url(#hr-area)" />}
            {all.length > 1 && <path d={lineOf(all)} fill="none" stroke="var(--lv-line)" strokeOpacity={0.45} strokeWidth={1.5} strokeDasharray="3 4" />}
            {runs.map((r, i) => (
              <path key={`l${i}`} d={lineOf(r)} fill="none" stroke="var(--lv-line)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            ))}
            {points.map((p, i) =>
              p.avg === null ? null : <circle key={p.b} cx={x(i)} cy={y(p.avg)} r={hover === i ? 6 : points.length > 40 ? 0 : 4} fill={lv(p.avg)} stroke="var(--card)" strokeWidth={2} />,
            )}
            {points.map((p, i) =>
              i % labelEvery === 0 ? (
                <text key={p.b} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--ink-4)">
                  {bucketLabel(p.b, g)}
                </text>
              ) : null,
            )}
            {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={padT} y2={H - padB} stroke="var(--ink-4)" strokeDasharray="2 3" />}
          </svg>
          {/* Petit multiple : nombre de réponses, même axe du temps, sa propre échelle. */}
          <p className="mb-1 mt-2 pl-[34px] text-[10px] font-bold uppercase tracking-wider text-ink-4">Réponses</p>
          <svg width={w} height={BH} onMouseMove={onMove} onMouseLeave={() => setHover(null)} className="block">
            <line x1={padL} x2={w - padR} y1={BH - 1} y2={BH - 1} stroke="var(--line)" />
            {points.map((p, i) => {
              const h = (p.n / maxN) * (BH - 8);
              return p.n ? <rect key={p.b} x={x(i) - barW / 2} y={BH - 1 - h} width={barW} height={h} rx={Math.min(4, barW / 2)} fill={hover === i ? "var(--ink-3)" : "var(--track)"} /> : null;
            })}
            <text x={padL - 8} y={12} textAnchor="end" fontSize="10" fill="var(--ink-4)">
              {maxN}
            </text>
          </svg>
          {hp && hover !== null && (
            <Tip x={x(hover)} y={12} w={w}>
              <p className="font-bold capitalize text-ink">{bucketLabel(hp.b, g, true)}</p>
              {hp.masked ? (
                <p className="mt-1 text-ink-4">🕶️ {hp.n} réponse{hp.n > 1 ? "s" : ""} : moins de {ANON_MIN}, masqué pour préserver l&rsquo;anonymat</p>
              ) : hp.avg === null ? (
                <p className="mt-1 text-ink-4">Aucune réponse</p>
              ) : (
                <>
                  <p className="mt-1 flex items-center gap-1.5">
                    <span className="text-[15px]">{levelOf(hp.avg).emoji}</span>
                    <b className="text-ink">{fmt(hp.avg)}</b> / 5 · {hp.n} réponse{hp.n > 1 ? "s" : ""}
                  </p>
                  <DistLine dist={hp.dist} />
                </>
              )}
            </Tip>
          )}
        </>
      )}
    </div>
  );
}

/* ---------- Répartition divergente par période ---------- */

function DivergingBars({ points, g }: { points: Point[]; g: Granularity }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const H = 200,
    padL = 40,
    padR = 8,
    padB = 20,
    mid = (H - padB) / 2;
  const iw = Math.max(10, w - padL - padR);
  const slot = iw / Math.max(1, points.length);
  const bw = Math.max(3, Math.min(26, slot - 2));
  const half = mid - 6;
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(iw / 70))));
  const hp = hover !== null ? points[hover] : null;

  return (
    <div ref={ref} className="relative">
      {w > 0 && (
        <svg width={w} height={H} onMouseLeave={() => setHover(null)} className="block">
          {[-1, -0.5, 0.5, 1].map((t) => (
            <g key={t}>
              <line x1={padL} x2={w - padR} y1={mid - t * half} y2={mid - t * half} stroke="var(--line)" strokeDasharray="3 4" />
              <text x={padL - 6} y={mid - t * half + 3} textAnchor="end" fontSize="9" fill="var(--ink-4)">
                {Math.abs(t * 100)} %
              </text>
            </g>
          ))}
          {points.map((p, i) => {
            const total = p.dist.reduce((a, b) => a + b, 0);
            const cx = padL + slot * i + slot / 2;
            const hit = <rect key="hit" x={padL + slot * i} y={0} width={slot} height={H - padB} fill="transparent" onMouseEnter={() => setHover(i)} />;
            if (!total) return <g key={p.b}>{hit}</g>;
            const f = p.dist.map((d) => (d / total) * half);
            // Au-dessus : moitié du neutre, puis 4, puis 5 ; en dessous : moitié du neutre, puis 2, puis 1. 2 px d'écart.
            const stack = (parts: { v: number; h: number }[], dir: 1 | -1) => {
              let off = 1;
              return parts
                .filter((s) => s.h > 0)
                .map((s, k) => {
                  const h = Math.max(0.5, s.h - 2);
                  const yTop = dir === -1 ? mid - off - h : mid + off;
                  off += s.h;
                  return <rect key={`${dir}${k}`} x={cx - bw / 2} y={yTop} width={bw} height={h} rx={2} fill={lv(s.v)} />;
                });
            };
            return (
              <g key={p.b} opacity={hover === null || hover === i ? 1 : 0.45}>
                {stack(
                  [
                    { v: 3, h: f[2] / 2 },
                    { v: 4, h: f[3] },
                    { v: 5, h: f[4] },
                  ],
                  -1,
                )}
                {stack(
                  [
                    { v: 3, h: f[2] / 2 },
                    { v: 2, h: f[1] },
                    { v: 1, h: f[0] },
                  ],
                  1,
                )}
                {hit}
              </g>
            );
          })}
          <line x1={padL} x2={w - padR} y1={mid} y2={mid} stroke="var(--ink-4)" />
          {points.map((p, i) =>
            i % labelEvery === 0 ? (
              <text key={p.b} x={padL + slot * i + slot / 2} y={H - 5} textAnchor="middle" fontSize="10" fill="var(--ink-4)">
                {bucketLabel(p.b, g)}
              </text>
            ) : null,
          )}
        </svg>
      )}
      {hp && hover !== null && (
        <Tip x={padL + slot * hover + slot / 2} y={10} w={w}>
          <p className="font-bold capitalize text-ink">{bucketLabel(hp.b, g, true)}</p>
          {hp.masked ? <p className="mt-1 text-ink-4">🕶️ Moins de {ANON_MIN} réponses : masqué</p> : hp.n ? <DistLine dist={hp.dist} /> : <p className="mt-1 text-ink-4">Aucune réponse</p>}
        </Tip>
      )}
    </div>
  );
}

/* ---------- Calendrier ---------- */

function CalendarHeat({ byDay, today }: { byDay: Map<string, number[]>; today: string }) {
  const [hover, setHover] = useState<{ d: string; x: number; y: number } | null>(null);
  const weeks = 26,
    cell = 13,
    gap = 3;
  const start = shiftDays(bucketOf(today, "week"), -7 * (weeks - 1));
  const cols = Array.from({ length: weeks }, (_, c) => Array.from({ length: 7 }, (_, r) => shiftDays(start, c * 7 + r)));
  const W = 28 + weeks * (cell + gap);
  const H = 16 + 7 * (cell + gap);
  const hv = hover ? byDay.get(hover.d) : undefined;
  return (
    <div className="relative overflow-x-auto">
      <svg width={W} height={H} className="block" onMouseLeave={() => setHover(null)}>
        {cols.map((col, c) =>
          col[0].slice(8) <= "07" ? (
            <text key={`m${c}`} x={28 + c * (cell + gap)} y={10} fontSize="9" fill="var(--ink-4)">
              {new Date(`${col[0]}T12:00:00`).toLocaleDateString("fr-FR", { month: "short" })}
            </text>
          ) : null,
        )}
        {[0, 2, 4].map((r) => (
          <text key={r} x={0} y={16 + r * (cell + gap) + 10} fontSize="9" fill="var(--ink-4)">
            {WEEKDAYS[r]}
          </text>
        ))}
        {cols.map((col, c) =>
          col.map((d, r) => {
            if (d > today) return null;
            const scores = byDay.get(d);
            const a = scores ? avg(scores) : null;
            return (
              <rect
                key={d}
                x={28 + c * (cell + gap)}
                y={16 + r * (cell + gap)}
                width={cell}
                height={cell}
                rx={3}
                fill={a === null ? "var(--track)" : lv(a)}
                opacity={a === null ? 0.5 : 1}
                stroke={hover?.d === d ? "var(--ink)" : "none"}
                onMouseEnter={() => setHover({ d, x: 28 + c * (cell + gap), y: 16 + r * (cell + gap) })}
              />
            );
          }),
        )}
      </svg>
      {hover && (
        <Tip x={hover.x} y={hover.y + 18} w={W}>
          <p className="font-bold capitalize text-ink">{new Date(`${hover.d}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</p>
          {hv ? (
            <p className="mt-1">
              {levelOf(avg(hv)!).emoji} <b className="text-ink">{fmt(avg(hv))}</b> / 5 · {hv.length} réponse{hv.length > 1 ? "s" : ""}
            </p>
          ) : (
            <p className="mt-1 text-ink-4">Aucune réponse</p>
          )}
        </Tip>
      )}
    </div>
  );
}

/* ---------- Barres de note moyenne + répartition (direction, équipe, question, jour) ---------- */

type BarRow = { key: string; label: string; avg: number | null; n: number; dist: number[]; extra?: ReactNode };
const barRow = (key: string, label: string, scores: number[], extra?: ReactNode): BarRow => ({ key, label, avg: avg(scores), n: scores.length, dist: distribution(scores), extra });

function AvgBars({ rows, empty = "Pas encore de données." }: { rows: BarRow[]; empty?: string }) {
  const [hover, setHover] = useState<string | null>(null);
  if (!rows.length) return <p className="py-6 text-center text-xs text-ink-4">{empty}</p>;
  return (
    <div className="space-y-2.5">
      {rows.map((r) => {
        const total = r.dist.reduce((a, b) => a + b, 0);
        return (
          <div key={r.key} className="relative" onMouseEnter={() => setHover(r.key)} onMouseLeave={() => setHover(null)}>
            <div className="mb-1 flex items-center gap-2 text-[12px]">
              {r.extra}
              <span className="min-w-0 flex-1 truncate font-semibold text-ink-2">{r.label}</span>
              <span className="text-[11px] text-ink-4">{r.n} rép.</span>
              <span className="w-[56px] text-right font-extrabold tabular-nums text-ink">
                {r.avg !== null ? levelOf(r.avg).emoji : ""} {fmt(r.avg)}
              </span>
            </div>
            {/* Barre 100 % empilée des niveaux, 2 px d'écart entre segments. */}
            <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full">
              {total ? r.dist.map((d, i) => (d ? <span key={i} className="h-full" style={{ width: `${(d / total) * 100}%`, background: lv(i + 1) }} /> : null)) : <span className="h-full w-full bg-track" />}
            </div>
            {hover === r.key && total > 0 && (
              <div className="pointer-events-none absolute right-0 top-full z-10 mt-1 w-[200px] rounded-btn border border-line bg-card px-3 py-2 text-[11px] text-ink-2 shadow-card">
                <p className="font-bold text-ink">{r.label}</p>
                <DistLine dist={r.dist} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const W = 64,
    H = 22;
  const x = (i: number) => (i / (values.length - 1)) * (W - 4) + 2;
  const y = (v: number) => 2 + ((5 - v) / 4) * (H - 4);
  return (
    <svg width={W} height={H} className="shrink-0" aria-label="Tendance des dernières notes">
      <line x1={0} x2={W} y1={y(3)} y2={y(3)} stroke="var(--line)" strokeDasharray="2 3" />
      <path d={values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("")} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={3} fill={lv(values[values.length - 1])} />
    </svg>
  );
}

/* ---------- Écran ---------- */

export function SurveyStats({ data }: { data: SurveyStatsData }) {
  const [today] = useState(() => parisDay());
  const [surveyId, setSurveyId] = useState<string>(() => data.surveys.find((s) => s.active)?.id ?? "all");
  const [range, setRange] = useState<Range>(30);
  const [g, setG] = useState<Granularity>("day");
  const [direction, setDirection] = useState("");
  const [team, setTeam] = useState("");
  const [table, setTable] = useState(false);

  const people = useMemo(() => new Map(data.people.map((p) => [p.id, p])), [data.people]);
  const survey = data.surveys.find((s) => s.id === surveyId) ?? null;
  // Enquête anonyme : aucun suivi individuel, tout groupe de moins de ANON_MIN réponses est masqué.
  // « Toutes les enquêtes » ne mélange que les enquêtes nominatives (sinon les seuils ne tiendraient pas).
  const mask = !!survey?.anonymous;
  const anonIds = useMemo(() => new Set(data.surveys.filter((s) => s.anonymous).map((s) => s.id)), [data.surveys]);
  const directions = useMemo(() => [...new Set(data.people.map((p) => p.direction).filter(Boolean))].sort(), [data.people]);
  const teams = useMemo(() => {
    const m = new Map<string, string>(Object.entries(data.teamNames));
    for (const p of data.people) if (p.managerId) m.set(p.managerId, p.managerName);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], "fr"));
  }, [data.people, data.teamNames]);
  const teamName = (id: string | null) => (id ? (data.teamNames[id] ?? teams.find(([t]) => t === id)?.[1] ?? "—") : "");

  // Réponses de l'enquête choisie et du périmètre (direction / équipe), toutes dates.
  const base: Row[] = useMemo(
    () =>
      data.responses
        .filter((r) => (surveyId === "all" ? !anonIds.has(r.surveyId) : r.surveyId === surveyId))
        .map((r) => {
          const person = r.userId ? people.get(r.userId) : undefined;
          return { ...r, day: dayOfCreated(r.createdAt), person, dir: (person ? person.direction : r.direction) || "", mgr: person ? person.managerId : r.teamId };
        })
        .filter((r) => (r.userId === null || !!r.person) && (!direction || r.dir === direction) && (!team || r.mgr === team))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [data.responses, surveyId, anonIds, people, direction, team],
  );

  const first = base[0]?.day ?? today;
  const from = range ? shiftDays(today, -(range - 1)) : first < today ? first : today;
  const span = range || Math.max(1, Math.round((Date.parse(today) - Date.parse(from)) / 86400000) + 1);
  const prevFrom = shiftDays(from, -span);
  const rows = useMemo(() => base.filter((r) => r.day >= from && r.day <= today), [base, from, today]);
  const prev = base.filter((r) => r.day >= prevFrom && r.day < from);

  const enough = (n: number) => !mask || n >= ANON_MIN;
  const scores = scored(rows);
  const prevScores = scored(prev);
  const hidden = !enough(scores.length);
  const mean = hidden ? null : avg(scores);
  const prevMean = enough(prevScores.length) ? avg(prevScores) : null;
  const index = hidden ? null : satisfactionIndex(scores);
  const prevIndex = enough(prevScores.length) ? satisfactionIndex(prevScores) : null;

  const audienceAll = !survey ? data.surveys.some((s) => !s.anonymous && s.audience === "all") : survey.audience === "all";
  const audience = data.people.filter((p) => (!direction || p.direction === direction) && (!team || p.managerId === team) && (audienceAll || p.employee));
  const audienceIds = new Set(audience.map((p) => p.id));
  // Participation : pour une enquête anonyme, la table à part (qui a répondu, jamais quoi).
  const firstPeriod = survey ? (survey.recurrence === "weekly" ? mondayOf(from) : survey.recurrence === "monthly" ? monthOf(from) : survey.recurrence === "once" ? "0000-01-01" : from) : from;
  const respondents = new Set(
    mask
      ? data.participation.filter((p) => p.surveyId === surveyId && p.period >= firstPeriod && p.period <= today).map((p) => p.userId).filter((id) => audienceIds.has(id))
      : rows.map((r) => r.userId).filter((id): id is string => !!id && audienceIds.has(id)),
  );
  const participation = audience.length ? respondents.size / audience.length : 0;

  // Granularité « jour » regroupée par semaine au-delà de 4 mois.
  const grain: Granularity = g === "day" && span > 120 ? "week" : g;
  const points: Point[] = useMemo(() => {
    const map = new Map<string, number[]>();
    for (const r of rows) {
      if (r.score === null) continue;
      const b = bucketOf(r.day, grain);
      map.set(b, [...(map.get(b) ?? []), r.score]);
    }
    return buckets(from, today, grain).map((b) => {
      const s = map.get(b) ?? [];
      if (mask && s.length > 0 && s.length < ANON_MIN) return { b, avg: null, n: s.length, dist: [0, 0, 0, 0, 0], masked: true };
      return { b, avg: avg(s), n: s.length, dist: distribution(s) };
    });
  }, [rows, from, today, grain, mask]);

  const byDay = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const r of base) if (r.score !== null) m.set(r.day, [...(m.get(r.day) ?? []), r.score]);
    if (mask) for (const [d, s] of m) if (s.length < ANON_MIN) m.delete(d);
    return m;
  }, [base, mask]);

  const guard = (rs: BarRow[]) => rs.filter((r) => r.n > 0 && enough(r.n));
  const weekdays = guard(WEEKDAYS.map((label, i) => barRow(label, label, scored(rows.filter((r) => (new Date(`${r.day}T12:00:00Z`).getUTCDay() + 6) % 7 === i)))));
  const byDirection = guard(
    [...new Set(rows.map((r) => r.dir || "Sans direction"))].map((d) => barRow(d, d, scored(rows.filter((r) => (r.dir || "Sans direction") === d)))),
  ).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
  const byTeam = guard(
    [...new Set(rows.map((r) => r.mgr ?? ""))].map((m) => barRow(m || "none", m ? `Équipe de ${teamName(m)}` : "Sans N+1", scored(rows.filter((r) => (r.mgr ?? "") === m)))),
  ).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));

  const shownSurveys = survey ? [survey] : data.surveys.filter((s) => !s.anonymous);
  const questionRows = guard(
    shownSurveys.flatMap((s) =>
      s.questions.filter(isRated).map((q) =>
        barRow(
          `${s.id}:${q.id}`,
          survey ? q.label : `${q.label} · ${s.title}`,
          rows
            .filter((r) => r.surveyId === s.id)
            .map((r) => Number(r.answers[q.id]))
            .filter((n) => n >= 1 && n <= 5),
        ),
      ),
    ),
  );
  const choiceQuestions = (survey?.questions ?? []).filter((q) => q.type === "choice");

  const comments = hidden
    ? []
    : shownSurveys
        .flatMap((s) =>
          s.questions
            .filter((q) => q.type === "text")
            .flatMap((q) => rows.filter((r) => r.surveyId === s.id && typeof r.answers[q.id] === "string" && String(r.answers[q.id]).trim()).map((r) => ({ r, q, text: String(r.answers[q.id]) }))),
        )
        .sort((a, b) => b.r.createdAt.localeCompare(a.r.createdAt))
        .slice(0, 30);

  // Vigilance : moyenne des 3 dernières réponses ≤ 2 (enquêtes nominatives seulement).
  const alerts = useMemo(() => {
    const byPerson = new Map<string, Row[]>();
    for (const r of base) if (r.score !== null && r.userId) byPerson.set(r.userId, [...(byPerson.get(r.userId) ?? []), r]);
    return [...byPerson.entries()]
      .map(([id, list]) => {
        const last = list.slice(-3).map((r) => r.score!);
        return { id, person: people.get(id), last, mean: avg(last)!, trend: list.slice(-12).map((r) => r.score!), lastDay: list[list.length - 1].day };
      })
      .filter((a) => a.last.length >= 2 && a.mean <= 2)
      .sort((a, b) => a.mean - b.mean);
  }, [base, people]);

  const perPerson = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of rows) if (r.userId) m.set(r.userId, [...(m.get(r.userId) ?? []), r]);
    return [...m.entries()]
      .map(([id, list]) => ({ id, person: people.get(id), list, n: list.length, mean: avg(scored(list)), last: list[list.length - 1] }))
      .sort((a, b) => (a.mean ?? 9) - (b.mean ?? 9));
  }, [rows, people]);

  const sel = "rounded-btn border border-line bg-panel px-2.5 py-1.5 text-[12px] font-semibold text-ink outline-none";
  const grainLabel = GRAINS.find((x) => x.id === grain)!.label;

  return (
    <div className="hr-levels space-y-4">
      <LevelStyle />
      {/* Filtres : une seule rangée au-dessus des graphiques. */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-card border border-line bg-card/95 px-3 py-2.5 backdrop-blur">
        <select value={surveyId} onChange={(e) => setSurveyId(e.target.value)} className={`${sel} max-w-[260px]`}>
          <option value="all">Toutes les enquêtes</option>
          {data.surveys.map((s) => (
            <option key={s.id} value={s.id}>
              {s.active ? "● " : "○ "}
              {s.title}
            </option>
          ))}
        </select>
        <Seg items={RANGES} value={range} onChange={setRange} />
        <Seg items={GRAINS} value={g} onChange={setG} />
        {directions.length > 0 && (
          <select value={direction} onChange={(e) => setDirection(e.target.value)} className={sel}>
            <option value="">Toutes les directions</option>
            {directions.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        )}
        {data.scope === "all" && teams.length > 0 && (
          <select value={team} onChange={(e) => setTeam(e.target.value)} className={sel}>
            <option value="">Toutes les équipes</option>
            {teams.map(([id, name]) => (
              <option key={id} value={id}>
                Équipe de {name}
              </option>
            ))}
          </select>
        )}
        {grain !== g && <span className="text-[11px] text-ink-4">regroupé par semaine sur une si longue période</span>}
      </div>

      {/* KPI */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Note moyenne" emoji={mean !== null ? levelOf(mean).emoji : undefined} value={fmt(mean)} unit="/ 5" delta={mean !== null && prevMean !== null ? mean - prevMean : null} hint="vs période précédente" />
        <Kpi label="Indice de satisfaction" value={index === null ? "—" : `${index > 0 ? "+" : ""}${index}`} delta={index !== null && prevIndex !== null ? index - prevIndex : null} deltaUnit=" pts" hint="% de 4-5 moins % de 1-2" />
        <Kpi label="Participation" value={pct(participation)} hint={`${respondents.size} / ${audience.length} personnes · ${rows.length} réponses`} />
        {mask ? (
          <Kpi label="Vigilance" emoji="🕶️" value="—" hint="pas de suivi individuel : enquête anonyme" />
        ) : (
          <Kpi label="Vigilance" emoji={alerts.length ? "⚠️" : "✅"} value={String(alerts.length)} unit={alerts.length > 1 ? "personnes" : "personne"} hint="3 dernières notes ≤ 2 en moyenne" />
        )}
      </div>

      {mask && (
        <p className="flex items-center gap-2 rounded-card border border-line bg-sel-bg px-4 py-2.5 text-[12px] text-ink-2">
          <span className="text-[16px]">🕶️</span> Enquête anonyme : aucune réponse n&rsquo;est liée à une personne. Tout groupe de moins de {ANON_MIN} réponses (jour, direction, équipe…) est masqué.
        </p>
      )}
      {!survey && anonIds.size > 0 && <p className="text-[11px] text-ink-4">🕶️ Les enquêtes anonymes ne sont pas mêlées à cette vue : choisissez-les une par une.</p>}

      {scores.length === 0 || hidden ? (
        <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-line-strong bg-card px-6 py-16 text-center">
          <span className="text-[40px]">📭</span>
          <p className="text-sm font-bold text-ink-2">{hidden && scores.length ? `Seulement ${scores.length} réponse${scores.length > 1 ? "s" : ""} : il en faut ${ANON_MIN} pour afficher une enquête anonyme.` : "Aucune réponse notée sur cette période."}</p>
          <p className="text-xs text-ink-4">Élargissez la période ou changez d&rsquo;enquête.</p>
        </div>
      ) : (
        <>
          <Card
            title="Évolution de la note moyenne"
            sub={`Par ${grainLabel.toLowerCase()} · survolez pour le détail`}
            right={
              <button onClick={() => setTable((t) => !t)} className={`flex items-center gap-1.5 rounded-btn border px-2.5 py-1 text-[11px] font-semibold ${table ? "border-navy bg-navy text-white" : "border-line text-ink-3 hover:text-ink"}`}>
                <Table2 size={12} /> Tableau
              </button>
            }
          >
            {table ? (
              <div className="max-h-[320px] overflow-auto">
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0 bg-card text-left text-[10px] uppercase tracking-wider text-ink-4">
                    <tr>
                      <th className="py-1.5 font-bold">Période</th>
                      <th className="font-bold">Réponses</th>
                      <th className="font-bold">Moyenne</th>
                      {LEVELS.map((l) => (
                        <th key={l.value} className="text-center font-bold" title={l.label}>
                          {l.emoji}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {points
                      .filter((p) => p.n)
                      .reverse()
                      .map((p) => (
                        <tr key={p.b} className="border-t border-line">
                          <td className="py-1.5 capitalize text-ink-2">{bucketLabel(p.b, grain, true)}</td>
                          <td className="tabular-nums text-ink-3">{p.n}</td>
                          <td className="font-bold tabular-nums text-ink">{fmt(p.avg)}</td>
                          {p.dist.map((d, i) => (
                            <td key={i} className="text-center tabular-nums text-ink-3">
                              {d || "·"}
                            </td>
                          ))}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <ScoreTrend points={points} g={grain} />
            )}
          </Card>

          <div className="grid gap-4 xl:grid-cols-5">
            <Card title="Répartition des humeurs" sub="Au-dessus de l'axe : bien et très bien · en dessous : pas terrible et très mal · le neutre à cheval" className="xl:col-span-3">
              <DivergingBars points={points} g={grain} />
              <div className="mt-3">
                <Legend />
              </div>
            </Card>
            <Card title="Calendrier" sub="Note moyenne de chaque jour, 6 derniers mois" className="xl:col-span-2">
              <CalendarHeat byDay={byDay} today={today} />
              <div className="mt-3">
                <Legend />
              </div>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            <Card title={survey ? "Par question" : "Par question (toutes enquêtes)"} sub="Note moyenne et répartition des réponses">
              <AvgBars rows={questionRows} />
            </Card>
            <Card title="Par jour de la semaine" sub="Le moral a-t-il un jour ?">
              <AvgBars rows={weekdays} />
            </Card>
            {data.scope === "all" ? (
              <Card title="Par direction" sub="Direction renseignée dans la fiche RH">
                <AvgBars rows={byDirection} />
              </Card>
            ) : mask ? (
              <Card title="Par équipe (N+1)" sub="Réponses anonymes regroupées par responsable direct">
                <AvgBars rows={byTeam} empty={`Moins de ${ANON_MIN} réponses par équipe.`} />
              </Card>
            ) : (
              <Card title="Par personne" sub="Note moyenne sur la période">
                <AvgBars rows={perPerson.map((p) => barRow(p.id, p.person?.name ?? "—", scored(p.list), <PersonAvatar id={p.id} name={p.person?.name ?? "?"} url={p.person?.avatarUrl} size={18} />))} />
              </Card>
            )}
            {data.scope === "all" && byTeam.length > 1 && (
              <Card title="Par équipe (N+1)" sub="Regroupé par responsable direct">
                <AvgBars rows={byTeam} />
              </Card>
            )}
            {choiceQuestions.map((q) => {
              const counts = (q.options ?? []).map((o) => ({ o, n: rows.filter((r) => r.answers[q.id] === o).length }));
              const total = counts.reduce((a, b) => a + b.n, 0);
              if (!enough(total)) return null;
              return (
                <Card key={q.id} title={q.label} sub={`${total} réponse${total > 1 ? "s" : ""}`}>
                  <div className="space-y-2.5">
                    {counts.map((c) => (
                      <div key={c.o}>
                        <div className="mb-1 flex justify-between text-[12px]">
                          <span className="font-semibold text-ink-2">{c.o}</span>
                          <span className="tabular-nums text-ink-3">
                            {c.n} · <b className="text-ink">{pct(total ? c.n / total : 0)}</b>
                          </span>
                        </div>
                        <div className="h-2.5 overflow-hidden rounded-full bg-track">
                          <div className="h-full rounded-full bg-navy" style={{ width: `${total ? (c.n / total) * 100 : 0}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Ce qu'ils en disent" sub={`${comments.length} commentaire${comments.length > 1 ? "s" : ""} récent${comments.length > 1 ? "s" : ""}`}>
              {comments.length === 0 ? (
                <p className="py-6 text-center text-xs text-ink-4">Pas de commentaire sur la période.</p>
              ) : (
                <ul className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
                  {comments.map(({ r, q, text }) => (
                    <li key={`${r.id}:${q.id}`} className="flex gap-3">
                      {r.userId ? <PersonAvatar id={r.userId} name={r.person?.name ?? "?"} url={r.person?.avatarUrl} size={30} /> : <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-chip-bg text-[15px]">🕶️</span>}
                      <div className="min-w-0 flex-1 rounded-card rounded-tl-[4px] bg-panel px-3 py-2">
                        <div className="flex items-center gap-2 text-[11px]">
                          <b className="truncate text-ink">{r.userId ? (r.person?.name ?? "—") : "Anonyme"}</b>
                          <span className="text-ink-4">{new Date(r.createdAt).toLocaleDateString("fr-FR", r.userId ? { day: "numeric", month: "short" } : { month: "long" })}</span>
                          <span className="ml-auto">
                            <ScoreBadge score={r.score} size="sm" />
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-[13px] text-ink-2">{text}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {!mask && <Card title="Points de vigilance" sub="Personnes dont les dernières notes sont basses : à rencontrer" right={alerts.length ? <AlertTriangle size={16} className="text-warn" /> : undefined}>
              {alerts.length === 0 ? (
                <div className="flex flex-col items-center gap-1 py-8 text-center">
                  <span className="text-[32px]">🌤️</span>
                  <p className="text-xs text-ink-4">Personne en difficulté d&rsquo;après les réponses.</p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {alerts.map((a) => (
                    <li key={a.id} className="flex items-center gap-3 rounded-btn border border-line px-3 py-2">
                      <PersonAvatar id={a.id} name={a.person?.name ?? "?"} url={a.person?.avatarUrl} size={34} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-bold text-ink">{a.person?.name ?? "—"}</p>
                        <p className="truncate text-[11px] text-ink-4">
                          {a.person?.managerName ? `N+1 : ${a.person.managerName} · ` : ""}dernière réponse le {new Date(`${a.lastDay}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
                        </p>
                      </div>
                      <Sparkline values={a.trend} />
                      <ScoreBadge score={a.mean} size="sm" />
                    </li>
                  ))}
                </ul>
              )}
            </Card>}
          </div>

          {data.scope === "all" && !mask && (
            <Card title="Toutes les personnes" sub="Sur la période, des notes les plus basses aux plus hautes">
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0 bg-card text-left text-[10px] uppercase tracking-wider text-ink-4">
                    <tr>
                      <th className="py-1.5 font-bold">Personne</th>
                      <th className="font-bold">Direction</th>
                      <th className="font-bold">N+1</th>
                      <th className="font-bold">Réponses</th>
                      <th className="font-bold">Moyenne</th>
                      <th className="font-bold">Tendance</th>
                      <th className="font-bold">Dernière</th>
                    </tr>
                  </thead>
                  <tbody>
                    {perPerson.map((p) => (
                      <tr key={p.id} className="border-t border-line">
                        <td className="py-1.5">
                          <span className="flex items-center gap-2">
                            <PersonAvatar id={p.id} name={p.person?.name ?? "?"} url={p.person?.avatarUrl} size={22} />
                            <span className="font-semibold text-ink">{p.person?.name ?? "—"}</span>
                          </span>
                        </td>
                        <td className="text-ink-3">{p.person?.direction || "—"}</td>
                        <td className="text-ink-3">{p.person?.managerName || "—"}</td>
                        <td className="tabular-nums text-ink-3">{p.n}</td>
                        <td>
                          <ScoreBadge score={p.mean} size="sm" />
                        </td>
                        <td>
                          <Sparkline values={scored(p.list).slice(-12)} />
                        </td>
                        <td className="text-ink-3">{new Date(p.last.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
