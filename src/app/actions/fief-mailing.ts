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
  const all: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    all.push(...(data ?? []));
    if (!data || data.length < 1000) return all;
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
  /** Autres licenciées à la même adresse (souvent une mère et sa fille) : la fiche affichée est la plus âgée. */
  sharedWith: { name: string; age: number | null }[];
  /** Compte FIEF (membre) : pour la photo et la date d'arrivée. */
  fief: { userId: string; joinedAt: string | null; status: string | null } | null;
  /** Déjà membre de FIEF, demande en cours, ou désinscrite des envois groupés. */
  status: "member" | "applied" | "unsubscribed" | null;
}

const parts = (v: string | null | undefined) =>
  [...new Set((v ?? "").split("·").map((x) => x.trim()).filter(Boolean))];

/** Fiches avec email des annuaires choisis, une par adresse (la première rencontrée), avec leur situation vis-à-vis de FIEF. */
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
          .order("id")
          .range(from, to)
      ),
      fetchAll((from, to) => service.from("fief_members").select("email, user_id, joined_at, status").order("user_id").range(from, to)),
      fetchAll((from, to) =>
        service.from("fief_applications").select("email").in("status", ["pending", "awaiting_parent"]).order("id").range(from, to)
      ),
      loadUnsubscribed(),
    ]);
    const memberByEmail = new Map(members.map((m) => [lower(m.email), m]));
    const appliedSet = new Set(applications.map((a) => lower(a.email)));
    const unsubSet = unsub.set;

    const byEmail = new Map<string, number>();
    const contacts: FiefContact[] = [];
    for (const r of rows) {
      // Email principal (perso) ; l'email secondaire (souvent l'adresse officielle du club) seulement à défaut.
      const email = lower(r.email) || lower(r.email_secondary);
      if (!email) continue;
      const extra = (r.extra as Record<string, string> | null) ?? {};
      const civ = lower(r.civility).replace(/\./g, "");
      const ageN = Number.parseInt(extra["Age"] ?? "", 10);
      const age = Number.isFinite(ageN) ? ageN : null;
      const member = memberByEmail.get(email);
      const phones = parts(r.phone);
      const contact: FiefContact = {
        id: r.id,
        listId: r.list_id,
        listName: listName.get(r.list_id) ?? "",
        civility: r.civility,
        firstName: r.first_name,
        lastName: r.last_name ?? (r.first_name ? null : r.name),
        email,
        clubs: parts(r.club),
        clubTown: parts(extra["Localité club"])[0] ?? null,
        districts: districtsOf(extra["Centre de gestion"], r.postal_code),
        postalCode: r.postal_code,
        city: r.city,
        roles: rolesOf(extra["Code catégorie"], listName.get(r.list_id) ?? ""),
        categories: parts(extra["Sous catégorie"]),
        woman: ["madame", "mademoiselle", "mme", "mlle"].includes(civ) || lower(extra["Sexe"]).startsWith("f"),
        age,
        birthDate: parts(extra["Né(e) le"])[0] ?? null,
        licenceNumber: parts(extra["Numéro personne"])[0] ?? null,
        phone: phones[0] ?? null,
        otherPhones: [
          ...phones.slice(1),
          ...["Téléphone domicile", "Téléphone autre", "Mobile travail", "Téléphone travail"].flatMap((k) => parts(extra[k])),
        ].filter((x, i, all) => x !== phones[0] && all.indexOf(x) === i),
        sharedWith: [],
        fief: member ? { userId: member.user_id, joinedAt: member.joined_at ?? null, status: member.status ?? null } : null,
        status: unsubSet.has(email) ? "unsubscribed" : member ? "member" : appliedSet.has(email) ? "applied" : null,
      };
      const at = byEmail.get(email);
      if (at === undefined) {
        byEmail.set(email, contacts.length);
        contacts.push(contact);
        continue;
      }
      // Même adresse (ex. une mère et sa fille licenciées) : un seul e-mail. La fiche gardée est celle de
      // la plus âgée (c'est elle qui lit l'adresse, et « Bonjour Prénom » s'adresse à elle) ; fonctions réunies.
      const known = contacts[at];
      const keepNew = (contact.age ?? -1) > (known.age ?? -1);
      const main = keepNew ? contact : known;
      const other = keepNew ? known : contact;
      contacts[at] = {
        ...main,
        roles: [...new Set([...main.roles, ...other.roles])],
        woman: main.woman || other.woman,
        sharedWith: [
          ...main.sharedWith,
          ...other.sharedWith,
          { name: [other.firstName, other.lastName].filter(Boolean).join(" "), age: other.age },
        ],
      };
    }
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

/** Bouton vers la page d'adhésion : formulaire pré-rempli avec le nom et l'adresse de la destinataire. */
function personalLink(url: string, c: { firstName: string | null; lastName: string | null; email: string }) {
  if (url.replace(/\/+$/, "") !== ADHESION_URL()) return url;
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

function render(d: FiefMailingDraft, c: { firstName: string | null; lastName: string | null; email: string }, opts: { replyTo: string | null; mailingId: string | null }) {
  const url = d.buttonUrl.trim();
  return renderFiefEmail({
    to: c.email,
    firstName: c.firstName?.trim() || null,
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
): Promise<ActionResult<{ sent: number; skipped: number; error: string | null }>> {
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

    const seen = new Set<string>();
    const targets: { firstName: string | null; lastName: string | null; email: string }[] = [];
    for (const r of rows) {
      const email = lower(r.email) || lower(r.email_secondary);
      if (!email || seen.has(email) || unsubSet.has(email)) continue;
      seen.add(email);
      targets.push({ firstName: r.first_name, lastName: r.last_name, email });
    }
    if (targets.length === 0) return { sent: 0, skipped: contactIds.length, error: "Aucune adresse à joindre (toutes désinscrites ou en double)." };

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
      skipped: contactIds.length - targets.length,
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
      firstName: c.first_name?.trim() || null,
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
