"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getCalendarPeople, getPeopleEvents, type CalendarPeople, type PeopleEvents } from "@/app/actions/calendar-people";
import { unwrap } from "@/lib/board/actionResult";
import { mapEventRow, type CalendarEvent } from "@/lib/board/calendar";
import type { OrgKey } from "@/lib/board/tokens";
import { useCalendarDefaults } from "@/hooks/board/useCalendarDefaults";
import { useLiveRefresh } from "@/components/board/live/LiveProvider";

/** Couleurs proposées pour les personnes (N-1, agendas partagés) ; une par défaut selon le rang. */
export const PERSON_PALETTE = ["#0EA5E9", "#E11D48", "#16A34A", "#F59E0B", "#7C3AED", "#DB2777", "#0D9488", "#EA580C", "#4F46E5", "#65A30D", "#B45309", "#475569"];

export type SidebarSection = "services" | "reports" | "shared" | "connected";

const initialsOf = (name: string) =>
  name
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/** Palette d'un bloc coloré à partir d'une couleur de personne (fond clair, texte foncé). */
export const personTone = (color: string) => ({
  base: color,
  bg: `color-mix(in srgb, ${color} 16%, white)`,
  ink: `color-mix(in srgb, ${color} 72%, black)`,
});

const EMPTY_PEOPLE: CalendarPeople = { reports: [], sharedWithMe: [], myShares: [], managers: [] };
const NO_EVENTS: PeopleEvents = { events: [], byEvent: {} };

/**
 * Colonne du calendrier : services affichés, calendriers N-1, agendas partagés, sections repliées.
 * Comme le reste du calendrier : le clic simple agit sur la session, le clic droit règle l'affichage
 * par défaut (profiles.calendar_prefs, suit sur le mobile). Les événements des personnes affichées
 * sont lus par getPeopleEvents (contrôle N-1 / partage côté serveur).
 */
export function useCalendarLayers(rangeStart: Date, rangeEnd: Date) {
  const [defaults, setDefault] = useCalendarDefaults();
  const [people, setPeople] = useState<CalendarPeople | null>(null);
  const reloadPeople = useCallback(() => {
    getCalendarPeople()
      .then((r) => setPeople(unwrap(r)))
      .catch(() => setPeople(EMPTY_PEOPLE));
  }, []);
  useEffect(() => {
    queueMicrotask(reloadPeople);
  }, [reloadPeople]);

  /* ---------- Services ---------- */
  const [hiddenSession, setHiddenSession] = useState<Set<OrgKey> | null>(null);
  const hiddenOrgs = useMemo(() => hiddenSession ?? new Set(defaults.hiddenServices as OrgKey[]), [hiddenSession, defaults.hiddenServices]);
  /** Tout est affiché : un clic n'affiche que celui-ci. Sinon, il s'ajoute ou se retire. */
  const toggleOrg = (key: OrgKey, all: OrgKey[]) => {
    if (hiddenOrgs.size === 0) return setHiddenSession(new Set(all.filter((k) => k !== key)));
    const next = new Set(hiddenOrgs);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setHiddenSession(next);
  };
  const setAllOrgs = (keys: OrgKey[], visible: boolean) => setHiddenSession(new Set(visible ? [] : keys));
  const setDefaultHiddenServices = (keys: OrgKey[]) => {
    setDefault("hiddenServices", keys);
    setHiddenSession(new Set(keys));
  };

  /* ---------- Personnes (N-1, agendas partagés) ---------- */
  const [shownSession, setShownSession] = useState<Set<string> | null>(null);
  const shown = useMemo(() => {
    if (shownSession) return shownSession;
    if (!people) return new Set<string>();
    const resolve = (def: "all" | string[], list: { id: string }[]) => (def === "all" ? list.map((p) => p.id) : def.filter((id) => list.some((p) => p.id === id)));
    return new Set([...resolve(defaults.reportsDefault, people.reports), ...resolve(defaults.sharedDefault, people.sharedWithMe)]);
  }, [shownSession, people, defaults.reportsDefault, defaults.sharedDefault]);
  /** Tout le groupe est affiché : un clic n'affiche que cette personne (l'autre groupe ne bouge pas). */
  const togglePerson = (id: string, group: string[]) => {
    const next = new Set(shown);
    if (group.length > 1 && group.every((g) => next.has(g))) {
      for (const g of group) if (g !== id) next.delete(g);
    } else if (next.has(id)) next.delete(id);
    else next.add(id);
    setShownSession(next);
  };
  const setGroupShown = (ids: string[], on: boolean) => {
    const next = new Set(shown);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    setShownSession(next);
  };
  const setGroupDefault = (group: "reports" | "shared", value: "all" | string[]) => {
    setDefault(group === "reports" ? "reportsDefault" : "sharedDefault", value);
    const list = (group === "reports" ? people?.reports : people?.sharedWithMe) ?? [];
    const next = new Set([...shown].filter((id) => !list.some((p) => p.id === id)));
    for (const p of list) if (value === "all" || value.includes(p.id)) next.add(p.id);
    setShownSession(next);
  };

  const everyone = useMemo(() => [...(people?.reports ?? []), ...(people?.sharedWithMe ?? [])], [people]);
  const colorOf = useCallback(
    (id: string) => {
      const chosen = defaults.personColors[id];
      if (chosen) return chosen;
      const i = everyone.findIndex((p) => p.id === id);
      return PERSON_PALETTE[Math.max(0, i) % PERSON_PALETTE.length];
    },
    [defaults.personColors, everyone]
  );
  const setColor = (id: string, color: string) => setDefault("personColors", { ...defaults.personColors, [id]: color });

  /* ---------- Sections repliées ---------- */
  const [collapsedSession, setCollapsedSession] = useState<Set<string> | null>(null);
  const collapsed = collapsedSession ?? new Set(defaults.collapsedSections);
  const toggleSection = (s: SidebarSection) => {
    const next = new Set(collapsed);
    if (next.has(s)) next.delete(s);
    else next.add(s);
    setCollapsedSession(next);
  };
  const setSectionDefault = (s: SidebarSection, folded: boolean) => {
    const def = new Set(defaults.collapsedSections);
    if (folded) def.add(s);
    else def.delete(s);
    setDefault("collapsedSections", [...def]);
    const next = new Set(collapsed);
    if (folded) next.add(s);
    else next.delete(s);
    setCollapsedSession(next);
  };

  /* ---------- Événements des personnes affichées ---------- */
  const shownKey = [...shown].sort().join(",");
  const [peopleEvents, setPeopleEvents] = useState<PeopleEvents>(NO_EVENTS);
  const loadPeopleEvents = useCallback(() => {
    if (!shownKey) {
      setPeopleEvents(NO_EVENTS);
      return;
    }
    getPeopleEvents(shownKey.split(","), rangeStart.toISOString(), rangeEnd.toISOString())
      .then((r) => setPeopleEvents(unwrap(r)))
      .catch(() => setPeopleEvents(NO_EVENTS));
  }, [shownKey, rangeStart, rangeEnd]);
  useEffect(() => {
    queueMicrotask(loadPeopleEvents);
  }, [loadPeopleEvents]);
  useLiveRefresh(["events", "coverage_requests", "director_attendance", "event_assignments", "event_team_members", "event_presence_days", "resume"], loadPeopleEvents, 1200);

  /** Mes événements + ceux des personnes affichées, annotés (personnes, couleur). */
  const withPeople = useCallback(
    (events: CalendarEvent[]): CalendarEvent[] => {
      if (!peopleEvents.events.length) return events;
      const nameOf = (id: string) => everyone.find((p) => p.id === id)?.name ?? "";
      const tag = (ids: string[] | undefined) =>
        (ids ?? [])
          .filter((id) => shown.has(id))
          .map((id) => ({ id, name: nameOf(id), initials: initialsOf(nameOf(id)) || "?", color: colorOf(id) }));
      const known = new Set(events.map((e) => e.id));
      const extras = peopleEvents.events.filter((r) => !known.has(r.id)).map((r) => mapEventRow(r));
      return [...events, ...extras].map((e) => {
        const p = tag(peopleEvents.byEvent[e.id]);
        return p.length ? { ...e, people: p } : e;
      });
    },
    [peopleEvents, shown, everyone, colorOf]
  );

  return {
    people,
    reloadPeople,
    hiddenOrgs,
    toggleOrg,
    setAllOrgs,
    defaultHiddenServices: defaults.hiddenServices as OrgKey[],
    setDefaultHiddenServices,
    shown,
    togglePerson,
    setGroupShown,
    reportsDefault: defaults.reportsDefault,
    sharedDefault: defaults.sharedDefault,
    setGroupDefault,
    colorOf,
    setColor,
    collapsed,
    defaultCollapsed: new Set(defaults.collapsedSections),
    toggleSection,
    setSectionDefault,
    withPeople,
  };
}

export type CalendarLayers = ReturnType<typeof useCalendarLayers>;
