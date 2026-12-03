"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { toResult, type ActionResult } from "@/lib/board/actionResult";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/serviceClient";
import { renderFiefEmail } from "@/lib/fief/email";
import { unsubscribeUrl } from "@/lib/fief/unsubscribe";
import { fiefUrl } from "@/lib/fief/shared";
import { rolesOf, type FiefRole } from "@/lib/fief/roles";
import { districtsOf, type FiefDistrict } from "@/lib/fief/districts";
import { applyDirectoryEmailFixes, identityKey, type DirectoryEmailFix } from "@/lib/fief/directorySync";
import { isTransactionalEmailConfigured, sendTransactionalBatch } from "@/lib/email/transactional";

// FIEF → onglet « Annuaire » : Claire (équipe FIEF, fief_is_manager) choisit un ou plusieurs annuaires
// (ceux gérés dans Cartographie → Annuaires), filtre (femmes, département, déjà membres…) et envoie
// un message groupé par e-mail, habillé FIEF, avec un bouton (par défaut « Rejoindre FIEF »).
// Chaque e-mail porte un lien « Ne plus recevoir ces e-mails » ; ces adresses sont écartées ensuite.
// Tables : sql/2026-12-03_fief_annuaire_mailings.sql (fief_mailings, email_unsubscribes).

async function requireManager() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié");
  const { data: ok, error } = await supabase.rpc("fief_is_manager");
  if (error || ok !== true) throw new Error("Réservé à l'équipe FIEF.");
  return { userId: user.id, email: user.email ?? null };
}

/** Tables pas encore dans database.types.ts. */
const db = () => createServiceClient() as unknown as SupabaseClient;

async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const PAGE = 1000;
  const PARALLEL = 4;
  const all: T[] = [];
  // La première page seule (la plupart des lectures tiennent en une), puis les suivantes par 4.
  for (let from = 0, n = 1; ; from += n * PAGE, n = PARALLEL) {
    const start = from;
    const results = await Promise.all(Array.from({ length: n }, (_, i) => page(start + i * PAGE, start + (i + 1) * PAGE - 1)));
    for (const { data, error } of results) {
      if (error) throw new Error(error.message);
      all.push(...(data ?? []));
      if (!data || data.length < PAGE) return all;
    }
  }
}

const lower = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** Adresses désinscrites ; ready = false tant que la table n'existe pas (SQL non appliqué). */
async function loadUnsubscribed(): Promise<{ set: Set<string>; ready: boolean }> {
  try {
    const rows = await fetchAll((from, to) => db().from("email_unsubscribes").select("email").order("email").range(from, to));
    return { set: new Set((rows as { email: string }[]).map((u) => lower(u.email))), ready: true };
  } catch {
    return { set: new Set(), ready: false };
  }
}

/* ---------- Annuaires et destinataires ---------- */

export interface FiefDirectory {
  id: string;
  name: string;
  memberCount: number;
}

export async function listFiefDirectories(): Promise<ActionResult<FiefDirectory[]>> {
  return toResult(async () => {
    await requireManager();
    const service = createServiceClient();
    const { data: lists, error } = await service.from("registration_contact_lists").select("id, name").order("name");
    if (error) throw new Error(error.message);
    const counts = await Promise.all(
      (lists ?? []).map((l) =>
        service
          .from("registration_contact_list_members")
          .select("id", { count: "exact", head: true })
          .eq("list_id", l.id)
          .not("email", "is", null)
          .then((r) => r.count ?? 0)
      )
    );
    return (lists ?? []).map((l, i) => ({ id: l.id, name: l.name, memberCount: counts[i] }));
  });
}

export interface FiefContact {
  id: string;
  listId: string;
  listName: string;
  civility: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string;
  /** Un club par licence (une personne licenciée dans deux clubs en a deux). */
  clubs: string[];
  clubTown: string | null;
  districts: FiefDistrict[];
  postalCode: string | null;
  city: string | null;
  /** Fonctions (licences, annuaire des présidentes) ; plusieurs licences à la même adresse sont réunies. */
  roles: FiefRole[];
  /** Sous-catégorie(s) de licence telles qu'écrites dans l'extraction (« Dirigeante », « Senior F »). */
  categories: string[];
  /** Civilité Madame / Mademoiselle, ou licence féminine (colonne Sexe). */
  woman: boolean;
  age: number | null;
  birthDate: string | null;
  licenceNumber: string | null;
  phone: string | null;
  otherPhones: string[];
  /** Adresse d'origine (licence) quand la fiche a pris l'adresse personnelle de son compte FIEF. */
  originalEmail: string | null;
  /** Autres personnes des annuaires choisis avec la même adresse (une mère et sa fille, l'adresse licences d'un club…). */
  sharedWith: { name: string; age: number | null }[];
  /** Compte FIEF (membre) : pour la photo et la date d'arrivée. */
  fief: { userId: string; joinedAt: string | null; status: string | null } | null;
  /** Déjà membre de FIEF, demande en cours, ou désinscrite des envois groupés. */
  status: "member" | "applied" | "unsubscribed" | null;
}

const parts = (v: string | null | undefined) =>
  [...new Set((v ?? "").split("·").map((x) => x.trim()).filter(Boolean))];

/**
 * Fiches avec email des annuaires choisis : une ligne par personne, même si plusieurs partagent une adresse
 * (l'envoi groupé, lui, n'envoie qu'un e-mail par adresse). Une licenciée qui a un compte FIEF est reconnue
 * (prénom + nom + date de naissance) et sa fiche prend l'adresse de son compte.
 */
export async function loadFiefContacts(listIds: string[]): Promise<ActionResult<{ contacts: FiefContact[]; mailingReady: boolean }>> {
  return toResult(async () => {
    await requireManager();
    if (listIds.length === 0) return { contacts: [], mailingReady: true };
    const service = createServiceClient();
    const { data: lists } = await service.from("registration_contact_lists").select("id, name").in("id", listIds);
    const listName = new Map((lists ?? []).map((l) => [l.id, l.name]));
    const [rows, members, applications, unsub] = await Promise.all([
      fetchAll((from, to) =>
        service
          .from("registration_contact_list_members")
          .select("id, list_id, civility, first_name, last_name, name, email, email_secondary, club, phone, postal_code, city, extra")
          .in("list_id", listIds)
          .order("last_name", { ascending: true, nullsFirst: false })
          .order("first_name", { ascending: true, nullsFirst: false })
          .order("id")
          .range(from, to)
      ),
      fetchAll((from, to) =>
        service.from("fief_members").select("email, user_id, joined_at, status, first_name, last_name, birth_date").order("user_id").range(from, to)
      ),
      fetchAll((from, to) =>
        service
          .from("fief_applications")
          .select("email, first_name, last_name, birth_date")
          .in("status", ["pending", "awaiting_parent"])
          .order("id")
          .range(from, to)
      ),
      loadUnsubscribed(),
    ]);
    const memberByEmail = new Map(members.map((m) => [lower(m.email), m]));
    const memberById = new Map<string, (typeof members)[number]>();
    for (const m of members) {
      const k = identityKey(m.first_name, m.last_name, m.birth_date);
      if (k) memberById.set(k, m);
    }
    const appliedByEmail = new Set(applications.map((a) => lower(a.email)));
    const appliedById = new Set(applications.map((a) => identityKey(a.first_name, a.last_name, a.birth_date)).filter(Boolean));
    const unsubSet = unsub.set;

    // Combien de fiches par adresse (avant rapprochement) : une adresse partagée ne dit pas qui a un compte.
    const rawEmail = (r: (typeof rows)[number]) => lower(r.email) || lower(r.email_secondary);
    const perEmail = new Map<string, number>();
    for (const r of rows) {
      const e = rawEmail(r);
      if (e) perEmail.set(e, (perEmail.get(e) ?? 0) + 1);
    }

    const fixes: DirectoryEmailFix[] = [];
    const seen = new Set<string>();
    const contacts: FiefContact[] = [];
    for (const r of rows) {
      const licenceEmail = rawEmail(r);
      if (!licenceEmail) continue;
      const extra = (r.extra as Record<string, string> | null) ?? {};
      const firstName = r.first_name;
      const lastName = r.last_name ?? (r.first_name ? null : r.name);
      const idKey = identityKey(firstName, lastName, extra["Né(e) le"]);
      const shared = (perEmail.get(licenceEmail) ?? 0) > 1;
      const member = (idKey ? memberById.get(idKey) : undefined) ?? (shared ? undefined : memberByEmail.get(licenceEmail));
      // Elle a un compte FIEF avec une autre adresse : sa fiche prend son adresse personnelle (enregistré en base).
      const email = member && lower(member.email) ? lower(member.email) : licenceEmail;
      if (email !== licenceEmail) fixes.push({ id: r.id, oldEmail: r.email, emailSecondary: r.email_secondary, extra, newEmail: email });
      const licenceNumber = parts(extra["Numéro personne"])[0] ?? null;
      // La même personne dans deux annuaires choisis (ex. Fief et Clubs_président) : une seule ligne.
      const dedupe = licenceNumber ? `n:${licenceNumber}` : `e:${email}|${lower(firstName)}|${lower(lastName)}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      const civ = lower(r.civility).replace(/\./g, "");
      const ageN = Number.parseInt(extra["Age"] ?? "", 10);
      const phones = parts(r.phone);
      contacts.push({
        id: r.id,
        listId: r.list_id,
        listName: listName.get(r.list_id) ?? "",
        civility: r.civility,
        firstName,
        lastName,
        email,
        originalEmail: email !== licenceEmail ? licenceEmail : null,
        clubs: parts(r.club),
        clubTown: parts(extra["Localité club"])[0] ?? null,
        districts: districtsOf(extra["Centre de gestion"], r.postal_code),
        postalCode: r.postal_code,
        city: r.city,
        roles: rolesOf(extra["Code catégorie"], listName.get(r.list_id) ?? ""),
        categories: parts(extra["Sous catégorie"]),
        woman: ["madame", "mademoiselle", "mme", "mlle"].includes(civ) || lower(extra["Sexe"]).startsWith("f"),
        age: Number.isFinite(ageN) ? ageN : null,
        birthDate: parts(extra["Né(e) le"])[0] ?? null,
        licenceNumber,
        phone: phones[0] ?? null,
        otherPhones: [
          ...phones.slice(1),
          ...["Téléphone domicile", "Téléphone autre", "Mobile travail", "Téléphone travail"].flatMap((k) => parts(extra[k])),
        ].filter((x, i, all) => x !== phones[0] && all.indexOf(x) === i),
        sharedWith: [],
        fief: member ? { userId: member.user_id, joinedAt: member.joined_at ?? null, status: member.status ?? null } : null,
        status: unsubSet.has(email)
          ? "unsubscribed"
          : member
            ? "member"
            : (idKey && appliedById.has(idKey)) || (!shared && appliedByEmail.has(email))
              ? "applied"
              : null,
      });
    }

    // Qui partage l'adresse de qui (après rapprochement : une joueuse passée à son adresse perso sort du groupe).
    const byEmail = new Map<string, FiefContact[]>();
    for (const c of contacts) byEmail.set(c.email, [...(byEmail.get(c.email) ?? []), c]);
    for (const group of byEmail.values()) {
      if (group.length < 2) continue;
      for (const c of group)
        c.sharedWith = group.filter((o) => o !== c).map((o) => ({ name: [o.firstName, o.lastName].filter(Boolean).join(" "), age: o.age }));
    }

    // Comptes FIEF créés depuis l'import : leurs fiches gardent désormais l'adresse personnelle.
    if (fixes.length) await applyDirectoryEmailFixes(fixes).catch(() => 0);

    // La table des désinscriptions n'existe pas encore (SQL non appliqué) : envoi bloqué, la liste reste consultable.
    return { contacts, mailingReady: unsub.ready };
  });
}

/* ---------- Message ---------- */

export interface FiefMailingDraft {
  subject: string;
  body: string;
  buttonLabel: string;
  buttonUrl: string;
}

const ADHESION_URL = () => fiefUrl("/adhesion");

function paragraphs(body: string) {
  return body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** « EMY » → « Emy », « MARIE-LOU » → « Marie-Lou » (les extractions sont en capitales). */
function prettyFirst(name: string) {
  const n = name.trim();
  return n === n.toUpperCase() ? n.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase()) : n;
}

/** « Emy, Eva et Naïla » */
function joinNames(names: string[]) {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}`;
}

interface Target {
  firstName: string | null;
  lastName: string | null;
  email: string;
  /** Adresse partagée : un seul e-mail pour plusieurs personnes. */
  shared?: boolean;
}

/** Bouton vers la page d'adhésion : formulaire pré-rempli avec le nom et l'adresse de la destinataire (pas pour une adresse partagée). */
function personalLink(url: string, c: Target) {
  if (url.replace(/\/+$/, "") !== ADHESION_URL() || c.shared) return url;
  const p = new URLSearchParams({ email: c.email });
  if (c.firstName) p.set("prenom", c.firstName);
  if (c.lastName) p.set("nom", c.lastName);
  return `${url}?${p.toString()}`;
}

function validate(d: FiefMailingDraft) {
  if (!d.subject.trim()) throw new Error("L'objet est vide.");
  if (!d.body.trim()) throw new Error("Le message est vide.");
  if (d.buttonUrl.trim() && !/^https?:\/\//.test(d.buttonUrl.trim())) throw new Error("Le lien du bouton doit commencer par https://");
  if (d.buttonUrl.trim() && !d.buttonLabel.trim()) throw new Error("Donnez un texte au bouton.");
}

function render(d: FiefMailingDraft, c: Target, opts: { replyTo: string | null; mailingId: string | null }) {
  const url = d.buttonUrl.trim();
  return renderFiefEmail({
    to: c.email,
    firstName: c.firstName?.trim() ? (c.shared ? c.firstName.trim() : prettyFirst(c.firstName)) : null,
    subject: d.subject.trim(),
    paragraphs: paragraphs(d.body),
    link: url ? { href: personalLink(url, c), label: d.buttonLabel.trim() } : undefined,
    unsubscribeUrl: unsubscribeUrl(c.email, opts.mailingId),
    replyTo: opts.replyTo,
  });
}

export async function getFiefMailingDefaults(): Promise<ActionResult<{ adhesionUrl: string; replyTo: string | null; configured: boolean }>> {
  return toResult(async () => {
    const { email } = await requireManager();
    return { adhesionUrl: ADHESION_URL(), replyTo: email, configured: isTransactionalEmailConfigured() };
  });
}

/** Aperçu : le message tel qu'il part, pour une destinataire fictive. */
export async function previewFiefMailing(d: FiefMailingDraft): Promise<ActionResult<string>> {
  return toResult(async () => {
    const { email } = await requireManager();
    return render(d, { firstName: "Camille", lastName: "Martin", email: "camille.martin@exemple.fr" }, { replyTo: email, mailingId: null }).html;
  });
}

/** Un essai envoyé à la personne connectée, sans rien enregistrer. */
export async function sendFiefMailingTest(d: FiefMailingDraft): Promise<ActionResult<string>> {
  return toResult(async () => {
    validate(d);
    const { email } = await requireManager();
    if (!email) throw new Error("Votre compte n'a pas d'adresse e-mail.");
    if (!isTransactionalEmailConfigured()) throw new Error("L'envoi d'e-mails n'est pas configuré (Brevo / Resend).");
    const message = render(d, { firstName: null, lastName: null, email }, { replyTo: email, mailingId: null });
    const { sent, errors } = await sendTransactionalBatch([{ ...message, subject: `[Essai] ${message.subject}` }], async () => {});
    if (!sent) throw new Error(errors[0] ?? "Échec de l'envoi.");
    return email;
  });
}

/**
 * Envoi groupé aux fiches choisies (ids d'annuaire relus en base : on n'envoie qu'à des adresses des
 * annuaires). Une adresse reçoit un seul e-mail ; désinscrites écartées. Réponses chez la personne qui envoie.
 */
export async function sendFiefMailing(
  d: FiefMailingDraft,
  contactIds: string[],
  listIds: string[]
): Promise<ActionResult<{ sent: number; people: number; skipped: number; error: string | null }>> {
  return toResult(async () => {
    validate(d);
    const { userId, email: replyTo } = await requireManager();
    if (!isTransactionalEmailConfigured()) throw new Error("L'envoi d'e-mails n'est pas configuré (Brevo / Resend).");
    if (contactIds.length === 0) throw new Error("Aucune destinataire choisie.");
    const service = createServiceClient();

    const rows: { first_name: string | null; last_name: string | null; email: string | null; email_secondary: string | null }[] = [];
    for (let i = 0; i < contactIds.length; i += 200) {
      const { data, error } = await service
        .from("registration_contact_list_members")
        .select("first_name, last_name, email, email_secondary")
        .in("id", contactIds.slice(i, i + 200));
      if (error) throw new Error(error.message);
      rows.push(...(data ?? []));
    }

    const unsub = await loadUnsubscribed();
    if (!unsub.ready) throw new Error("Envoi pas encore disponible : la table des désinscriptions est à créer (SQL du 03/12).");
    const unsubSet = unsub.set;

    // Une adresse = un e-mail. Adresse partagée (l'adresse licences d'un club, une mère et sa fille) :
    // « Bonjour Emy, Eva et Naïla, » avec les prénoms de toutes les personnes choisies à cette adresse.
    const groups = new Map<string, { firstName: string | null; lastName: string | null }[]>();
    for (const r of rows) {
      const email = lower(r.email) || lower(r.email_secondary);
      if (!email || unsubSet.has(email)) continue;
      groups.set(email, [...(groups.get(email) ?? []), { firstName: r.first_name, lastName: r.last_name }]);
    }
    const targets: Target[] = [...groups].map(([email, people]) => {
      if (people.length === 1) return { ...people[0], email };
      const names = [...new Set(people.map((p) => (p.firstName ? prettyFirst(p.firstName) : "")).filter(Boolean))];
      return { firstName: joinNames(names) || null, lastName: null, email, shared: true };
    });
    const people = [...groups.values()].reduce((n, g) => n + g.length, 0);
    if (targets.length === 0) return { sent: 0, people: 0, skipped: contactIds.length, error: "Aucune adresse à joindre (toutes désinscrites)." };

    const { data: mailing, error: insErr } = await db()
      .from("fief_mailings")
      .insert({
        subject: d.subject.trim(),
        body: d.body.trim(),
        button_label: d.buttonUrl.trim() ? d.buttonLabel.trim() : null,
        button_url: d.buttonUrl.trim() || null,
        list_ids: listIds,
        recipient_count: targets.length,
        sent_by: userId,
      })
      .select("id")
      .single();
    if (insErr) throw new Error(insErr.message);
    const mailingId = (mailing as { id: string }).id;

    const messages = targets.map((t) => render(d, t, { replyTo, mailingId }));
    const { sent, errors } = await sendTransactionalBatch(messages, async () => {});
    await db().from("fief_mailings").update({ sent_count: sent }).eq("id", mailingId);
    return {
      sent,
      people,
      skipped: contactIds.length - people,
      error: errors.length ? `${errors.length} lot(s) refusé(s) : ${errors[0]}` : null,
    };
  });
}

/* ---------- Message individuel ---------- */

/**
 * E-mail à une seule personne de l'annuaire, écrit depuis sa fiche : signé du nom de la personne
 * connectée, et les réponses lui arrivent directement (Reply-To = son adresse).
 */
export async function sendFiefDirectEmail(contactId: string, subject: string, body: string): Promise<ActionResult<string>> {
  return toResult(async () => {
    const { userId, email: senderEmail } = await requireManager();
    if (!subject.trim()) throw new Error("L'objet est vide.");
    if (!body.trim()) throw new Error("Le message est vide.");
    if (!senderEmail) throw new Error("Votre compte n'a pas d'adresse e-mail : les réponses ne pourraient pas vous arriver.");
    if (!isTransactionalEmailConfigured()) throw new Error("L'envoi d'e-mails n'est pas configuré (Brevo / Resend).");
    const service = createServiceClient();
    const [{ data: c, error }, { data: me }] = await Promise.all([
      service.from("registration_contact_list_members").select("first_name, email, email_secondary").eq("id", contactId).maybeSingle(),
      service.from("profiles").select("first_name, last_name").eq("id", userId).maybeSingle(),
    ]);
    if (error) throw new Error(error.message);
    const to = lower(c?.email) || lower(c?.email_secondary);
    if (!c || !to) throw new Error("Cette fiche n'a pas d'adresse e-mail.");
    const sender = [me?.first_name, me?.last_name].filter(Boolean).join(" ") || senderEmail;
    const message = renderFiefEmail({
      to,
      firstName: c.first_name?.trim() ? prettyFirst(c.first_name) : null,
      subject: subject.trim(),
      paragraphs: [...paragraphs(body), `${sender}\n${senderEmail}`],
      footer: `Message envoyé par ${sender} (FIEF — Ligue du Grand Est de Football). Pour répondre, répondez simplement à cet e-mail.`,
      replyTo: senderEmail,
    });
    const { sent, errors } = await sendTransactionalBatch([message], async () => {});
    if (!sent) throw new Error(errors[0] ?? "Échec de l'envoi.");
    return to;
  });
}

/* ---------- Historique ---------- */

export interface FiefMailingRow {
  id: string;
  subject: string;
  body: string;
  buttonLabel: string | null;
  buttonUrl: string | null;
  recipientCount: number;
  sentCount: number;
  sentAt: string;
  sentBy: string | null;
}

export async function listFiefMailings(): Promise<ActionResult<{ mailings: FiefMailingRow[]; unsubscribed: number }>> {
  return toResult(async () => {
    await requireManager();
    const [{ data, error }, { count }] = await Promise.all([
      db().from("fief_mailings").select("id, subject, body, button_label, button_url, recipient_count, sent_count, sent_at, sent_by").order("sent_at", { ascending: false }).limit(50),
      db().from("email_unsubscribes").select("email", { count: "exact", head: true }),
    ]);
    if (error) return { mailings: [], unsubscribed: 0 };
    const rows = (data ?? []) as {
      id: string;
      subject: string;
      body: string;
      button_label: string | null;
      button_url: string | null;
      recipient_count: number;
      sent_count: number;
      sent_at: string;
      sent_by: string | null;
    }[];
    const ids = [...new Set(rows.map((r) => r.sent_by).filter((x): x is string => !!x))];
    const { data: people } = ids.length
      ? await createServiceClient().from("profiles").select("id, first_name, last_name").in("id", ids)
      : { data: [] };
    const names = new Map((people ?? []).map((p) => [p.id, [p.first_name, p.last_name].filter(Boolean).join(" ")]));
    return {
      unsubscribed: count ?? 0,
      mailings: rows.map((r) => ({
        id: r.id,
        subject: r.subject,
        body: r.body,
        buttonLabel: r.button_label,
        buttonUrl: r.button_url,
        recipientCount: r.recipient_count,
        sentCount: r.sent_count,
        sentAt: r.sent_at,
        sentBy: r.sent_by ? names.get(r.sent_by) || null : null,
      })),
    };
  });
}
