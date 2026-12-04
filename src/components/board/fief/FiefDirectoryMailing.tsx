"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookUser, Eye, History, Mail, MessageCircle, Search, Send, X } from "lucide-react";
import { unwrap } from "@/lib/board/actionResult";
import { Toggle } from "@/components/board/Toggle";
import {
  getFiefMailingDefaults,
  listFiefDirectories,
  listFiefMailings,
  loadFiefContacts,
  previewFiefMailing,
  sendFiefMailing,
  sendFiefMailingTest,
  type FiefContact,
  type FiefDirectory,
  type FiefMailingDraft,
  type FiefMailingRow,
} from "@/app/actions/fief-mailing";
import { FIEF_ROLES, type FiefRole } from "@/lib/fief/roles";
import { FIEF_DISTRICTS, districtLabel } from "@/lib/fief/districts";
import { FiefBadge, FiefContactDossier, contactName, displayPhone, whatsappUrl } from "./FiefContactDossier";

// FIEF → onglet « Annuaire » : choisir un ou plusieurs annuaires (gérés dans Cartographie → Annuaires),
// filtrer (fonction, district, majeures, femmes, déjà membres), cocher ou prendre toute la liste, écrire le
// message et l'envoyer par e-mail. Ex. : annonce à toutes les femmes du football du Grand Est pour rejoindre
// FIEF. Clic sur une ligne : la fiche de la personne (photo FIEF, coordonnées, WhatsApp, e-mail individuel).
// Message, aperçu et historique : icônes dans l'en-tête de FIEF (`toolbar`), ouverts en volet.

const PAGE = 200;
const DRAFT_KEY = "fief-mailing-draft";

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

function emptyDraft(adhesionUrl: string): FiefMailingDraft {
  return {
    subject: "Rejoignez FIEF, le réseau des femmes du football du Grand Est",
    body:
      "Vous êtes investie dans le football du Grand Est : joueuse, éducatrice, dirigeante, arbitre, bénévole…\n\n" +
      "La Ligue du Grand Est de Football lance FIEF — Femmes Investies dans l'Encadrement du Football, un espace en ligne rien que pour vous : échanger, partager vos expériences, retrouver les événements et les documents utiles.\n\n" +
      "L'inscription est gratuite et ne prend que quelques minutes.",
    buttonLabel: "Rejoindre FIEF",
    buttonUrl: adhesionUrl,
  };
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

function Drawer({ title, onClose, children }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-black/30" onClick={onClose}>
      <aside className="flex h-full w-full max-w-[580px] flex-col overflow-hidden border-l border-line bg-card shadow-modal" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="flex min-w-0 items-center gap-2 text-sm font-bold text-ink">{title}</div>
          <button onClick={onClose} className="text-ink-4 hover:text-ink" aria-label="Fermer">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </aside>
    </div>
  );
}

const compact = (n: number) => (n >= 1000 ? `${Math.floor(n / 100) / 10} k`.replace(".", ",") : String(n));

export function FiefDirectoryMailing({ toolbar = null }: { toolbar?: HTMLElement | null }) {
  const [panel, setPanel] = useState<"message" | "history" | null>(null);
  const [directories, setDirectories] = useState<FiefDirectory[] | null>(null);
  const [listIds, setListIds] = useState<string[]>([]);
  const [contacts, setContacts] = useState<FiefContact[] | null>(null);
  const [mailingReady, setMailingReady] = useState(true);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [defaults, setDefaults] = useState<{ adhesionUrl: string; replyTo: string | null; configured: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [district, setDistrict] = useState("");
  const [adultsOnly, setAdultsOnly] = useState(true);
  const [womenOnly, setWomenOnly] = useState(false);
  const [hideKnown, setHideKnown] = useState(true);
  const [roles, setRoles] = useState<Set<FiefRole>>(new Set());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<{ contact: FiefContact; compose: boolean } | null>(null);
  const [limit, setLimit] = useState(PAGE);

  const [draft, setDraft] = useState<FiefMailingDraft | null>(null);
  const [withButton, setWithButton] = useState(true);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [busy, setBusy] = useState<"preview" | "test" | "send" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [history, setHistory] = useState<{ mailings: FiefMailingRow[]; unsubscribed: number } | null>(null);

  const reloadHistory = useCallback(() => {
    listFiefMailings()
      .then((r) => setHistory(unwrap(r)))
      .catch(() => setHistory({ mailings: [], unsubscribed: 0 }));
  }, []);

  // Fiches des annuaires choisis (la dernière demande l'emporte si on clique vite).
  const requestRef = useRef(0);
  const selectLists = useCallback((next: string[]) => {
    setListIds(next);
    setPicked(new Set());
    setLimit(PAGE);
    const request = ++requestRef.current;
    if (next.length === 0) {
      setContacts([]);
      setLoadingContacts(false);
      return;
    }
    setLoadingContacts(true);
    loadFiefContacts(next)
      .then((r) => {
        if (request !== requestRef.current) return;
        const data = unwrap(r);
        setContacts(data.contacts);
        setMailingReady(data.mailingReady);
      })
      .catch((e) => request === requestRef.current && setError(e instanceof Error ? e.message : "Fiches indisponibles."))
      .finally(() => request === requestRef.current && setLoadingContacts(false));
  }, []);

  // Annuaires, réglages d'envoi, historique ; l'annuaire « Fief » est choisi d'office s'il existe.
  useEffect(() => {
    Promise.all([listFiefDirectories(), getFiefMailingDefaults()])
      .then(([dirs, defs]) => {
        const lists = unwrap(dirs);
        const d = unwrap(defs);
        setDirectories(lists);
        setDefaults(d);
        const fief = lists.find((l) => normalize(l.name).includes("fief"));
        if (fief) selectLists([fief.id]);
        let saved: FiefMailingDraft | null = null;
        try {
          saved = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
        } catch {
          saved = null;
        }
        setDraft(saved?.subject !== undefined ? saved : emptyDraft(d.adhesionUrl));
        if (saved && !saved.buttonUrl) setWithButton(false);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Annuaires indisponibles."));
    reloadHistory();
  }, [reloadHistory, selectLists]);

  // Brouillon gardé sur l'appareil (un envoi se prépare souvent en plusieurs fois).
  useEffect(() => {
    if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(withButton ? draft : { ...draft, buttonUrl: "" }));
  }, [draft, withButton]);

  // Tous les filtres sauf la fonction (pour compter chaque fonction), puis la fonction (au moins une des cochées).
  // Texte de recherche de chaque fiche, préparé une fois au chargement (et non à chaque lettre tapée).
  const haystacks = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of contacts ?? [])
      m.set(
        c.id,
        normalize(
          [contactName(c), c.email, c.phone, c.city, c.postalCode, c.clubTown, ...c.clubs, ...c.categories, ...c.districts.map(districtLabel)].filter(Boolean).join(" ")
        )
      );
    return m;
  }, [contacts]);
  // La saisie reste fluide : la liste se recalcule juste après la frappe, sans la bloquer.
  const deferredQuery = useDeferredValue(query);
  const baseFiltered = useMemo(() => {
    const q = normalize(deferredQuery.trim());
    return (contacts ?? []).filter((c) => {
      if (hideKnown && (c.status === "member" || c.status === "applied" || c.fief)) return false;
      if (adultsOnly && c.age != null && c.age < 18) return false;
      if (womenOnly && !c.woman) return false;
      if (district === "none" ? c.districts.length > 0 : district && !c.districts.includes(district as never)) return false;
      if (q && !haystacks.get(c.id)?.includes(q)) return false;
      return true;
    });
  }, [contacts, haystacks, deferredQuery, district, adultsOnly, womenOnly, hideKnown]);
  const filtered = useMemo(
    () => (roles.size === 0 ? baseFiltered : baseFiltered.filter((c) => c.roles.some((r) => roles.has(r)))),
    [baseFiltered, roles]
  );
  const roleCounts = useMemo(() => {
    const n = new Map<FiefRole, number>();
    for (const c of baseFiltered) for (const r of c.roles) n.set(r, (n.get(r) ?? 0) + 1);
    return n;
  }, [baseFiltered]);
  const toggleRole = (r: FiefRole) => {
    setRoles((prev) => (prev.has(r) ? new Set([...prev].filter((x) => x !== r)) : new Set([...prev, r])));
    setLimit(PAGE);
  };

  const counts = useMemo(() => {
    const all = contacts ?? [];
    return {
      unsubscribed: all.filter((c) => c.status === "unsubscribed").length,
      known: all.filter((c) => c.status === "member" || c.status === "applied" || c.fief).length,
      minors: all.filter((c) => c.age != null && c.age < 18).length,
    };
  }, [contacts]);

  // Destinataires : les fiches cochées (parmi celles affichées par les filtres), sinon toutes celles affichées.
  const pickedVisible = filtered.filter((c) => picked.has(c.id));
  // Les désinscrites restent visibles (fiche, contact individuel) mais ne reçoivent pas les envois groupés.
  const recipients = (pickedVisible.length > 0 ? pickedVisible : filtered).filter((c) => c.status !== "unsubscribed");
  // Une adresse = un e-mail : les adresses partagées par plusieurs destinataires (adresse licences d'un club,
  // une mère et sa fille) reçoivent un seul message, « Bonjour » suivi de tous les prénoms.
  const { emailCount, sharedGroups } = useMemo(() => {
    const byEmail = new Map<string, FiefContact[]>();
    for (const c of recipients) byEmail.set(c.email, [...(byEmail.get(c.email) ?? []), c]);
    const shared = [...byEmail].filter(([, g]) => g.length > 1).sort((a, b) => b[1].length - a[1].length);
    return { emailCount: byEmail.size, sharedGroups: shared };
  }, [recipients]);
  const sharedPeople = sharedGroups.reduce((n, [, g]) => n + g.length, 0);
  const allPicked = filtered.length > 0 && pickedVisible.length === filtered.length;

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const effectiveDraft = (): FiefMailingDraft | null => (draft ? (withButton ? draft : { ...draft, buttonLabel: "", buttonUrl: "" }) : null);

  const preview = async () => {
    const d = effectiveDraft();
    if (!d) return;
    setBusy("preview");
    try {
      setPreviewHtml(unwrap(await previewFiefMailing(d)));
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "Aperçu impossible." });
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    const d = effectiveDraft();
    if (!d) return;
    setBusy("test");
    setMessage(null);
    try {
      const to = unwrap(await sendFiefMailingTest(d));
      setMessage({ ok: true, text: `Essai envoyé à ${to}.` });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "Essai impossible." });
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    const d = effectiveDraft();
    if (!d || recipients.length === 0) return;
    const warn = sharedGroups.length
      ? `\n\nAttention : ${sharedGroups.length} adresse${sharedGroups.length > 1 ? "s sont partagées" : " est partagée"} par plusieurs personnes (${sharedPeople} personnes en tout). ` +
        `Exemple : ${sharedGroups[0][0]} — ${contactName(sharedGroups[0][1][0]) || "?"} + ${sharedGroups[0][1].length - 1} autre${sharedGroups[0][1].length > 2 ? "s" : ""}. ` +
        "Un seul e-mail part à chacune de ces adresses, avec « Bonjour » suivi de tous les prénoms."
      : "";
    if (
      !confirm(
        `Envoyer « ${d.subject} » à ${recipients.length} personne${recipients.length > 1 ? "s" : ""}, soit ${emailCount} e-mail${emailCount > 1 ? "s" : ""} ?${warn}\n\nChaque e-mail commence par « Bonjour Prénom, » et contient un lien de désinscription.`
      )
    )
      return;
    setBusy("send");
    setMessage(null);
    try {
      const r = unwrap(await sendFiefMailing(d, recipients.map((c) => c.id), listIds));
      setMessage({
        ok: !r.error,
        text: `${r.sent} e-mail${r.sent > 1 ? "s" : ""} envoyé${r.sent > 1 ? "s" : ""} pour ${r.people} personne${r.people > 1 ? "s" : ""}${r.skipped ? ` (${r.skipped} écartée${r.skipped > 1 ? "s" : ""} : désinscription)` : ""}.${r.error ? ` ${r.error}` : ""}`,
      });
      setPicked(new Set());
      reloadHistory();
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "Envoi impossible." });
    } finally {
      setBusy(null);
    }
  };

  if (error) return <p className="rounded-btn bg-bad-bg px-3 py-2 text-sm text-bad">{error}</p>;
  if (!directories || !draft || !defaults) return <p className="text-sm text-ink-3">Chargement…</p>;

  const input = "w-full rounded-btn border border-line bg-card px-2.5 py-2 text-sm outline-none focus:border-navy";
  const canSend = mailingReady && defaults.configured && recipients.length > 0 && busy === null;

  const iconBtn = "relative flex h-8 w-8 items-center justify-center rounded-btn border border-line bg-card text-ink-2 hover:bg-hover disabled:opacity-50";
  const tools = (
    <>
      <button
        onClick={() => setPanel("message")}
        title={`Écrire le message (${recipients.length} destinataire${recipients.length > 1 ? "s" : ""})`}
        className={`${iconBtn} ${panel === "message" ? "border-navy text-navy" : ""}`}
      >
        <Mail size={15} />
        {recipients.length > 0 && (
          <span className="absolute -right-1.5 -top-1.5 rounded-full bg-navy px-1 text-[9px] font-bold leading-[14px] text-white">{compact(recipients.length)}</span>
        )}
      </button>
      <button onClick={preview} disabled={busy !== null} title="Aperçu de l'e-mail" className={iconBtn}>
        <Eye size={15} />
      </button>
      <button onClick={() => setPanel("history")} title="Envois précédents" className={`${iconBtn} ${panel === "history" ? "border-navy text-navy" : ""}`}>
        <History size={15} />
      </button>
    </>
  );

  return (
    <div className="space-y-4">
      {toolbar ? createPortal(tools, toolbar) : <div className="flex justify-end gap-1.5">{tools}</div>}
      {/* Annuaires, filtres et liste, sur toute la largeur (toutes les colonnes lisibles) */}
        <section className="flex min-h-0 flex-col gap-3 rounded-panel border border-line bg-card p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-ink">
            <BookUser size={15} /> Destinataires
          </div>

          <div>
            <div className="mb-1.5 text-[10px] font-mono uppercase tracking-[0.08em] text-ink-4">Annuaires</div>
            <div className="flex flex-wrap gap-1.5">
              {directories.length === 0 && <p className="text-xs text-ink-4">Aucun annuaire — ils se créent dans Cartographie → Annuaires.</p>}
              {directories.map((d) => {
                const on = listIds.includes(d.id);
                return (
                  <button
                    key={d.id}
                    onClick={() => selectLists(on ? listIds.filter((x) => x !== d.id) : [...listIds, d.id])}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${on ? "border-navy bg-navy text-white" : "border-line bg-card text-ink-2 hover:bg-hover"}`}
                  >
                    {d.name} <span className={on ? "text-white/70" : "text-ink-4"}>{d.memberCount}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-btn border border-line px-2.5">
              <Search size={13} className="text-ink-4" />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(PAGE);
                }}
                placeholder="Nom, club, ville, email, licence…"
                className="min-w-0 flex-1 bg-transparent py-1.5 text-xs outline-none"
              />
              {query && (
                <button onClick={() => setQuery("")} className="text-ink-4 hover:text-ink">
                  <X size={12} />
                </button>
              )}
            </div>
            <select
              value={district}
              onChange={(e) => {
                setDistrict(e.target.value);
                setLimit(PAGE);
              }}
              className="rounded-btn border border-line bg-card px-2 py-1.5 text-xs outline-none"
            >
              <option value="">Tous les districts</option>
              {FIEF_DISTRICTS.map((d) => (
                <option key={d.id} value={d.id}>
                  District {d.label}
                </option>
              ))}
              <option value="none">Sans district</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-2">
            <div className="flex items-center gap-2">
              <Toggle on={adultsOnly} onClick={() => setAdultsOnly((v) => !v)} /> Majeures uniquement (exclure les moins de 18 ans{counts.minors ? ` : ${counts.minors}` : ""})
            </div>
            <div className="flex items-center gap-2">
              <Toggle on={womenOnly} onClick={() => setWomenOnly((v) => !v)} /> Femmes uniquement (Madame, Mademoiselle)
            </div>
            <div className="flex items-center gap-2">
              <Toggle on={hideKnown} onClick={() => setHideKnown((v) => !v)} /> Écarter les membres FIEF et demandes en cours{counts.known ? ` (${counts.known})` : ""}
            </div>
          </div>

          {roleCounts.size > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.08em] text-ink-4">
                Fonction
                {roles.size > 0 && (
                  <button onClick={() => setRoles(new Set())} className="font-sans text-[11px] font-semibold normal-case tracking-normal text-link hover:underline">
                    Toutes
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {FIEF_ROLES.filter((r) => roleCounts.has(r.id) || roles.has(r.id)).map((r) => {
                  const on = roles.has(r.id);
                  return (
                    <button
                      key={r.id}
                      onClick={() => toggleRole(r.id)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${on ? "border-red bg-red text-white" : "border-line bg-card text-ink-2 hover:bg-hover"}`}
                    >
                      {r.label} <span className={on ? "text-white/75" : "text-ink-4"}>{roleCounts.get(r.id) ?? 0}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-ink">
              {loadingContacts ? "Chargement…" : `${recipients.length} destinataire${recipients.length > 1 ? "s" : ""}`}
              {!loadingContacts && emailCount !== recipients.length && (
                <span className="font-normal text-ink-4"> · {emailCount} e-mail{emailCount > 1 ? "s" : ""} (adresses partagées)</span>
              )}
              {pickedVisible.length > 0 && <span className="font-normal text-ink-4"> (cochées) — sinon toute la liste ({filtered.length})</span>}
              {recipients.length > 0 && (
                <button onClick={() => setPanel("message")} className="ml-2 font-semibold text-link hover:underline">
                  Écrire le message
                </button>
              )}
            </span>
            <span className="text-ink-4">
              {counts.unsubscribed > 0 && `${counts.unsubscribed} désinscrite${counts.unsubscribed > 1 ? "s" : ""} des envois groupés`}
              {pickedVisible.length > 0 && (
                <button onClick={() => setPicked(new Set())} className="ml-2 font-semibold text-link hover:underline">
                  Tout décocher
                </button>
              )}
            </span>
          </div>

          <div className="max-h-[600px] min-h-[200px] overflow-auto rounded-btn border border-line">
            {listIds.length === 0 ? (
              <p className="p-4 text-center text-xs text-ink-4">Choisissez un ou plusieurs annuaires.</p>
            ) : filtered.length === 0 && !loadingContacts ? (
              <p className="p-4 text-center text-xs text-ink-4">Aucune fiche ne correspond aux filtres.</p>
            ) : (
              <table className="w-full min-w-[1000px] text-left text-xs">
                <thead className="sticky top-0 z-10 bg-subtle text-[10px] font-mono uppercase tracking-[0.08em] text-ink-4">
                  <tr>
                    <th className="w-8 px-2 py-2">
                      <input
                        type="checkbox"
                        checked={allPicked}
                        onChange={() => setPicked(allPicked ? new Set() : new Set(filtered.map((c) => c.id)))}
                        title={allPicked ? "Tout décocher" : `Tout cocher (${filtered.length})`}
                      />
                    </th>
                    <th className="px-2 py-2">Nom</th>
                    <th className="px-2 py-2">Club</th>
                    <th className="px-2 py-2">Catégorie</th>
                    <th className="px-2 py-2 text-right">Âge</th>
                    <th className="px-2 py-2">District</th>
                    <th className="px-2 py-2">E-mail</th>
                    <th className="px-2 py-2">Téléphone</th>
                    <th className="px-2 py-2 text-right">Contacter</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.slice(0, limit).map((c) => {
                    const wa = c.phone ? whatsappUrl(c.phone) : null;
                    return (
                      <tr
                        key={c.id}
                        onClick={() => setOpen({ contact: c, compose: false })}
                        className={`cursor-pointer align-top hover:bg-hover ${picked.has(c.id) ? "bg-sel-bg" : ""} ${c.status === "unsubscribed" ? "opacity-60" : ""}`}
                      >
                        <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} title="Choisir pour l'envoi groupé" />
                        </td>
                        <td className="px-2 py-2 font-semibold text-ink">
                          <div className="flex items-start gap-1.5">
                            <span className="mt-px w-4 shrink-0">
                              <FiefBadge contact={c} />
                            </span>
                            <span>{contactName(c) || "—"}</span>
                          </div>
                          {c.status === "unsubscribed" && <div className="ml-[22px] text-[10px] font-normal text-bad">Désinscrite des envois</div>}
                          {c.sharedWith.length > 0 && (
                            <div className="ml-[22px] text-[10px] font-normal text-ink-4">
                              Adresse partagée avec {c.sharedWith.length} autre{c.sharedWith.length > 1 ? "s" : ""}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2 text-ink-2">{c.clubs.length ? c.clubs.map((club) => <div key={club}>{club}</div>) : "—"}</td>
                        <td className="px-2 py-2 text-ink-2">
                          {c.categories.length
                            ? c.categories.map((x) => <div key={x}>{x}</div>)
                            : c.roles.map((r) => FIEF_ROLES.find((x) => x.id === r)?.label).join(" · ") || "—"}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums text-ink-2">{c.age ?? "—"}</td>
                        <td className="px-2 py-2 text-ink-2">{c.districts.length ? c.districts.map((d) => <div key={d}>{districtLabel(d)}</div>) : "—"}</td>
                        <td className="break-all px-2 py-2 text-ink-2">{c.email}</td>
                        <td className="whitespace-nowrap px-2 py-2 tabular-nums text-ink-2">{c.phone ? displayPhone(c.phone) : "—"}</td>
                        <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
                          <div className="flex justify-end gap-1">
                            {wa && (
                              <a href={wa} target="_blank" rel="noreferrer" title="WhatsApp" className="rounded-btn p-1.5 text-[#128C7E] hover:bg-hover">
                                <MessageCircle size={15} />
                              </a>
                            )}
                            <button onClick={() => setOpen({ contact: c, compose: true })} title="Écrire un e-mail" className="rounded-btn p-1.5 text-navy hover:bg-hover">
                              <Mail size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {filtered.length > limit && (
              <button onClick={() => setLimit((l) => l + PAGE)} className="w-full border-t border-line py-2 text-xs font-semibold text-link hover:bg-hover">
                Afficher plus ({filtered.length - limit} restante{filtered.length - limit > 1 ? "s" : ""})
              </button>
            )}
          </div>
        </section>

      {panel === "message" && (
        <Drawer
          onClose={() => setPanel(null)}
          title={
            <>
              <Mail size={15} /> Message à {recipients.length} personne{recipients.length > 1 ? "s" : ""}
            </>
          }
        >
          <div className="flex flex-col gap-3">
            {!mailingReady && (
              <p className="rounded-btn bg-warn-bg px-3 py-2 text-xs text-warn">
                Envoi disponible après la mise à jour de la base (historique et désinscriptions). La liste et l&apos;aperçu fonctionnent déjà.
              </p>
            )}
            {!defaults.configured && (
              <p className="rounded-btn bg-bad-bg px-3 py-2 text-xs text-bad">L&apos;envoi d&apos;e-mails n&apos;est pas configuré sur le serveur (Brevo / Resend).</p>
            )}
            <label className="space-y-1">
              <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-ink-4">Objet</span>
              <input value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} className={input} />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-ink-4">Message — une ligne vide sépare deux paragraphes</span>
              <textarea value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} rows={10} className={`${input} resize-y leading-relaxed`} />
            </label>
            <div className="space-y-2 rounded-btn border border-line p-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink-2">
                <Toggle on={withButton} onClick={() => setWithButton((v) => !v)} /> Bouton dans l&apos;e-mail
              </div>
              {withButton && (
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
                  <input value={draft.buttonLabel} onChange={(e) => setDraft({ ...draft, buttonLabel: e.target.value })} placeholder="Texte du bouton" className={input} />
                  <input value={draft.buttonUrl} onChange={(e) => setDraft({ ...draft, buttonUrl: e.target.value })} placeholder="https://…" className={input} />
                </div>
              )}
              {withButton && draft.buttonUrl.replace(/\/+$/, "") === defaults.adhesionUrl && (
                <p className="text-[11px] text-ink-4">Page d&apos;adhésion FIEF : le formulaire s&apos;ouvre déjà rempli avec le nom et l&apos;adresse de chaque destinataire.</p>
              )}
              {withButton && draft.buttonUrl.replace(/\/+$/, "") !== defaults.adhesionUrl && (
                <button onClick={() => setDraft({ ...draft, buttonUrl: defaults.adhesionUrl, buttonLabel: draft.buttonLabel || "Rejoindre FIEF" })} className="text-[11px] font-semibold text-link hover:underline">
                  Lien vers la page d&apos;adhésion FIEF
                </button>
              )}
            </div>
            {sharedGroups.length > 0 && (
              <div className="rounded-btn bg-warn-bg px-3 py-2 text-xs leading-relaxed text-warn">
                <div className="font-semibold">
                  Attention : {sharedGroups.length} adresse{sharedGroups.length > 1 ? "s sont partagées" : " est partagée"} par plusieurs personnes ({sharedPeople} en tout).
                </div>
                Un seul e-mail part à chacune, avec « Bonjour » suivi de tous les prénoms. Dès qu&apos;une joueuse crée son compte FIEF, sa fiche prend son adresse personnelle.
                <ul className="mt-1.5 space-y-0.5">
                  {sharedGroups.slice(0, 5).map(([email, g]) => (
                    <li key={email}>
                      <span className="font-semibold">{email}</span> — {contactName(g[0]) || "?"} + {g.length - 1} autre{g.length > 2 ? "s" : ""}
                    </li>
                  ))}
                  {sharedGroups.length > 5 && <li>… et {sharedGroups.length - 5} autre{sharedGroups.length - 5 > 1 ? "s" : ""} adresse{sharedGroups.length - 5 > 1 ? "s" : ""}</li>}
                </ul>
              </div>
            )}
            <p className="text-[11px] leading-relaxed text-ink-4">
              Chaque e-mail commence par « Bonjour Prénom, », porte l&apos;habillage FIEF et un lien « Ne plus recevoir ces e-mails ».
              {defaults.replyTo && <> Les réponses arrivent à {defaults.replyTo}.</>}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <button onClick={preview} disabled={busy !== null} className="flex items-center gap-1.5 rounded-btn border border-line px-3 py-2 text-xs font-semibold text-ink-2 hover:bg-hover disabled:opacity-50">
                <Eye size={13} /> {busy === "preview" ? "Aperçu…" : "Aperçu"}
              </button>
              <button
                onClick={test}
                disabled={busy !== null || !defaults.configured}
                className="flex items-center gap-1.5 rounded-btn border border-line px-3 py-2 text-xs font-semibold text-ink-2 hover:bg-hover disabled:opacity-50"
              >
                <Mail size={13} /> {busy === "test" ? "Envoi…" : "M'envoyer un essai"}
              </button>
              <button onClick={send} disabled={!canSend} className="ml-auto flex items-center gap-1.5 rounded-btn bg-navy px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
                <Send size={13} />{" "}
                {busy === "send"
                  ? "Envoi en cours…"
                  : `Envoyer à ${recipients.length} personne${recipients.length > 1 ? "s" : ""}${emailCount !== recipients.length ? ` (${emailCount} e-mails)` : ""}`}
              </button>
            </div>
            {message && <p className={`rounded-btn px-3 py-2 text-xs ${message.ok ? "bg-good-bg text-good" : "bg-bad-bg text-bad"}`}>{message.text}</p>}
          </div>
        </Drawer>
      )}

      {panel === "history" && (
        <Drawer
          onClose={() => setPanel(null)}
          title={
            <>
              <History size={15} /> Envois précédents
              {!!history?.unsubscribed && (
                <span className="text-xs font-normal text-ink-4">
                  · {history.unsubscribed} adresse{history.unsubscribed > 1 ? "s" : ""} désinscrite{history.unsubscribed > 1 ? "s" : ""}
                </span>
              )}
            </>
          }
        >
          {!history ? (
            <p className="text-xs text-ink-4">Chargement…</p>
          ) : history.mailings.length === 0 ? (
            <p className="text-xs text-ink-4">Aucun envoi pour l&apos;instant.</p>
          ) : (
            <ul className="divide-y divide-line">
              {history.mailings.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-xs">
                  <span className="min-w-0 flex-1 truncate font-semibold text-ink">{m.subject}</span>
                  <span className="text-ink-3">
                    {m.sentCount}/{m.recipientCount} envoyé{m.sentCount > 1 ? "s" : ""}
                  </span>
                  <span className="text-ink-4">
                    {fmtDate(m.sentAt)}
                    {m.sentBy ? ` · ${m.sentBy}` : ""}
                  </span>
                  <button
                    onClick={() => {
                      setDraft({ subject: m.subject, body: m.body, buttonLabel: m.buttonLabel ?? "", buttonUrl: m.buttonUrl ?? "" });
                      setWithButton(!!m.buttonUrl);
                      setPanel("message");
                    }}
                    className="font-semibold text-link hover:underline"
                  >
                    Réutiliser
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Drawer>
      )}

      {open && (
        <FiefContactDossier key={open.contact.id} contact={open.contact} compose={open.compose} senderEmail={defaults.replyTo} onClose={() => setOpen(null)} />
      )}

      {previewHtml && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" onClick={() => setPreviewHtml(null)}>
          <div className="flex h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-modal border border-line bg-card shadow-modal" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <span className="text-sm font-bold text-ink">Aperçu — {draft.subject}</span>
              <button onClick={() => setPreviewHtml(null)} className="text-ink-4 hover:text-ink">
                <X size={16} />
              </button>
            </div>
            <iframe title="Aperçu de l'e-mail" srcDoc={previewHtml} sandbox="" className="min-h-0 flex-1 bg-white" />
          </div>
        </div>
      )}

    </div>
  );
}
