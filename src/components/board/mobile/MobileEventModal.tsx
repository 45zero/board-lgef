"use client";

import { EventCrewBar } from "@/components/board/calendar/EventCrewBar";
import { EventWeather } from "@/components/board/calendar/DayWeather";
import { isMultiDayEvent } from "@/lib/board/calendar";
import { MyPresenceBadge } from "@/components/board/calendar/EventPlanningTab";
import { useEffect, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { X, Trash2, MapPin, ChevronDown, Camera, Video, ClipboardCheck, FileText, MessageSquare, Users, Receipt, Wallet, Map as MapIcon, Sprout } from "lucide-react";
import { EventScriptField } from "@/components/board/calendar/EventScriptField";
import { ORG_LABELS, ORG_COLORS } from "@/lib/board/tokens";
import { type CalendarEvent } from "@/lib/board/calendar";
import { useEventModalState } from "@/hooks/board/useEventModalState";
import { PersonName } from "@/components/board/calendar/PersonName";
import { useGoogleMapsScript } from "@/hooks/useGoogleMapsScript";
import { Toggle } from "@/components/board/Toggle";
import { FiefEventShare } from "@/components/board/fief/FiefEventShare";
import { canShowModule, useVisibleModules } from "@/hooks/board/useVisibleModules";
import { DraftNotice } from "@/components/board/calendar/VoiceEvent";
import { RoutePreview, ScheduleConflictWarning } from "@/components/board/calendar/EventSchedule";
import type { EventDraft } from "@/app/actions/event-dictation";
import {
  personName,
  DiscussionTab,
  EquipeTab,
  FraisTab,
  GestionFraisTab,
  CarteTab,
  ParticipantsField,
  RemindersField,
  AttachmentsField,
} from "@/components/board/calendar/EventTabs";

type Tab = "details" | "discussion" | "equipe" | "frais" | "gestion" | "carte" | "fief";

// Onglets en icônes (le nom en info-bulle et pour les lecteurs d'écran).
const TABS: { id: Tab; label: string; icon: typeof FileText }[] = [
  { id: "details", label: "Détails", icon: FileText },
  { id: "discussion", label: "Discussion", icon: MessageSquare },
  { id: "equipe", label: "Équipe", icon: Users },
  { id: "frais", label: "Mes frais", icon: Receipt },
  { id: "gestion", label: "Gestion frais", icon: Wallet },
  { id: "carte", label: "Carte", icon: MapIcon },
  { id: "fief", label: "FIEF", icon: Sprout },
];

export function MobileEventModal({
  event,
  defaultStart,
  defaultEnd,
  draft,
  onClose,
  onSaved,
  initialTab,
}: {
  event: CalendarEvent | null;
  defaultStart?: Date;
  defaultEnd?: Date;
  draft?: EventDraft | null;
  onClose: () => void;
  onSaved: () => void;
  /** Onglet ouvert d'emblée (ex. « discussion » depuis une notification de mention). */
  initialTab?: "discussion";
}) {
  const [tab, setTab] = useState<Tab>(initialTab ?? "details");
  const [orgPickerOpen, setOrgPickerOpen] = useState(false);
  const locationInputRef = useRef<HTMLInputElement>(null);
  const mapsLoaded = useGoogleMapsScript();
  const m = useEventModalState({ event, defaultStart, defaultEnd, draft, onClose, onSaved });
  const { isEditing } = m;
  // Onglet FIEF : équipe FIEF seulement (module « fief »).
  const showFief = canShowModule(useVisibleModules(), "fief");
  const orgColor = ORG_COLORS[m.org];

  useEffect(() => {
    if (!mapsLoaded || !locationInputRef.current) return;
    const autocomplete = new google.maps.places.Autocomplete(locationInputRef.current, {
      fields: ["formatted_address"],
      componentRestrictions: { country: "fr" },
    });
    const listener = autocomplete.addListener("place_changed", () => {
      const place = autocomplete.getPlace();
      if (place.formatted_address) m.setLocation(place.formatted_address);
    });
    return () => listener.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- m.setLocation est stable (setter React), pas besoin de le lister
  }, [mapsLoaded]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-card">
      {/* Bandeau bleu, comme la fiche événement sur ordinateur. */}
      <div
        className="shrink-0 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+12px)] text-white"
        style={{ background: "linear-gradient(160deg, var(--navy) 0%, var(--navy-500) 100%)" }}
      >
        <div className="flex items-start justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
            style={{ background: orgColor.bg, color: orgColor.ink }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: orgColor.base }} />
            {ORG_LABELS[m.org]}
          </span>
          <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/10">
            <X size={18} />
          </button>
        </div>
        <input
          value={m.title}
          onChange={(e) => m.setTitle(e.target.value)}
          placeholder="Titre de l'événement"
          className="mt-2 w-full border-b-2 border-white/25 bg-transparent pb-1.5 text-lg font-extrabold text-white outline-none placeholder:text-white/50 focus:border-white"
        />
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/80">
          {format(m.start, "EEEE d MMMM", { locale: fr })} — de {m.startTime} à {m.endTime}
          <EventWeather eventId={event?.id} />
          {event && <MyPresenceBadge eventId={event.id} multiDay={isMultiDayEvent(event)} />}
        </div>
        {isEditing && event?.createdAt && (
          <div className="mt-1 text-[11px] text-white/60">
            Créé le {format(parseISO(event.createdAt), "d MMM yyyy 'à' HH:mm", { locale: fr })}
            <PersonName userId={event.createdBy} />
          </div>
        )}
        {isEditing &&
          event?.updatedAt &&
          (!event.createdAt || Date.parse(event.updatedAt) - Date.parse(event.createdAt) > 60_000) && (
            <div className="text-[11px] text-white/60">
              Modifié le {format(parseISO(event.updatedAt), "d MMM yyyy 'à' HH:mm", { locale: fr })}
              <PersonName userId={event.updatedBy} />
            </div>
          )}
      </div>

      <div className="grid shrink-0 grid-cols-6 gap-1 border-b border-line px-3 pb-2">
        {TABS.filter((t) => t.id !== "fief" || showFief).map((t) => {
          const count =
            t.id === "equipe"
              ? m.team.team.length
              : t.id === "discussion"
                ? m.comments.comments.length
                : t.id === "frais"
                  ? m.expenses.expenses.length
                  : null;
          const disabled = !isEditing && t.id !== "details";
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              disabled={disabled}
              onClick={() => setTab(t.id)}
              aria-label={t.label}
              title={t.label}
              className={`relative flex h-10 items-center justify-center rounded-full disabled:opacity-40 ${
                tab === t.id ? "bg-navy text-white" : "bg-subtle text-ink-3"
              }`}
            >
              <Icon size={18} />
              {count !== null && count > 0 && (
                <span className={`absolute right-1 top-0.5 min-w-4 rounded-full px-1 text-[9px] font-bold leading-4 ${tab === t.id ? "bg-white text-navy" : "bg-navy text-white"}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab === "details" && (
          <div className="space-y-4">
            {m.draft && <DraftNotice draft={m.draft} />}
            <div className="relative">
              <button
                onClick={() => setOrgPickerOpen((o) => !o)}
                className="flex w-full items-center justify-between rounded-btn border border-line px-3 py-2.5 text-sm font-semibold text-ink-2"
              >
                <span className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: orgColor.base }} />
                  {ORG_LABELS[m.org]}
                </span>
                <ChevronDown size={14} />
              </button>
              {orgPickerOpen && (
                <div className="absolute left-0 top-full z-10 mt-1 w-full rounded-btn border border-line bg-card p-1 shadow-card">
                  {(m.orgOptions ?? [m.org]).map((key) => (
                    <button
                      key={key}
                      onClick={() => {
                        m.setOrg(key);
                        setOrgPickerOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-btn px-2 py-2 text-left text-sm hover:bg-hover"
                    >
                      <span className="h-2 w-2 rounded-full" style={{ background: ORG_COLORS[key].base }} />
                      {ORG_LABELS[key]}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2">
              <input
                type="date"
                value={m.dateStr}
                onChange={(e) => m.setDateStr(e.target.value)}
                className="w-full rounded-btn border border-line px-2.5 py-2 text-xs outline-none"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="time"
                  value={m.startTime}
                  onChange={(e) => m.setStartTime(e.target.value)}
                  className="w-full rounded-btn border border-line px-2 py-2 text-xs font-mono outline-none"
                />
                <input
                  type="time"
                  value={m.endTime}
                  onChange={(e) => m.setEndTime(e.target.value)}
                  className="w-full rounded-btn border border-line px-2 py-2 text-xs font-mono outline-none"
                />
                <RemindersField
                  offsets={isEditing ? m.reminders.map((r) => r.reminder_offset) : m.pendingReminders}
                  onAdd={isEditing ? m.addReminder : m.addPendingReminder}
                  onRemove={
                    isEditing
                      ? (offset) => {
                          const r = m.reminders.find((r) => r.reminder_offset === offset);
                          if (r) m.removeReminder(r.id);
                        }
                      : m.removePendingReminder
                  }
                />
              </div>
            </div>

            <ScheduleConflictWarning startISO={m.slot?.startISO ?? null} endISO={m.slot?.endISO ?? null} excludeEventId={event?.id} location={m.onlineMeeting ? "" : m.location} />

            <div>
              <div className="mb-1 flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.1em] text-ink-4">
                <span>Participants</span>
                {isEditing && (
                  <button onClick={() => setTab("equipe")} className="text-link">
                    Gérer
                  </button>
                )}
              </div>
              <ParticipantsField
                members={
                  isEditing
                    ? m.team.team.map((tm) => ({ id: tm.user_id, name: personName(tm.profiles), role: tm.role }))
                    : m.pendingParticipants
                }
                canManage={isEditing ? m.team.canManageMembers : true}
                onAdd={(p) => (isEditing ? m.team.addMember(p.id, "membre") : m.addPendingParticipant(p))}
                onRemove={(chip) => {
                  if (isEditing) {
                    const tm = m.team.team.find((t) => t.user_id === chip.id);
                    if (tm) m.team.removeMember(tm);
                  } else {
                    m.removePendingParticipant(chip.id);
                  }
                }}
                onSetResponsable={(chip) =>
                  isEditing ? m.team.setResponsable(chip.id) : m.setPendingResponsable(chip.id)
                }
              />
            </div>

            <div className="flex items-center gap-2 rounded-btn border border-line px-3 py-2.5">
              <MapPin size={14} className="text-ink-4" />
              <input
                ref={locationInputRef}
                value={m.location}
                onChange={(e) => m.setLocation(e.target.value)}
                placeholder="Lieu"
                className="w-full text-sm outline-none"
              />
              <button
                type="button"
                onClick={() => m.setOnlineMeeting(!m.onlineMeeting)}
                className={`flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  m.onlineMeeting ? "border-navy bg-navy text-white" : "border-line text-ink-3"
                }`}
              >
                <Video size={12} /> En ligne
              </button>
            </div>

            {m.showRoute && !m.onlineMeeting && <RoutePreview location={m.location} startISO={m.slot?.startISO ?? null} height={160} />}

            <div className="flex items-center justify-between rounded-btn border border-line px-3 py-2.5">
              <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
                <ClipboardCheck size={14} /> Inscriptions
              </span>
              <Toggle on={m.registrationEnabled} onClick={() => m.setRegistrationEnabled(!m.registrationEnabled)} />
            </div>

            {!isEditing && (
              <div className="flex flex-wrap items-start gap-3">
                <div className="w-[190px] shrink-0">
                  <div className="mb-1 text-[10px] font-mono uppercase tracking-[0.1em] text-ink-4">Couverture</div>
                  <div className="flex items-center justify-between rounded-btn border border-line px-3 py-2.5">
                    <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
                      <Camera size={14} /> Média
                    </span>
                    {m.canRequestCoverage ? (
                      <Toggle on={m.wantsCoverage} onClick={() => m.setWantsCoverage(!m.wantsCoverage)} />
                    ) : (
                      <span className="text-[11px] text-ink-4">Réservé aux organisateurs</span>
                    )}
                  </div>
                </div>

                {m.wantsCoverage && (
                  <div className="min-w-[160px] flex-1">
                    <label className="mb-1 block text-[10px] font-mono uppercase tracking-[0.1em] text-ink-4">
                      Message à l&rsquo;équipe média (optionnel)
                    </label>
                    <textarea
                      value={m.coverageDetails}
                      onChange={(e) => m.setCoverageDetails(e.target.value)}
                      rows={2}
                      placeholder="Précisions pour l'équipe média — photo, vidéo, angle souhaité…"
                      className="w-full rounded-btn border border-line px-3 py-2.5 text-sm outline-none"
                    />
                  </div>
                )}
              </div>
            )}

            {!isEditing && m.wantsCoverage && m.role.canAssignCoverage && (
              <div>
                <label className="mb-1 block text-[10px] font-mono uppercase tracking-[0.1em] text-ink-4">
                  Assigner directement un membre TeamMedias (optionnel)
                </label>
                <select
                  value={m.coverageTechnicianId}
                  onChange={(e) => m.setCoverageTechnicianId(e.target.value)}
                  className="w-full rounded-btn border border-line px-3 py-2.5 text-sm outline-none"
                >
                  <option value="">Laisser en attente — le réseau salarié assignera</option>
                  {m.technicians.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <EventScriptField
              mobile
              value={m.message}
              onChange={m.setMessage}
              title={m.title}
              org={m.org}
              location={m.onlineMeeting ? "" : m.location}
              startISO={m.slot?.startISO ?? null}
              endISO={m.slot?.endISO ?? null}
            />

            {isEditing && (
              <div>
                <div className="mb-1 text-[10px] font-mono uppercase tracking-[0.1em] text-ink-4">Pièces jointes</div>
                <AttachmentsField
                  eventId={event!.id}
                  eventTitle={m.title}
                  canManage={m.role.canAssignCoverage || m.team.canManageMembers}
                  canUpload={m.role.isTechPrestataire || m.team.isMember}
                  canPublish={m.role.canAssignCoverage}
                />
              </div>
            )}
          </div>
        )}

        {tab === "discussion" && isEditing && <DiscussionTab hook={m.comments} />}
        {tab === "equipe" && isEditing && <EquipeTab hook={m.team} />}
        {tab === "frais" && isEditing && event && <FraisTab eventId={event.id} onDeclared={() => void m.expenses.refetch()} />}
        {tab === "gestion" && <GestionFraisTab eventId={isEditing && event ? event.id : null} />}
        {tab === "fief" && isEditing && event && showFief && <FiefEventShare eventId={event.id} />}
        {tab === "carte" && (
          <CarteTab location={m.location} event={event ? { id: event.id, title: m.title, org: m.org, start: m.start.toISOString() } : null} />
        )}
      </div>

      <div className="flex shrink-0 flex-col gap-2 border-t border-line px-4 py-3 pb-[calc(env(safe-area-inset-bottom)+12px)]">
        {isEditing && (
          <EventCrewBar eventId={event!.id} role={m.role} technicians={m.technicians} coverage={m.coverage} director={m.director} />
        )}
        <div className="flex items-center justify-between">
          {isEditing ? (
            <button
              onClick={m.handleDelete}
              disabled={m.saving}
              className="flex items-center gap-1.5 text-xs font-semibold text-red disabled:opacity-60"
            >
              <Trash2 size={13} /> Supprimer
            </button>
          ) : (
            <span />
          )}
          <button
            onClick={m.handleSave}
            disabled={m.saving || !m.title.trim()}
            className="rounded-btn bg-red px-5 py-2.5 text-sm font-bold text-white shadow-btn-red disabled:opacity-60"
          >
            {m.saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </div>
    </div>
  );
}
