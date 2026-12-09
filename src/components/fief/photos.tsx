"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Plus, Trash2 } from "lucide-react";

// Photos d'une membre FIEF : profil (carré 512 px, /api/fief/avatar) et couverture (bandeau 3:1,
// 1500 × 500 px, /api/fief/cover). Recadrage au centre et compression dans le navigateur avant l'envoi.

export type FiefPhotoKind = "avatar" | "cover";

/** Recadre au centre au format largeur × hauteur et exporte en JPEG. */
async function cropJpeg(file: File, width: number, height: number) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const ratio = width / height;
  const sw = Math.min(bitmap.width, bitmap.height * ratio);
  const sh = sw / ratio;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - sw) / 2, (bitmap.height - sh) / 2, sw, sh, 0, 0, width, height);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Photo illisible."))), "image/jpeg", 0.88));
}

export const squareJpeg = (file: File) => cropJpeg(file, 512, 512);

export async function uploadFiefPhoto(kind: FiefPhotoKind, file: File) {
  const blob = kind === "cover" ? await cropJpeg(file, 1500, 500) : await squareJpeg(file);
  const form = new FormData();
  form.append("file", new File([blob], `${kind}.jpg`, { type: "image/jpeg" }));
  const res = await fetch(`/api/fief/${kind}`, { method: "POST", body: form });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) throw new Error(json.error ?? "Envoi impossible.");
}

export async function removeFiefPhoto(kind: FiefPhotoKind) {
  await fetch(`/api/fief/${kind}`, { method: "DELETE" }).catch(() => null);
}

/** Petit « + » posé sur une photo : importer / remplacer, ou retirer. */
export function PhotoPlusButton({
  kind,
  hasPhoto,
  onChanged,
  className = "",
}: {
  kind: FiefPhotoKind;
  hasPhoto: boolean;
  onChanged: () => void;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const what = kind === "cover" ? "la photo de couverture" : "la photo de profil";

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const run = async (job: () => Promise<void>) => {
    setOpen(false);
    setBusy(true);
    setError(null);
    try {
      await job();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Envoi impossible.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={box} className={`absolute ${className}`}>
      <button
        type="button"
        onClick={() => (hasPhoto ? setOpen((o) => !o) : input.current?.click())}
        disabled={busy}
        aria-label={hasPhoto ? `Modifier ${what}` : `Ajouter ${what}`}
        title={hasPhoto ? `Modifier ${what}` : `Ajouter ${what}`}
        className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-f-surface bg-f-accent text-white shadow-md transition hover:brightness-110 disabled:opacity-70"
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Plus size={18} strokeWidth={2.6} />}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void run(() => uploadFiefPhoto(kind, file));
        }}
      />
      {open && (
        <div className="absolute right-0 top-11 z-20 w-60 overflow-hidden rounded-xl border border-f-border bg-f-surface py-1 text-sm font-semibold text-f-text shadow-xl">
          <button type="button" onClick={() => input.current?.click()} className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-f-subtle">
            <ImagePlus size={16} /> Importer une autre photo
          </button>
          <button type="button" onClick={() => void run(() => removeFiefPhoto(kind))} className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-f-danger hover:bg-f-subtle">
            <Trash2 size={16} /> Retirer {what}
          </button>
        </div>
      )}
      {error && <p className="absolute right-0 top-11 z-20 w-56 rounded-lg bg-f-surface px-3 py-2 text-xs text-f-danger shadow-lg">{error}</p>}
    </div>
  );
}
