"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Lock, Share2, X } from "lucide-react";
import { CALENDAR_ORG_KEYS, type CalendarEvent } from "@/lib/board/calendar";
import { ORG_COLORS, ORG_LABELS, type OrgKey } from "@/lib/board/tokens";
import { PERSON_PALETTE, personTone, type CalendarLayers, type SidebarSection as SectionId } from "@/hooks/board/useCalendarLayers";
import { DefaultMenu, justLongPressed, longPress } from "@/components/board/calendar/DefaultMenu";
import { PersonPicker } from "@/components/board/calendar/PersonPicker";
import { getReportShares, getShareDirectory, setMyCalendarShares, setReportCalendarShares, type CalendarPerson } from "@/app/actions/calendar-people";
import { unwrap } from "@/lib/board/actionResult";

const HINT = " · clic droit : affichage par défaut";

/** Couleur d'un événement : celle de son service, ou de la personne s'il n'est là que grâce à elle. */
export function evColor(ev: CalendarEvent) {
  return ev.viaPeople && ev.people?.[0] ? personTone(ev.people[0].color) : ORG_COLORS[ev.org];
}

/** Initiales des personnes affichées (N-1, agendas partagés) présentes sur l'événement, à leur couleur. */
export function PeopleDots({ people }: { people?: CalendarEvent["people"] }) {
  if (!people?.length) return null;
  return (
    <span className="flex shrink-0 items-center -space-x-1" title={people.map((p) => p.name).join(", ")}>
      {people.slice(0, 3).map((p) => (
        <span
          key={p.id}
          className="flex h-[13px] min-w-[13px] items-center justify-center rounded-full px-[2px] text-[7.5px] font-extrabold leading-none text-white ring-1 ring-card"
          style={{ background: p.color }}
        >
          {p.initials}
        </span>
      ))}
      {people.length > 3 && <span className="pl-1.5 text-[8px] font-bold opacity-70">+{people.length - 3}</span>}
    </span>
  );
}
const NAVY = "#12305F";

/**
 * Section repliable de la colonne du calendrier. Clic sur le titre : replier pour cette session ;
 * clic droit : repliée ou ouverte par défaut.
 */
export function SidebarSection({ layers, id, title, children }: { layers: CalendarLayers; id: SectionId; title: string; children: ReactNode }) {
  const folded = layers.collapsed.has(id);
  const foldedByDefault = layers.defaultCollapsed.has(id);
  return (
    <div>
      <DefaultMenu
        atCursor
        title={`« ${title} » par défaut`}
        options={[
          { label: "Ouverte", selected: !foldedByDefault, onSelect: () => layers.setSectionDefault(id, false) },
          { label: "Repliée", selected: foldedByDefault, onSelect: () => layers.setSectionDefault(id, true) },
        ]}
        footnote="Le clic sur le titre replie ou ouvre pour cette session seulement."
      >
        {(onContextMenu, openAt) => (
          <button
            type="button"
            onClick={() => !justLongPressed() && layers.toggleSection(id)}
            onContextMenu={onContextMenu}
            {...longPress(openAt)}
            aria-expanded={!folded}
            title={`${folded ? "Déplier" : "Replier"} · clic droit : repliée ou ouverte par défaut`}
            className="mb-1.5 flex w-full select-none items-center justify-between gap-2 rounded-btn py-0.5 text-left [-webkit-touch-callout:none] font-mono text-[9px] uppercase tracking-[0.1em] text-ink-4 hover:text-ink-2"
          >
            {title}
            <ChevronDown size={12} className={`shrink-0 transition-transform ${folded ? "-rotate-90" : ""}`} />
          </button>
        )}
      </DefaultMenu>
      {!folded && children}
    </div>
  );
}

/** Case d'une ligne : pleine (affiché), à moitié (une partie), vide (masqué). */
function Box({ color, state, round = false }: { color: string; state: "on" | "some" | "off"; round?: boolean }) {
  return (
    <span
      className={`relative block h-3 w-3 shrink-0 overflow-hidden border ${round ? "rounded-full" : "rounded-[3px]"}`}
      style={{ background: state === "on" ? color : "transparent", borderColor: color }}
    >
      {state === "some" && <span className="absolute inset-x-0 bottom-0 h-1/2" style={{ background: color }} />}
    </span>
  );
}

const rowClass = "flex min-w-0 flex-1 select-none items-center gap-2 rounded-btn px-1.5 py-1 text-left hover:bg-hover [-webkit-touch-callout:none]";
const labelClass = (on: boolean) => `truncate text-xs ${on ? "text-ink-2" : "text-ink-4"}`;

/** Services (anciennement « Mes calendriers ») : « Tous », puis chaque service. */
function ServicesSection({ layers }: { layers: CalendarLayers }) {
  const keys = CALENDAR_ORG_KEYS;
  const visibleCount = keys.filter((k) => !layers.hiddenOrgs.has(k)).length;
  const all = visibleCount === keys.length;
  const defHidden = new Set(layers.defaultHiddenServices);
  const toggleDefault = (k: OrgKey) => {
    const next = new Set(defHidden);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    layers.setDefaultHiddenServices([...next]);
  };
  return (
    <SidebarSection layers={layers} id="services" title="Services">
      <div className="flex flex-col gap-0.5">
        <DefaultMenu
          atCursor
          keepOpen
          title="Services affichés par défaut"
          options={[
            { label: "Tous les services", selected: defHidden.size === 0, onSelect: () => layers.setDefaultHiddenServices([]) },
            ...keys.map((k) => ({ label: ORG_LABELS[k], selected: !defHidden.has(k), onSelect: () => toggleDefault(k) })),
          ]}
        >
          {(onContextMenu, openAt) => (
            <button type="button" onClick={() => !justLongPressed() && layers.setAllOrgs([...keys], !all)} onContextMenu={onContextMenu} {...longPress(openAt)} className={rowClass} title={`${all ? "Tout masquer" : "Tout afficher"} · un clic sur un seul n\u2019affiche que lui${HINT}`}>
              <Box color={NAVY} state={all ? "on" : visibleCount ? "some" : "off"} />
              <span className="truncate text-xs font-bold text-ink-2">Tous</span>
            </button>
          )}
        </DefaultMenu>
        {keys.map((k) => {
          const on = !layers.hiddenOrgs.has(k);
          return (
            <button key={k} type="button" onClick={() => layers.toggleOrg(k, [...keys])} className={rowClass}>
              <Box color={ORG_COLORS[k].base} state={on ? "on" : "off"} />
              <span className={`${labelClass(on)} ${on ? "" : "line-through"}`}>{ORG_LABELS[k]}</span>
            </button>
          );
        })}
      </div>
    </SidebarSection>
  );
}

/** Pastille de couleur d'une personne : clic = choisir sa couleur (gardée sur le compte). */
function ColorDot({ color, on, onPick, name }: { color: string; on: boolean; onPick: (c: string) => void; name: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <span ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Couleur de ${name}`}
        title="Choisir la couleur"
        className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-hover"
      >
        <Box color={color} state={on ? "on" : "off"} round />
      </button>
      {open && (
        <span className="absolute left-0 top-full z-40 mt-1 grid w-[132px] grid-cols-6 gap-1 rounded-card border border-line bg-card p-1.5 shadow-card">
          {PERSON_PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                onPick(c);
                setOpen(false);
              }}
              aria-label={c}
              className={`h-4 w-4 rounded-full ${c === color ? "ring-2 ring-ink ring-offset-1" : ""}`}
              style={{ background: c }}
            />
          ))}
          <label className="col-span-6 mt-0.5 flex cursor-pointer items-center gap-1 text-[10px] text-ink-3">
            <input type="color" value={color} onChange={(e) => onPick(e.target.value)} className="h-4 w-6 cursor-pointer border-0 bg-transparent p-0" />
            Autre…
          </label>
        </span>
      )}
    </span>
  );
}

/** Groupe de personnes : « Tous », puis chacune avec sa couleur. */
function PeopleGroup({
  layers,
  group,
  list,
  allLabel,
  onShareReport,
}: {
  layers: CalendarLayers;
  group: "reports" | "shared";
  list: CalendarPerson[];
  allLabel: string;
  onShareReport?: (p: CalendarPerson) => void;
}) {
  const ids = list.map((p) => p.id);
  const shownCount = ids.filter((id) => layers.shown.has(id)).length;
  const all = shownCount === ids.length;
  const def = group === "reports" ? layers.reportsDefault : layers.sharedDefault;
  const inDefault = (id: string) => def === "all" || def.includes(id);
  const toggleDefault = (id: string) => {
    const current = def === "all" ? ids : def;
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    layers.setGroupDefault(group, next.length === ids.length ? "all" : next);
  };
  return (
    <div className="flex flex-col gap-0.5">
      <DefaultMenu
        atCursor
        keepOpen
        title={`${allLabel} — affichés par défaut`}
        options={[
          { label: "Aucun", selected: def !== "all" && def.length === 0, onSelect: () => layers.setGroupDefault(group, []) },
          { label: allLabel, selected: def === "all", onSelect: () => layers.setGroupDefault(group, "all") },
          ...list.map((p) => ({ label: p.name, selected: inDefault(p.id), onSelect: () => toggleDefault(p.id) })),
        ]}
      >
        {(onContextMenu, openAt) => (
          <button type="button" onClick={() => !justLongPressed() && layers.setGroupShown(ids, !all)} onContextMenu={onContextMenu} {...longPress(openAt)} className={rowClass} title={`${all ? "Tout masquer" : "Tout afficher"} · un clic sur un seul n\u2019affiche que lui${HINT}`}>
            <Box color={NAVY} state={all ? "on" : shownCount ? "some" : "off"} />
            <span className="truncate text-xs font-bold text-ink-2">{allLabel}</span>
          </button>
        )}
      </DefaultMenu>
      {list.map((p) => {
        const on = layers.shown.has(p.id);
        const row = (extra?: { onContextMenu: (e: React.MouseEvent) => void; openAt: (x: number, y: number) => void }) => (
          <div className="flex min-w-0 items-center gap-0.5 pl-0.5">
            <ColorDot color={layers.colorOf(p.id)} on={on} name={p.name} onPick={(c) => layers.setColor(p.id, c)} />
            <button
              type="button"
              onClick={() => !justLongPressed() && layers.togglePerson(p.id, ids)}
              onContextMenu={extra?.onContextMenu}
              {...(extra ? longPress(extra.openAt) : {})}
              className={`${rowClass} !px-1`}
              title={`${on ? "Masquer son agenda" : "Afficher son agenda"}${extra ? " · clic droit : partager son agenda" : ""}`}
            >
              <span className={labelClass(on)}>{p.name}</span>
            </button>
          </div>
        );
        if (group !== "reports") return <div key={p.id}>{row()}</div>;
        // N-1 : clic droit (appui long sur mobile) → partager son agenda avec quelqu'un, s'il a donné son accord.
        const consent = (p as CalendarPerson & { consent?: boolean }).consent;
        return (
          <DefaultMenu
            key={p.id}
            atCursor
            title={p.name}
            footnote={null}
            options={[
              {
                label: `Partager l'agenda de ${p.name.split(" ")[0]}…`,
                selected: false,
                hint: consent ? "Avec d'autres personnes du board, prévenues par e-mail et push" : "Accord pas encore donné (Paramètres → Calendrier)",
                onSelect: () => onShareReport?.(p),
              },
            ]}
          >
            {(onContextMenu, openAt) => row({ onContextMenu, openAt })}
          </DefaultMenu>
        );
      })}
    </div>
  );
}

/** Fenêtre « Partager mon agenda » : avec qui ; la hiérarchie le voit déjà (non retirable). */
function ShareDialog({ layers, onClose }: { layers: CalendarLayers; onClose: () => void }) {
  const [directory, setDirectory] = useState<CalendarPerson[] | null>(null);
  const [selected, setSelected] = useState<string[]>(() => layers.people?.myShares.map((p) => p.id) ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const managers = layers.people?.managers ?? [];
  useEffect(() => {
    getShareDirectory()
      .then((r) => setDirectory(unwrap(r)))
      .catch((e: Error) => setError(e.message));
  }, []);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      unwrap(await setMyCalendarShares(selected));
      layers.reloadPeople();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };
  const managerIds = new Set(managers.map((m) => m.id));
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/30 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-md rounded-modal bg-card p-5 shadow-modal">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-ink">Partager mon agenda</h3>
            <p className="mt-0.5 text-xs text-ink-3">Les personnes choisies voient dans leur calendrier les événements où vous êtes sollicité. Vos événements Perso restent privés.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-btn p-1 text-ink-3 hover:bg-hover" aria-label="Fermer">
            <X size={16} />
          </button>
        </div>
        {managers.length > 0 && (
          <div className="mb-3 flex items-start gap-2 rounded-btn bg-subtle px-3 py-2 text-xs text-ink-2">
            <Lock size={13} className="mt-0.5 shrink-0 text-ink-4" />
            <span>
              Déjà partagé avec votre hiérarchie : <strong>{managers.map((m) => m.name).join(", ")}</strong>.
            </span>
          </div>
        )}
        {directory ? (
          <PersonPicker
            multiple
            people={directory.filter((p) => !managerIds.has(p.id))}
            selected={selected}
            onChange={setSelected}
            placeholder="Choisir les personnes"
            emptyText="Personne à proposer."
          />
        ) : (
          !error && <p className="text-xs text-ink-4">Chargement…</p>
        )}
        {error && <p className="mt-2 text-xs text-bad">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-btn px-3 py-2 text-sm font-semibold text-ink-3 hover:bg-hover">
            Annuler
          </button>
          <button
            type="button"
            disabled={busy || !directory}
            onClick={() => void save()}
            className="rounded-btn bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy-600 disabled:opacity-50"
          >
            {busy ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Partager l'agenda d'un N-1 (clic droit sur son nom) : seulement s'il a donné son accord. */
function ReportShareDialog({ report, onClose }: { report: CalendarPerson; onClose: () => void }) {
  const [state, setState] = useState<{ consent: boolean; others: CalendarPerson[] } | null>(null);
  const [directory, setDirectory] = useState<CalendarPerson[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([getReportShares(report.id), getShareDirectory()])
      .then(([s, d]) => {
        const shares = unwrap(s);
        setState({ consent: shares.consent, others: shares.others });
        setSelected(shares.viewers);
        setDirectory(unwrap(d).filter((p) => p.id !== report.id));
      })
      .catch((e: Error) => setError(e.message));
  }, [report.id]);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      unwrap(await setReportCalendarShares(report.id, selected));
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/30 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-md rounded-modal bg-card p-5 shadow-modal">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-ink">Partager l&rsquo;agenda de {report.name}</h3>
            <p className="mt-0.5 text-xs text-ink-3">
              Les personnes choisies voient les événements où {report.name.split(" ")[0]} est sollicité(e), jamais ses événements Perso. Elles et {report.name.split(" ")[0]} sont prévenus par e-mail et push.
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-btn p-1 text-ink-3 hover:bg-hover" aria-label="Fermer">
            <X size={16} />
          </button>
        </div>
        {!state && !error && <p className="text-xs text-ink-4">Chargement…</p>}
        {state && !state.consent && (
          <div className="flex items-start gap-2 rounded-btn bg-warn-bg px-3 py-2.5 text-xs text-ink-2">
            <Lock size={13} className="mt-0.5 shrink-0 text-warn" />
            <span>
              {report.name} n&rsquo;a pas donné son accord pour que sa hiérarchie partage son agenda. Ce réglage se trouve dans ses <strong>Paramètres → Calendrier</strong>.
            </span>
          </div>
        )}
        {state?.consent && directory && (
          <>
            <PersonPicker multiple people={directory} selected={selected} onChange={setSelected} placeholder="Choisir les personnes" emptyText="Personne à proposer." />
            {state.others.length > 0 && <p className="mt-2 text-[11px] text-ink-4">Déjà partagé aussi avec {state.others.map((o) => o.name).join(", ")}.</p>}
          </>
        )}
        {error && <p className="mt-2 text-xs text-bad">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-btn px-3 py-2 text-sm font-semibold text-ink-3 hover:bg-hover">
            {state?.consent ? "Annuler" : "Fermer"}
          </button>
          {state?.consent && (
            <button
              type="button"
              disabled={busy || !directory}
              onClick={() => void save()}
              className="rounded-btn bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy-600 disabled:opacity-50"
            >
              {busy ? "Enregistrement…" : "Enregistrer"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Services, calendriers N-1 (si j'en ai), agendas partagés avec moi + « Partager mon agenda ». */
export function CalendarLayersPanel({ layers }: { layers: CalendarLayers }) {
  const [sharing, setSharing] = useState(false);
  const [sharingReport, setSharingReport] = useState<CalendarPerson | null>(null);
  const reports = layers.people?.reports ?? [];
  const shared = layers.people?.sharedWithMe ?? [];
  const myShares = layers.people?.myShares ?? [];
  return (
    <>
      <ServicesSection layers={layers} />

      {reports.length > 0 && (
        <SidebarSection layers={layers} id="reports" title="Calendriers N-1">
          <PeopleGroup layers={layers} group="reports" list={reports} allLabel="Tous mes N-1" onShareReport={setSharingReport} />
        </SidebarSection>
      )}

      <SidebarSection layers={layers} id="shared" title="Agendas partagés">
        {shared.length > 0 ? (
          <PeopleGroup layers={layers} group="shared" list={shared} allLabel="Tous les agendas partagés" />
        ) : (
          <p className="px-1.5 text-[11px] text-ink-4">Personne ne vous a encore partagé son agenda.</p>
        )}
        <button type="button" onClick={() => setSharing(true)} className="mt-1.5 flex items-center gap-1 px-1.5 text-[11px] font-semibold text-link hover:underline">
          <Share2 size={11} /> Partager mon agenda
        </button>
        {myShares.length > 0 && (
          <p className="mt-0.5 truncate px-1.5 text-[10px] text-ink-4" title={myShares.map((p) => p.name).join(", ")}>
            Partagé avec {myShares.map((p) => p.name).join(", ")}
          </p>
        )}
      </SidebarSection>

      {sharing && <ShareDialog layers={layers} onClose={() => setSharing(false)} />}
      {sharingReport && <ReportShareDialog report={sharingReport} onClose={() => setSharingReport(null)} />}
    </>
  );
}
