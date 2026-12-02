import { NextResponse } from "next/server";
import { getInterview } from "@/app/actions/hr";
import { interviewPdf } from "@/lib/hr/pdf";
import { KIND_LABELS } from "@/lib/hr/forms";

// Compte rendu d'entretien en PDF : ?id=<entretien> (&dl=1 pour télécharger). Mêmes droits que
// l'écran (getInterview : le salarié une fois le compte rendu envoyé, sa hiérarchie, les RH).

const fail = (status: number, error: string) => new NextResponse(error, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(400, "Entretien invalide.");
  const res = await getInterview(id);
  if (!res.ok) return fail(403, res.error);
  const bytes = await interviewPdf(res.data);
  const name = `${KIND_LABELS[res.data.kind]} ${res.data.year} ${res.data.personName}`
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w\- ]+/g, "")
    .trim();
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${url.searchParams.get("dl") ? "attachment" : "inline"}; filename="${name}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
