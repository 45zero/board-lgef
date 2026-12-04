"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Sparkles, Undo2, Wand2 } from "lucide-react";
import { proposePublicationCaption, type CaptionSource } from "@/app/actions/publication-caption";

/**
 * Sous le champ texte d'une publication : Claude propose un texte prêt à publier à partir de ce que
 * le board sait du média (événement, date, lieu, description, nombre de photos / vidéos) et d'aperçus
 * des photos / vidéos (lus côté serveur, ou fournis par `getImages` avant l'envoi des médias), ou retouche
 * le texte actuel selon une consigne (« plus court », « ajoute le score 3-1 »…). Texte vide à
 * l'ouverture : une première proposition est préparée tout de suite. « Annuler » remet le texte
 * d'avant la dernière proposition.
 */
export function CaptionAssistant({
  source,
  value,
  onChange,
  networks,
  autoStart = false,
  getImages,
}: {
  source: CaptionSource;
  value: string;
  onChange: (text: string) => void;
  networks: string[];
  autoStart?: boolean;
  /** Aperçus JPEG (data URL) des médias pas encore envoyés — fenêtre « Nouvelle publication ». */
  getImages?: () => Promise<string[]>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retouching, setRetouching] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [previous, setPrevious] = useState<string | null>(null);
  const [fromClaude, setFromClaude] = useState(false);

  const run = async (opts: { current: string; instruction: string }) => {
    setBusy(true);
    setError(null);
    const images = getImages ? await getImages().catch(() => []) : undefined;
    const res = await proposePublicationCaption(source, { ...opts, networks, images });
    setBusy(false);
    if (res.error || !res.text) return setError(res.error ?? "Pas de proposition.");
    setPrevious(opts.current);
    setFromClaude(true);
    onChange(res.text);
    setRetouching(false);
    setInstruction("");
  };

  // Première proposition à l'ouverture d'un média sans texte (une seule fois).
  const started = useRef(false);
  useEffect(() => {
    if (!autoStart || started.current || value.trim()) return;
    started.current = true;
    void run({ current: "", instruction: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uniquement au montage
  }, []);

  const btn =
    "inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[11px] font-semibold text-ink-2 hover:bg-hover disabled:opacity-50";

  return (
    <div className="-mt-1 space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {busy ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-4">
            <Loader2 size={12} className="animate-spin" /> Rédaction d'une proposition…
          </span>
        ) : (
          <>
            <button type="button" onClick={() => void run({ current: value, instruction: "" })} className={btn} title="Rédiger un texte à partir des informations du média">
              <Sparkles size={12} /> {value.trim() ? "Nouvelle proposition" : "Proposer un texte"}
            </button>
            {value.trim() && (
              <button type="button" onClick={() => setRetouching((v) => !v)} className={btn} aria-expanded={retouching}>
                <Wand2 size={12} /> Retoucher
              </button>
            )}
            {previous !== null && (
              <button
                type="button"
                onClick={() => {
                  onChange(previous);
                  setPrevious(null);
                  setFromClaude(false);
                }}
                className={btn}
                title="Revenir au texte d'avant la proposition"
              >
                <Undo2 size={12} /> Annuler
              </button>
            )}
            {fromClaude && <span className="text-[10px] text-ink-4">Proposition automatique : relisez avant de publier.</span>}
          </>
        )}
      </div>
      {retouching && !busy && (
        <div className="flex gap-1.5">
          <input
            autoFocus
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && instruction.trim()) {
                e.preventDefault();
                void run({ current: value, instruction });
              }
            }}
            placeholder="Ex. : plus court, plus d'emojis, ajoute le score 3-1, cite le club de Metz…"
            className="min-w-0 flex-1 rounded-btn border border-line px-2.5 py-1.5 text-xs outline-none"
          />
          <button
            type="button"
            disabled={!instruction.trim()}
            onClick={() => void run({ current: value, instruction })}
            className="rounded-btn bg-navy px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            Appliquer
          </button>
        </div>
      )}
      {error && <p className="text-[11px] text-bad">{error}</p>}
    </div>
  );
}

/**
 * Aperçus des photos choisies dans le navigateur, avant leur envoi : 4 au plus (répartis sur la
 * sélection), réduits à 640 px en JPEG pour rester légers. Les vidéos ne sont pas lues ici.
 */
export async function localPreviewImages(files: File[]): Promise<string[]> {
  const photos = files.filter((f) => f.type.startsWith("image/"));
  const n = Math.min(4, photos.length);
  const picked = n < photos.length ? Array.from({ length: n }, (_, i) => photos[Math.round((i * (photos.length - 1)) / Math.max(n - 1, 1))]) : photos;
  const out: string[] = [];
  for (const f of picked) {
    try {
      const bmp = await createImageBitmap(f);
      const scale = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      bmp.close();
      out.push(canvas.toDataURL("image/jpeg", 0.7));
    } catch {
      // format non lisible par le navigateur (HEIC…) : ignoré
    }
  }
  return out;
}
