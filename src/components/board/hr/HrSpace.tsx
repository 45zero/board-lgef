"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { BellRing, ChevronRight, FileText, LayoutGrid, List, Loader2, PenLine, Rows3, Search, Users, X } from "lucide-react";
import { getHrHome, listHrPeople, listRhPeople } from "@/app/actions/hr";
import { unwrap } from "@/lib/board/actionResult";
import { clearOpenHrParam, readOpenHrParam } from "@/lib/board/deepLink";
import { KIND_LABELS, KIND_SHORT } from "@/lib/hr/forms";
import { proDue, type HrHome, type HrPersonCard } from "@/lib/hr/types";
import { DossierView } from "@/components/board/hr/DossierView";
import { InterviewEditor } from "@/components/board/hr/InterviewEditor";
import { SurveysTab } from "@/components/board/hr/SurveysTab";
import { PersonAvatar, StatusPill, kicker } from "@/components/board/hr/ui";

// Effectif : « Mon espace » (mon dossier), « Mes N-1 » (le dossier de chacun d'un clic), « Tout
// l'effectif » (comptes Accès RH), « Enquêtes » (satisfaction RH) et, pour les N+1 et administrateurs, « Coûts » (l'écran historique).

type Tab = "moi" | "equipe" | "enquetes" | "couts";
type Filter = "all" | "annual" | "sign" | "pro";
type View = "list" | "cards" | "groups";

const VIEW_KEY = "lgef-board:effectif-view";
const VIEWS: { id: View; label: string; icon: typeof List }[] = [
  { id: "list", label: "Liste", icon: List },
  { id: "groups", label: "Par service", icon: Rows3 },
  { id: "cards", label: "Cartes", icon: LayoutGrid },
];
const readView = (): View => {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    return v === "cards" || v === "groups" ? v : "list";
  } catch {
    return "list";
  }
};

export function HrSpace({ costs }: { costs: ReactNode }) {
  const [home, setHome] = useState<HrHome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [people, setPeople] = useState<HrPersonCard[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [interview, setInterview] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [rh, setRh] = useState<string[] | null>(null);
  const [view, setView] = useState<View>("list");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- préférence lue après le montage (pas de localStorage côté serveur)
    setView(readView());
  }, []);
  const chooseView = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // stockage indisponible : le choix vaut pour cette visite
    }
  };
  const [now] = useState(() => Date.now());

  const loadHome = useCallback(async () => {
    try {
      setHome(unwrap(await getHrHome()));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible.");
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement réseau, état posé après la réponse
    void loadHome();
  }, [loadHome, refresh]);

  const showTeam = !!home && (home.me.hasReports || home.me.isRh);
  const showCosts = !!home && (home.me.hasReports || home.me.isAdmin);
  const shownTab: Tab = tab ?? (showTeam ? "equipe" : "moi");

  useEffect(() => {
    if (shownTab !== "equipe" || !home) return;
    let alive = true;
    void listHrPeople(scope).then((r) => {
      if (!alive) return;
      if (r.ok) setPeople(r.data);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
  }, [shownTab, scope, home, refresh]);

  useEffect(() => {
    if (shownTab === "moi" && rh === null) void listRhPeople().then((r) => setRh(r.ok ? r.data : []));
  }, [shownTab, rh]);

  // Lien d'une notification : dossier ou entretien ouvert d'emblée.
  useEffect(() => {
    if (!home) return;
    const link = readOpenHrParam();
    if (!link) return;
    clearOpenHrParam();
    /* eslint-disable react-hooks/set-state-in-effect -- lecture unique du lien direct */
    if (link.kind === "interview") setInterview(link.id);
    else if (link.id === home.me.id) setTab("moi");
    else {
      setTab("equipe");
      setSelected(link.id);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [home]);

  const changed = useCallback(() => setRefresh((n) => n + 1), []);

  const shown = useMemo(() => {
    const year = new Date(now).getFullYear();
    const needle = query.trim().toLowerCase();
    return (people ?? []).filter((p) => {
      if (needle && !`${p.name} ${p.email ?? ""} ${p.jobTitle ?? ""} ${p.direction ?? ""}`.toLowerCase().includes(needle)) return false;
      if (filter === "annual") return p.employee && p.lastAnnual?.year !== year;
      if (filter === "sign") return [p.lastAnnual?.status, p.proInProgress].some((s) => s === "employee" || s === "manager");
      if (filter === "pro") {
        const due = proDue(p.lastProDone);
        return p.employee && !p.proInProgress && (!due || due.getTime() < now + 90 * 86400000);
      }
      return true;
    });
  }, [people, query, filter, now]);

  if (!home) {
    return <div className="flex h-full items-center justify-center rounded-panel border border-line bg-card text-sm text-ink-4">{error ?? <Loader2 size={18} className="animate-spin" />}</div>;
  }

  const tabs: { id: Tab; label: string; show: boolean }[] = [
    { id: "equipe", label: home.me.hasReports ? "Mes N-1" : "Effectif", show: showTeam },
    { id: "moi", label: "Mon espace", show: true },
    { id: "enquetes", label: "Enquêtes", show: true },
    { id: "couts", label: "Coûts", show: showCosts },
  ];
  const year = new Date(now).getFullYear();

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Onglets du module */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-full border border-line bg-card p-1">
          {tabs
            .filter((t) => t.show)
            .map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setTab(t.id);
                  setSelected(null);
                }}
                className={`rounded-full px-4 py-1.5 text-[13px] font-bold transition-all ${shownTab === t.id ? "nav-on" : "text-ink-3 hover:text-ink"}`}
              >
                {t.label}
              </button>
            ))}
        </div>
        {home.toSign.map((s) => (
          <button key={s.id} onClick={() => setInterview(s.id)} className="flex items-center gap-2 rounded-full bg-red px-3.5 py-1.5 text-[12px] font-bold text-white shadow-btn-red transition hover:scale-[1.02]">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
            </span>
            <PenLine size={13} />
            {s.role === "employee" ? `Signer mon ${KIND_LABELS[s.kind].toLowerCase()} ${s.year}` : `Contresigner : ${s.personName} (${KIND_SHORT[s.kind]} ${s.year})`}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1">
        {shownTab === "couts" && costs}
        {shownTab === "enquetes" && <SurveysTab />}

        {shownTab === "moi" && (
          <div className="flex h-full min-h-0 flex-col gap-2">
            <div className="min-h-0 flex-1">
              <DossierView personId={home.me.id} onOpenInterview={setInterview} refreshKey={refresh} />
            </div>
            {rh && (
              <p className="px-2 text-[11px] text-ink-4">
                🔒 Vos fiches de paie sont visibles par vous et {rh.length ? `les RH (${rh.join(", ")})` : "les RH"}. Votre hiérarchie voit vos documents permanents et vos entretiens, jamais vos fiches de paie.
              </p>
            )}
          </div>
        )}

        {shownTab === "equipe" && selected && <DossierView personId={selected} onBack={() => setSelected(null)} onOpenInterview={setInterview} refreshKey={refresh} />}

        {shownTab === "equipe" && !selected && (
          <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-panel border border-line bg-card">
            <header className="flex flex-wrap items-end gap-3 border-b border-line px-6 pb-4 pt-5 sm:px-7">
              <div className="min-w-0 flex-1">
                <p className={kicker}>Effectif · dossiers &amp; entretiens</p>
                <h1 className="mt-1 text-[28px] font-extrabold leading-tight text-ink">{scope === "all" ? "Tout l'effectif" : home.me.hasReports ? "Mes N-1" : "Effectif"}</h1>
                <p className="mt-1 text-sm text-ink-3">{people ? `${people.length} personne${people.length > 1 ? "s" : ""}` : "…"} · cliquez sur une personne pour ouvrir son dossier</p>
              </div>
              <div className="flex rounded-btn border border-line bg-panel p-0.5" role="group" aria-label="Affichage">
                {VIEWS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    onClick={() => chooseView(id)}
                    title={label}
                    aria-pressed={view === id}
                    className={`flex items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-xs font-semibold ${view === id ? "bg-navy text-white" : "text-ink-3 hover:text-ink"}`}
                  >
                    <Icon size={13} />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                ))}
              </div>
              <div className="flex w-[240px] items-center gap-2 rounded-btn border border-line bg-panel px-3 py-2">
                <Search size={14} className="text-ink-4" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher…" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" />
                {query && (
                  <button onClick={() => setQuery("")} aria-label="Effacer">
                    <X size={13} className="text-ink-4" />
                  </button>
                )}
              </div>
              {home.me.isRh && (
                <div className="flex rounded-btn border border-line bg-panel p-0.5 text-xs font-semibold">
                  {(["mine", "all"] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => {
                        setPeople(null);
                        setScope(s);
                      }}
                      className={`rounded-[9px] px-3 py-1.5 ${scope === s ? "bg-navy text-white" : "text-ink-3 hover:text-ink"}`}
                    >
                      {s === "mine" ? "Mes N-1" : "Tout l'effectif"}
                    </button>
                  ))}
                </div>
              )}
            </header>

            <div className="flex flex-wrap gap-1.5 border-b border-line px-6 py-3 sm:px-7">
              {(
                [
                  ["all", "Tout le monde", "👥"],
                  ["annual", `Entretien annuel ${year} à faire`, "🎯"],
                  ["sign", "En signature", "🖋️"],
                  ["pro", "Entretien pro à prévoir", "🧭"],
                ] as const
              ).map(([id, label, emoji]) => (
                <button
                  key={id}
                  onClick={() => setFilter(id)}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors ${
                    filter === id ? "border-navy bg-navy text-white" : "border-line text-ink-3 hover:border-line-strong hover:text-ink"
                  }`}
                >
                  <span>{emoji}</span> {label}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto bg-panel/40 px-6 py-5 sm:px-7">
              {people === null ? (
                <div className="flex justify-center py-16">
                  <Loader2 size={18} className="animate-spin text-ink-4" />
                </div>
              ) : people.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-16 text-center">
                  <Users size={28} className="text-ink-4" />
                  <p className="text-sm font-bold text-ink-2">Personne ne vous a pour N+1 pour l&rsquo;instant.</p>
                  <p className="max-w-sm text-xs text-ink-4">Le N+1 de chaque utilisateur se règle dans Administration → Utilisateurs.</p>
                </div>
              ) : shown.length === 0 ? (
                <p className="py-16 text-center text-sm text-ink-4">Personne ne correspond à ce filtre. 🎉</p>
              ) : view === "cards" ? (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {shown.map((p) => (
                    <PersonCard key={p.id} p={p} year={year} now={now} onOpen={() => setSelected(p.id)} />
                  ))}
                </div>
              ) : view === "groups" ? (
                <div className="flex flex-col gap-5">
                  {groupByService(shown).map(([service, list]) => (
                    <div key={service}>
                      <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider text-ink-4">
                        {service} · {list.length}
                      </p>
                      <PeopleList people={list} year={year} now={now} onOpen={setSelected} />
                    </div>
                  ))}
                </div>
              ) : (
                <PeopleList people={shown} year={year} now={now} onOpen={setSelected} />
              )}
            </div>
          </section>
        )}
      </div>

      {interview && <InterviewEditor id={interview} onClose={() => setInterview(null)} onChanged={changed} />}
    </div>
  );
}

function groupByService(people: HrPersonCard[]): [string, HrPersonCard[]][] {
  const by = new Map<string, HrPersonCard[]>();
  for (const p of people) {
    const k = p.direction?.trim() || "Sans service";
    by.set(k, [...(by.get(k) ?? []), p]);
  }
  return [...by.entries()].sort(([a], [b]) => (a === "Sans service" ? 1 : b === "Sans service" ? -1 : a.localeCompare(b, "fr")));
}

function AnnualStatus({ p, year }: { p: HrPersonCard; year: number }) {
  const annualThisYear = p.lastAnnual?.year === year ? p.lastAnnual : null;
  return annualThisYear ? <StatusPill status={annualThisYear.status} /> : <span className="text-[11px] font-bold text-warn">À faire</span>;
}

function ProStatus({ p, now }: { p: HrPersonCard; now: number }) {
  const due = proDue(p.lastProDone);
  const proLate = p.employee && !p.proInProgress && due !== null && due.getTime() < now;
  if (p.proInProgress) return <StatusPill status={p.proInProgress} />;
  if (proLate || !due) return <span className="text-[11px] font-bold text-bad">{due ? "En retard" : "À planifier"}</span>;
  return <span className="text-[11px] font-bold text-good">À jour · {due.getFullYear()}</span>;
}

/** Nombre de documents et, pour les RH, les fiches de paie de l'année mois par mois. */
function DocsInfo({ p, year }: { p: HrPersonCard; year: number }) {
  return (
    <span className="flex items-center gap-3 text-[11px] text-ink-4">
      <span className="flex items-center gap-1 whitespace-nowrap">
        <FileText size={12} /> {p.documents} document{p.documents > 1 ? "s" : ""}
      </span>
      {p.payMonths && (
        <span className="flex items-center gap-[3px]" title={`Fiches de paie ${year}`}>
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} className={`h-2.5 w-1 rounded-full ${p.payMonths!.includes(i + 1) ? "bg-good" : "bg-line-strong"}`} />
          ))}
        </span>
      )}
    </span>
  );
}

const LIST_COLS = "grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,2fr)_110px_120px_minmax(0,1.3fr)_minmax(0,1fr)_16px]";

function PeopleList({ people, year, now, onOpen }: { people: HrPersonCard[]; year: number; now: number; onOpen: (id: string) => void }) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-card">
      <div className={`hidden ${LIST_COLS} items-center gap-4 border-b border-line bg-panel px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-ink-4 md:grid`}>
        <span>Personne</span>
        <span>🎯 Annuel {year}</span>
        <span>🧭 Pro</span>
        <span>Documents</span>
        <span>N+1</span>
        <span />
      </div>
      {people.map((p) => (
        <button
          key={p.id}
          onClick={() => onOpen(p.id)}
          className={`group grid w-full ${LIST_COLS} items-center gap-x-4 gap-y-2 border-b border-line px-4 py-2.5 text-left transition-colors last:border-b-0 hover:bg-panel`}
        >
          <span className="flex min-w-0 items-center gap-3">
            <PersonAvatar id={p.id} name={p.name} url={p.avatarUrl} size={34} />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                <span className="truncate text-[14px] font-bold text-ink">{p.name}</span>
                {(p.lastAnnual?.status === "manager" || p.proInProgress === "manager") && <BellRing size={12} className="shrink-0 text-link" />}
              </span>
              <span className="block truncate text-[12px] text-ink-3">{p.jobTitle || p.direction || p.email || "—"}</span>
            </span>
          </span>
          {p.employee ? (
            <>
              <span className="hidden md:block">
                <AnnualStatus p={p} year={year} />
              </span>
              <span className="hidden md:block">
                <ProStatus p={p} now={now} />
              </span>
            </>
          ) : (
            <span className="hidden text-[11px] text-ink-4 md:col-span-2 md:block">Pas salarié : documents seulement</span>
          )}
          <span className="hidden md:block">
            <DocsInfo p={p} year={year} />
          </span>
          <span className="hidden truncate text-[12px] text-ink-3 md:block">{p.managerName ?? "—"}</span>
          <ChevronRight size={16} className="shrink-0 justify-self-end text-ink-4 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
          {/* Mobile : statuts sous le nom */}
          <span className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-[46px] md:hidden">
            {p.employee && (
              <>
                <span className="flex items-center gap-1 text-[11px] text-ink-4">
                  🎯 <AnnualStatus p={p} year={year} />
                </span>
                <span className="flex items-center gap-1 text-[11px] text-ink-4">
                  🧭 <ProStatus p={p} now={now} />
                </span>
              </>
            )}
            <DocsInfo p={p} year={year} />
          </span>
        </button>
      ))}
    </div>
  );
}

function PersonCard({ p, year, now, onOpen }: { p: HrPersonCard; year: number; now: number; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="group flex flex-col gap-3 rounded-card border border-line bg-card p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_16px_40px_rgba(11,29,60,0.10)]"
    >
      <div className="flex items-center gap-3">
        <PersonAvatar id={p.id} name={p.name} url={p.avatarUrl} size={46} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-extrabold text-ink">{p.name}</p>
          <p className="truncate text-[12px] text-ink-3">{p.jobTitle || p.direction || p.email || "—"}</p>
        </div>
        <ChevronRight size={16} className="shrink-0 text-ink-4 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
      </div>

      {p.employee ? (
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-btn bg-panel px-2.5 py-2">
            <p className="text-[9px] font-bold uppercase tracking-wider text-ink-4">🎯 Annuel {year}</p>
            <div className="mt-1">
              <AnnualStatus p={p} year={year} />
            </div>
          </div>
          <div className="rounded-btn bg-panel px-2.5 py-2">
            <p className="text-[9px] font-bold uppercase tracking-wider text-ink-4">🧭 Pro</p>
            <div className="mt-1">
              <ProStatus p={p} now={now} />
            </div>
          </div>
        </div>
      ) : (
        <p className="rounded-btn bg-panel px-2.5 py-2 text-[11px] text-ink-4">Pas salarié : dossier documents seulement.</p>
      )}

      <div className="flex items-center gap-3 text-[11px] text-ink-4">
        <DocsInfo p={p} year={year} />
        {(p.lastAnnual?.status === "manager" || p.proInProgress === "manager") && <BellRing size={12} className="text-link" />}
        {p.managerName && <span className="ml-auto truncate">N+1 : {p.managerName}</span>}
      </div>
    </button>
  );
}
