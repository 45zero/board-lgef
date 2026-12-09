"use client";

import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { Camera, Video } from "lucide-react";
import { ORG_COLORS } from "@/lib/board/tokens";
import type { CalendarEvent } from "@/lib/board/calendar";

// Bandeau d'un événement de plusieurs jours dans la vue mois — partagé par l'ordinateur et le mobile
// pour que les deux affichent exactement la même chose.

const isoDay = (d: Date) => format(d, "yyyy-MM-dd");
export const shortHour = (t: string) => t.replace(":", "h").replace(/h00$/, "h");

/** Info-bulle d'un bandeau : dates de l'événement, présences souhaitées, puis mes jours (et heures). */
export function bannerTitle(ev: CalendarEvent) {
  const base = `${ev.title} — du ${format(parseISO(ev.start), "d MMM HH:mm", { locale: fr })} au ${format(parseISO(ev.end), "d MMM HH:mm", { locale: fr })}`;
  const lines = [base];
  if (ev.wanted) {
    const KIND: Record<string, string> = { video: "vidéo", photo: "photo", cd: "CD" };
    const wanted = Object.entries(ev.wanted)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, kinds]) => {
        const what = Object.entries(kinds)
          .map(([k, h]) => `${KIND[k]}${h && (h.start || h.end) ? ` ${shortHour(h.start || "…")}–${shortHour(h.end || "…")}` : ""}`)
          .join(", ");
        return `${format(new Date(`${day}T12:00:00`), "EEE d MMM", { locale: fr })} : ${what}`;
      });
    lines.push(`Présence souhaitée — ${wanted.join(" · ")}`);
  }
  if (!ev.myDays) return lines.join("\n");
  const mine = Object.entries(ev.myDays)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, h]) => `${format(new Date(`${day}T12:00:00`), "EEE d MMM", { locale: fr })}${h.start || h.end ? ` ${shortHour(h.start || "…")}–${shortHour(h.end || "…")}` : ""}`);
  lines.push(`Vous venez : ${mine.join(", ")}`);
  return lines.join("\n");
}

/**
 * Dans le bandeau d'un événement de plusieurs jours : mes jours de présence restent pleins (soulignés
 * d'un liseré de la couleur de l'événement, avec mes heures), les autres jours sont estompés ; la
 * présence souhaitée (vidéo, photo, CD) s'affiche le jour voulu. Le bandeau parent doit être
 * `relative isolate`.
 */
export function PresenceSegments({ ev, days }: { ev: CalendarEvent; days: Date[] }) {
  if ((!ev.myDays && !ev.wanted) || days.length === 0) return null;
  const color = ORG_COLORS[ev.org];
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 -z-10 flex">
      {days.map((d) => {
        const key = isoDay(d);
        const mine = ev.myDays ? ev.myDays[key] : undefined;
        const faded = !!ev.myDays && !mine;
        const wanted = ev.wanted?.[key];
        return (
          <span key={d.toISOString()} className={`relative flex min-w-0 flex-1 items-center justify-end gap-0.5 overflow-hidden pr-1 ${faded ? "bg-card/60" : ""}`}>
            {mine && <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: color.base }} />}
            {/* Présence souhaitée ce jour-là : vidéo / photo / CD (le moment fort dans l'info-bulle). */}
            {wanted?.video && <Video size={9} className="shrink-0 opacity-80" />}
            {wanted?.photo && <Camera size={9} className="shrink-0 opacity-80" />}
            {wanted?.cd && <span className="shrink-0 text-[7.5px] font-extrabold leading-none opacity-80">CD</span>}
            {mine && (mine.start || mine.end) && (
              <span className="rounded-sm px-0.5 font-mono text-[8.5px] font-bold leading-[10px]" style={{ background: color.bg, color: color.ink }}>
                {shortHour(mine.start || "…")}–{shortHour(mine.end || "…")}
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}
