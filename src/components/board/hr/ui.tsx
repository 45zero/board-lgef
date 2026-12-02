"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Eraser } from "lucide-react";
import { SCALES, STATUS_LABELS, type InterviewStatus, type ScaleId, type ScaleOption } from "@/lib/hr/forms";

// Briques visuelles des dossiers salariés : avatar, pastilles, échelle à smileys, choix en puces,
// étapes du circuit de signature, pad de signature.

export const kicker = "font-mono text-[10px] uppercase tracking-[0.14em] text-ink-4";

const TONES = ["#12305F", "#E1141B", "#2C7A5B", "#D98A0B", "#5B3FA8", "#2F52B0", "#0E7490"];
const toneOf = (id: string) => TONES[[...id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % TONES.length];
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";

export function PersonAvatar({ id, name, url, size = 40, className = "" }: { id: string; name: string; url?: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.36)) };
  if (url)
    // eslint-disable-next-line @next/next/no-img-element -- photo de profil hébergée par Supabase
    return <img src={url} alt={name} style={style} className={`shrink-0 rounded-full object-cover ${className}`} />;
  return (
    <span
      style={{ ...style, background: `linear-gradient(135deg, ${toneOf(id)}, ${toneOf(id + "x")})` }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-extrabold text-white ${className}`}
    >
      {initialsOf(name)}
    </span>
  );
}

export const STATUS_TONE: Record<InterviewStatus, string> = {
  draft: "bg-chip-bg text-ink-3",
  employee: "bg-warn-bg text-warn",
  manager: "bg-sel-bg text-link",
  done: "bg-good-bg text-good",
};

export function StatusPill({ status, className = "" }: { status: InterviewStatus; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_TONE[status]} ${className}`}>
      {status === "done" ? <Check size={10} strokeWidth={3} /> : <span className={`h-1.5 w-1.5 rounded-full bg-current ${status !== "draft" ? "animate-pulse" : ""}`} />}
      {STATUS_LABELS[status]}
    </span>
  );
}

/** Circuit : préparation → signature du salarié → signature du N+1 → signé. */
export function Steps({ status, compact = false }: { status: InterviewStatus; compact?: boolean }) {
  const order: InterviewStatus[] = ["draft", "employee", "manager", "done"];
  const labels = ["Préparation", "Salarié", "N+1", "Signé"];
  const at = order.indexOf(status);
  return (
    <div className="flex items-center gap-1.5">
      {order.map((s, i) => {
        const past = i < at || status === "done";
        return (
          <div key={s} className="flex items-center gap-1.5">
            <span
              className={`flex items-center justify-center rounded-full font-bold transition-all ${compact ? "h-4 w-4 text-[8px]" : "h-6 w-6 text-[10px]"} ${
                past ? "bg-good text-white" : i === at ? "bg-navy text-white ring-4 ring-navy/15" : "bg-chip-bg text-ink-4"
              }`}
            >
              {past ? <Check size={compact ? 9 : 12} strokeWidth={3} /> : i + 1}
            </span>
            {!compact && <span className={`text-[11px] font-semibold ${i === at ? "text-ink" : "text-ink-4"}`}>{labels[i]}</span>}
            {i < order.length - 1 && <span className={`h-px ${compact ? "w-2" : "w-5"} ${past ? "bg-good" : "bg-line-strong"}`} />}
          </div>
        );
      })}
    </div>
  );
}

const SCALE_TONES: Record<ScaleOption["tone"], string> = {
  none: "border-line-strong bg-chip-bg text-ink-3",
  bad: "border-bad/50 bg-bad-bg text-bad",
  mid: "border-warn/50 bg-warn-bg text-warn",
  good: "border-good/50 bg-good-bg text-good",
  top: "border-link/50 bg-sel-bg text-link",
};

/** Échelle à smileys : un clic choisit, un second clic sur le même retire. */
export function EmojiScale({ scale, value, onChange, disabled }: { scale: ScaleId; value: string | undefined; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {SCALES[scale].map((o) => {
        const on = value === o.value;
        if (disabled && !on) return null;
        return (
          <button
            key={o.value}
            type="button"
            disabled={disabled}
            title={o.label}
            onClick={() => onChange(on ? "" : o.value)}
            className={`group flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all ${
              on ? `${SCALE_TONES[o.tone]} scale-[1.04] shadow-sm` : "border-line bg-card text-ink-3 hover:border-line-strong hover:text-ink"
            } ${disabled ? "cursor-default" : ""}`}
          >
            <span className={`text-[17px] leading-none transition-transform ${on ? "scale-110" : "grayscale-[0.6] group-hover:scale-110 group-hover:grayscale-0"}`}>{o.emoji}</span>
            {o.label}
          </button>
        );
      })}
      {disabled && !value && <span className="text-xs text-ink-4">—</span>}
    </div>
  );
}

export function Chips({ options, value, onChange, disabled }: { options: string[]; value: string | undefined; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value === o;
        if (disabled && !on) return null;
        return (
          <button
            key={o}
            type="button"
            disabled={disabled}
            onClick={() => onChange(on ? "" : o)}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              on ? "border-navy bg-navy text-white" : "border-line bg-card text-ink-3 hover:border-line-strong hover:text-ink"
            } ${disabled ? "cursor-default" : ""}`}
          >
            {o}
          </button>
        );
      })}
      {disabled && !value && <span className="text-xs text-ink-4">—</span>}
    </div>
  );
}

/** Zone de texte qui grandit avec son contenu. */
export function AutoText({ value, onChange, placeholder, disabled, minRows = 2 }: { value: string; onChange: (v: string) => void; placeholder?: string; disabled?: boolean; minRows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  if (disabled) return <p className={`whitespace-pre-wrap text-[13px] leading-relaxed ${value ? "text-ink-2" : "text-ink-4"}`}>{value || "—"}</p>;
  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full resize-none rounded-btn border border-line bg-panel px-3 py-2 text-[13px] leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-navy focus:bg-card"
    />
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-ink-4">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-ink-4">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "w-full rounded-btn border border-line bg-panel px-3 py-2 text-[13px] text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-navy focus:bg-card disabled:border-transparent disabled:bg-transparent disabled:px-0 disabled:text-ink-2";

/** Pad de signature (souris, doigt, stylet) : PNG transparent. */
export function SignaturePad({ onChange }: { onChange: (png: string | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    const ctx = c.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0B1D3C";
  }, []);

  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const clear = () => {
    const c = canvas.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setEmpty(true);
    onChange(null);
  };

  return (
    <div className="relative">
      <canvas
        ref={canvas}
        className="h-[170px] w-full touch-none rounded-card border-2 border-dashed border-line-strong bg-white"
        onPointerDown={(e) => {
          drawing.current = true;
          canvas.current!.setPointerCapture(e.pointerId);
          const ctx = canvas.current!.getContext("2d")!;
          const p = point(e);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + 0.1, p.y + 0.1);
          ctx.stroke();
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = canvas.current!.getContext("2d")!;
          const p = point(e);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }}
        onPointerUp={() => {
          if (!drawing.current) return;
          drawing.current = false;
          setEmpty(false);
          onChange(canvas.current!.toDataURL("image/png"));
        }}
      />
      {empty && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm font-semibold text-ink-4">Signez ici avec la souris ou le doigt</span>}
      <span className="pointer-events-none absolute bottom-8 left-6 right-6 border-b border-line" />
      {!empty && (
        <button type="button" onClick={clear} className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-[11px] font-semibold text-ink-3 shadow-sm hover:text-ink">
          <Eraser size={12} /> Effacer
        </button>
      )}
    </div>
  );
}

export function useToast() {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const show = useCallback((m: string) => {
    setMessage(m);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(null), 4500);
  }, []);
  const node = message ? <div className="fixed bottom-6 right-6 z-[120] max-w-sm rounded-btn bg-ink px-4 py-3 text-sm text-white shadow-card">{message}</div> : null;
  return { show, node };
}
