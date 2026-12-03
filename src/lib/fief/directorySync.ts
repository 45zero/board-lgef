import "server-only";
import { createServiceClient } from "@/lib/supabase/serviceClient";

// Une licenciée de l'annuaire qui crée son compte FIEF : on la reconnaît (prénom + nom + date de
// naissance) et sa fiche d'annuaire prend son adresse personnelle, celle de son compte. L'ancienne
// (souvent l'adresse licences du club, partagée par toute une équipe) est gardée en adresse secondaire,
// ou dans extra["Email d'origine"] si la secondaire est déjà prise. Elle sort ainsi du groupe « même
// adresse » et reçoit les messages elle-même.

const norm = (s: string | null | undefined) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z]+/g, " ")
    .trim();

/** « 10/08/2012 » (extraction de licences) → « 2012-08-10 » ; déjà ISO : tel quel. */
export function isoBirth(v: string | null | undefined): string | null {
  const s = (v ?? "").split("·")[0].trim();
  const fr = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (fr) return `${fr[3]}-${fr[2].padStart(2, "0")}-${fr[1].padStart(2, "0")}`;
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}

/** Clé d'identité ; null s'il manque le nom, le prénom ou la date de naissance (jamais de rapprochement au hasard). */
export function identityKey(first: string | null | undefined, last: string | null | undefined, birth: string | null | undefined) {
  const f = norm(first);
  const l = norm(last);
  const b = isoBirth(birth);
  return f && l && b ? `${f}|${l}|${b}` : null;
}

export interface DirectoryEmailFix {
  id: string;
  oldEmail: string | null;
  emailSecondary: string | null;
  extra: Record<string, unknown>;
  newEmail: string;
}

/** Remplace l'adresse des fiches par l'adresse personnelle ; l'ancienne est conservée. Ne lève jamais. */
export async function applyDirectoryEmailFixes(fixes: DirectoryEmailFix[]) {
  const service = createServiceClient();
  let done = 0;
  for (const f of fixes) {
    const old = (f.oldEmail ?? "").trim();
    const secondary = (f.emailSecondary ?? "").trim();
    const keepAsSecondary = !!old && !secondary;
    const keepInExtra = !!old && !keepAsSecondary && old.toLowerCase() !== secondary.toLowerCase();
    const { error } = await service
      .from("registration_contact_list_members")
      .update({
        email: f.newEmail,
        ...(keepAsSecondary ? { email_secondary: old } : {}),
        ...(keepInExtra ? { extra: { ...f.extra, "Email d'origine": old } } : {}),
      })
      .eq("id", f.id);
    if (!error) done++;
  }
  return done;
}

/** Appelé à la validation d'une adhésion : ses fiches d'annuaire prennent l'adresse de son compte. Ne lève jamais. */
export async function syncFiefMemberIntoDirectories(m: { first_name: string; last_name: string; birth_date: string; email: string }) {
  try {
    const key = identityKey(m.first_name, m.last_name, m.birth_date);
    const email = m.email.trim().toLowerCase();
    if (!key || !email) return 0;
    const like = (s: string) => s.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
    const { data } = await createServiceClient()
      .from("registration_contact_list_members")
      .select("id, first_name, last_name, email, email_secondary, extra")
      .ilike("last_name", like(m.last_name))
      .ilike("first_name", like(m.first_name))
      .limit(50);
    const fixes: DirectoryEmailFix[] = [];
    for (const r of data ?? []) {
      const extra = (r.extra as Record<string, unknown> | null) ?? {};
      if (identityKey(r.first_name, r.last_name, extra["Né(e) le"] as string | undefined) !== key) continue;
      if ((r.email ?? "").trim().toLowerCase() === email) continue;
      fixes.push({ id: r.id, oldEmail: r.email, emailSecondary: r.email_secondary, extra, newEmail: email });
    }
    return fixes.length ? await applyDirectoryEmailFixes(fixes) : 0;
  } catch {
    return 0;
  }
}
