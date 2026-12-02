import { NextResponse } from "next/server";
import { hrViewer, readableDocument } from "@/lib/hr/access";
import { getHrStorage } from "@/lib/hr/storage";

// Fichier d'un dossier salarié (Drive du board, jamais partagé) : ?id=<document> (&dl=1 pour télécharger).
// Mêmes droits que l'écran (src/lib/hr/access.ts) ; le contenu est relayé depuis le Drive.

export const maxDuration = 60;

const fail = (status: number, error: string) => new NextResponse(error, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

export async function GET(request: Request) {
  const url = new URL(request.url);
  let doc;
  try {
    doc = await readableDocument(await hrViewer(), url.searchParams.get("id") ?? "");
  } catch (e) {
    return fail(403, e instanceof Error ? e.message : "Accès refusé.");
  }
  if (!doc.file_ref) return fail(404, "Fichier indisponible.");
  const res = await (await getHrStorage()).fetch(doc.file_ref);
  if (!res.ok || !res.body) return fail(502, "Le Drive n'a pas rendu le fichier : réessayez.");
  const name = encodeURIComponent(doc.file_name);
  return new NextResponse(res.body, {
    headers: {
      "Content-Type": doc.mime_type || res.headers.get("content-type") || "application/octet-stream",
      "Content-Disposition": `${url.searchParams.get("dl") ? "attachment" : "inline"}; filename*=UTF-8''${name}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
