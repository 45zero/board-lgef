"use server";

import { createClient } from "@/lib/supabase/server";
import { listConnectedAccounts, getGoogleAccountById } from "@/lib/google/accounts";
import { getBoardDriveAccountId } from "@/app/actions/board-settings";
import { sendMessage } from "@/lib/google/gmail";
import { findOrCreateFolder, createResumableUploadSession, ensurePublicViewAccess } from "@/lib/google/drive";
import {
  buildRegistrationEmailHtml,
  buildResponseConfirmationEmailHtml,
  recordedResponseLabel,
  renderCampaignCardHtml,
  formatEventDateLabel,
  greetingFor,
  type EmailBlock,
} from "@/lib/board/registrationEmail";
import { createServiceClient } from "@/lib/supabase/serviceClient";
import { personName, greetingName, normalizeFrPhone, PERSON_NUMBER_KEY, type ClubContact } from "@/lib/board/clubContacts";
import { isTransactionalEmailConfigured, sendTransactionalBatch, type EmailMessage } from "@/lib/email/transactional";
import { isWhatsAppConfigured, sendWhatsAppEventInvite } from "@/lib/whatsapp";
import type { Database, Json } from "@/lib/supabase/database.types";

async function requireStaff() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié");

  const [{ data: profile }, { data: specialty }] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).single(),
    supabase
      .from("profile_specialties")
      .select("specialties!inner(slug)")
      .eq("user_id", user.id)
      .eq("specialties.slug", "tech-salarie")
      .maybeSingle(),
  ]);
  const role = profile?.role;
  const allowed = role === "admin" || role === "super_user" || !!specialty;
  if (!allowed) throw new Error("Réservé aux administrateurs et au réseau salarié.");
  return { supabase, userId: user.id };
}

/** PostgREST plafonne chaque réponse à 1000 lignes : lit toutes les pages (la requête doit avoir un ordre stable). */
async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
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

/** Lignes d'une liste d'ids, par paquets (une URL avec 1500 ids dépasserait la longueur admise). */
async function fetchRowsByIds<T>(
  ids: string[],
  page: (chunk: string[]) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const all: T[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await page(ids.slice(i, i + 200));
    if (error) throw new Error(error.message);
    all.push(...(data ?? []));
  }
  return all;
}

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
}

export async function listRegistrationEvents() {
  const { supabase } = await requireStaff();
  const { data: events, error } = await supabase
    .from("events")
    .select("id, title, start_date, location")
    .eq("registration_enabled", true)
    .order("start_date", { ascending: false });
  if (error) throw new Error(error.message);
  if (!events || events.length === 0) return [];

  const { data: campaigns } = await supabase
    .from("event_registration_campaigns")
    .select("id, event_id, status")
    .in(
      "event_id",
      events.map((e) => e.id)
    );

  const campaignByEvent = new Map((campaigns ?? []).map((c) => [c.event_id, c]));
  const campaignIds = (campaigns ?? []).map((c) => c.id);

  const recipients = campaignIds.length
    ? await fetchAllRows((from, to) =>
        supabase
          .from("event_registration_recipients")
          .select("campaign_id, response")
          .in("campaign_id", campaignIds)
          .order("id")
          .range(from, to)
      )
    : [];

  return events.map((ev) => {
    const campaign = campaignByEvent.get(ev.id);
    const rows = (recipients ?? []).filter((r) => r.campaign_id === campaign?.id);
    return {
      ...ev,
      campaignId: campaign?.id ?? null,
      campaignStatus: campaign?.status ?? "draft",
      totalRecipients: rows.length,
      yesCount: rows.filter((r) => r.response === "yes").length,
      noCount: rows.filter((r) => r.response === "no").length,
    };
  });
}

export async function getOrCreateCampaign(eventId: string) {
  const { supabase, userId } = await requireStaff();
  const { data: existing } = await supabase
    .from("event_registration_campaigns")
    .select("*")
    .eq("event_id", eventId)
    .maybeSingle();
  if (existing) return existing;

  const { data: created, error } = await supabase
    .from("event_registration_campaigns")
    .insert({ event_id: eventId, created_by: userId })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return created;
}

/** `max_attendees_per_club` : plafond de personnes par club (ex. AG : 2), null = pas de limite. */
export async function updateCampaign(
  campaignId: string,
  patch: { subject?: string; max_attendees_per_club?: number | null }
) {
  const { supabase } = await requireStaff();
  const { error } = await supabase
    .from("event_registration_campaigns")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", campaignId);
  if (error) throw new Error(error.message);
}

async function updateBlocks(campaignId: string, updater: (blocks: EmailBlock[]) => EmailBlock[]) {
  const { supabase } = await requireStaff();
  const { data: current } = await supabase.from("event_registration_campaigns").select("blocks").eq("id", campaignId).single();
  const blocks = ((current?.blocks as unknown as EmailBlock[]) ?? []).slice();
  const next = updater(blocks);
  const { error } = await supabase
    .from("event_registration_campaigns")
    .update({ blocks: next as unknown as Json, updated_at: new Date().toISOString() })
    .eq("id", campaignId);
  if (error) throw new Error(error.message);
  return next;
}

export async function addCampaignBlock(campaignId: string, block: EmailBlock) {
  return updateBlocks(campaignId, (blocks) => [...blocks, block]);
}

export async function removeCampaignBlock(campaignId: string, blockId: string) {
  return updateBlocks(campaignId, (blocks) => blocks.filter((b) => b.id !== blockId));
}

export async function moveCampaignBlock(campaignId: string, blockId: string, direction: "up" | "down") {
  return updateBlocks(campaignId, (blocks) => {
    const idx = blocks.findIndex((b) => b.id === blockId);
    const swapWith = direction === "up" ? idx - 1 : idx + 1;
    if (idx < 0 || swapWith < 0 || swapWith >= blocks.length) return blocks;
    const next = [...blocks];
    [next[idx], next[swapWith]] = [next[swapWith], next[idx]];
    return next;
  });
}

export async function updateCampaignBlockContent(campaignId: string, blockId: string, patch: Record<string, unknown>) {
  return updateBlocks(campaignId, (blocks) => blocks.map((b) => (b.id === blockId ? ({ ...b, ...patch } as EmailBlock) : b)));
}

export async function listCampaignRecipients(campaignId: string) {
  const { supabase } = await requireStaff();
  return fetchAllRows((from, to) =>
    supabase
      .from("event_registration_recipients")
      .select("*")
      .eq("campaign_id", campaignId)
      .order("created_at", { ascending: true })
      .order("id")
      .range(from, to)
  );
}

/** Recherche dans tous les annuaires du site (club, n°, nom, prénom, email, ville) — fiches joignables uniquement. */
export async function searchClubContacts(query: string) {
  const { supabase } = await requireStaff();
  const q = query.trim().replace(/[%,()*]/g, " ");
  if (q.length < 2) return [];
  const { data, error } = await supabase
    .from("registration_contact_list_members")
    .select("id, name, first_name, last_name, email, phone, club, club_number, city")
    .or(["club", "club_number", "name", "first_name", "last_name", "email", "city"].map((c) => `${c}.ilike.%${q}%`).join(","))
    .order("club", { ascending: true, nullsFirst: false })
    .limit(80);
  if (error) throw new Error(error.message);
  // Même club / même personne présents dans plusieurs annuaires : une seule proposition.
  const seen = new Set<string>();
  return (data ?? [])
    .filter((m) => {
      if (!m.email && !m.phone) return false;
      const key = m.club_number ? `club:${m.club_number}` : `pers:${m.email ?? m.phone}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 30);
}

/** Ajoute des fiches d'annuaire comme destinataires (copie complète : prénom, nom, mobile, email perso…), sans doublon. */
export async function addRecipientsFromMembers(campaignId: string, memberIds: string[]) {
  const { supabase } = await requireStaff();
  const { data: members, error } = await supabase
    .from("registration_contact_list_members")
    .select("name, email, email_secondary, club, club_number, civility, first_name, last_name, phone")
    .in("id", memberIds);
  if (error) throw new Error(error.message);
  const { data: existing } = await supabase
    .from("event_registration_recipients")
    .select("email, phone")
    .eq("campaign_id", campaignId)
    .or(
      [
        ...(members ?? []).filter((m) => m.email).map((m) => `email.eq.${m.email}`),
        ...(members ?? []).filter((m) => m.phone).map((m) => `phone.eq.${m.phone}`),
      ].join(",") || "id.is.null"
    );
  const emails = new Set((existing ?? []).map((e) => e.email).filter(Boolean));
  const phones = new Set((existing ?? []).map((e) => e.phone).filter(Boolean));
  const toInsert = (members ?? []).filter((m) => (m.email ? !emails.has(m.email) : !!m.phone && !phones.has(m.phone)));
  if (toInsert.length === 0) return { added: 0 };
  const { error: insertError } = await supabase
    .from("event_registration_recipients")
    .insert(toInsert.map((m) => ({ campaign_id: campaignId, ...m, source: "invited" as const })));
  if (insertError) throw new Error(insertError.message);
  return { added: toInsert.length };
}

/** Ajout manuel : un email ou un mobile suffit (mobile seul = invitation WhatsApp uniquement). */
export async function addManualRecipient(
  campaignId: string,
  params: { name: string; email?: string; phone?: string; club?: string }
) {
  const { supabase } = await requireStaff();
  const { error } = await supabase.from("event_registration_recipients").insert({
    campaign_id: campaignId,
    name: params.name,
    email: params.email?.toLowerCase() || null,
    phone: normalizeFrPhone(params.phone),
    club: params.club || null,
    source: "invited",
  });
  if (error) throw new Error(error.message);
}

/** Annuaires réutilisables — créés une fois, réimportables dans n'importe quelle campagne. */
export async function listContactLists() {
  const { supabase } = await requireStaff();
  const { data: lists, error } = await supabase
    .from("registration_contact_lists")
    .select("id, name, created_at")
    .order("name", { ascending: true });
  if (error) throw new Error(error.message);
  if (!lists || lists.length === 0) return [];

  // Compte exact côté base (une liste de lignes serait tronquée à 1000).
  const counts = await Promise.all(
    lists.map(async (l) => {
      const { count } = await supabase
        .from("registration_contact_list_members")
        .select("id", { count: "exact", head: true })
        .eq("list_id", l.id);
      return count ?? 0;
    })
  );

  return lists.map((l, i) => ({ ...l, memberCount: counts[i] }));
}

export async function createContactList(name: string) {
  const { supabase, userId } = await requireStaff();
  const { data, error } = await supabase
    .from("registration_contact_lists")
    .insert({ name, created_by: userId })
    .select("id, name, created_at")
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteContactList(listId: string) {
  const { supabase } = await requireStaff();
  const { error } = await supabase.from("registration_contact_lists").delete().eq("id", listId);
  if (error) throw new Error(error.message);
}

/** Colonnes d'une fiche telles que les écrans les affichent (sans `search`, colonne technique). */
const MEMBER_COLS =
  "id, list_id, name, email, club, created_at, first_name, last_name, civility, phone, club_number, email_secondary, address, postal_code, city, lat, lng, geocoded_at, extra";

/** Mots d'une recherche, sans accents ni majuscules (comme la colonne `search`), sans les jokers de LIKE. */
function searchWords(query: string) {
  return query
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[%_*\\,()]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);
}

/**
 * Une page de fiches d'un annuaire, filtrée dans la base (colonne `search` indexée) : l'écran ne charge
 * jamais plus que ce qu'il affiche, que l'annuaire ait 300 ou 100 000 fiches. Tous les mots doivent figurer.
 */
export async function pageContactListMembers(listId: string, query: string, offset: number, limit: number) {
  const { supabase } = await requireStaff();
  let q = supabase
    .from("registration_contact_list_members")
    .select(MEMBER_COLS, { count: "exact" })
    .eq("list_id", listId);
  for (const w of searchWords(query)) q = q.like("search", `%${w}%`);
  const { data, count, error } = await q
    .order("club", { ascending: true, nullsFirst: false })
    .order("name", { ascending: true })
    .order("id")
    .range(offset, offset + Math.min(Math.max(limit, 1), 500) - 1);
  if (error) throw new Error(error.message);
  return { rows: data ?? [], total: count ?? 0 };
}

/** Identifiants de toutes les fiches qui correspondent à la recherche (case « tout sélectionner »). */
export async function listContactListMemberIds(listId: string, query: string) {
  const { supabase } = await requireStaff();
  const words = searchWords(query);
  const rows = await fetchAllRows((from, to) => {
    let q = supabase.from("registration_contact_list_members").select("id").eq("list_id", listId);
    for (const w of words) q = q.like("search", `%${w}%`);
    return q.order("id").range(from, to);
  });
  return rows.map((r) => r.id);
}

/** Fiches complètes pour l'export Excel : la sélection si elle est donnée, sinon tout ce qui correspond à la recherche. */
export async function exportContactListMembers(listId: string, query: string, ids?: string[]) {
  const { supabase } = await requireStaff();
  const order = <Q extends { order: (c: string, o?: { ascending?: boolean; nullsFirst?: boolean }) => Q }>(q: Q) =>
    q.order("club", { ascending: true, nullsFirst: false }).order("name", { ascending: true }).order("id");
  if (ids && ids.length > 0) {
    return fetchRowsByIds(ids, (chunk) =>
      order(supabase.from("registration_contact_list_members").select(MEMBER_COLS).eq("list_id", listId).in("id", chunk))
    );
  }
  const words = searchWords(query);
  return fetchAllRows((from, to) => {
    let q = supabase.from("registration_contact_list_members").select(MEMBER_COLS).eq("list_id", listId);
    for (const w of words) q = q.like("search", `%${w}%`);
    return order(q).range(from, to);
  });
}

export async function addContactListMember(
  listId: string,
  params: { name: string; email?: string | null; phone?: string; club?: string }
) {
  const { supabase } = await requireStaff();
  const { error } = await supabase.from("registration_contact_list_members").insert({
    list_id: listId,
    name: params.name,
    email: params.email?.toLowerCase() || null,
    phone: normalizeFrPhone(params.phone),
    club: params.club || null,
  });
  if (error) throw new Error(error.message);
}

export async function renameContactList(listId: string, name: string) {
  const { supabase } = await requireStaff();
  if (!name.trim()) throw new Error("Nom vide.");
  const { error } = await supabase.from("registration_contact_lists").update({ name: name.trim() }).eq("id", listId);
  if (error) throw new Error(error.message);
}

/** Fiche complète d'un contact d'annuaire, telle que saisie dans la gestion des annuaires (Inscriptions). */
export type ContactMemberInput = {
  civility?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  club?: string | null;
  club_number?: string | null;
  email?: string | null;
  email_secondary?: string | null;
  phone?: string | null;
  address?: string | null;
  postal_code?: string | null;
  city?: string | null;
};

function memberRow(input: ContactMemberInput) {
  const clean = (v: string | null | undefined) => (v ?? "").trim() || null;
  const first = clean(input.first_name);
  const last = clean(input.last_name);
  return {
    civility: clean(input.civility),
    first_name: first,
    last_name: last,
    // `name` (obligatoire en base) : la personne, à défaut le club.
    name: [first, last].filter(Boolean).join(" ") || clean(input.club) || clean(input.email) || "Sans nom",
    club: clean(input.club),
    club_number: clean(input.club_number),
    email: clean(input.email)?.toLowerCase() ?? null,
    email_secondary: clean(input.email_secondary)?.toLowerCase() ?? null,
    phone: normalizeFrPhone(clean(input.phone)),
    address: clean(input.address),
    postal_code: clean(input.postal_code),
    city: clean(input.city),
  };
}

export async function createContactListMember(listId: string, input: ContactMemberInput) {
  const { supabase } = await requireStaff();
  const { error } = await supabase.from("registration_contact_list_members").insert({ list_id: listId, ...memberRow(input) });
  if (error) throw new Error(error.message);
}

/** Modifie une fiche ; une adresse changée est re-localisée par la Cartographie (coordonnées remises à zéro). */
export async function updateContactListMember(memberId: string, input: ContactMemberInput) {
  const { supabase } = await requireStaff();
  const row = memberRow(input);
  const { data: before } = await supabase
    .from("registration_contact_list_members")
    .select("address, postal_code, city")
    .eq("id", memberId)
    .single();
  const moved = !before || before.address !== row.address || before.postal_code !== row.postal_code || before.city !== row.city;
  const { error } = await supabase
    .from("registration_contact_list_members")
    .update({ ...row, ...(moved ? { lat: null, lng: null, geocoded_at: null } : {}) })
    .eq("id", memberId);
  if (error) throw new Error(error.message);
}

export async function removeContactListMembers(memberIds: string[]) {
  const { supabase } = await requireStaff();
  for (let i = 0; i < memberIds.length; i += 200) {
    const { error } = await supabase.from("registration_contact_list_members").delete().in("id", memberIds.slice(i, i + 200));
    if (error) throw new Error(error.message);
  }
}

export async function removeContactListMember(memberId: string) {
  const { supabase } = await requireStaff();
  const { error } = await supabase.from("registration_contact_list_members").delete().eq("id", memberId);
  if (error) throw new Error(error.message);
}

/**
 * Import d'un fichier Excel dans un annuaire (lu côté navigateur, envoyé par lots de 500) — fusion, jamais d'écrasement :
 * un contact déjà présent (même numéro de club ; sans numéro, même email à défaut même mobile) est complété avec les
 * cases remplies du fichier, les cases vides du fichier ne l'effacent pas. Les autres sont ajoutés.
 * Ex. : un fichier « clubs seuls » (numéro, club, email officiel) garde les noms/mobiles des présidents déjà importés.
 */
export async function importClubContactsIntoList(listId: string, contacts: ClubContact[]) {
  const { supabase } = await requireStaff();
  if (contacts.length === 0) return { added: 0, updated: 0 };
  if (contacts.length > 1000) throw new Error("Lot trop volumineux.");

  type MemberInsert = Database["public"]["Tables"]["registration_contact_list_members"]["Insert"];
  type MemberUpdate = Database["public"]["Tables"]["registration_contact_list_members"]["Update"];
  type Member = {
    id: string;
    club_number: string | null;
    email: string | null;
    phone: string | null;
    first_name: string | null;
    last_name: string | null;
    address: string | null;
    postal_code: string | null;
    city: string | null;
    extra: Json;
  };
  const cols = "id, club_number, email, phone, first_name, last_name, address, postal_code, city, extra";
  // Licenciées : retrouvées par numéro de personne (plusieurs par club) ; clubs par numéro ; sinon email / mobile.
  const personNumbers = contacts.map((c) => c.personNumber).filter((n): n is string => !!n);
  const clubNumbers = contacts.filter((c) => !c.personNumber && c.clubNumber).map((c) => c.clubNumber!);
  const emails = contacts.filter((c) => !c.personNumber && !c.clubNumber && c.email).map((c) => c.email!);
  const phones = contacts.filter((c) => !c.personNumber && !c.clubNumber && !c.email && c.phone).map((c) => c.phone!);
  const personKey = `extra->>${PERSON_NUMBER_KEY}`;
  const persons = await fetchRowsByIds<Member>(personNumbers, (chunk) =>
    supabase.from("registration_contact_list_members").select(cols).eq("list_id", listId).in(personKey, chunk)
  );
  const byPerson = new Map(
    persons.map((m) => [(m.extra as Record<string, string> | null)?.[PERSON_NUMBER_KEY] ?? "", m] as const)
  );
  const existing = [
    ...(await fetchRowsByIds<Member>(clubNumbers, (chunk) =>
      supabase.from("registration_contact_list_members").select(cols).eq("list_id", listId).in("club_number", chunk)
    )),
    ...(await fetchRowsByIds<Member>(emails, (chunk) =>
      supabase.from("registration_contact_list_members").select(cols).eq("list_id", listId).is("club_number", null).in("email", chunk)
    )),
    ...(await fetchRowsByIds<Member>(phones, (chunk) =>
      supabase.from("registration_contact_list_members").select(cols).eq("list_id", listId).is("club_number", null).in("phone", chunk)
    )),
  ];
  const byClub = new Map(existing.filter((m) => m.club_number).map((m) => [m.club_number!, m]));
  const byEmail = new Map(existing.filter((m) => !m.club_number && m.email).map((m) => [m.email!, m]));
  const byPhone = new Map(existing.filter((m) => !m.club_number && m.phone).map((m) => [m.phone!, m]));

  const toInsert: MemberInsert[] = [];
  const toUpdate: { id: string; patch: MemberUpdate }[] = [];
  for (const c of contacts) {
    const fields = {
      email: c.email,
      email_secondary: c.emailSecondary,
      club: c.club,
      club_number: c.clubNumber,
      civility: c.civility,
      first_name: c.firstName,
      last_name: c.lastName,
      phone: c.phone,
      address: c.address,
      postal_code: c.postalCode,
      city: c.city,
    };
    const match = c.personNumber
      ? byPerson.get(c.personNumber)
      : c.clubNumber
      ? byClub.get(c.clubNumber)
      : (c.email && byEmail.get(c.email)) || (c.phone && byPhone.get(c.phone)) || undefined;
    if (!match) {
      toInsert.push({
        list_id: listId,
        name: personName({ first_name: c.firstName, last_name: c.lastName }) || c.club || c.email || c.phone || "",
        ...fields,
        extra: c.extra,
      });
      continue;
    }
    const patch: MemberUpdate = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null && v !== ""));
    if (Object.keys(c.extra).length > 0) {
      patch.extra = { ...((match.extra as Record<string, string> | null) ?? {}), ...c.extra };
    }
    // Adresse modifiée : la position sur la carte sera recalculée.
    const addressChanged = (["address", "postal_code", "city"] as const).some(
      (k) => patch[k] !== undefined && patch[k] !== match[k]
    );
    if (addressChanged) Object.assign(patch, { lat: null, lng: null, geocoded_at: null });
    const first = c.firstName ?? match.first_name;
    const last = c.lastName ?? match.last_name;
    if (c.firstName || c.lastName) patch.name = personName({ first_name: first, last_name: last });
    if (Object.keys(patch).length > 0) toUpdate.push({ id: match.id, patch });
  }

  for (let i = 0; i < toInsert.length; i += 500) {
    const { error } = await supabase.from("registration_contact_list_members").insert(toInsert.slice(i, i + 500));
    if (error) throw new Error(error.message);
  }
  // Une requête par lot de 500 fiches (et non une par fiche) : seules les cases transmises sont modifiées.
  for (let i = 0; i < toUpdate.length; i += 500) {
    const { error } = await supabase.rpc("bulk_update_contact_list_members", {
      patches: toUpdate.slice(i, i + 500).map((u) => ({ ...u.patch, id: u.id })),
    });
    if (error) throw new Error(error.message);
  }
  return { added: toInsert.length, updated: toUpdate.length };
}

/** Importe tous les membres d'un annuaire comme destinataires de la campagne (copie ponctuelle, pas un lien synchronisé). */
export async function importContactListIntoCampaign(campaignId: string, listId: string) {
  const { supabase } = await requireStaff();
  const members = await fetchAllRows((from, to) =>
    supabase
      .from("registration_contact_list_members")
      .select("name, email, email_secondary, club, club_number, civility, first_name, last_name, phone")
      .eq("list_id", listId)
      .order("id")
      .range(from, to)
  );
  if (members.length === 0) return { added: 0 };

  const existing = await fetchAllRows((from, to) =>
    supabase
      .from("event_registration_recipients")
      .select("email, phone")
      .eq("campaign_id", campaignId)
      .order("id")
      .range(from, to)
  );
  const existingEmails = new Set((existing ?? []).map((e) => e.email).filter(Boolean));
  const existingPhones = new Set((existing ?? []).map((e) => e.phone).filter(Boolean));
  // Membre déjà destinataire = même email, ou même mobile pour un contact sans email.
  // Fiches sans email ni mobile (club gardé pour la cartographie) : pas invitables, non importées.
  const toInsert = members.filter((m) =>
    m.email ? !existingEmails.has(m.email) : !!m.phone && !existingPhones.has(m.phone)
  );
  if (toInsert.length === 0) return { added: 0 };

  const rows = toInsert.map((m) => ({
    campaign_id: campaignId,
    name: m.name,
    email: m.email,
    email_secondary: m.email_secondary,
    club: m.club,
    club_number: m.club_number,
    civility: m.civility,
    first_name: m.first_name,
    last_name: m.last_name,
    phone: m.phone,
    source: "invited" as const,
  }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from("event_registration_recipients").insert(rows.slice(i, i + 500));
    if (error) throw new Error(error.message);
  }
  return { added: toInsert.length };
}

export async function removeRecipient(recipientId: string) {
  const { supabase } = await requireStaff();
  const { error } = await supabase.from("event_registration_recipients").delete().eq("id", recipientId);
  if (error) throw new Error(error.message);
}

/** Suppression groupée : la sélection (`recipientIds`) ou, sans ids, tous les destinataires de la campagne. */
export async function removeRecipients(campaignId: string, recipientIds?: string[]) {
  const { supabase } = await requireStaff();
  if (!recipientIds) {
    const { error } = await supabase.from("event_registration_recipients").delete().eq("campaign_id", campaignId);
    if (error) throw new Error(error.message);
    return;
  }
  for (let i = 0; i < recipientIds.length; i += 200) {
    const { error } = await supabase
      .from("event_registration_recipients")
      .delete()
      .eq("campaign_id", campaignId)
      .in("id", recipientIds.slice(i, i + 200));
    if (error) throw new Error(error.message);
  }
}

/** Envoie l'email d'invitation (via le compte Google du board) à tous les destinataires pas encore envoyés. */
/** Rendu HTML de la campagne — identique à ce qui part réellement, avec des liens de réponse factices (pour l'aperçu). */
export async function previewCampaignHtml(campaignId: string) {
  const { supabase } = await requireStaff();
  const { data: campaign } = await supabase
    .from("event_registration_campaigns")
    .select("*, events(title, start_date, location)")
    .eq("id", campaignId)
    .single();
  if (!campaign) throw new Error("Campagne introuvable.");

  const event = campaign.events as unknown as { title: string; start_date: string; location: string | null } | null;
  const eventTitle = event?.title ?? "Événement";
  const eventDateLabel = formatEventDateLabel(event?.start_date);

  return buildRegistrationEmailHtml({
    eventTitle,
    eventDateLabel,
    eventLocation: event?.location ?? null,
    logoUrl: `${siteUrl()}/lgef-logo.png`,
    blocks: (campaign.blocks as unknown as EmailBlock[]) ?? [],
    mapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? null,
    yesUrl: "#",
    noUrl: "#",
    greeting: greetingFor("Prénom Nom"),
  });
}

/** Rendu HTML de la carte de campagne seule (mêmes blocs, même mise en forme que l'aperçu), boutons pointant vers le lien générique — pour la balise à coller dans un autre outil de mail. */
export async function getCampaignEmbedHtml(campaignId: string) {
  const { supabase } = await requireStaff();
  const { data: campaign } = await supabase
    .from("event_registration_campaigns")
    .select("*, events(title, start_date, location)")
    .eq("id", campaignId)
    .single();
  if (!campaign) throw new Error("Campagne introuvable.");

  const event = campaign.events as unknown as { title: string; start_date: string; location: string | null } | null;
  const eventTitle = event?.title ?? "Événement";
  const eventDateLabel = formatEventDateLabel(event?.start_date);
  const publicUrl = `${siteUrl()}/inscription/${campaign.event_id}/public/${campaign.public_token}`;

  return renderCampaignCardHtml({
    eventTitle,
    eventDateLabel,
    eventLocation: event?.location ?? null,
    logoUrl: `${siteUrl()}/lgef-logo.png`,
    blocks: (campaign.blocks as unknown as EmailBlock[]) ?? [],
    mapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? null,
    yesUrl: `${publicUrl}?r=yes`,
    noUrl: `${publicUrl}?r=no`,
  });
}

/* ---------- Adresse de réponse des mails aux clubs ---------- */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Adresse choisie dans le board (board_settings.registration_reply_to), null si vide ou colonne absente. */
async function readReplyToSetting(): Promise<{ value: string | null; available: boolean }> {
  const { data, error } = await createServiceClient()
    .from("board_settings")
    .select("registration_reply_to")
    .eq("id", true)
    .maybeSingle();
  if (error) return { value: null, available: false };
  const value = data?.registration_reply_to?.trim();
  return { value: value || null, available: true };
}

/** Où arrivent les « Répondre » des clubs : l'adresse réglée, sinon celle de la personne qui envoie. */
export async function getRegistrationReplyTo() {
  const { supabase } = await requireStaff();
  const [{ value, available }, { data: { user } }] = await Promise.all([readReplyToSetting(), supabase.auth.getUser()]);
  return { replyTo: value, fallback: user?.email ?? null, available };
}

export async function setRegistrationReplyTo(email: string): Promise<{ error: string | null }> {
  const { userId } = await requireStaff();
  const value = email.trim().toLowerCase();
  if (value && !EMAIL_RE.test(value)) return { error: "Adresse email invalide." };
  const { error } = await createServiceClient()
    .from("board_settings")
    .update({ registration_reply_to: value || null, updated_by: userId, updated_at: new Date().toISOString() })
    .eq("id", true);
  if (error) return { error: "Réglage pas encore disponible (colonne registration_reply_to à créer)." };
  return { error: null };
}

/**
 * Envoi des mails aux clubs : Brevo / Resend (domaine lgef.fr) par lots, sinon le Gmail du Drive du board.
 * Les « Répondre » arrivent à l'adresse réglée dans Inscriptions, sinon chez la personne qui envoie.
 */
async function deliverEmails(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  messages: EmailMessage[],
  onSent: (indexes: number[]) => Promise<void>
): Promise<{ sent: number; error: string | null }> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const replyTo = (await readReplyToSetting()).value ?? user?.email ?? null;

  if (isTransactionalEmailConfigured()) {
    const result = await sendTransactionalBatch(
      messages.map((m) => ({ ...m, replyTo })),
      onSent
    );
    if (result.sent === 0 && result.errors.length > 0) return { sent: 0, error: `Échec de l'envoi : ${result.errors[0]}` };
    return { sent: result.sent, error: null };
  }

  const boardAccountId = await getBoardDriveAccountId();
  let account = boardAccountId ? await getGoogleAccountById(boardAccountId) : null;
  if (!account) {
    const accounts = await listConnectedAccounts(userId);
    account = accounts.find((a) => a.provider === "google") ?? null;
  }
  if (!account) return { sent: 0, error: "Aucun compte Google connecté pour envoyer les emails (Paramètres du board → Drive du board)." };

  let sent = 0;
  for (const [i, m] of messages.entries()) {
    try {
      await sendMessage(account, { to: m.to.join(", "), subject: m.subject, body: m.text, html: m.html, replyTo: replyTo ?? undefined });
      await onSent([i]);
      sent += 1;
    } catch (e) {
      console.error("[deliverEmails] échec envoi à", m.to, e);
    }
  }
  return { sent, error: null };
}

/**
 * Envoi par email. Sans `recipientIds` : tous ceux qui n'ont pas encore reçu le mail.
 * Avec `recipientIds` (renvoi individuel ou sélection) : ces destinataires-là, même déjà envoyés.
 */
export async function sendCampaign(campaignId: string, recipientIds?: string[]) {
  const { supabase, userId } = await requireStaff();

  const { data: campaign } = await supabase
    .from("event_registration_campaigns")
    .select("*, events(title, start_date, location)")
    .eq("id", campaignId)
    .single();
  if (!campaign) throw new Error("Campagne introuvable.");

  const recipients = recipientIds
    ? await fetchRowsByIds(recipientIds, (chunk) =>
        supabase.from("event_registration_recipients").select("*").eq("campaign_id", campaignId).in("id", chunk)
      )
    : await fetchAllRows((from, to) =>
        supabase
          .from("event_registration_recipients")
          .select("*")
          .eq("campaign_id", campaignId)
          .is("sent_at", null)
          .order("id")
          .range(from, to)
      );
  if (recipients.length === 0) return { sent: 0, error: null as string | null };

  const event = campaign.events as unknown as { title: string; start_date: string; location: string | null } | null;
  const eventTitle = event?.title ?? "Événement";
  const eventDateLabel = formatEventDateLabel(event?.start_date);

  const blocks = (campaign.blocks as unknown as EmailBlock[]) ?? [];
  const firstText = blocks.find((b): b is Extract<EmailBlock, { type: "text" }> => b.type === "text");
  const plainFallback = firstText?.content || "Vous êtes invité(e) à cet événement.";
  const subject = campaign.subject || `Invitation — ${eventTitle}`;

  // Un mail personnalisé par destinataire : « Bonjour Prénom Nom, », liens de réponse propres, email club + email perso.
  const withEmail = recipients.filter((r) => !!r.email);
  const messages = withEmail.map((r) => {
    const yesUrl = `${siteUrl()}/inscription/${campaign.event_id}/${r.token}?r=yes`;
    const noUrl = `${siteUrl()}/inscription/${campaign.event_id}/${r.token}?r=no`;
    const greeting = greetingFor(greetingName(r));
    const html = buildRegistrationEmailHtml({
      eventTitle,
      eventDateLabel,
      eventLocation: event?.location ?? null,
      logoUrl: `${siteUrl()}/lgef-logo.png`,
      blocks,
      mapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? null,
      yesUrl,
      noUrl,
      greeting,
    });
    return {
      to: [r.email!, r.email_secondary].filter((e): e is string => !!e && e !== ""),
      subject,
      html,
      text: `${greeting}\n\n${plainFallback}\n\nJe participe : ${yesUrl}\nJe n'y participerai pas : ${noUrl}`,
    };
  });

  const markSent = async (ids: string[]) => {
    if (ids.length === 0) return;
    await supabase
      .from("event_registration_recipients")
      .update({ sent_at: new Date().toISOString() })
      .in("id", ids);
  };

  const { sent, error } = await deliverEmails(supabase, userId, messages, (indexes) => markSent(indexes.map((i) => withEmail[i].id)));
  if (error) return { sent, error };

  await supabase.from("event_registration_campaigns").update({ status: "sent" }).eq("id", campaignId);
  return { sent, error: null };
}

type ConfirmationRecipient = Database["public"]["Tables"]["event_registration_recipients"]["Row"];

/** Contenu du mail « votre réponse est bien enregistrée » pour un destinataire qui a répondu. */
async function confirmationMessages(campaignId: string, recipients: ConfirmationRecipient[], subject: string, message: string) {
  const { supabase } = await requireStaff();
  const { data: campaign } = await supabase
    .from("event_registration_campaigns")
    .select("event_id, events(title, start_date, location)")
    .eq("id", campaignId)
    .single();
  if (!campaign) throw new Error("Campagne introuvable.");
  const event = campaign.events as unknown as { title: string; start_date: string; location: string | null } | null;
  const eventTitle = event?.title ?? "Événement";
  const eventDateLabel = formatEventDateLabel(event?.start_date);

  return recipients.map((r) => {
    const response = r.response === "yes" ? "yes" : "no";
    const greeting = greetingFor(greetingName(r));
    const responseUrl = `${siteUrl()}/inscription/${campaign.event_id}/${r.token}`;
    const html = buildResponseConfirmationEmailHtml({
      eventTitle,
      eventDateLabel,
      eventLocation: event?.location ?? null,
      logoUrl: `${siteUrl()}/lgef-logo.png`,
      greeting,
      message,
      response,
      attendees: r.attendees,
      responseUrl,
    });
    return {
      to: [r.email!, r.email_secondary].filter((e): e is string => !!e && e !== ""),
      subject: subject.trim() || `Votre réponse est bien enregistrée — ${eventTitle}`,
      html,
      text: `${greeting}\n\n${message}\n\n${recordedResponseLabel(response, r.attendees)}\n\nVous n'avez rien à faire. Votre situation a changé ? Modifier ma réponse : ${responseUrl}`,
    };
  });
}

/** Aperçu du mail de confirmation, avec la réponse du premier destinataire choisi qui a répondu. */
export async function previewResponseConfirmation(campaignId: string, recipientIds: string[], subject: string, message: string) {
  const { supabase } = await requireStaff();
  const rows = await fetchRowsByIds(recipientIds.slice(0, 200), (chunk) =>
    supabase.from("event_registration_recipients").select("*").eq("campaign_id", campaignId).in("id", chunk)
  );
  const sample = rows.find((r) => r.response && r.email);
  if (!sample) return null;
  const [m] = await confirmationMessages(campaignId, [sample], subject, message);
  return { html: m.html, subject: m.subject };
}

/**
 * « Votre réponse est bien enregistrée » aux destinataires choisis qui ont déjà répondu (oui ou non),
 * ex. pour rassurer ceux qui ont reçu une relance par erreur. Les autres sont ignorés ; sent_at n'est pas touché.
 */
export async function sendResponseConfirmation(campaignId: string, recipientIds: string[], subject: string, message: string) {
  const { supabase, userId } = await requireStaff();
  if (!message.trim()) return { sent: 0, error: "Le message est vide." };
  const rows = await fetchRowsByIds(recipientIds, (chunk) =>
    supabase.from("event_registration_recipients").select("*").eq("campaign_id", campaignId).in("id", chunk)
  );
  const responded = rows.filter((r) => (r.response === "yes" || r.response === "no") && !!r.email);
  if (responded.length === 0) return { sent: 0, error: "Aucun destinataire choisi n'a répondu avec une adresse email." };
  const messages = await confirmationMessages(campaignId, responded, subject, message.trim());
  return deliverEmails(supabase, userId, messages, async () => {});
}

/** Invitations WhatsApp (API Meta, modèle approuvé) à tous les destinataires avec un mobile, pas encore invités par WhatsApp. */
/** Même logique que `sendCampaign` : sans `recipientIds`, ceux pas encore invités ; avec, renvoi à ces destinataires. */
export async function sendCampaignWhatsApp(campaignId: string, recipientIds?: string[]) {
  const { supabase } = await requireStaff();
  // Messages renvoyés plutôt que levés : en production Next masque le texte des erreurs serveur (500 générique).
  if (!isWhatsAppConfigured()) {
    return {
      sent: 0,
      failed: 0,
      firstError: "WhatsApp pas encore activé : le modèle d'invitation doit être validé par Meta (META_WHATSAPP_TEMPLATE_INVITATION).",
    };
  }

  const { data: campaign } = await supabase
    .from("event_registration_campaigns")
    .select("event_id, events(title, start_date)")
    .eq("id", campaignId)
    .single();
  if (!campaign) throw new Error("Campagne introuvable.");
  const event = campaign.events as unknown as { title: string; start_date: string } | null;

  const recipients = recipientIds
    ? await fetchRowsByIds(recipientIds, (chunk) =>
        supabase
          .from("event_registration_recipients")
          .select("id, token, first_name, last_name, name, club, phone")
          .eq("campaign_id", campaignId)
          .like("phone", "+%")
          .in("id", chunk)
      )
    : await fetchAllRows((from, to) =>
        supabase
          .from("event_registration_recipients")
          .select("id, token, first_name, last_name, name, club, phone")
          .eq("campaign_id", campaignId)
          .like("phone", "+%")
          .is("whatsapp_sent_at", null)
          .order("id")
          .range(from, to)
      );
  if (recipients.length === 0) return { sent: 0, failed: 0, firstError: null as string | null };

  let sent = 0;
  let failed = 0;
  let firstError: string | null = null;
  const CONCURRENCY = 10;
  for (let i = 0; i < recipients.length; i += CONCURRENCY) {
    await Promise.all(
      recipients.slice(i, i + CONCURRENCY).map(async (r) => {
        // Ajout manuel = un seul champ « Nom » : on le découpe (1er mot = prénom), sinon le modèle affichait
        // « Bonjour Madame, Monsieur Jean Dupont ».
        const [nameFirst, ...nameRest] = greetingName({ name: r.name, club: r.club }).split(/\s+/);
        const hasSplitName = !!(r.first_name || r.last_name);
        const result = await sendWhatsAppEventInvite({
          to: r.phone!,
          firstName: hasSplitName ? personName({ first_name: r.first_name }) || null : nameFirst || null,
          lastName: hasSplitName ? personName({ last_name: r.last_name }) || null : nameRest.join(" ") || null,
          eventTitle: event?.title ?? "Événement",
          eventDateLabel: formatEventDateLabel(event?.start_date),
          // Un seul segment : Meta encode le paramètre du bouton (« / » → %2F). Page /inscription/[jeton] qui redirige.
          linkSuffix: r.token,
        });
        if (result.ok) {
          sent += 1;
          await supabase
            .from("event_registration_recipients")
            .update({ whatsapp_sent_at: new Date().toISOString() })
            .eq("id", r.id);
        } else {
          failed += 1;
          firstError ??= result.error;
        }
      })
    );
  }
  return { sent, failed, firstError };
}

/** Drive du board, sinon le compte Google de l'utilisateur (même repli que l'envoi) — le Drive du board est désaffecté quand son compte est déconnecté. */
async function requireBoardAccount(userId: string) {
  const boardAccountId = await getBoardDriveAccountId();
  let account = boardAccountId ? await getGoogleAccountById(boardAccountId) : null;
  if (!account) {
    const accounts = await listConnectedAccounts(userId);
    account = accounts.find((a) => a.provider === "google") ?? null;
  }
  if (!account) throw new Error("Aucun compte Google connecté pour stocker le fichier (Paramètres du board → Drive du board).");
  return account;
}

/** Session d'upload direct-navigateur pour un asset de campagne (carton, bannière, PDF, vidéo, signature) — dossier LGEF Drive/Inscriptions. */
export async function initCampaignAssetUpload(campaignId: string, filename: string, mimeType: string) {
  const { supabase, userId } = await requireStaff();
  const { data: campaign } = await supabase
    .from("event_registration_campaigns")
    .select("event_id")
    .eq("id", campaignId)
    .single();
  if (!campaign) throw new Error("Campagne introuvable.");

  const account = await requireBoardAccount(userId);
  const root = await findOrCreateFolder(account, { name: "LGEF Drive" });
  const folder = await findOrCreateFolder(account, { name: "Inscriptions", parentId: root.id });
  const { uploadUrl } = await createResumableUploadSession(account, {
    name: filename,
    parentId: folder.id,
    mimeType,
  });
  return { uploadUrl, eventId: campaign.event_id as string };
}

/**
 * Rend le fichier public (lien) puis met à jour le bloc correspondant dans
 * `blocks` avec l'URL exploitable dans un email — image directe pour
 * image/banner/signature, lien de lecture pour vidéo, lien de téléchargement
 * + nom pour un PDF (aucun embarquement inline possible dans un email).
 */
export async function finalizeCampaignBlockAsset(
  campaignId: string,
  blockId: string,
  kind: "image" | "banner" | "video" | "pdf" | "signature",
  driveFileId: string,
  extra?: { webViewLink?: string; filename?: string }
) {
  const { userId } = await requireStaff();
  const account = await requireBoardAccount(userId);
  await ensurePublicViewAccess(account, driveFileId);

  // thumbnail?id=...&sz=wNNNN est le lien le plus fiable pour un <img src> direct
  // (uc?export=view renvoie souvent une page d'interstice plutôt que l'image brute
  // selon le contexte — c'est ce qui cassait l'aperçu en iframe).
  const directImageUrl = `https://drive.google.com/thumbnail?id=${driveFileId}&sz=w1000`;

  let patch: Record<string, unknown>;
  if (kind === "video") {
    patch = { url: extra?.webViewLink || `https://drive.google.com/file/d/${driveFileId}/view` };
  } else if (kind === "pdf") {
    patch = { url: `https://drive.google.com/uc?export=download&id=${driveFileId}`, filename: extra?.filename || "Document" };
  } else if (kind === "signature") {
    patch = { imageUrl: directImageUrl };
  } else {
    patch = { url: directImageUrl };
  }
  return updateCampaignBlockContent(campaignId, blockId, patch);
}
