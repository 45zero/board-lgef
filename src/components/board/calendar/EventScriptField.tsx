"use client";

import { useState } from "react";
import { Sparkles, Undo2, Loader2 } from "lucide-react";
import { proposeEventScript } from "@/app/actions/event-script";
import { ORG_LABELS, type OrgKey } from "@/lib/board/tokens";

// Champ « Descriptif / Script » de la fiche événement (ordinateur et mobile). L'organisateur écrit
// deux lignes + les personnes à interviewer ; « Rédiger le script » demande à Claude un script de
// tournage pour le vidéaste. Le texte est enregistré dans events.message, comme l'ancien « Message ».

const PLACEHOLDER =
  "Expliquez l'événement en deux lignes, très rapidement, et indiquez les personnes à interviewer.\nEx. : Festival foot à 8 des U11 féminines au stade Saint-Symphorien. Interviewer la présidente du club et une éducatrice.";

function whenLabel(startISO: string | null, endISO: string | null) {
  if (!startISO) return "";
  const fmt = (iso: string, time: boolean) =>
    new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
    }).format(new Date(iso));
  if (endISO && endISO.slice(0, 10) !== startISO.slice(0, 10)) return `du ${fmt(startISO, false)} au ${fmt(endISO, false)}`;
  return fmt(startISO, true);
}

export function EventScriptField({
  value,
  onChange,
  title,
  org,
  location,
  startISO,
  endISO,
  mobile = false,
}: {
  value: string;
  onChange: (v: string) => void;
  title: string;
  org: OrgKey;
  location: string;
  startISO: string | null;
  endISO: string | null;
  mobile?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Texte d'avant la rédaction, pour revenir en arrière.
  const [previous, setPrevious] = useState<string | null>(null);

  const canWrite = value.trim().length >= 10 && !busy;

  const write = async () => {
    setBusy(true);
    setError(null);
    const res = await proposeEventScript({
      brief: value,
      title,
      category: ORG_LABELS[org] ?? "",
      location,
      when: whenLabel(startISO, endISO),
    }).catch(() => ({ text: null, error: "La rédaction automatique n'a pas répondu : réessayez dans un instant." }));
    setBusy(false);
    if (res.text) {
      setPrevious(value);
      onChange(res.text);
    } else setError(res.error);
  };

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label className="block text-[10px] font-mono uppercase tracking-[0.1em] text-ink-4">Descriptif / Script</label>
        {previous !== null && !busy && (
          <button
            type="button"
            onClick={() => {
              onChange(previous);
              setPrevious(null);
            }}
            className="flex items-center gap-1 text-[11px] font-semibold text-link hover:underline"
          >
            <Undo2 size={12} /> Revenir à mon texte
          </button>
        )}
      </div>
      <textarea
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setError(null);
        }}
        rows={value.length > 300 ? (mobile ? 10 : 12) : 3}
        placeholder={PLACEHOLDER}
        disabled={busy}
        className={`w-full rounded-btn border border-line px-3 text-sm outline-none disabled:opacity-60 ${mobile ? "py-2.5" : "py-2"}`}
      />
      <div className={`mt-1.5 flex gap-2 ${mobile ? "flex-col items-stretch" : "items-center justify-between"}`}>
        <p className="text-[11px] text-ink-4">
          Le board en fait un script de tournage : plans, déroulé, questions d&rsquo;interview.
        </p>
        <button
          type="button"
          onClick={() => void write()}
          disabled={!canWrite}
          title={value.trim().length < 10 ? "Écrivez d'abord deux lignes sur l'événement" : undefined}
          className={`flex shrink-0 items-center justify-center gap-1.5 rounded-btn bg-navy px-3 text-xs font-bold text-white disabled:opacity-50 ${mobile ? "py-2.5" : "py-1.5"}`}
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
          {busy ? "Rédaction du script…" : previous !== null ? "Retravailler le script" : "Rédiger le script"}
        </button>
      </div>
      {error && <p className="mt-1 text-[11px] text-red">{error}</p>}
    </div>
  );
}
