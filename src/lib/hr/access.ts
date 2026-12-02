import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/serviceClient";
import { managerChain, teamOf } from "@/lib/board/hierarchy";
import type { DossierRights } from "@/lib/hr/types";

// Droits sur les dossiers salariés (sql/2026-12-02_dossiers_salaries.sql). Les tables n'ont aucune
// règle RLS : tout accès passe par ici avant d'utiliser le client service.
//
// - La personne elle-même : tout son dossier ; ajoute ses documents permanents ; remplit et signe
//   ses entretiens une fois envoyés.
// - Sa chaîne hiérarchique (N+1, N+2…) : documents permanents et autres, entretiens (crée, mène,
//   contresigne), fiche RH ; PAS les fiches de paie.
// - Comptes « Accès RH » (spécialité access-rh) : tout le dossier de tout l'effectif, dépôt des
//   fiches de paie. Les administrateurs n'ont pas d'accès automatique.

export const RH_SLUG = "access-rh";
export const SALARIE_SLUG = "tech-salarie";

type Service = ReturnType<typeof createServiceClient>;
/** Tables hr_* pas encore dans les types générés : accès non typé. */
export const hrDb = (service: Service) => service as unknown as SupabaseClient;

export async function hrViewer() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) throw new Error("Non authentifié");
  const service = createServiceClient();
  const [{ data: me }, team, { data: rh }] = await Promise.all([
    service.from("profiles").select("role, first_name, last_name, email").eq("id", userId).single(),
    teamOf(service, null, userId),
    service.from("profile_specialties").select("user_id, specialties!inner(slug)").eq("user_id", userId).eq("specialties.slug", RH_SLUG),
  ]);
  return {
    userId,
    service,
    name: [me?.first_name, me?.last_name].filter(Boolean).join(" ").trim() || me?.email || "",
    isAdmin: me?.role === "admin" || me?.role === "super_user",
    isRh: (rh ?? []).length > 0,
    reportIds: team.filter((id) => id !== userId),
  };
}
export type HrViewer = Awaited<ReturnType<typeof hrViewer>>;

/** Relation du lecteur avec la personne : elle-même, sa hiérarchie, RH. */
export async function relationTo(v: HrViewer, personId: string) {
  const self = personId === v.userId;
  const chain = !self && (v.reportIds.includes(personId) || (await managerChain(v.service, personId)).includes(v.userId));
  return { self, chain, rh: v.isRh };
}

export async function dossierRights(v: HrViewer, personId: string): Promise<DossierRights> {
  const r = await relationTo(v, personId);
  if (!r.self && !r.chain && !r.rh) throw new Error("Ce dossier n'est visible que par la personne, sa hiérarchie et les RH.");
  return {
    isSelf: r.self,
    seePay: r.self || r.rh,
    uploadPermanent: r.self || r.rh,
    uploadPay: r.rh,
    uploadOther: r.self || r.chain || r.rh,
    editProfile: (r.chain || r.rh) && !r.self,
    createInterview: (r.chain || r.rh) && !r.self,
  };
}

export type ReadableDoc = { id: string; user_id: string; category: "permanent" | "paie" | "autre"; file_ref: string | null; file_name: string; mime_type: string | null; uploaded_by: string | null } & Record<string, unknown>;

/** Document prêt que le lecteur peut ouvrir (fiches de paie : la personne et les RH seulement). */
export async function readableDocument(v: HrViewer, docId: string): Promise<ReadableDoc> {
  if (!/^[0-9a-f-]{36}$/i.test(docId)) throw new Error("Document inconnu.");
  const { data } = await hrDb(v.service).from("hr_documents").select("*").eq("id", docId).eq("ready", true).maybeSingle();
  const doc = data as ReadableDoc | null;
  if (!doc) throw new Error("Document introuvable.");
  const rights = await dossierRights(v, doc.user_id);
  if (doc.category === "paie" && !rights.seePay) throw new Error("Les fiches de paie ne sont visibles que par le salarié et les RH.");
  return doc;
}
