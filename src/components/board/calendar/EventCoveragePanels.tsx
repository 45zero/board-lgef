"use client";

import { useState } from "react";
import { Camera, Check, Crown, Users, Video, type LucideIcon } from "lucide-react";
import { DaySlotsPicker } from "@/components/board/calendar/DaySlotsPicker";
import { PersonPicker } from "@/components/board/calendar/PersonPicker";
import { Toggle } from "@/components/board/Toggle";
import { dayLabel, slotLabel, type DaySlots } from "@/lib/board/presence";
import { ORG_COLORS } from "@/lib/board/tokens";
import { useCoverageCrew } from "@/hooks/board/useCoverageCrew";
import { useEventPresence } from "@/hooks/board/useEventPresence";
import type { useEventModalState } from "@/hooks/board/useEventModalState";
import type { CoverageRole } from "@/hooks/board/useEventCoverage";

/**
 * Encarts « Couverture médiatique » et « Comité directeur » de la fiche événement — les mêmes sur
 * ordinateur et sur mobile.
 *   · Statut bien visible : un appareil photo pour la photo, une caméra pour la vidéo (les deux si les
 *     deux), avec les heures demandées ; encadré orange tant que c'est en attente, vert quand c'est
 *     accepté, rouge quand c'est refusé. Dessous, « Présence » et les heures de qui a accepté.
 *   · Demande : photo et vidéo s'activent séparément, chacune avec ses jours et ses heures.
 * Photo / vidéo activée = au moins un jour dans event_presence_requests (tous les jours sans heure =
 * tout l'événement). Une ancienne demande sans aucun jour vaut photo + vidéo.
 */

type Modal = ReturnType<typeof useEventModalState>;
type Kind = "photo" | "video";
type Status = "ok" | "wait" | "no";

const COVERAGE_ACCENT = ORG_COLORS.pem;
const CD_ACCENT = ORG_COLORS.tirages;
const panelStyle = (c: { base: string; bg: string }) => ({
  borderColor: `color-mix(in srgb, ${c.base} 25%, transparent)`,
  borderLeftColor: c.base,
  background: `color-mix(in srgb, ${c.bg} 55%, var(--color-card))`,
});

const STATUS: Record<Status, { label: string; border: string; bg: string; ink: string }> = {
  wait: { label: "En attente", border: "#E8962E", bg: "var(--warn-bg)", ink: "var(--warn)" },
  ok: { label: "Accepté", border: "#22A06B", bg: "var(--good-bg)", ink: "var(--good)" },
  no: { label: "Refusé", border: "var(--red)", bg: "var(--bad-bg)", ink: "var(--bad)" },
};
const KIND_ICON: Record<Kind, LucideIcon> = { photo: Camera, video: Video };
const KIND_LABEL: Record<Kind, string> = { photo: "Photo", video: "Vidéo" };

const allDays = (days: string[]): DaySlots => Object.fromEntries(days.map((d) => [d, { start: "", end: "" }]));
const count = (s: DaySlots) => Object.keys(s).length;
// Rôle non précisé : la personne couvre ce qui est demandé (photo comme vidéo).
const inKind = (role: CoverageRole | null | undefined, k: Kind) => !role || role === "both" || role === k;

/** « 15h–17h », « jeu. 18 15h–17h · ven. 19 », ou « Tout l'événement ». */
function slotsText(slots: DaySlots, days: string[]): string {
  const keys = Object.keys(slots).sort();
  if (!keys.length) return "Tout l'événement";
  const noHours = keys.every((k) => !slots[k].start && !slots[k].end);
  if (days.length <= 1) return slotLabel(slots[keys[0]]) || "Tout l'événement";
  if (noHours && days.every((d) => slots[d])) return "Tout l'événement";
  return keys.map((d) => [dayLabel(d, "EEE d"), slotLabel(slots[d])].filter(Boolean).join(" ")).join(" · ");
}

/** Le plus favorable l'emporte : un « accepté » suffit ; « refusé » seulement si tous ont refusé. */
function statusOf(list: Status[], refused = false): Status {
  if (list.includes("ok")) return "ok";
  if (list.includes("wait")) return "wait";
  return list.length || refused ? "no" : "wait";
}

export function EventCoveragePanels({ m, eventId, formDays, mobile = false }: { m: Modal; eventId?: string; formDays: string[]; mobile?: boolean }) {
  const { isEditing } = m;
  const req = m.coverage.request;
  const pr = m.presenceRequests;
  const [cdOpen, setCdOpen] = useState(false);

  // Couverture demandée (ou en cours de demande) ; ancienne demande sans jour = photo + vidéo.
  const hasCoverage = !!req || m.wantsCoverage;
  const legacyBoth = hasCoverage && !count(pr.photo) && !count(pr.video);
  const on: Record<Kind, boolean> = { photo: legacyBoth || count(pr.photo) > 0, video: legacyBoth || count(pr.video) > 0 };
  const canEditMedia = m.canRequestCoverage || (isEditing && !!req);
  const other = (k: Kind): Kind => (k === "photo" ? "video" : "photo");

  const setKind = (k: Kind, slots: DaySlots) => {
    const next = { ...pr, [k]: slots };
    // Ancienne demande « photo + vidéo » sans jour : l'autre reste demandée, explicitement.
    if (legacyBoth) next[other(k)] = allDays(formDays);
    m.setPresenceRequests(next);
  };
  const toggleKind = (k: Kind) => {
    if (on[k]) {
      // Demande déjà enregistrée : au moins photo ou vidéo (on ne l'annule pas d'ici).
      if (!on[other(k)] && req) return;
      setKind(k, {});
      if (!on[other(k)]) m.setWantsCoverage(false);
    } else {
      setKind(k, allDays(formDays));
      if (!req) m.setWantsCoverage(true);
    }
  };

  return (
    <div className={`grid items-start gap-3 ${mobile ? "grid-cols-1" : "md:grid-cols-2"}`}>
      {/* Couverture médiatique */}
      <div className="min-w-0 space-y-2.5 rounded-btn border border-l-4 p-3" style={panelStyle(COVERAGE_ACCENT)}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-sm font-bold" style={{ color: COVERAGE_ACCENT.ink }}>
            <Camera size={14} /> Couverture médiatique
          </span>
          {!canEditMedia && !req && <span className="text-[11px] text-ink-3">Demande réservée aux organisateurs et à la coordination médias</span>}
        </div>

        {isEditing && eventId && req && <MediaStatus m={m} eventId={eventId} days={formDays} />}

        {canEditMedia && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Couverture demandée">
            {(["photo", "video"] as const).map((k) => {
              const Icon = KIND_ICON[k];
              const locked = on[k] && !on[other(k)] && !!req;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => toggleKind(k)}
                  aria-pressed={on[k]}
                  disabled={locked}
                  title={locked ? "Au moins la photo ou la vidéo" : on[k] ? `Ne plus demander la ${KIND_LABEL[k].toLowerCase()}` : `Demander la ${KIND_LABEL[k].toLowerCase()}`}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors disabled:cursor-default ${
                    on[k] ? "text-white" : "border-line bg-card text-ink-3 hover:text-ink"
                  }`}
                  style={on[k] ? { background: COVERAGE_ACCENT.base, borderColor: COVERAGE_ACCENT.base } : undefined}
                >
                  <Icon size={14} />
                  {KIND_LABEL[k]}
                  {on[k] && <Check size={12} />}
                </button>
              );
            })}
          </div>
        )}

        {canEditMedia &&
          formDays.length > 0 &&
          (["photo", "video"] as const)
            .filter((k) => on[k])
            .map((k) => {
              const Icon = KIND_ICON[k];
              return (
                <DaySlotsPicker
                  key={k}
                  label={KIND_LABEL[k]}
                  icon={<Icon size={12} />}
                  days={formDays}
                  value={pr[k]}
                  onChange={(slots) => setKind(k, slots)}
                  accent={COVERAGE_ACCENT}
                  keepOne
                />
              );
            })}

        {!req && m.wantsCoverage && (
          <div className="space-y-2">
            <textarea
              value={m.coverageDetails}
              onChange={(e) => m.setCoverageDetails(e.target.value)}
              rows={2}
              placeholder="Message à l'équipe média (optionnel) — angle souhaité, moments clés…"
              className="w-full rounded-btn border border-line bg-card px-3 py-2 text-sm outline-none"
            />
            {!isEditing && m.role.canAssignCoverage && (
              <PersonPicker
                people={m.technicians.map((t) => ({ id: t.id, name: t.name }))}
                selected={m.coverageTechnicianId ? [m.coverageTechnicianId] : []}
                onChange={(ids) => m.setCoverageTechnicianId(ids[0] ?? "")}
                placeholder="Choisir un technicien"
                noneLabel="Technicien : laisser en attente — le réseau salarié assignera"
                emptyText="Aucun technicien disponible."
              />
            )}
            {isEditing && <p className="text-[10px] text-ink-4">La demande part à l&rsquo;enregistrement.</p>}
          </div>
        )}
      </div>

      {/* Comité directeur */}
      <div className="min-w-0 space-y-2.5 rounded-btn border border-l-4 p-3" style={panelStyle(CD_ACCENT)}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-sm font-bold" style={{ color: CD_ACCENT.ink }}>
            <Users size={14} /> Comité directeur
          </span>
          {!isEditing && (
            <Toggle
              on={cdOpen}
              onClick={() => {
                // Désactivé : ni invitation ni jours souhaités pour le CD.
                if (cdOpen) {
                  m.setPendingDirectors([]);
                  m.setPresenceRequests({ ...pr, cd: {} });
                }
                setCdOpen(!cdOpen);
              }}
            />
          )}
        </div>
        {isEditing && <DirectorStatus m={m} eventId={eventId} days={formDays} />}
        {!isEditing && cdOpen && (
          <PersonPicker
            multiple
            people={m.director.directors.map((d) => ({ id: d.id, name: [d.first_name, d.last_name].filter(Boolean).join(" ") || d.email || "—" }))}
            selected={m.pendingDirectors}
            onChange={m.setPendingDirectors}
            placeholder="Choisir les membres à inviter"
            emptyText="Aucun membre du comité directeur."
          />
        )}
        {formDays.length > 0 && (isEditing || cdOpen) && (
          <DaySlotsPicker label="Présence souhaitée" icon={<Crown size={12} />} days={formDays} value={pr.cd} onChange={(cd) => m.setPresenceRequests({ ...pr, cd })} accent={CD_ACCENT} />
        )}
        {!isEditing && cdOpen && m.pendingDirectors.length > 0 && (
          <p className="text-[10px] text-ink-4">Invitation « à confirmer » envoyée à l&rsquo;enregistrement ; chacun pourra ensuite indiquer d&rsquo;autres jours.</p>
        )}
      </div>
    </div>
  );
}

type Entry = { key: string; icons: LucideIcon[]; what: string; hours: string; status: Status };
type Present = { key: string; name: string; hours: string };

/** Heures de présence d'une personne : celles qu'elle a déclarées, sinon celles demandées pour son rôle. */
function usePresenceHours(eventId: string | undefined, days: string[]) {
  const { rows } = useEventPresence(eventId);
  return (userId: string, fallback: DaySlots) => {
    const own = (rows ?? []).filter((r) => r.user_id === userId);
    const slots: DaySlots = own.length ? Object.fromEntries(own.map((r) => [r.day, { start: r.start_time?.slice(0, 5) ?? "", end: r.end_time?.slice(0, 5) ?? "" }])) : fallback;
    return slotsText(slots, days);
  };
}

/** Photo / vidéo demandées (ancienne demande sans jour = les deux). */
function kindsOn(m: Modal): Record<Kind, boolean> {
  const pr = m.presenceRequests;
  const legacyBoth = (!!m.coverage.request || m.wantsCoverage) && !count(pr.photo) && !count(pr.video);
  return { photo: legacyBoth || count(pr.photo) > 0, video: legacyBoth || count(pr.video) > 0 };
}

/** Statut de la couverture (une demande enregistrée) : encadrés par photo / vidéo et qui est présent. */
function useMediaStatus(m: Modal, eventId: string | undefined, days: string[]): { entries: Entry[]; present: Present[] } {
  const crew = useCoverageCrew(eventId);
  const hoursOf = usePresenceHours(eventId, days);
  const req = m.coverage.request;
  if (!eventId || !req) return { entries: [], present: [] };
  const pr = m.presenceRequests;
  const on = kindsOn(m);
  const techName = (id: string) => m.technicians.find((t) => t.id === id)?.name ?? "—";

  const people = [
    ...(req.assigned_technician_id
      ? [
          {
            key: `lead:${req.id}`,
            userId: req.assigned_technician_id,
            name: req.assigned_technician_name || techName(req.assigned_technician_id),
            role: req.technician_role,
            status: (req.technician_response === "accepted" ? "ok" : req.technician_response === "rejected" ? "no" : "wait") as Status,
          },
        ]
      : []),
    ...crew.crew.map((c) => ({
      key: `crew:${c.id}`,
      userId: c.user_id,
      name: techName(c.user_id),
      role: c.role as CoverageRole | null,
      status: (c.status === "accepted" ? "ok" : c.status === "declined" ? "no" : "wait") as Status,
    })),
  ];

  const byKind = (["photo", "video"] as const)
    .filter((k) => on[k])
    .map((k) => ({
      k,
      hours: slotsText(pr[k], days),
      status: statusOf(
        people.filter((p) => inKind(p.role, k)).map((p) => p.status),
        req.status === "rejected"
      ),
    }));
  // Photo et vidéo aux mêmes heures et au même statut : un seul encadré avec les deux icônes.
  const entries: Entry[] =
    byKind.length === 2 && byKind[0].hours === byKind[1].hours && byKind[0].status === byKind[1].status
      ? [{ key: "both", icons: [Camera, Video], what: "Photo + vidéo", hours: byKind[0].hours, status: byKind[0].status }]
      : byKind.map((b) => ({ key: b.k, icons: [KIND_ICON[b.k]], what: KIND_LABEL[b.k], hours: b.hours, status: b.status }));

  const present: Present[] = people
    .filter((p) => p.status === "ok")
    .map((p) => {
      const fallback: DaySlots = {};
      for (const k of ["photo", "video"] as const) if (inKind(p.role, k)) Object.assign(fallback, pr[k]);
      return { key: p.key, name: p.name, hours: hoursOf(p.userId, fallback) };
    });
  return { entries, present };
}

/** Statut du comité directeur : un encadré (heures souhaitées) et les membres présents. */
function useDirectorStatus(m: Modal, eventId: string | undefined, days: string[]): { entries: Entry[]; present: Present[] } {
  const hoursOf = usePresenceHours(eventId, days);
  const { attendances, directors } = m.director;
  const pr = m.presenceRequests;
  if (!eventId || (!attendances.length && !count(pr.cd))) return { entries: [], present: [] };
  const statuses = attendances.map((a) => (a.status === "approved" ? "ok" : a.status === "denied" ? "no" : "wait") as Status);
  const entries: Entry[] = [{ key: "cd", icons: [Crown], what: "Comité directeur", hours: slotsText(pr.cd, days), status: statusOf(statuses) }];
  const present: Present[] = attendances
    .filter((a) => a.status === "approved" && a.director_id)
    .map((a) => {
      const d = directors.find((x) => x.id === a.director_id);
      const name = (d && ([d.first_name, d.last_name].filter(Boolean).join(" ") || d.email)) || "Membre CD";
      return { key: a.id, name, hours: hoursOf(a.director_id!, pr.cd) };
    });
  return { entries, present };
}

function MediaStatus({ m, eventId, days }: { m: Modal; eventId: string; days: string[] }) {
  const { entries, present } = useMediaStatus(m, eventId, days);
  return <StatusBlock entries={entries} present={present} />;
}

function DirectorStatus({ m, eventId, days }: { m: Modal; eventId?: string; days: string[] }) {
  const { entries, present } = useDirectorStatus(m, eventId, days);
  return <StatusBlock entries={entries} present={present} />;
}

/**
 * Bandeau du haut de la fiche, à côté de la météo : petites pastilles de statut (orange en attente,
 * vert accepté, rouge refusé) — appareil photo / caméra / « CD » et les heures demandées.
 */
export function CoverageHeaderBadges({ m, eventId, formDays }: { m: Modal; eventId?: string; formDays: string[] }) {
  const media = useMediaStatus(m, eventId, formDays);
  const cd = useDirectorStatus(m, eventId, formDays);
  const entries = [...media.entries, ...cd.entries];
  if (!entries.length) return null;
  return (
    <>
      {entries.map((e) => {
        const s = STATUS[e.status];
        const hours = e.hours === "Tout l'événement" ? "" : e.hours;
        return (
          <span
            key={e.key}
            title={`${e.what} · ${e.hours} — ${s.label}`}
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold text-white"
            style={{ background: s.border }}
          >
            {e.key === "cd" ? (
              <span className="text-[10px] font-extrabold tracking-wide">CD</span>
            ) : (
              e.icons.map((Icon, i) => <Icon key={i} size={12} strokeWidth={2.5} className="shrink-0" />)
            )}
            {hours && <span className="font-mono">{hours}</span>}
            <span className="sr-only">{s.label}</span>
          </span>
        );
      })}
    </>
  );
}

/** Encadrés de statut (orange / vert / rouge) avec icônes et heures, puis la présence de qui a accepté. */
function StatusBlock({ entries, present }: { entries: Entry[]; present: Present[] }) {
  if (!entries.length) return null;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {entries.map((e) => {
          const s = STATUS[e.status];
          return (
            <div
              key={e.key}
              title={`${e.what} · ${e.hours} — ${s.label}`}
              className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-btn border-2 px-2 py-1"
              style={{ borderColor: s.border, background: s.bg, color: s.ink }}
            >
              <span className="flex shrink-0 items-center gap-1">
                {e.icons.map((Icon, i) => (
                  <Icon key={i} size={16} strokeWidth={2.25} aria-label={i === 0 ? e.what : undefined} />
                ))}
              </span>
              <span className="min-w-0 font-mono text-[12px] font-extrabold leading-tight">{e.hours}</span>
              <span className="shrink-0 rounded-full px-1.5 text-[9.5px] font-bold uppercase tracking-wide" style={{ background: s.border, color: "#fff" }}>
                {s.label}
              </span>
            </div>
          );
        })}
      </div>
      {present.map((p) => (
        <div key={p.key} className="flex items-center gap-1 text-[11.5px] font-semibold" style={{ color: STATUS.ok.ink }}>
          <Check size={13} className="shrink-0" />
          <span className="min-w-0 truncate">
            Présence · {p.name} <span className="font-mono">{p.hours}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
