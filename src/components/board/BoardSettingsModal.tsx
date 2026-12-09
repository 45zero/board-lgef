"use client";

import { useEffect, useState, type ReactNode } from "react";
import { getMyCalendarConsent, setMyCalendarConsent } from "@/app/actions/calendar-people";
import { createPortal } from "react-dom";
import { Sparkles, X, PanelLeft, LayoutGrid, LogOut, Users, Lock, UserRound, Mail, Bell, Network } from "lucide-react";
import type { BoardPreferences, NavStyle, ContextPanelWidgets } from "@/hooks/board/useBoardPreferences";
import { useNotificationPreferences } from "@/hooks/board/useNotificationPreferences";
import { useUserRole } from "@/hooks/board/useUserRole";
import { getMyConnectedAccounts, disconnectMyAccount } from "@/app/actions/connected-accounts";
import { AddAccountModal } from "@/components/board/mail/AddAccountModal";
import {
  getBoardDriveAccountId,
  setBoardDriveAccount,
  getModerationRecipients,
  setModerationRecipients,
  getBoardDriveUsage,
  getCoverageReceivers,
  setCoverageReceivers,
} from "@/app/actions/board-settings";
import { Toggle } from "@/components/board/Toggle";
import { NOTIFICATION_CATEGORIES, channelsFor, isGrouped, type Channel, type NotificationCategory } from "@/lib/board/notificationPrefs";
import { isNativeApp, webPushIssue, isWebPushEnabled, enableWebPush, disableWebPush } from "@/lib/web/webPush";
import { sendTestWebPush } from "@/app/actions/web-push";
import { useAuth } from "@/contexts/AuthContext";
import { useVisibleModules } from "@/hooks/board/useVisibleModules";
import { listAccessRequests } from "@/app/actions/account-requests";
import { unwrap } from "@/lib/board/actionResult";
import { UsersAdminModal } from "@/components/board/users/UsersAdminModal";
import { OrganisationModal } from "@/components/board/users/OrganisationModal";
import { ModuleAccessModal } from "@/components/board/modules/ModuleAccessModal";
import { MyProfileModal } from "@/components/board/profile/MyProfileModal";

/**
 * Notifications sur cet ordinateur (Web Push) : propre au navigateur, pas au compte. Sur Mac, marche
 * dans Safari, dans le board ajouté au Dock et dans Chrome/Edge. Masquée dans l'appli mobile.
 */

/**
 * Fenêtre ouverte depuis le panneau : rendue dans la coque (data-theme, thème clair / sombre gardé)
 * et non dans le panneau, dont le défilement l'enfermait sous Safari et dans l'appli du Dock (fenêtre
 * coupée, fond gris limité au panneau).
 */
function InShell({ children }: { children: ReactNode }) {
  return createPortal(children, document.querySelector("[data-theme]") ?? document.body);
}

function ComputerPushRow() {
  // Fenêtre ouverte au clic, jamais rendue côté serveur : le navigateur est lisible dès le premier rendu.
  const [native] = useState(isNativeApp);
  const [issue] = useState(webPushIssue);
  const supported = !native && issue === null;
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (supported) isWebPushEnabled().then(setEnabled).catch((e) => console.error("[ComputerPushRow]", e));
  }, [supported]);

  if (native) return null;
  if (!supported)
    return (
      <div className="min-w-0">
        <div className="text-sm font-semibold text-ink-2">Sur cet ordinateur</div>
        <div className="text-xs text-ink-4">Indisponible : {issue}</div>
      </div>
    );

  const test = async () => {
    setMessage(null);
    const ok = await sendTestWebPush().catch(() => false);
    setMessage(ok ? "Notification de test envoyée." : "Échec de l'envoi : désactivez puis réactivez.");
  };

  const toggle = async () => {
    setBusy(true);
    setMessage(null);
    try {
      if (enabled) {
        await disableWebPush();
        setEnabled(false);
      } else {
        const result = await enableWebPush();
        if (result === "ok") {
          setEnabled(true);
          await test();
        }
        else if (result === "denied")
          setMessage("Notifications refusées : autorisez-les dans Réglages Système › Notifications, puis réessayez.");
      }
    } catch (e) {
      console.error("[ComputerPushRow]", e);
      setMessage(`Activation impossible : ${e instanceof Error ? e.message : "erreur inconnue"}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-ink-2">Sur cet ordinateur</div>
        <div className="text-xs text-ink-4">
          {message ?? "Notifications du Mac ou du PC, même board fermé"}
          {enabled && !busy && (
            <button type="button" onClick={test} className="ml-1.5 font-semibold text-link hover:underline">
              Tester
            </button>
          )}
        </div>
      </div>
      <Toggle on={enabled} onClick={toggle} disabled={busy} />
    </div>
  );
}

/** Compte connecté : déconnexion puis retour à la page de connexion pour se connecter avec un autre compte. */
/**
 * Alertes « commentaire haineux » : chacun choisit ses canaux ; les admins choisissent en plus qui
 * prévenir (en plus d'eux-mêmes et de l'auteur de la publication, toujours prévenus). Section
 * visible seulement des personnes concernées : administrateurs et super users, personnes désignées
 * ici, et celles qui ont accès au centre de publication (auteurs des publications).
 */
/**
 * Notifications par application : pour chaque catégorie, e-mail et/ou push (notificationPrefs.ts).
 * La notification reste toujours dans le board ; les interrupteurs généraux ci-dessus restent prioritaires.
 */
export function NotificationChannelsSection({ notif: shared }: { notif?: ReturnType<typeof useNotificationPreferences> }) {
  // Paramètres mobiles : pas de préférences déjà chargées, la section charge les siennes.
  const own = useNotificationPreferences();
  const notif = shared ?? own;
  const role = useUserRole();
  const isAdmin = role.isAdmin || role.isSuperUser;
  const rows = NOTIFICATION_CATEGORIES.filter((c) => !c.adminOnly || isAdmin);
  const channelButton = (key: NotificationCategory, channel: Channel, on: boolean, disabledGlobally: boolean) => (
    <button
      type="button"
      onClick={() => void notif.setChannel(key, channel, !on)}
      aria-pressed={on}
      title={disabledGlobally ? `${channel === "email" ? "E-mails" : "Push"} coupés dans les réglages généraux ci-dessus` : undefined}
      className={`flex w-[68px] items-center justify-center gap-1 rounded-[6px] px-2 py-1.5 text-xs font-semibold ${
        on && !disabledGlobally ? "bg-navy text-white" : on ? "bg-line text-ink-3" : "bg-card text-ink-4 hover:bg-hover"
      }`}
    >
      {channel === "email" ? <Mail size={12} /> : <Bell size={12} />} {channel === "email" ? "E-mail" : "Push"}
    </button>
  );
  return (
    <div className="mt-5">
      <div className="mb-2 font-mono text-[10px] tracking-[0.1em] text-ink-4 uppercase">Notifications par application</div>
      <div className="divide-y divide-line rounded-btn border border-line">
        {rows.map((row) => {
          const ch = channelsFor(notif.prefs, row.key);
          return (
            <div key={row.key} className="px-3 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-ink-2">{row.title}</div>
                  <div className="text-xs text-ink-4">{row.subtitle}</div>
                </div>
                <div className="flex shrink-0 gap-1 rounded-btn bg-subtle p-0.5">
                  {channelButton(row.key, "email", ch.email, !notif.notifyEmail)}
                  {channelButton(row.key, "push", ch.push, !notif.notifyPush)}
                </div>
              </div>
              {row.key === "frais_a_valider" && (ch.email || ch.push) && (
                <label className="mt-2 flex cursor-pointer items-center justify-between gap-3 text-xs text-ink-3">
                  <span>Au plus un rappel toutes les 12 h (les suivants restent dans le board)</span>
                  <Toggle on={isGrouped(notif.prefs)} onClick={() => void notif.setGrouped(!isGrouped(notif.prefs))} />
                </label>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-1.5 text-[11px] text-ink-4">
        Aucun des deux : la notification reste dans le board seulement. Les rappels d&rsquo;événements se règlent dans chaque événement.
      </p>
    </div>
  );
}

function HateAlertsSection({ notif }: { notif: ReturnType<typeof useNotificationPreferences> }) {
  const role = useUserRole();
  const { user } = useAuth();
  const visible = useVisibleModules();
  const isAdmin = role.isAdmin || role.isSuperUser;
  const [data, setData] = useState<Awaited<ReturnType<typeof getModerationRecipients>> | null>(null);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getModerationRecipients().then(setData);
  }, []);

  const concerned = isAdmin || (!!user && !!data?.ids.includes(user.id)) || !!visible?.has("audiovisuel");

  const toggleRecipient = async (id: string) => {
    if (!data) return;
    const ids = data.ids.includes(id) ? data.ids.filter((x) => x !== id) : [...data.ids, id];
    setData({ ...data, ids });
    setSaving(true);
    try {
      await setModerationRecipients(ids);
    } finally {
      setSaving(false);
    }
  };

  if (!concerned) return null;
  const q = query.trim().toLowerCase();
  const selected = data?.members.filter((m) => data.ids.includes(m.id)) ?? [];
  const matches = q ? (data?.members ?? []).filter((m) => !data!.ids.includes(m.id) && `${m.name} ${m.email ?? ""}`.toLowerCase().includes(q)).slice(0, 6) : [];

  return (
    <div className="mt-5">
      <div className="mb-2 font-mono text-[10px] tracking-[0.1em] text-ink-4 uppercase">Commentaires haineux</div>
      <div className="space-y-3 rounded-btn border border-line p-3">
        <p className="text-xs text-ink-4">
          Les commentaires de vos publications sont analysés automatiquement ; les commentaires haineux sont masqués et vous
          êtes alerté.
        </p>
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm font-semibold text-ink-2">Alerte par e-mail</div>
          <Toggle on={notif.hateAlertEmail} onClick={() => notif.setHateAlertEmail(!notif.hateAlertEmail)} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-ink-2">Alerte par notification</div>
            <div className="text-xs text-ink-4">Cloche et notification push de l&rsquo;application LGEF</div>
          </div>
          <Toggle on={notif.hateAlertPush} onClick={() => notif.setHateAlertPush(!notif.hateAlertPush)} />
        </div>

        {isAdmin && data && (
          <div className="space-y-2 border-t border-dashed border-line pt-3">
            <div className="text-sm font-semibold text-ink-2">Personnes prévenues en plus</div>
            <div className="text-xs text-ink-4">
              Les administrateurs et l&rsquo;auteur de la publication sont toujours prévenus.{saving ? " Enregistrement…" : ""}
            </div>
            {selected.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {selected.map((m) => (
                  <span key={m.id} className="flex items-center gap-1 rounded-full bg-sel-bg px-2 py-0.5 text-[11px] font-semibold text-link">
                    {m.name}
                    <button onClick={() => toggleRecipient(m.id)} className="hover:text-red">
                      <X size={10} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ajouter une personne (nom ou e-mail)…"
              className="w-full rounded-btn border border-line px-2.5 py-1.5 text-xs outline-none"
            />
            {matches.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  toggleRecipient(m.id);
                  setQuery("");
                }}
                className="block w-full truncate rounded-btn px-2 py-1 text-left text-xs text-ink-2 hover:bg-hover"
              >
                {m.name} <span className="text-ink-4">{m.email}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Circuits de notification (administrateurs) : qui reçoit les demandes de couverture — nouvelles
 * demandes, refus à réattribuer, acceptations (sql/2026-10-04_circuit_couverture_comite.sql).
 */
function NotificationCircuitsSection() {
  const role = useUserRole();
  const canManage = role.isAdmin || role.isSuperUser;
  const [data, setData] = useState<Awaited<ReturnType<typeof getCoverageReceivers>> | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (canManage) getCoverageReceivers().then(setData).catch(() => setError("Chargement impossible."));
  }, [canManage]);
  if (!canManage) return null;

  const save = async (ids: string[]) => {
    if (!data) return;
    setData({ ...data, ids });
    setError("");
    try {
      await setCoverageReceivers(ids);
    } catch {
      setError("Enregistrement impossible.");
    }
  };

  const q = query.trim().toLowerCase();
  const selected = data?.members.filter((m) => data.ids.includes(m.id)) ?? [];
  const matches = q && data ? data.members.filter((m) => !data.ids.includes(m.id) && `${m.name} ${m.email ?? ""}`.toLowerCase().includes(q)).slice(0, 6) : [];

  return (
    <div className="mt-5">
      <div className="mb-2 font-mono text-[10px] tracking-[0.1em] text-ink-4 uppercase">Circuits de notification</div>
      <div className="space-y-2 rounded-btn border border-line p-3">
        <div className="text-sm font-semibold text-ink-2">Demandes de couverture reçues par</div>
        <p className="text-xs text-ink-4">
          Nouvelles demandes, refus à réattribuer et acceptations. Le N+1 de la personne qui répond est toujours prévenu.
        </p>
        {selected.length === 0 && data && <p className="text-xs font-semibold text-warn">Personne : les nouvelles demandes ne sont signalées à personne.</p>}
        {selected.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {selected.map((m) => (
              <span key={m.id} className="flex items-center gap-1 rounded-full bg-sel-bg px-2 py-0.5 text-[11px] font-semibold text-link">
                {m.name}
                <button onClick={() => void save(data!.ids.filter((id) => id !== m.id))} className="hover:text-red" aria-label={`Retirer ${m.name}`}>
                  <X size={10} />
                </button>
              </span>
            ))}
          </div>
        )}
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ajouter une personne (nom ou e-mail)…"
          className="w-full rounded-btn border border-line px-2.5 py-1.5 text-xs outline-none"
        />
        {matches.map((m) => (
          <button
            key={m.id}
            onClick={() => {
              void save([...data!.ids, m.id]);
              setQuery("");
            }}
            className="block w-full truncate rounded-btn px-2 py-1 text-left text-xs text-ink-2 hover:bg-hover"
          >
            {m.name} <span className="text-ink-4">{m.email}</span>
          </button>
        ))}
        {error && <p className="text-xs font-semibold text-bad">{error}</p>}
      </div>
    </div>
  );
}

/** Administrateurs : comptes du board (rôle, statut, réseau photo, pôles) et demandes d'accès. */
function UsersSection() {
  const role = useUserRole();
  const canManage = role.isAdmin || role.isSuperUser;
  const [pending, setPending] = useState(0);
  const [open, setOpen] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);

  useEffect(() => {
    if (canManage) listAccessRequests().then(unwrap).then((r) => setPending(r.length)).catch(() => undefined);
  }, [canManage, open]);

  if (!canManage) return null;
  return (
    <div className="mt-5">
      <div className="mb-2 font-mono text-[10px] tracking-[0.1em] text-ink-4 uppercase">Utilisateurs</div>
      <button
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-btn border border-line p-3 text-left hover:bg-hover"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-btn bg-subtle text-ink-2">
          <Users size={15} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-ink">Gérer les utilisateurs</span>
          <span className="block text-xs text-ink-4">Rôle, service, N+1, statut, adresse, véhicule, pôles, demandes de compte</span>
        </span>
        {pending > 0 && <span className="shrink-0 rounded-full bg-red px-1.5 text-[10px] font-bold text-white">{pending}</span>}
      </button>
      <button
        onClick={() => setAccessOpen(true)}
        className="mt-2 flex w-full items-center gap-3 rounded-btn border border-line p-3 text-left hover:bg-hover"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-btn bg-subtle text-ink-2">
          <Lock size={15} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-ink">Accès aux modules</span>
          <span className="block text-xs text-ink-4">Qui voit chaque module : pôles, réseaux, rôles, exceptions</span>
        </span>
      </button>
      {open && <InShell><UsersAdminModal onClose={() => setOpen(false)} /></InShell>}
      {accessOpen && <InShell><ModuleAccessModal onClose={() => setAccessOpen(false)} /></InShell>}
    </div>
  );
}

/** Organisation : responsables de service, N+1 / N+2 et délégations — tout le monde (modification : administrateurs). */
function OrganisationSection() {
  const role = useUserRole();
  const [open, setOpen] = useState(false);
  const canManage = role.isAdmin || role.isSuperUser;
  return (
    <div className="mt-5">
      <div className="mb-2 font-mono text-[10px] tracking-[0.1em] text-ink-4 uppercase">Organisation</div>
      <button onClick={() => setOpen(true)} className="flex w-full items-center gap-3 rounded-btn border border-line p-3 text-left hover:bg-hover">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-btn bg-subtle text-ink-2">
          <Network size={15} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-ink">{canManage ? "Services, N+1 et délégations" : "Organisation et délégations"}</span>
          <span className="block text-xs text-ink-4">
            {canManage ? "Responsable de chaque service, à qui il rend compte, délégations" : "Qui est responsable de quoi, déléguer mes validations"}
          </span>
        </span>
      </button>
      {open && <InShell><OrganisationModal onClose={() => setOpen(false)} /></InShell>}
    </div>
  );
}

/** Calendrier : accord donné (ou non) à sa hiérarchie pour partager son agenda avec d'autres personnes. */
function CalendarConsentSection() {
  const [on, setOn] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getMyCalendarConsent()
      .then((r) => setOn(unwrap(r)))
      .catch(() => setOn(false));
  }, []);
  const toggle = async () => {
    if (on === null) return;
    const next = !on;
    setOn(next);
    setError(null);
    try {
      unwrap(await setMyCalendarConsent(next));
    } catch (e) {
      setOn(!next);
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
    }
  };
  return (
    <div className="mt-5">
      <div className="mb-2 font-mono text-[10px] tracking-[0.1em] text-ink-4 uppercase">Calendrier</div>
      <div className="rounded-btn border border-line p-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-ink-2">Ma hiérarchie peut partager mon agenda</div>
            <div className="text-xs text-ink-4">
              Votre N+1 (et au-dessus) voit déjà votre agenda. Avec votre accord, il peut aussi le partager avec d&rsquo;autres personnes ; vous êtes prévenu à chaque partage.
              Vos événements Perso restent toujours privés. Retirer l&rsquo;accord supprime les partages faits par votre hiérarchie.
            </div>
          </div>
          <Toggle on={!!on} onClick={() => void toggle()} />
        </div>
        {error && <p className="mt-2 text-xs text-bad">{error}</p>}
      </div>
    </div>
  );
}

/** Mon profil : photo, nom, adresse, véhicule de service, mot de passe. */
function MyProfileSection() {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-5">
      <div className="mb-2 font-mono text-[10px] tracking-[0.1em] text-ink-4 uppercase">Mon profil</div>
      <button onClick={() => setOpen(true)} className="flex w-full items-center gap-3 rounded-btn border border-line p-3 text-left hover:bg-hover">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-btn bg-subtle text-ink-2">
          <UserRound size={15} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-ink">Modifier mon profil</span>
          <span className="block text-xs text-ink-4">Photo, nom, adresse, véhicule de service, mot de passe</span>
        </span>
      </button>
      {open && <InShell><MyProfileModal onClose={() => setOpen(false)} /></InShell>}
    </div>
  );
}

function AccountSection() {
  const { user, logout } = useAuth();
  const [leaving, setLeaving] = useState(false);

  const handleLogout = async () => {
    setLeaving(true);
    try {
      await logout();
    } finally {
      // Rechargement complet : aucune donnée de l'ancien compte ne reste en mémoire.
      window.location.assign("/login");
    }
  };

  return (
    <div className="mt-5">
      <div className="mb-2 font-mono text-[10px] tracking-[0.1em] text-ink-4 uppercase">Compte</div>
      <div className="flex items-center justify-between gap-3 rounded-btn border border-line p-3">
        <div className="min-w-0">
          <div className="text-xs text-ink-4">Connecté en tant que</div>
          <div className="truncate text-sm font-semibold text-ink-2">{user?.email ?? "—"}</div>
        </div>
        <button
          onClick={handleLogout}
          disabled={leaving}
          className="flex shrink-0 items-center gap-1.5 rounded-btn border border-line px-2.5 py-1.5 text-xs font-semibold text-ink-2 hover:bg-hover disabled:opacity-50"
        >
          <LogOut size={13} />
          {leaving ? "Déconnexion…" : "Changer de compte"}
        </button>
      </div>
    </div>
  );
}

const gb = (bytes: number) => `${(bytes / 1024 ** 3).toLocaleString("fr-FR", { maximumFractionDigits: bytes < 10 * 1024 ** 3 ? 1 : 0 })} Go`;

/**
 * Espace du Drive du board (quota Google : Drive, Gmail et Photos partagés) et nettoyage automatique
 * des photos et vidéos publiées sur les réseaux depuis 7 jours.
 */
function BoardDriveUsage() {
  const [usage, setUsage] = useState<Awaited<ReturnType<typeof getBoardDriveUsage>> | undefined>(undefined);
  useEffect(() => {
    getBoardDriveUsage()
      .then(setUsage)
      .catch(() => setUsage(null));
  }, []);
  if (usage === undefined) return <div className="mt-2 h-10 animate-pulse rounded-btn bg-card" />;
  if (usage === null) return null;
  const pct = usage.limit ? Math.min(100, (usage.usage / usage.limit) * 100) : 0;
  return (
    <div className="mt-2 space-y-1.5 rounded-btn bg-card px-2.5 py-2">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold text-ink-2">Espace utilisé</span>
        <span className="font-mono text-ink-3">
          {gb(usage.usage)}
          {usage.limit ? ` / ${gb(usage.limit)}` : ""}
        </span>
      </div>
      {usage.limit && (
        <div className="h-1.5 overflow-hidden rounded-full bg-track">
          <div className={`h-full rounded-full ${pct > 90 ? "bg-red" : pct > 75 ? "bg-warn" : "bg-good"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
      <div className="text-[11px] text-ink-4">
        Drive {gb(usage.inDrive)} · corbeille {gb(usage.inTrash)} (vidée par Google après 30 jours)
      </div>
      <div className="text-[11px] text-ink-4">
        Photos et vidéos retirées du Drive 7 jours après leur publication sur les réseaux : {usage.purged} déjà retirée{usage.purged > 1 ? "s" : ""}
        {usage.toPurge > 0 ? `, ${usage.toPurge} au prochain passage (${gb(usage.toPurgeBytes)})` : ""}.
      </div>
    </div>
  );
}

/**
 * Comptes Google connectés (Mails, Agenda, GED…) : déconnexion et ajout d'un autre compte.
 * Les admins/super users y désignent aussi le compte qui reçoit les médias d'événements de tout le monde.
 */
function GoogleAccountsSection() {
  const role = useUserRole();
  const canManageDrive = role.isAdmin || role.isSuperUser;
  const [accounts, setAccounts] = useState<Awaited<ReturnType<typeof getMyConnectedAccounts>>>([]);
  const [boardAccountId, setBoardAccountIdState] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const [addingIcloud, setAddingIcloud] = useState(false);
  const reloadAccounts = () => getMyConnectedAccounts().then(setAccounts);
  useEffect(() => {
    void reloadAccounts();
  }, []);

  useEffect(() => {
    if (!canManageDrive) return;
    getBoardDriveAccountId().then(setBoardAccountIdState);
  }, [canManageDrive]);

  const googleAccounts = accounts.filter((a) => a.provider === "google");
  const icloudAccounts = accounts.filter((a) => a.provider === "icloud");

  const handleDisconnect = async (id: string, email: string) => {
    const isBoardDrive = boardAccountId === id;
    const message = isBoardDrive
      ? `Déconnecter ${email} ? C'est le Drive du board : les médias d'événements ne pourront plus y être envoyés tant qu'un autre compte n'est pas désigné.`
      : `Déconnecter ${email} du Board ?`;
    if (!window.confirm(message)) return;
    setBusyId(id);
    setError("");
    try {
      if (isBoardDrive) {
        await setBoardDriveAccount(null);
        setBoardAccountIdState(null);
      }
      await disconnectMyAccount(id);
      setAccounts((prev) => prev.filter((a) => a.id !== id));
    } catch {
      setError("La déconnexion a échoué. Réessayez.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSetBoardDrive = async (id: string) => {
    setBusyId(id);
    setError("");
    try {
      await setBoardDriveAccount(id);
      setBoardAccountIdState(id);
    } catch {
      setError("Impossible de définir ce compte comme Drive du board.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mt-5">
      <div className="mb-2 font-mono text-[10px] tracking-[0.1em] text-ink-4 uppercase">Comptes Google</div>
      <div className="space-y-2 rounded-btn border border-line p-3">
        {canManageDrive && (
          <p className="text-xs text-ink-4">
            Les médias uploadés sur les événements — par n&rsquo;importe qui — partent dans le compte marqué « Drive
            du board », dans un dossier « Médias ».
          </p>
        )}
        {googleAccounts.length === 0 && <p className="text-xs text-ink-4">Aucun compte Google connecté.</p>}
        {googleAccounts.map((a) => (
          <div key={a.id} className="rounded-btn bg-subtle px-2.5 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-sm text-ink-2">{a.email}</span>
              <button
                disabled={busyId !== null}
                onClick={() => handleDisconnect(a.id, a.email)}
                className="shrink-0 text-xs font-semibold text-bad hover:underline disabled:opacity-50"
              >
                {busyId === a.id ? "…" : "Déconnecter"}
              </button>
            </div>
            {canManageDrive && (
              <div className="mt-1">
                {boardAccountId === a.id ? (
                  <>
                    <span className="rounded-full bg-good-bg px-2 py-0.5 text-[10px] font-bold text-good">
                      Drive du board
                    </span>
                    <BoardDriveUsage />
                  </>
                ) : (
                  <button
                    disabled={busyId !== null}
                    onClick={() => handleSetBoardDrive(a.id)}
                    className="text-xs font-semibold text-link hover:underline disabled:opacity-50"
                  >
                    Définir comme Drive du board
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
        {error && <p className="text-xs font-semibold text-bad">{error}</p>}
        <a href="/api/oauth/google/start" className="block text-xs font-semibold text-link hover:underline">
          {googleAccounts.length === 0 ? "Connecter un compte Google" : "+ Connecter un autre compte Google"}
        </a>
      </div>

      {/* iCloud : mot de passe pour app, Mail et / ou Agenda (voir AddAccountModal). */}
      <div className="mb-2 mt-4 font-mono text-[10px] tracking-[0.1em] text-ink-4 uppercase">Comptes iCloud</div>
      <div className="space-y-2 rounded-btn border border-line p-3">
        {icloudAccounts.length === 0 && <p className="text-xs text-ink-4">Aucun compte iCloud connecté.</p>}
        {icloudAccounts.map((a) => (
          <div key={a.id} className="flex items-center justify-between gap-2 rounded-btn bg-subtle px-2.5 py-2">
            <span className="min-w-0">
              <span className="block truncate text-sm text-ink-2">{a.email}</span>
              <span className="block text-[11px] text-ink-4">
                {[a.scopes.includes("icloud:mail") && "Mail", a.scopes.includes("icloud:calendar") && "Agenda"].filter(Boolean).join(" · ")}
              </span>
            </span>
            <button
              disabled={busyId !== null}
              onClick={() => handleDisconnect(a.id, a.email)}
              className="shrink-0 text-xs font-semibold text-bad hover:underline disabled:opacity-50"
            >
              {busyId === a.id ? "…" : "Déconnecter"}
            </button>
          </div>
        ))}
        <button onClick={() => setAddingIcloud(true)} className="block text-xs font-semibold text-link hover:underline">
          {icloudAccounts.length === 0 ? "Connecter un compte iCloud" : "+ Connecter un autre compte iCloud"}
        </button>
        <p className="text-[11px] text-ink-4">Pour changer Mail / Agenda sur un compte, reconnectez-le avec la même adresse.</p>
      </div>
      {addingIcloud && <AddAccountModal initial="icloud" onClose={() => setAddingIcloud(false)} onConnected={() => void reloadAccounts()} />}
    </div>
  );
}

const WIDGET_ROWS: { key: keyof ContextPanelWidgets; title: string; subtitle: string }[] = [
  { key: "today", title: "Aujourd'hui", subtitle: "Les événements du jour à la Ligue" },
  { key: "cards", title: "Mes cartes", subtitle: "Cartes de l'Espace Team à traiter" },
  { key: "activity", title: "Activité", subtitle: "Vos dernières notifications" },
];

export function BoardSettingsModal({
  prefs,
  onUpdate,
  onUpdateWidgets,
  onClose,
}: {
  prefs: BoardPreferences;
  onUpdate: (partial: Partial<BoardPreferences>) => void;
  onUpdateWidgets: (partial: Partial<ContextPanelWidgets>) => void;
  onClose: () => void;
}) {
  const setNavStyle = (v: NavStyle) => onUpdate({ navStyle: v });
  const notif = useNotificationPreferences();

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div className="fixed right-4 top-[76px] z-50 max-h-[calc(100vh-92px)] w-[380px] max-w-[calc(100vw-32px)] overflow-y-auto overscroll-contain rounded-panel border border-line bg-card p-5 shadow-modal">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-btn bg-gradient-to-br from-navy to-red text-white">
              <Sparkles size={16} />
            </div>
            <div>
              <div className="text-sm font-extrabold text-ink">Paramètres du Board</div>
              <div className="text-xs text-ink-4">Propres à votre compte</div>
            </div>
          </div>
          <button onClick={onClose} className="text-ink-4 hover:text-ink">
            <X size={18} />
          </button>
        </div>

        <MyProfileSection />

        <div className="mt-5">
          <div className="mb-2 font-mono text-[10px] tracking-[0.1em] text-ink-4 uppercase">
            Navigation des applications
          </div>
          <div className="space-y-2">
            <button
              onClick={() => setNavStyle("rail")}
              className={`flex w-full items-center gap-3 rounded-btn border-2 px-3 py-2.5 text-left ${
                prefs.navStyle === "rail" ? "border-red" : "border-line"
              }`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-btn bg-subtle text-ink-2">
                <PanelLeft size={15} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">Rail latéral</span>
                <span className="block text-xs text-ink-4">Icônes à gauche, sections en pastilles</span>
              </span>
              {prefs.navStyle === "rail" && <span className="shrink-0 text-red">✓</span>}
            </button>
            <button
              onClick={() => setNavStyle("dock")}
              className={`flex w-full items-center gap-3 rounded-btn border-2 px-3 py-2.5 text-left ${
                prefs.navStyle === "dock" ? "border-red" : "border-line"
              }`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-btn bg-subtle text-ink-2">
                <LayoutGrid size={15} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">Dock en bas</span>
                <span className="block text-xs text-ink-4">Grandes icônes en bas de l&rsquo;écran</span>
              </span>
              {prefs.navStyle === "dock" && <span className="shrink-0 text-red">✓</span>}
            </button>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-2 font-mono text-[10px] tracking-[0.1em] text-ink-4 uppercase">Notifications</div>
          <div className="space-y-3 rounded-btn border border-line p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-ink-2">Programme de la journée par e-mail</div>
                <div className="text-xs text-ink-4">Chaque matin à 7 h : vos actions à faire et vos événements du jour</div>
              </div>
              <Toggle on={notif.dailyDigest} onClick={() => notif.setDailyDigest(!notif.dailyDigest)} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-ink-2">Notifications par e-mail</div>
                <div className="text-xs text-ink-4">Rappels et demandes envoyés aussi par e-mail</div>
              </div>
              <Toggle on={notif.notifyEmail} onClick={() => notif.setNotifyEmail(!notif.notifyEmail)} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-ink-2">Notifications push</div>
                <div className="text-xs text-ink-4">Sur l&rsquo;appli mobile et les ordinateurs activés ci-dessous</div>
              </div>
              <Toggle on={notif.notifyPush} onClick={() => notif.setNotifyPush(!notif.notifyPush)} />
            </div>
            <ComputerPushRow />
          </div>
        </div>

        <NotificationChannelsSection notif={notif} />

        <HateAlertsSection notif={notif} />

        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <div className="font-mono text-[10px] tracking-[0.1em] text-ink-4 uppercase">Récapitulatif</div>
            <button
              onClick={() => onUpdate({ contextPanelOpen: !prefs.contextPanelOpen })}
              className="text-xs font-semibold text-link hover:underline"
            >
              {prefs.contextPanelOpen ? "Masquer la colonne" : "Afficher la colonne"}
            </button>
          </div>
          <div className="space-y-3 rounded-btn border border-line p-3">
            {WIDGET_ROWS.map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-ink-2">{row.title}</div>
                  <div className="text-xs text-ink-4">{row.subtitle}</div>
                </div>
                <Toggle
                  on={prefs.contextPanelWidgets[row.key]}
                  onClick={() => onUpdateWidgets({ [row.key]: !prefs.contextPanelWidgets[row.key] })}
                />
              </div>
            ))}
          </div>
        </div>

        <CalendarConsentSection />

        <OrganisationSection />

        <UsersSection />

        <NotificationCircuitsSection />

        <GoogleAccountsSection />

        <AccountSection />
      </div>
    </>
  );
}
