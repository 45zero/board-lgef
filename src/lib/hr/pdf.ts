import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { KIND_LABELS, STATUS_LABELS, emptyIdentity, rowsOf, scaleOption, sectionsOf, textOf, themesOf, type Column } from "@/lib/hr/forms";
import type { InterviewFull, Signature } from "@/lib/hr/types";

// Compte rendu d'entretien en PDF (route /api/hr/interview-pdf) : mêmes blocs que les fiches Excel
// (identité, rubriques, date de convocation, signatures du collaborateur et du supérieur).

const NAVY = rgb(0.04, 0.2, 0.4);
const GREY = rgb(0.39, 0.45, 0.55);
const INK = rgb(0.12, 0.16, 0.23);
const BAND = rgb(0.85, 0.91, 0.96);
const LINE = rgb(0.82, 0.85, 0.9);

/** Caractères hors WinAnsi (emoji…) retirés : les polices standard du PDF ne les connaissent pas. */
const pdfSafe = (s: string) =>
  s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\x7E -ÿŒœ€\n]/g, "")
    .trim();

const fmtDay = (d: string | null | undefined) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("fr-FR") : "");

const cellText = (col: Column, value: string | undefined) => {
  if (!value) return "";
  if (col.type === "scale" && col.scale) return scaleOption(col.scale, value)?.label ?? value;
  if (col.type === "date") return fmtDay(value);
  return value;
};

export async function interviewPdf(iv: InterviewFull): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(pdfSafe(`${KIND_LABELS[iv.kind]} ${iv.year} - ${iv.personName}`));
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595;
  const H = 842;
  const M = 40;
  const CW = W - 2 * M;
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;

  const ensure = (h: number) => {
    if (y - h < M + 14) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }
  };
  const wrap = (text: string, f: PDFFont, size: number, width: number) => {
    const lines: string[] = [];
    for (const para of pdfSafe(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const test = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(test, size) > width && line) {
          lines.push(line);
          line = word;
        } else line = test;
      }
      lines.push(line);
    }
    return lines;
  };
  const para = (s: string, opts: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb>; x?: number; width?: number } = {}) => {
    const size = opts.size ?? 9.5;
    for (const l of wrap(s || "-", opts.f ?? font, size, opts.width ?? CW)) {
      ensure(size + 4);
      page.drawText(l, { x: opts.x ?? M, y: y - size, size, font: opts.f ?? font, color: opts.color ?? INK });
      y -= size + 3.5;
    }
  };
  const band = (title: string) => {
    ensure(46);
    y -= 10;
    page.drawRectangle({ x: M, y: y - 18, width: CW, height: 18, color: BAND });
    page.drawText(pdfSafe(title.toUpperCase()), { x: M + 6, y: y - 13, size: 9, font: bold, color: NAVY });
    y -= 26;
  };
  const pair = (l1: string, v1: string, l2?: string, v2?: string) => {
    ensure(15);
    const half = CW / 2;
    page.drawText(pdfSafe(l1), { x: M, y: y - 9, size: 8.5, font: bold, color: GREY });
    page.drawText(pdfSafe(v1 || "-"), { x: M + 110, y: y - 9, size: 9.5, font, color: INK });
    if (l2) {
      page.drawText(pdfSafe(l2), { x: M + half, y: y - 9, size: 8.5, font: bold, color: GREY });
      page.drawText(pdfSafe(v2 || "-"), { x: M + half + 100, y: y - 9, size: 9.5, font, color: INK });
    }
    y -= 15;
  };
  /** Tableau : colonnes de largeurs proportionnelles, lignes qui s'adaptent au texte. */
  const table = (headers: string[], rows: string[][], weights: number[]) => {
    const total = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map((w) => (w / total) * CW);
    const drawRow = (cells: string[], head: boolean) => {
      const f = head ? bold : font;
      const size = head ? 8 : 8.5;
      const wrapped = cells.map((c, i) => wrap(c || (head ? "" : "-"), f, size, widths[i] - 8));
      const h = Math.max(...wrapped.map((w) => w.length)) * (size + 3) + 6;
      ensure(h);
      if (head) page.drawRectangle({ x: M, y: y - h, width: CW, height: h, color: rgb(0.95, 0.96, 0.98) });
      let x = M;
      wrapped.forEach((lines, i) => {
        lines.forEach((l, j) => page.drawText(l, { x: x + 4, y: y - 4 - size - j * (size + 3), size, font: f, color: head ? GREY : INK }));
        x += widths[i];
      });
      page.drawLine({ start: { x: M, y: y - h }, end: { x: M + CW, y: y - h }, thickness: 0.5, color: LINE });
      y -= h;
    };
    drawRow(headers, true);
    rows.forEach((r) => drawRow(r, false));
    y -= 6;
  };

  // En-tête
  page.drawText(pdfSafe(`COMPTE RENDU D'ENTRETIEN ${iv.kind === "annuel" ? "ANNUEL" : "PROFESSIONNEL"}`), { x: M, y: y - 16, size: 15, font: bold, color: NAVY });
  y -= 24;
  para(`Ligue du Grand Est de Football · ${iv.year} · ${STATUS_LABELS[iv.status]}`, { color: GREY, size: 9 });
  y -= 4;
  pair(iv.kind === "annuel" ? "Type d'entretien" : "Nature", String(iv.data.type ?? ""), "Date de l'entretien", fmtDay(iv.interviewDate));

  const id = { ...emptyIdentity(), ...(iv.data.identity ?? {}) };
  band("Le collaborateur");
  pair("NOM", id.lastName, "PRÉNOM", id.firstName);
  if (iv.kind === "annuel") {
    pair("DIRECTION", id.direction);
    pair("POSTE OCCUPÉ", id.jobTitle);
  } else {
    pair("DIRECTION", id.direction, "RESPONSABLE", id.managerName);
    pair("POSTE OCCUPÉ", id.jobTitle, "DEPUIS LE", fmtDay(id.jobSince));
    pair("CATÉGORIE", id.category, "DEPUIS LE", fmtDay(id.categorySince));
  }
  band(iv.kind === "annuel" ? "Le supérieur hiérarchique" : "Personne qui conduit l'entretien");
  pair("NOM", id.interviewerLastName, "PRÉNOM", id.interviewerFirstName);
  pair("POSTE OCCUPÉ", id.interviewerJobTitle);

  for (const section of sectionsOf(iv.kind)) {
    band(section.title);
    for (const field of section.fields) {
      if (field.kind === "yesno") {
        const v = textOf(iv.data, field.key);
        pair(field.label, v === "oui" ? "Oui" : v === "non" ? "Non" : "");
      } else if (field.kind === "text") {
        para(field.label, { f: bold, size: 8.5, color: GREY });
        para(textOf(iv.data, field.key));
        y -= 4;
      } else if (field.kind === "table") {
        if (field.label) {
          ensure(60); // l'intitulé ne reste pas seul en bas de page
          para(field.label, { f: bold, size: 8.5, color: GREY });
        }
        const rows = rowsOf(iv.data, field.key).filter((r) => Object.values(r).some((x) => x?.trim()));
        table(
          ["", ...field.columns.map((c) => c.label)],
          (rows.length ? rows : [{}]).map((r, i) => [`${i + 1}.`, ...field.columns.map((c) => cellText(c, r[c.key]))]),
          [0.35, ...field.columns.map((c) => (c.type === "longtext" ? 2.4 : c.key === "title" ? 2.2 : 1.3))]
        );
      } else if (field.kind === "themes") {
        const values = themesOf(iv.data, field.key);
        table(
          [field.themeLabel, ...field.columns.map((c) => c.label)],
          field.themes.map((t) => [t.label, ...field.columns.map((c) => cellText(c, values[t.key]?.[c.key]))]),
          [2, ...field.columns.map((c) => (c.type === "longtext" ? 2.4 : 1.1))]
        );
      }
    }
  }

  // Signatures
  ensure(150);
  y -= 8;
  page.drawText("DATE DE LA CONVOCATION", { x: M, y: y - 9, size: 8.5, font: bold, color: GREY });
  page.drawText(pdfSafe(fmtDay(iv.convocationDate) || "-"), { x: M + 150, y: y - 9, size: 9.5, font, color: INK });
  y -= 15;
  y -= 6;
  const boxW = (CW - 16) / 2;
  const boxH = 110;
  ensure(boxH + 10);
  const top = y;
  const drawSig = async (x: number, title: string, sig: Signature | null) => {
    page.drawRectangle({ x, y: top - boxH, width: boxW, height: boxH, borderColor: LINE, borderWidth: 0.8 });
    page.drawText(pdfSafe(title), { x: x + 8, y: top - 14, size: 7.5, font: bold, color: GREY });
    if (!sig) {
      page.drawText("En attente", { x: x + 8, y: top - 30, size: 9, font, color: GREY });
      return;
    }
    page.drawText(pdfSafe(sig.name), { x: x + 8, y: top - 28, size: 9.5, font: bold, color: INK });
    page.drawText(pdfSafe(`Signé le ${new Date(sig.signedAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long", timeStyle: "short" })}`), {
      x: x + 8,
      y: top - 40,
      size: 8,
      font,
      color: GREY,
    });
    try {
      const png = await pdf.embedPng(Buffer.from(sig.image.split(",")[1] ?? "", "base64"));
      const scale = Math.min((boxW - 16) / png.width, 52 / png.height);
      page.drawImage(png, { x: x + 8, y: top - boxH + 16, width: png.width * scale, height: png.height * scale });
    } catch {
      /* image illisible : le nom et la date suffisent */
    }
    page.drawText(pdfSafe(`Empreinte ${sig.hash.slice(0, 24)}...`), { x: x + 8, y: top - boxH + 5, size: 6, font, color: GREY });
  };
  await drawSig(M, "SIGNATURE DU COLLABORATEUR", iv.employeeSignature);
  await drawSig(M + boxW + 16, iv.kind === "annuel" ? "SIGNATURE DU SUPÉRIEUR HIÉRARCHIQUE" : "SIGNATURE DE LA PERSONNE CHARGÉE DE L'ENTRETIEN", iv.managerSignature);

  // Pied de page
  const pages = pdf.getPages();
  pages.forEach((p, i) => p.drawText(pdfSafe(`${KIND_LABELS[iv.kind]} ${iv.year} - ${iv.personName} · page ${i + 1}/${pages.length}`), { x: M, y: 22, size: 7, font, color: GREY }));
  return pdf.save();
}
