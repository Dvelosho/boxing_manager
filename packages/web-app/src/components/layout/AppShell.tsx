import { useEffect, useId, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  isTutorialNavUnlocked,
  tutorialActive,
  tutorialConfig,
  tutorialNavItems,
  tutorialNavTarget,
  tutorialRouteAllowed,
} from "@boxing-manager/sim-core/tutorial";
import { useAuth } from "../../auth/AuthContext";
import { formatMoney, formatPopularity } from "../../data/economyLabels";
import { scoutNavStatus } from "../../data/scoutLabels";
import { useServerClock } from "../../hooks/useServerClock";
import { useManagerStore } from "../../stores/managerStore";
import { AppLogo } from "../common/AppLogo";
import { Button } from "../common/Button";
import { GymLogoMark } from "../gym/GymLogoMark";

/**
 * Primary tabs on mobile. Full catalog stays in the drawer. No fight tab:
 * fights are only entered through Social → categoría → Eventos.
 */
const BOTTOM_NAV_PATHS = [
  "/",
  "/entrenamiento",
  "/boxeadores",
  "/finanzas",
  "/tienda",
] as const;

const SIDEBAR_COLLAPSED_KEY = "bm-sidebar-collapsed";

function MailBadge({ unread }: { unread: number }) {
  if (unread <= 0) return null;
  return (
    <span
      className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold leading-none text-white"
      data-testid="mail-unread"
    >
      {unread > 9 ? "9+" : unread}
    </span>
  );
}

type NavItemProps = {
  to: string;
  label: string;
  mark: string;
  end?: boolean;
  unlocked: boolean;
  highlight?: boolean;
  unread?: number;
  status?: string;
  layout: "side" | "bottom";
  onNavigate?: () => void;
};

function NavItem({
  to,
  label,
  mark,
  end,
  unlocked,
  highlight,
  unread = 0,
  status,
  layout,
  onNavigate,
}: NavItemProps) {
  const isMail = to === "/correo";
  const isScout = to === "/ojeador";
  const markClass =
    layout === "side"
      ? "relative flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-white/10 font-display text-[10px] tracking-wide"
      : "relative flex h-6 w-6 items-center justify-center rounded-sm bg-white/10 font-display text-[10px] tracking-wide";
  const labelBlock = (
    <span
      className={
        layout === "side"
          ? "flex min-w-0 flex-col leading-tight"
          : "flex flex-col items-center leading-tight"
      }
    >
      <span className={layout === "side" ? "truncate" : undefined}>{label}</span>
      {status ? (
        <span
          className="truncate text-[10px] font-normal text-[var(--color-muted)]"
          data-testid={
            layout === "side" ? "nav-ojeador-status" : "nav-bottom-ojeador-status"
          }
        >
          {status}
        </span>
      ) : null}
    </span>
  );

  if (!unlocked) {
    return (
      <span
        className={`nav-item cursor-not-allowed opacity-35 ${
          layout === "bottom" ? "nav-item-bottom" : "nav-item-side"
        }`}
        title={tutorialConfig.copy.navLocked}
        data-testid={
          layout === "side" ? `nav-locked-${mark}` : `nav-bottom-locked-${mark}`
        }
        aria-disabled
      >
        <span className={markClass} aria-hidden>
          {mark}
        </span>
        {labelBlock}
      </span>
    );
  }

  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive }) =>
        `nav-item ${layout === "bottom" ? "nav-item-bottom" : "nav-item-side"} ${
          isActive ? "nav-item-active" : ""
        } ${highlight ? "animate-pulse bg-brand/30 text-white" : ""}`
      }
      aria-label={
        isMail && unread > 0
          ? `Correo (${unread} sin leer)`
          : isScout && status
            ? `Ojeador (${status})`
            : undefined
      }
      data-testid={isMail ? "mail-link" : isScout ? "nav-ojeador" : undefined}
    >
      <span className={markClass} aria-hidden>
        {mark}
        {isMail ? <MailBadge unread={unread} /> : null}
      </span>
      {labelBlock}
    </NavLink>
  );
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden
    >
      {open ? (
        <path d="M6 6l12 12M18 6 6 18" />
      ) : (
        <>
          <path d="M4 7h16" />
          <path d="M4 12h16" />
          <path d="M4 17h16" />
        </>
      )}
    </svg>
  );
}

function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function AppShell() {
  const { logout } = useAuth();
  const cash = useManagerStore((s) => s.gymState.cash);
  const fame = useManagerStore((s) => s.gymState.popularity);
  const gym = useManagerStore((s) => s.gym);
  const tutorial = useManagerStore((s) => s.tutorial);
  const unread = useManagerStore((s) => s.unreadMail());
  const scoutMissions = useManagerStore((s) => s.scouting.missions.length);
  const scoutStatus = scoutNavStatus(scoutMissions);
  const location = useLocation();
  const navigate = useNavigate();
  const inTutorial = tutorialActive(tutorial);
  const mailOnly =
    tutorial.status === "offered" || tutorial.phase === "offered";
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsed);
  const serverClock = useServerClock();
  const cloudDailyEnrollment = useManagerStore((s) => s.cloudDailyEnrollment);
  const syncCloudDailyBand = useManagerStore((s) => s.syncCloudDailyBand);
  const menuTitleId = useId();
  const allNavItems = tutorialNavItems();
  const bottomItems = BOTTOM_NAV_PATHS.map(
    (path) => allNavItems.find((item) => item.to === path)!,
  );

  useEffect(() => {
    if (!inTutorial) return;
    if (!tutorialRouteAllowed(tutorial, location.pathname)) {
      navigate(mailOnly ? "/correo" : "/", { replace: true });
    }
  }, [inTutorial, tutorial, location.pathname, navigate, mailOnly]);

  useEffect(() => {
    if (!cloudDailyEnrollment) return;
    void syncCloudDailyBand();
    const t = window.setInterval(() => {
      void syncCloudDailyBand();
    }, 15_000);
    return () => window.clearInterval(t);
  }, [cloudDailyEnrollment, syncCloudDailyBand]);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        /* ignore quota / private mode */
      }
      return next;
    });
  };

  return (
    <div
      className={`app-shell mx-auto max-w-lg lg:max-w-none ${
        sidebarCollapsed ? "sidebar-collapsed" : ""
      }`}
      data-testid="app-shell"
    >
      <header className="app-header">
        <Button
          variant="ghost"
          className="mr-2 !min-h-touch !min-w-touch shrink-0 px-2 lg:hidden"
          aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={menuOpen}
          aria-controls="app-side-drawer"
          data-testid="menu-toggle"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <MenuIcon open={menuOpen} />
        </Button>
        <Button
          variant="ghost"
          className="mr-2 !min-h-touch !min-w-touch hidden shrink-0 px-2 lg:inline-flex"
          aria-label={
            sidebarCollapsed ? "Mostrar menú lateral" : "Ocultar menú lateral"
          }
          aria-expanded={!sidebarCollapsed}
          aria-controls="app-side-drawer"
          data-testid="sidebar-toggle"
          onClick={toggleSidebarCollapsed}
        >
          <MenuIcon open={!sidebarCollapsed} />
        </Button>
        <div className="min-w-0">
          <AppLogo
            variant="horizontal"
            className={`block w-auto max-w-full ${mailOnly ? "h-5" : "h-7 sm:h-9"}`}
          />
          
          {mailOnly && (
            <p
              className="mt-0.5 text-[11px] text-amber-200"
              data-testid="tutorial-header-mail-tip"
            >
              {tutorialConfig.copy.headerMailTip}
            </p>
          )}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {gym && (
            <GymLogoMark
              logo={gym.logo}
              logoUrl={gym.logoUrl}
              fallbackId={gym.id}
              size="sm"
              className="!h-8 !w-8"
              testId="header-gym-logo"
              label={gym.name}
            />
          )}
          <div className="flex flex-col items-end leading-tight">
            <p
              className={`font-display text-sm tabular-nums ${cash < 0 ? "text-red-300" : "text-emerald-400"}`}
              data-testid="header-cash"
              title="Caja del manager"
            >
              {formatMoney(cash)}
            </p>
            <p
              className="flex items-baseline gap-1 text-xs tabular-nums text-fame"
              data-testid="header-fame"
              title="Fama"
              aria-label={`Fama ${formatPopularity(fame)}`}
            >
              <span className="font-fame text-base italic leading-none" aria-hidden="true">
                F
              </span>
              <span className="font-display">{formatPopularity(fame)}</span>
            </p>
            <p
              className="text-[10px] tabular-nums text-[var(--color-muted)]"
              data-testid="header-server-clock"
              title={
                serverClock.status === "ready" || serverClock.status === "local"
                  ? `Hoy en el servidor (${serverClock.tz}) · ${serverClock.dateIso}`
                  : serverClock.status === "syncing"
                    ? "Sincronizando hora del servidor…"
                    : serverClock.error ??
                      "Sin hora de servidor (velada bloqueada hasta sincronizar)"
              }
              aria-label={
                serverClock.gatesReady
                  ? `Hora del servidor ${serverClock.hm}`
                  : "Hora del servidor no disponible"
              }
              data-clock-status={serverClock.status}
            >
              {serverClock.gatesReady ? serverClock.hm : "—:—"}
            </p>
          </div>
          <Button
            variant="ghost"
            className="min-h-touch px-2 text-xs"
            onClick={() => void logout()}
          >
            Salir
          </Button>
        </div>
      </header>

      {menuOpen && (
        <div
          className="app-drawer-backdrop lg:hidden"
          data-testid="menu-backdrop"
          onClick={() => setMenuOpen(false)}
          aria-hidden
        />
      )}

      <aside
        id="app-side-drawer"
        className={`app-sidebar ${menuOpen ? "is-open" : ""}`}
        data-testid="menu-drawer"
        aria-labelledby={menuTitleId}
        aria-hidden={sidebarCollapsed && !menuOpen ? true : undefined}
      >
        <div className="flex h-14 shrink-0 items-center border-b border-white/10 px-4 lg:hidden">
          <h2 id={menuTitleId} className="font-display text-lg">
            Menú
          </h2>
        </div>
        <nav
          className="app-side-nav"
          aria-label="Secciones"
          data-testid="app-sidebar"
        >
          {allNavItems.map((item) => {
            const unlocked = isTutorialNavUnlocked(tutorial, item.unlockWhen);
            return (
              <NavItem
                key={`side-${item.to}`}
                to={tutorialNavTarget(tutorial, item)}
                label={item.label}
                mark={item.mark}
                end={item.end}
                unlocked={unlocked}
                highlight={mailOnly && item.to === "/correo"}
                unread={item.to === "/correo" ? unread : 0}
                status={item.to === "/ojeador" ? scoutStatus : undefined}
                layout="side"
                onNavigate={() => setMenuOpen(false)}
              />
            );
          })}
        </nav>
      </aside>

      <main className="app-main">
        <Outlet />
      </main>

      <nav
        className="app-bottom-nav lg:hidden"
        aria-label="Principal"
        data-testid="app-bottom-nav"
      >
        {bottomItems.map((item) => {
          const unlocked = isTutorialNavUnlocked(tutorial, item.unlockWhen);
          return (
            <NavItem
              key={`bottom-${item.to}`}
              to={tutorialNavTarget(tutorial, item)}
              label={item.label}
              mark={item.mark}
              end={item.end}
              unlocked={unlocked}
              layout="bottom"
            />
          );
        })}
      </nav>
    </div>
  );
}
