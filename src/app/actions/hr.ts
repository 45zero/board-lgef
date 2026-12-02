"use server";

import { createHash, randomUUID } from "crypto";
import { toResult } from "@/lib/board/actionResult";
import { managerMap, managerOf } from "@/lib/board/hierarchy";
import { dossierRights, hrDb, hrViewer, readableDocument, relationTo, RH_SLUG, SALARIE_SLUG, type HrViewer } from "@/lib/hr/access";
import { folderFor, getHrStorage, MAX_HR_FILE_BYTES } from "@/lib/hr/storage";
import { interviewPdf } from "@/lib/hr/pdf";
import { emptyIdentity, employeeKeys, KIND_LABELS, rowsOf, type Identity, type InterviewData, type InterviewKind, type InterviewStatus } from "@/lib/hr/forms";
import {
  MONTHS_LONG,
  type DocCategory,
  type Dossier,
  type HrDocument,
  type HrHome,
  type HrPersonCard,
  type HrProfile,
  type InterviewFull,
  type InterviewSummary,
  type Signature,
} from "@/lib/hr/types";

// Dossiers salariés et entretiens (sql/2026-12-02_dossiers_salaries.sql) : droits dans
// src/lib/hr/access.ts, fichiers dans le Drive du board (src/lib/hr/storage.ts, lecture par
// /api/hr/file), rubriques dans src/lib/hr/forms.ts.
//
// Circuit d'un entretien : draft (le N+1 prépare et mène l'entretien) → employee (envoyé : le salarié
// relit, ajoute son commentaire, signe — ou demande une modification, retour en draft) → manager (le
// N+1 contresigne) → done (verrouillé, PDF : /api/hr/interview-pdf). Chaque signature garde l'empreinte
// SHA-256 du contenu signé.

type Service = HrViewer["service"];

type ProfileRow = { id: string; first_name: string | null; last_name: string | null; email: string | null; avatar_url: string | null };
type HrProfileRow = {
  user_id: string;
  job_title: string | null;
  direction: string | null;
  category: string | null;
  job_since: string | null;
  category_since: string | null;
  contract_type: string | null;
  hired_on: string | null;
};
type DocRow = {
  id: string;
  user_id: string;
  category: DocCategory;
  kind: string | null;
  title: string;
  year: number;
  month: number | null;
  file_ref: string | null;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  ready: boolean;
  uploaded_by: string | null;
  created_at: string;
};
type InterviewRow = {
  id: string;
  user_id: string;
  kind: InterviewKind;
  year: number;
  interviewer_id: string | null;
  status: InterviewStatus;
  interview_date: string | null;
  convocation_date: string | null;
  data: InterviewData;
  change_request: string | null;
  sent_at: string | null;
  employee_signature: Signature | null;
  manager_signature: Signature | null;
  completed_at: string | null;
  updated_at: string;
};

const PROFILE_COLS = "id, first_name, last_name, email, avatar_url";
const HR_COLS = "user_id, job_title, direction, category, job_since, category_since, contract_type, hired_on";
const DOC_COLS = "id, user_id, category, kind, title, year, month, file_ref, file_name, mime_type, size_bytes, ready, uploaded_by, created_at";
const INTERVIEW_COLS =
  "id, user_id, kind, year, interviewer_id, status, interview_date, convocation_date, data, change_request, sent_at, employee_signature, manager_signature, completed_at, updated_at";

const nameOf = (p: Pick<ProfileRow, "first_name" | "last_name" | "email"> | null | undefined) =>
  p ? [p.first_name, p.last_name].filter(Boolean).join(" ").trim() || p.email || "Sans nom" : "—";

const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);
const isDay = (s: unknown) => s === null || s === undefined || s === "" || (typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s));
const dayOrNull = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);

async function profilesById(service: Service, ids: string[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map<string, ProfileRow>();
  const { data, error } = await service.from("profiles").select(PROFILE_COLS).in("id", unique);
  if (error) throw new Error(error.message);
  return new Map(((data ?? []) as ProfileRow[]).map((p) => [p.id, p]));
}

const toProfile = (r: HrProfileRow | null | undefined): HrProfile => ({
  jobTitle: r?.job_title ?? "",
  direction: r?.direction ?? "",
  category: r?.category ?? "",
  jobSince: r?.job_since ?? "",
  categorySince: r?.category_since ?? "",
  contractType: r?.contract_type ?? "",
  hiredOn: r?.hired_on ?? "",
});

async function notify(service: Service, to: string | null | undefined, type: "hr_interview" | "hr_document", title: string, message: string, actor: string, data: Record<string, string>) {
  if (!to) return;
  const { error } = await service.rpc("create_notification", {
    p_user_id: to,
    p_type: type as never,
    p_title: title,
    p_message: message,
    p_actor_name: actor,
    p_data: { app: "effectif", ...data },
  });
  if (error) console.warn("[hr.notify]", type, error.message);
}

/* ---------- Accueil du module ---------- */

export const getHrHome = async () =>
  toResult(async (): Promise<HrHome> => {
    const v = await hrViewer();
    const db = hrDb(v.service);
    const [{ data: mine }, { data: asManager }] = await Promise.all([
      db.from("hr_interviews").select("id, kind, year, user_id").eq("user_id", v.userId).eq("status", "employee"),
      db.from("hr_interviews").select("id, kind, year, user_id").eq("interviewer_id", v.userId).eq("status", "manager"),
    ]);
    const people = await profilesById(v.service, (asManager ?? []).map((r) => r.user_id));
    return {
      me: { id: v.userId, name: v.name, isRh: v.isRh, isAdmin: v.isAdmin, hasReports: v.reportIds.length > 0 },
      toSign: [
        ...(mine ?? []).map((r) => ({ id: r.id, kind: r.kind as InterviewKind, year: r.year, personName: v.name, role: "employee" as const })),
        ...(asManager ?? []).map((r) => ({ id: r.id, kind: r.kind as InterviewKind, year: r.year, personName: nameOf(people.get(r.user_id)), role: "manager" as const })),
      ],
    };
  });

/** « Mes N-1 » (directs et indirects) ou « Tout l'effectif » (comptes Accès RH : salariés et dossiers ouverts). */
export const listHrPeople = async (scope: "mine" | "all") =>
  toResult(async (): Promise<HrPersonCard[]> => {
    const v = await hrViewer();
    const db = hrDb(v.service);
    let ids = v.reportIds;
    const { data: salaried } = await v.service.from("profile_specialties").select("user_id, specialties!inner(slug)").eq("specialties.slug", SALARIE_SLUG);
    const employees = new Set((salaried ?? []).map((r) => r.user_id));
    if (scope === "all") {
      if (!v.isRh) throw new Error("Tout l'effectif est réservé aux comptes Accès RH.");
      const { data: opened } = await db.from("hr_profiles").select("user_id");
      ids = [...new Set([...employees, ...((opened ?? []) as { user_id: string }[]).map((r) => r.user_id), ...v.reportIds])].filter((id) => id !== v.userId);
    }
    if (!ids.length) return [];

    const [people, managers, { data: hr }, { data: interviews }, { data: docs }] = await Promise.all([
      profilesById(v.service, ids),
      managerMap(v.service, ids),
      db.from("hr_profiles").select(HR_COLS).in("user_id", ids),
      db.from("hr_interviews").select("user_id, kind, year, status, completed_at, updated_at").in("user_id", ids).order("year", { ascending: false }),
      db.from("hr_documents").select("user_id, category, year, month").in("user_id", ids).eq("ready", true),
    ]);
    const managerNames = await profilesById(v.service, [...managers.values()].filter((x): x is string => !!x));
    const hrBy = new Map(((hr ?? []) as HrProfileRow[]).map((r) => [r.user_id, r]));
    const thisYear = new Date().getFullYear();
    type Iv = { user_id: string; kind: InterviewKind; year: number; status: InterviewStatus; completed_at: string | null; updated_at: string };
    type Dc = { user_id: string; category: DocCategory; year: number; month: number | null };

    return ids
      .filter((id) => people.has(id))
      .map((id): HrPersonCard => {
        const p = people.get(id)!;
        const list = ((interviews ?? []) as Iv[]).filter((i) => i.user_id === id);
        const annual = list.find((i) => i.kind === "annuel");
        const proDone = list.filter((i) => i.kind === "pro" && i.status === "done").sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""))[0];
        const proOpen = list.find((i) => i.kind === "pro" && i.status !== "done");
        const myDocs = ((docs ?? []) as Dc[]).filter((d) => d.user_id === id);
        return {
          id,
          name: nameOf(p),
          email: p.email,
          avatarUrl: p.avatar_url,
          jobTitle: hrBy.get(id)?.job_title ?? null,
          direction: hrBy.get(id)?.direction ?? null,
          managerName: managers.get(id) ? nameOf(managerNames.get(managers.get(id)!)) : null,
          employee: employees.has(id),
          lastAnnual: annual ? { year: annual.year, status: annual.status } : null,
          lastProDone: proDone?.completed_at ?? null,
          proInProgress: proOpen?.status ?? null,
          documents: myDocs.filter((d) => v.isRh || d.category !== "paie").length,
          payMonths: v.isRh ? myDocs.filter((d) => d.category === "paie" && d.year === thisYear && d.month).map((d) => d.month!) : null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  });

/* ---------- Dossier ---------- */

export const getDossier = async (personId: string) =>
  toResult(async (): Promise<Dossier> => {
    if (!isUuid(personId)) throw new Error("Personne inconnue.");
    const v = await hrViewer();
    const rights = await dossierRights(v, personId);
    const db = hrDb(v.service);
    const [people, managers, { data: hr }, { data: docs }, { data: interviews }, { data: salaried }] = await Promise.all([
      profilesById(v.service, [personId]),
      managerMap(v.service, [personId]),
      db.from("hr_profiles").select(HR_COLS).eq("user_id", personId).maybeSingle(),
      db
        .from("hr_documents")
        .select(DOC_COLS)
        .eq("user_id", personId)
        .eq("ready", true)
        .order("year", { ascending: false })
        .order("month", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false }),
      db.from("hr_interviews").select(INTERVIEW_COLS).eq("user_id", personId).order("year", { ascending: false }).order("created_at", { ascending: false }),
      v.service.from("profile_specialties").select("user_id, specialties!inner(slug)").eq("user_id", personId).eq("specialties.slug", SALARIE_SLUG),
    ]);
    const p = people.get(personId);
    if (!p) throw new Error("Personne introuvable.");
    const docRows = ((docs ?? []) as DocRow[]).filter((d) => rights.seePay || d.category !== "paie");
    // Le salarié ne voit pas un entretien en préparation.
    const ivRows = ((interviews ?? []) as InterviewRow[]).filter((i) => !(rights.isSelf && i.status === "draft"));
    const names = await profilesById(v.service, [...docRows.map((d) => d.uploaded_by ?? ""), ...ivRows.map((i) => i.interviewer_id ?? ""), managers.get(personId) ?? ""]);
    return {
      person: {
        id: p.id,
        name: nameOf(p),
        email: p.email,
        avatarUrl: p.avatar_url,
        managerName: managers.get(personId) ? nameOf(names.get(managers.get(personId)!)) : null,
        employee: (salaried ?? []).length > 0,
      },
      profile: toProfile(hr as HrProfileRow | null),
      documents: docRows.map(
        (d): HrDocument => ({
          id: d.id,
          category: d.category,
          kind: d.kind,
          title: d.title,
          year: d.year,
          month: d.month,
          fileName: d.file_name,
          mimeType: d.mime_type,
          size: d.size_bytes,
          uploadedByName: d.uploaded_by ? nameOf(names.get(d.uploaded_by)) : null,
          createdAt: d.created_at,
          canDelete: v.isRh || d.uploaded_by === v.userId,
        })
      ),
      interviews: ivRows.map(
        (i): InterviewSummary => ({
          id: i.id,
          kind: i.kind,
          year: i.year,
          status: i.status,
          type: typeof i.data?.type === "string" ? i.data.type : null,
          interviewDate: i.interview_date,
          interviewerName: i.interviewer_id ? nameOf(names.get(i.interviewer_id)) : null,
          completedAt: i.completed_at,
          updatedAt: i.updated_at,
        })
      ),
      rights,
    };
  });

export const saveHrProfile = async (personId: string, profile: HrProfile) =>
  toResult(async () => {
    if (!isUuid(personId)) throw new Error("Personne inconnue.");
    const v = await hrViewer();
    const rights = await dossierRights(v, personId);
    if (!rights.editProfile) throw new Error("Seuls la hiérarchie et les RH modifient la fiche.");
    for (const d of [profile.jobSince, profile.categorySince, profile.hiredOn]) if (!isDay(d)) throw new Error("Date invalide.");
    const clip = (s: string) => (s ?? "").trim().slice(0, 200) || null;
    const { error } = await hrDb(v.service)
      .from("hr_profiles")
      .upsert({
        user_id: personId,
        job_title: clip(profile.jobTitle),
        direction: clip(profile.direction),
        category: clip(profile.category),
        job_since: dayOrNull(profile.jobSince),
        category_since: dayOrNull(profile.categorySince),
        contract_type: clip(profile.contractType),
        hired_on: dayOrNull(profile.hiredOn),
        updated_by: v.userId,
        updated_at: new Date().toISOString(),
      });
    if (error) throw new Error(error.message);
  });

/* ---------- Documents ---------- */

export type UploadMeta = { category: DocCategory; kind: string | null; title: string; year: number; month: number | null; fileName: string; mimeType: string; size: number };

/** Étape 1 : réserve le document et ouvre la session d'envoi dans le Drive du board (dossier de la personne). */
export const startHrUpload = async (personId: string, meta: UploadMeta) =>
  toResult(async (): Promise<{ id: string; uploadUrl: string }> => {
    if (!isUuid(personId)) throw new Error("Personne inconnue.");
    const v = await hrViewer();
    const rights = await dossierRights(v, personId);
    const allowed = meta.category === "permanent" ? rights.uploadPermanent : meta.category === "paie" ? rights.uploadPay : meta.category === "autre" ? rights.uploadOther : false;
    if (!allowed) throw new Error(meta.category === "paie" ? "Seuls les comptes Accès RH déposent les fiches de paie." : "Vous ne pouvez pas ajouter ce document.");
    if (!Number.isInteger(meta.year) || meta.year < 1990 || meta.year > 2100) throw new Error("Année invalide.");
    if (meta.category === "paie" && !(Number.isInteger(meta.month) && meta.month! >= 1 && meta.month! <= 12)) throw new Error("Choisissez le mois de la fiche de paie.");
    if (!meta.size || meta.size > MAX_HR_FILE_BYTES) throw new Error("Fichier vide ou trop lourd (25 Mo maximum).");
    const id = randomUUID();
    const storage = await getHrStorage();
    const person = (await profilesById(v.service, [personId])).get(personId);
    const title =
      (meta.title ?? "").trim().slice(0, 160) ||
      (meta.category === "paie" ? `Fiche de paie ${MONTHS_LONG[(meta.month ?? 1) - 1]} ${meta.year}` : meta.fileName.replace(/\.[^.]+$/, "").slice(0, 160));
    const { error } = await hrDb(v.service)
      .from("hr_documents")
      .insert({
        id,
        user_id: personId,
        category: meta.category,
        kind: meta.category === "permanent" ? (meta.kind ?? "autre").slice(0, 40) : null,
        title,
        year: meta.year,
        month: meta.category === "paie" ? meta.month : null,
        file_name: meta.fileName.slice(0, 200),
        mime_type: meta.mimeType?.slice(0, 100) || null,
        size_bytes: meta.size,
        ready: false,
        uploaded_by: v.userId,
      });
    if (error) throw new Error(error.message);
    try {
      const personName = [person?.last_name?.toUpperCase(), person?.first_name].filter(Boolean).join(" ") || nameOf(person);
      const uploadUrl = await storage.createUpload(folderFor(personId, personName, meta.category, meta.year), { name: meta.fileName, mimeType: meta.mimeType }, id);
      return { id, uploadUrl };
    } catch (e) {
      await hrDb(v.service).from("hr_documents").delete().eq("id", id);
      throw e;
    }
  });

/** Étape 2 : le fichier est arrivé dans le Drive — le document apparaît dans le dossier, la personne est prévenue. */
export const confirmHrUpload = async (docId: string, fileRef: string) =>
  toResult(async () => {
    if (!isUuid(docId) || typeof fileRef !== "string" || !/^[\w-]{10,200}$/.test(fileRef)) throw new Error("Document inconnu.");
    const v = await hrViewer();
    const db = hrDb(v.service);
    const { data } = await db.from("hr_documents").select(DOC_COLS).eq("id", docId).maybeSingle();
    const doc = data as DocRow | null;
    if (!doc || doc.uploaded_by !== v.userId) throw new Error("Document introuvable.");
    if (doc.ready) return;
    // Le fichier doit porter l'étiquette de CE document (pas un autre fichier du Drive).
    if (!(await (await getHrStorage()).verify(fileRef, docId))) throw new Error("Le fichier n'est pas arrivé dans le Drive : réessayez.");
    const { error } = await db.from("hr_documents").update({ ready: true, file_ref: fileRef }).eq("id", docId).eq("ready", false);
    if (error) throw new Error(error.message);
    if (doc.user_id !== v.userId) {
      const pay = doc.category === "paie";
      await notify(
        v.service,
        doc.user_id,
        "hr_document",
        pay ? "Nouvelle fiche de paie" : "Nouveau document dans votre dossier",
        pay ? `Votre fiche de paie de ${MONTHS_LONG[(doc.month ?? 1) - 1]} ${doc.year} est disponible.` : `${v.name} a ajouté « ${doc.title} » à votre dossier.`,
        v.name,
        { hr: `dossier:${doc.user_id}` }
      );
    }
  });

/** Envoi abandonné (erreur réseau) : la réservation est retirée. */
export const cancelHrUpload = async (docId: string) =>
  toResult(async () => {
    if (!isUuid(docId)) return;
    const v = await hrViewer();
    const db = hrDb(v.service);
    const { data } = await db.from("hr_documents").select("id, ready, uploaded_by").eq("id", docId).maybeSingle();
    if (!data || data.uploaded_by !== v.userId || data.ready) return;
    await db.from("hr_documents").delete().eq("id", docId);
  });

export const deleteHrDocument = async (docId: string) =>
  toResult(async () => {
    const v = await hrViewer();
    const doc = (await readableDocument(v, docId)) as DocRow;
    if (!v.isRh && doc.uploaded_by !== v.userId) throw new Error("Seuls la personne qui l'a déposé et les RH suppriment ce document.");
    const { error } = await hrDb(v.service).from("hr_documents").delete().eq("id", doc.id);
    if (error) throw new Error(error.message);
    if (doc.file_ref)
      await getHrStorage()
        .then((s) => s.remove(doc.file_ref!))
        .catch((e) => console.warn("[hr.delete]", e));
  });

/* ---------- Entretiens ---------- */

async function identityFor(service: Service, personId: string, interviewerId: string): Promise<Identity> {
  const managerId = await managerOf(service, personId);
  const [people, { data: hr }] = await Promise.all([
    profilesById(service, [personId, interviewerId, managerId ?? ""]),
    hrDb(service).from("hr_profiles").select(HR_COLS).in("user_id", [personId, interviewerId]),
  ]);
  const hrBy = new Map(((hr ?? []) as HrProfileRow[]).map((r) => [r.user_id, r]));
  const p = people.get(personId);
  const i = people.get(interviewerId);
  const ph = hrBy.get(personId);
  return {
    ...emptyIdentity(),
    lastName: (p?.last_name ?? "").trim().toUpperCase(),
    firstName: (p?.first_name ?? "").trim(),
    direction: ph?.direction ?? "",
    jobTitle: ph?.job_title ?? "",
    jobSince: ph?.job_since ?? "",
    category: ph?.category ?? "",
    categorySince: ph?.category_since ?? "",
    managerName: managerId ? nameOf(people.get(managerId)) : "",
    interviewerLastName: (i?.last_name ?? "").trim().toUpperCase(),
    interviewerFirstName: (i?.first_name ?? "").trim(),
    interviewerJobTitle: hrBy.get(interviewerId)?.job_title ?? "",
  };
}

/** Nouvel entretien, mené par le lecteur (N+1, N+2… ou RH). Annuel : objectifs repris du précédent. */
export const createInterview = async (personId: string, kind: InterviewKind, year: number) =>
  toResult(async (): Promise<{ id: string }> => {
    if (!isUuid(personId) || (kind !== "annuel" && kind !== "pro")) throw new Error("Demande invalide.");
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new Error("Année invalide.");
    const v = await hrViewer();
    const rights = await dossierRights(v, personId);
    if (!rights.createInterview) throw new Error("L'entretien est mené par la hiérarchie de la personne (ou les RH).");
    const db = hrDb(v.service);
    const data: InterviewData = { identity: await identityFor(v.service, personId, v.userId) };
    if (kind === "annuel") {
      data.type = "DEBUT SAISON";
      const { data: prev } = await db
        .from("hr_interviews")
        .select("data")
        .eq("user_id", personId)
        .eq("kind", "annuel")
        .order("year", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1);
      const next = rowsOf(((prev ?? [])[0]?.data ?? {}) as InterviewData, "nextObjectives").filter((r) => r.title?.trim());
      if (next.length) data.pastObjectives = next.map((r) => ({ title: r.title, rating: "", comment: r.indicator ? `Indicateur : ${r.indicator}` : "" }));
    } else {
      data.type = "Périodique";
    }
    const id = randomUUID();
    const { error } = await db.from("hr_interviews").insert({
      id,
      user_id: personId,
      kind,
      year,
      interviewer_id: v.userId,
      status: "draft",
      interview_date: new Date().toISOString().slice(0, 10),
      data,
      created_by: v.userId,
    });
    if (error) throw new Error(error.message);
    return { id };
  });

async function interviewWithRights(v: HrViewer, id: string) {
  if (!isUuid(id)) throw new Error("Entretien inconnu.");
  const { data } = await hrDb(v.service).from("hr_interviews").select(INTERVIEW_COLS).eq("id", id).maybeSingle();
  const row = data as InterviewRow | null;
  if (!row) throw new Error("Entretien introuvable.");
  const rel = await relationTo(v, row.user_id);
  if (!(rel.chain || rel.rh || (rel.self && row.status !== "draft"))) throw new Error("Cet entretien ne vous est pas accessible.");
  const interviewer = row.interviewer_id === v.userId || (!row.interviewer_id && rel.chain);
  const rights: InterviewFull["rights"] = {
    edit: row.status === "draft" && !rel.self && (interviewer || rel.rh),
    employee: rel.self && row.status === "employee",
    managerSign: row.status === "manager" && interviewer,
    delete: row.status === "draft" && !rel.self && (interviewer || rel.rh),
  };
  return { row, rights, rel };
}

export const getInterview = async (id: string) =>
  toResult(async (): Promise<InterviewFull> => {
    const v = await hrViewer();
    const { row, rights } = await interviewWithRights(v, id);
    const names = await profilesById(v.service, [row.user_id, row.interviewer_id ?? ""]);
    return {
      id: row.id,
      userId: row.user_id,
      kind: row.kind,
      year: row.year,
      status: row.status,
      interviewDate: row.interview_date,
      convocationDate: row.convocation_date,
      data: row.data ?? {},
      changeRequest: row.change_request,
      sentAt: row.sent_at,
      employeeSignature: row.employee_signature,
      managerSignature: row.manager_signature,
      completedAt: row.completed_at,
      personName: nameOf(names.get(row.user_id)),
      interviewerName: row.interviewer_id ? nameOf(names.get(row.interviewer_id)) : null,
      rights,
    };
  });

const MAX_DATA_BYTES = 200_000;

/** Enregistrement automatique : le N+1 sur le brouillon, ou le salarié sur ses propres champs. */
export const saveInterview = async (id: string, patch: { data: InterviewData; interviewDate?: string | null; convocationDate?: string | null; year?: number }) =>
  toResult(async (): Promise<{ updatedAt: string }> => {
    const v = await hrViewer();
    const { row, rights } = await interviewWithRights(v, id);
    if (JSON.stringify(patch.data ?? {}).length > MAX_DATA_BYTES) throw new Error("Compte rendu trop long.");
    const now = new Date().toISOString();
    let update: Record<string, unknown>;
    if (rights.edit) {
      if (!isDay(patch.interviewDate) || !isDay(patch.convocationDate)) throw new Error("Date invalide.");
      // Les champs du salarié restent les siens.
      const data: InterviewData = { ...patch.data };
      for (const k of employeeKeys(row.kind)) data[k] = row.data?.[k];
      update = { data, interview_date: dayOrNull(patch.interviewDate), convocation_date: dayOrNull(patch.convocationDate), updated_at: now };
      if (patch.year && Number.isInteger(patch.year) && patch.year >= 2000 && patch.year <= 2100) update.year = patch.year;
    } else if (rights.employee) {
      const data: InterviewData = { ...(row.data ?? {}) };
      for (const k of employeeKeys(row.kind)) data[k] = typeof patch.data?.[k] === "string" ? (patch.data[k] as string).slice(0, 8000) : "";
      update = { data, updated_at: now };
    } else throw new Error("Cet entretien n'est plus modifiable.");
    const { error } = await hrDb(v.service).from("hr_interviews").update(update).eq("id", id).eq("status", row.status);
    if (error) throw new Error(error.message);
    return { updatedAt: now };
  });

/** Le N+1 envoie le compte rendu au salarié, pour relecture et signature. */
export const sendInterview = async (id: string) =>
  toResult(async () => {
    const v = await hrViewer();
    const { row, rights } = await interviewWithRights(v, id);
    if (!rights.edit) throw new Error("Seul le N+1 qui mène l'entretien l'envoie.");
    const now = new Date().toISOString();
    const { error } = await hrDb(v.service)
      .from("hr_interviews")
      .update({ status: "employee", sent_at: now, change_request: null, interviewer_id: row.interviewer_id ?? v.userId, updated_at: now })
      .eq("id", id)
      .eq("status", "draft");
    if (error) throw new Error(error.message);
    await notify(
      v.service,
      row.user_id,
      "hr_interview",
      `${KIND_LABELS[row.kind]} à signer`,
      `${v.name} vous a envoyé le compte rendu de votre ${KIND_LABELS[row.kind].toLowerCase()} ${row.year} : relisez-le et signez-le.`,
      v.name,
      { hr: `interview:${id}` }
    );
  });

/** Le N+1 reprend le compte rendu envoyé (avant la signature du salarié). */
export const recallInterview = async (id: string) =>
  toResult(async () => {
    const v = await hrViewer();
    const { row, rel } = await interviewWithRights(v, id);
    if (row.status !== "employee" || rel.self || !(row.interviewer_id === v.userId || rel.rh)) throw new Error("Ce compte rendu ne peut plus être repris.");
    const { error } = await hrDb(v.service).from("hr_interviews").update({ status: "draft", updated_at: new Date().toISOString() }).eq("id", id).eq("status", "employee");
    if (error) throw new Error(error.message);
  });

/** Le salarié demande une modification : retour au N+1, en brouillon. */
export const requestInterviewChanges = async (id: string, message: string) =>
  toResult(async () => {
    const v = await hrViewer();
    const { row, rights } = await interviewWithRights(v, id);
    if (!rights.employee) throw new Error("Seul le salarié peut demander une modification.");
    const text = (message ?? "").trim().slice(0, 2000);
    if (!text) throw new Error("Indiquez ce qu'il faut modifier.");
    const { error } = await hrDb(v.service)
      .from("hr_interviews")
      .update({ status: "draft", change_request: text, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("status", "employee");
    if (error) throw new Error(error.message);
    await notify(
      v.service,
      row.interviewer_id,
      "hr_interview",
      "Modification demandée",
      `${v.name} demande une modification de son ${KIND_LABELS[row.kind].toLowerCase()} ${row.year} : « ${text.slice(0, 140)} »`,
      v.name,
      { hr: `interview:${id}` }
    );
  });

/** Empreinte du contenu signé : la même pour les deux signatures (rien ne change entre les deux). */
const contentHash = (row: InterviewRow) =>
  createHash("sha256")
    .update(JSON.stringify({ id: row.id, kind: row.kind, year: row.year, interviewDate: row.interview_date, convocationDate: row.convocation_date, data: row.data }))
    .digest("hex");

export const signInterview = async (id: string, image: string) =>
  toResult(async () => {
    const v = await hrViewer();
    const { row, rights } = await interviewWithRights(v, id);
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > 400_000) throw new Error("Signature illisible : recommencez.");
    const now = new Date().toISOString();
    const signature: Signature = { name: v.name, image, signedAt: now, hash: contentHash(row) };
    const db = hrDb(v.service);
    if (rights.employee) {
      const { error } = await db.from("hr_interviews").update({ status: "manager", employee_signature: signature, updated_at: now }).eq("id", id).eq("status", "employee");
      if (error) throw new Error(error.message);
      await notify(
        v.service,
        row.interviewer_id,
        "hr_interview",
        "Entretien signé par le salarié",
        `${v.name} a signé son ${KIND_LABELS[row.kind].toLowerCase()} ${row.year} : à vous de le contresigner.`,
        v.name,
        { hr: `interview:${id}` }
      );
      return;
    }
    if (rights.managerSign) {
      const { error } = await db
        .from("hr_interviews")
        .update({ status: "done", manager_signature: signature, completed_at: now, updated_at: now })
        .eq("id", id)
        .eq("status", "manager");
      if (error) throw new Error(error.message);
      await archiveSignedPdf(v, id);
      await notify(
        v.service,
        row.user_id,
        "hr_interview",
        "Entretien finalisé",
        `Votre ${KIND_LABELS[row.kind].toLowerCase()} ${row.year} est signé par les deux parties. Il est rangé dans votre dossier.`,
        v.name,
        { hr: `interview:${id}` }
      );
      return;
    }
    throw new Error("Ce n'est pas à vous de signer cet entretien.");
  });

/** Compte rendu signé : PDF rangé dans le Drive (Dossiers salariés / <personne> / <année> / Entretiens). Au mieux, sans bloquer. */
async function archiveSignedPdf(v: HrViewer, id: string) {
  try {
    const full = await getInterview(id);
    if (!full.ok) throw new Error(full.error);
    const iv = full.data;
    const person = (await profilesById(v.service, [iv.userId])).get(iv.userId);
    const personName = [person?.last_name?.toUpperCase(), person?.first_name].filter(Boolean).join(" ") || iv.personName;
    const ref = await (await getHrStorage()).put(
      { personId: iv.userId, personName, year: iv.year, sub: "Entretiens" },
      { name: `${KIND_LABELS[iv.kind]} ${iv.year} - ${iv.personName} (signé).pdf`, mimeType: "application/pdf", data: Buffer.from(await interviewPdf(iv)) }
    );
    await hrDb(v.service).from("hr_interviews").update({ pdf_file_ref: ref }).eq("id", id);
  } catch (e) {
    console.error("[hr.archiveSignedPdf]", id, e);
  }
}

export const deleteInterview = async (id: string) =>
  toResult(async () => {
    const v = await hrViewer();
    const { rights } = await interviewWithRights(v, id);
    if (!rights.delete) throw new Error("Seul un entretien en préparation peut être supprimé.");
    const { error } = await hrDb(v.service).from("hr_interviews").delete().eq("id", id).eq("status", "draft");
    if (error) throw new Error(error.message);
  });

/** Comptes Accès RH (affichés dans « Mon espace », pour savoir à qui s'adresser). */
export const listRhPeople = async () =>
  toResult(async (): Promise<string[]> => {
    const v = await hrViewer();
    const { data } = await v.service.from("profile_specialties").select("user_id, specialties!inner(slug)").eq("specialties.slug", RH_SLUG);
    const people = await profilesById(v.service, (data ?? []).map((r) => r.user_id));
    return [...people.values()].map(nameOf).sort((a, b) => a.localeCompare(b, "fr"));
  });
