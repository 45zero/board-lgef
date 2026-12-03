"use client";

import { useAppLabel } from "@/hooks/board/useFraisFlavor";
import { useState } from "react";
import Image from "next/image";
import { Moon, Sun, ChevronRight, Settings, Lock } from "lucide-react";
import { NotificationBell } from "@/components/board/live/NotificationBell";
import { SupportButton } from "@/components/board/support/SupportButton";
import { QuickDrop } from "@/components/board/dashboard/QuickDrop";
import { GlobalSearch } from "@/components/board/search/GlobalSearch";
import type { BoardApp } from "@/lib/board/tokens";
import type { Theme } from "./BoardShell";
import { MyProfileModal } from "@/components/board/profile/MyProfileModal";
import { useCurrentProfile } from "@/hooks/board/useCurrentProfile";

export function TopBar({
  currentApp,
  theme,
  onToggleTheme,
  onOpenSettings,
  onOpenModuleAccess,
  onNavigate,
  brand = true,
}: {
  /** Logo et nom dans la barre ; false quand le rail (qui monte jusqu'en haut) les porte déjà. */
  brand?: boolean;
  currentApp: BoardApp;
  theme: Theme;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  /** Administrateurs : régler qui voit le module ouvert. */
  onOpenModuleAccess?: () => void;
  /** Ouvre un module (recherche globale). */
  onNavigate?: (app: string) => void;
}) {
  const { name, initials, avatarUrl } = useCurrentProfile();
  const [profileOpen, setProfileOpen] = useState(false);
  const { label: appLabel, kicker: appKicker } = useAppLabel()(currentApp);

  return (
    <>
      {/* relative z-40 : le backdrop-blur crée un contexte d'empilement — sans z-index, le volet des notifications passerait sous le contenu. */}
      <header className={`relative z-40 flex h-[62px] shrink-0 items-center gap-3 ${brand ? "mx-4 mt-4 rounded-btn border border-line bg-card/80 px-4 shadow-bar backdrop-blur" : "mt-2 px-4"}`}>
        {brand && (
        <div className="flex items-center gap-2">
          <Image src="/lgef-logo.png" alt="Ligue Grand Est de Football" width={34} height={34} className="rounded-lg" />

          <div className="leading-tight">
            <div className="text-sm font-extrabold text-ink">Board LGEF</div>
            <div className="font-mono text-[9px] tracking-[0.12em] text-ink-4 uppercase">
              Espace de travail
            </div>
          </div>
        </div>
        )}

        <div className="soft-surface flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[11px] font-bold uppercase tracking-wide text-ink-2">
          <span className="h-1.5 w-1.5 rounded-full bg-good" />
          {appLabel}
          <ChevronRight size={11} className="text-ink-4" />
          <span className="text-ink-3">{appKicker}</span>
          {onOpenModuleAccess && (
            <button
              onClick={onOpenModuleAccess}
              title={`Qui voit « ${appLabel} »`}
              aria-label={`Accès au module ${appLabel}`}
              className="ml-1 rounded-full p-0.5 text-ink-4 hover:bg-hover hover:text-ink"
            >
              <Lock size={11} />
            </button>
          )}
        </div>

        <GlobalSearch onNavigate={onNavigate} />

        <QuickDrop />

        <SupportButton app={currentApp.id} />

        <NotificationBell />

        <button
          type="button"
          onClick={onToggleTheme}
          className="soft-surface flex h-10 w-10 items-center justify-center rounded-full text-ink-2 hover:text-ink"
          aria-label="Changer de thème"
        >
          {theme === "light" ? <Moon size={17} strokeWidth={1.75} /> : <Sun size={17} strokeWidth={1.75} />}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="soft-surface flex h-10 w-10 items-center justify-center rounded-full text-ink-2 hover:text-ink"
          aria-label="Paramètres du board"
        >
          <Settings size={17} strokeWidth={1.75} />
        </button>

        <button type="button" onClick={() => setProfileOpen(true)} className="soft-surface flex h-10 items-center gap-2 rounded-full pr-3 pl-0.5 hover:text-ink" title="Mon profil">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- photo du bucket Supabase, domaine non déclaré à next/image
            <img src={avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-red text-xs font-bold text-white">{initials || "?"}</span>
          )}
          {name && <span className="hidden text-sm font-semibold text-ink-2 lg:inline">{name}</span>}
        </button>
      </header>
      {/* Hors du header : son backdrop-blur piégerait la fenêtre (position fixed). */}
      {profileOpen && <MyProfileModal onClose={() => setProfileOpen(false)} />}
    </>
  );
}
