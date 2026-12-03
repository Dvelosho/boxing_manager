import { useEffect, useId, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  isTutorialNavUnlocked,
  tutorialActive,
  tutorialConfig,
  tutorialNavItems,
  tutorialRouteAllowed,
} from "@boxing-manager/sim-core/tutorial";
import { useAuth } from "../../auth/AuthContext";
import { formatMoney } from "../../data/economyLabels";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";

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
  onNavigate?: () => void;
};

function SideNavItem({
  to,
  label,
  mark,
  end,
  unlocked,
  highlight,
  unread = 0,
  onNavigate,
}: NavItemProps) {
  if (!unlocked) {
    return (
      <span
        className="nav-item cursor-not-allowed opacity-35"
        title={tutorialConfig.copy.navLocked}
        data-testid={`nav-locked-${mark}`}
        aria-disabled
      >
        <span
          className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-white/10 font-display text-[10px] tracking-wide"
          aria-hidden
        >
          {mark}
        </span>
        <span className="truncate">{label}</span>
      </span>
    );
  }

  const isMail = to === "/correo";

  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive }) =>
        `nav-item ${isActive ? "nav-item-active" : ""} ${
          highlight ? "animate-pulse bg-brand/30 text-white" : ""
        }`
      }
      aria-label={
        isMail && unread > 0 ? `Correo (${unread} sin leer)` : undefined
      }
      data-testid={isMail ? "mail-link" : undefined}
    >
      <span
        className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-white/10 font-display text-[10px] tracking-wide"
        aria-hidden
      >
        {mark}
        {isMail ? <MailBadge unread={unread} /> : null}
      </span>
      <span className="truncate">{label}</span>
    </NavLink>
  );
}

export function AppShell() {
  const { user, logout } = useAuth();
  const gym = useManagerStore((s) => s.gym);
  const cash = useManagerStore((s) => s.gymState.cash);
  const tutorial = useManagerStore((s) => s.tutorial);
  const unread = useManagerStore((s) => s.unreadMail());
  const location = useLocation();
  const navigate = useNavigate();
  const inTutorial = tutorialActive(tutorial);
  const mailOnly =
    tutorial.status === "offered" || tutorial.phase === "offered";
  const [menuOpen, setMenuOpen] = useState(false);
  const menuTitleId = useId();

  useEffect(() => {
    if (!inTutorial) return;
    if (!tutorialRouteAllowed(tutorial, location.pathname)) {
      navigate(mailOnly ? "/correo" : "/", { replace: true });
    }
  }, [inTutorial, tutorial, location.pathname, navigate, mailOnly]);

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

  return (
    <div className="app-shell mx-auto max-w-lg lg:max-w-none">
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
          <svg
            viewBox="0 0 24 24"
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden
          >
            {menuOpen ? (
              <path d="M6 6l12 12M18 6 6 18" />
            ) : (
              <>
                <path d="M4 7h16" />
                <path d="M4 12h16" />
                <path d="M4 17h16" />
              </>
            )}
          </svg>
        </Button>
        <div className="min-w-0">
          <div className="font-display text-xl tracking-wide text-brand">
            Boxing Manager
          </div>
          {gym && (
            <p className="truncate text-xs text-[var(--color-muted)]">
              {gym.name} · {gym.city}
            </p>
          )}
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
          <p
            className={`font-display text-sm tabular-nums ${cash < 0 ? "text-red-300" : "text-white"}`}
            data-testid="header-cash"
            title="Caja del manager"
          >
            {formatMoney(cash)}
          </p>
          <span className="hidden max-w-[9rem] truncate text-xs text-[var(--color-muted)] xs:inline">
            {user?.displayName || user?.email}
          </span>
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
      >
        <div className="flex h-14 shrink-0 items-center border-b border-white/10 px-4 lg:hidden">
          <h2 id={menuTitleId} className="font-display text-lg">
            Menú
          </h2>
        </div>
        <nav
          className="app-nav"
          aria-label="Principal"
          data-testid="app-sidebar"
        >
          {tutorialNavItems().map((item) => {
            const unlocked = isTutorialNavUnlocked(tutorial, item.unlockWhen);
            return (
              <SideNavItem
                key={item.to}
                to={item.to}
                label={item.label}
                mark={item.mark}
                end={item.end}
                unlocked={unlocked}
                highlight={mailOnly && item.to === "/correo"}
                unread={item.to === "/correo" ? unread : 0}
                onNavigate={() => setMenuOpen(false)}
              />
            );
          })}
        </nav>
      </aside>

      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
