"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { toResult } from "@/lib/board/actionResult";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/serviceClient";
import { managerChain, teamOf } from "@/lib/board/hierarchy";
import { getSolicitations } from "@/lib/board/solicitation";
import type { EventRow } from "@/lib/board/calendar";

// Calendriers des autres dans la colonne du calendrier (sql/2026-12-09_calendar_shares.sql) :
// - « Calendriers N-1 » : les personnes dont je suis N+1, N+2… (hiérarchie.ts) — partage forcé ;
// - « Agendas partagés » : celles qui m'ont partagé leur agenda (calendar_shares).
// L'agenda d'une personne = les événements où elle est sollicitée (équipe, affectation, captation,
// comité directeur, présence). Jamais ses événements Perso : privés pour tout le monde, N+1 compris
// (chacun voit les siens avec l'icône « mon agenda » du haut). Lu avec la clé de service, après contrôle.

export type CalendarPerson = { id: string; name: string };
export type CalendarPeople = {
  reports: CalendarPerson[];
  sharedWithMe: CalendarPerson[];
  /** Personnes avec qui je partage mon agenda. */
  myShares: CalendarPerson[];
  /** Mon N+1 (et au-dessus) : voient déjà mon agenda. */
  managers: CalendarPerson[];
};

type Service = ReturnType<typeof createServiceClient>;
const loose = (s: Service) => s as unknown as SupabaseClient;
const personName = (p: { first_name: string | null; last_name: string | null; email: string | null }) =>
  [p.first_name, p.last_name].filter(Boolean).join(" ").trim() || p.email || "Utilisateur";

async function me() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) throw new Error("Non authentifié.");
  return { userId, service: createServiceClient() };
}

/** Lignes de partage ; table absente (migration pas encore passée) : aucun partage. */
async function shares(service: Service, column: "owner_id" | "viewer_id", userId: string) {
  const { data, error } = await loose(service).from("calendar_shares").select("owner_id, viewer_id").eq(column, userId);
  if (error) return [] as { owner_id: string; viewer_id: string }[];
  return (data ?? []) as { owner_id: string; viewer_id: string }[];
}

async function names(service: Service, ids: string[]): Promise<CalendarPerson[]> {
  if (!ids.length) return [];
  const { data } = await service.from("profiles").select("id, first_name, last_name, email").in("id", ids);
  return (data ?? []).map((p) => ({ id: p.id, name: personName(p) })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

async function getCalendarPeopleImpl(): Promise<CalendarPeople> {
  const { userId, service } = await me();
  const [team, chain, toMe, mine] = await Promise.all([
    teamOf(service, null, userId).catch(() => [] as string[]),
    managerChain(service, userId).catch(() => [] as string[]),
    shares(service, "viewer_id", userId),
    shares(service, "owner_id", userId),
  ]);
  const reports = [...new Set(team)].filter((id) => id !== userId);
  const reportSet = new Set(reports);
  const [r, s, m, g] = await Promise.all([
    names(service, reports),
    // Un N-1 qui m'a aussi partagé son agenda reste dans « Calendriers N-1 ».
    names(service, toMe.map((x) => x.owner_id).filter((id) => !reportSet.has(id))),
    names(service, mine.map((x) => x.viewer_id)),
    names(service, chain),
  ]);
  return { reports: r, sharedWithMe: s, myShares: m, managers: g };
}

/** Annuaire du board pour choisir avec qui partager (sans moi). */
async function getShareDirectoryImpl(): Promise<CalendarPerson[]> {
  const { userId, service } = await me();
  const { data } = await service.from("profiles").select("id, first_name, last_name, email").order("last_name");
  return (data ?? []).filter((p) => p.id !== userId).map((p) => ({ id: p.id, name: personName(p) }));
}

/** Remplace la liste des personnes avec qui je partage mon agenda (session de l'utilisateur : RLS). */
async function setMyCalendarSharesImpl(viewerIds: string[]) {
  const supabase = (await createClient()) as unknown as SupabaseClient;
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) throw new Error("Non authentifié.");
  const wanted = [...new Set(viewerIds)].filter((id) => /^[0-9a-f-]{36}$/.test(id) && id !== userId);
  const { data: rows, error } = await supabase.from("calendar_shares").select("viewer_id").eq("owner_id", userId);
  if (error) throw new Error(error.message.includes("calendar_shares") ? "Le partage d'agenda n'est pas encore activé." : error.message);
  const before = new Set(((rows ?? []) as { viewer_id: string }[]).map((r) => r.viewer_id));
  const add = wanted.filter((id) => !before.has(id));
  const remove = [...before].filter((id) => !wanted.includes(id));
  if (remove.length) {
    const { error: e } = await supabase.from("calendar_shares").delete().eq("owner_id", userId).in("viewer_id", remove);
    if (e) throw new Error(e.message);
  }
  if (add.length) {
    const { error: e } = await supabase.from("calendar_shares").insert(add.map((viewer_id) => ({ owner_id: userId, viewer_id })));
    if (e) throw new Error(e.message);
    // Prévenu : « X vous a partagé son agenda ».
    const service = createServiceClient();
    const { data: meRow } = await service.from("profiles").select("first_name, last_name, email").eq("id", userId).single();
    const who = meRow ? personName(meRow) : "Quelqu'un";
    const { error: n } = await service.from("notifications").insert(
      add.map((uid) => ({
        user_id: uid,
        type: "event_team_added" as const,
        title: `${who} vous a partagé son agenda`,
        message: "Il apparaît dans le calendrier, colonne de gauche, « Agendas partagés ».",
        actor_name: who,
        data: { calendar_share: userId },
      }))
    );
    if (n) console.error("[setMyCalendarShares.notify]", n.message);
  }
}

export type PeopleEvents = {
  events: EventRow[];
  /** Événement → personnes affichées qui y sont sollicitées. */
  byEvent: Record<string, string[]>;
};

/** Événements de la plage pour ces personnes, si chacune est mon N-1 ou m'a partagé son agenda. */
async function getPeopleEventsImpl(userIds: string[], startISO: string, endISO: string): Promise<PeopleEvents> {
  const { userId, service } = await me();
  const asked = [...new Set(userIds)].filter((id) => id !== userId).slice(0, 40);
  if (!asked.length) return { events: [], byEvent: {} };
  const [team, toMe] = await Promise.all([teamOf(service, null, userId).catch(() => [] as string[]), shares(service, "viewer_id", userId)]);
  const allowed = new Set([...team, ...toMe.map((s) => s.owner_id)]);
  const people = asked.filter((id) => allowed.has(id));
  if (!people.length) return { events: [], byEvent: {} };

  const byEvent: Record<string, string[]> = {};
  const add = (eventId: string, uid: string) => {
    const list = (byEvent[eventId] ??= []);
    if (!list.includes(uid)) list.push(uid);
  };
  await Promise.all(
    people.map(async (uid) => {
      const roles = await getSolicitations(service, uid, { includePendingDirector: true, includeProposedCoverage: true, includePresence: true });
      for (const id of roles.keys()) add(id, uid);
    })
  );
  const ids = Object.keys(byEvent);
  if (!ids.length) return { events: [], byEvent: {} };

  const events: EventRow[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await service
      .from("events")
      .select("id, title, event_type, start_date, end_date, location, online_meeting, registration_enabled, organizer_message, requires_coverage, created_by, created_at, updated_by, updated_at, status")
      .in("id", ids.slice(i, i + 200))
      .gte("start_date", startISO)
      .lte("start_date", endISO)
      .neq("visibility", "hidden")
      .neq("event_type", "kanban")
      .eq("show_in_calendar", true);
    if (error) throw new Error(error.message);
    events.push(...((data ?? []) as EventRow[]));
  }
  const kept = new Set(events.map((e) => e.id));
  return { events, byEvent: Object.fromEntries(Object.entries(byEvent).filter(([id]) => kept.has(id))) };
}

export async function getCalendarPeople() {
  return toResult(() => getCalendarPeopleImpl());
}
export async function getShareDirectory() {
  return toResult(() => getShareDirectoryImpl());
}
export async function setMyCalendarShares(viewerIds: string[]) {
  return toResult(() => setMyCalendarSharesImpl(viewerIds));
}
export async function getPeopleEvents(userIds: string[], startISO: string, endISO: string) {
  return toResult(() => getPeopleEventsImpl(userIds, startISO, endISO));
}
