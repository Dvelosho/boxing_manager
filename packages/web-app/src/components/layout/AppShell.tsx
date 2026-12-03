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
import { useEffect } from "react";

function MailLink({ highlight }: { highlight?: boolean }) {
  const unread = useManagerStore((s) => s.unreadMail());
  return (
    <NavLink
      to="/correo"
      className={({ isActive }) =>
        `touch-target relative flex items-center justify-center rounded-md px-2 ${
          isActive
            ? "bg-white/15 text-white"
            : highlight
              ? "animate-pulse bg-brand/30 text-white"
              : "text-white/80 hover:bg-white/10"
        }`
      }
      aria-label={unread > 0 ? `Correo (${unread} sin leer)` : "Correo"}
      data-testid="mail-link"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-6 w-6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden
      >
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
      </svg>
      {unread > 0 && (
        <span
          className="absolute right-0 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold leading-none text-white"
          data-testid="mail-unread"
        >
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </NavLink>
  );
}

export function AppShell() {
  const { user, logout } = useAuth();
  const gym = useManagerStore((s) => s.gym);
  const cash = useManagerStore((s) => s.gymState.cash);
  const tutorial = useManagerStore((s) => s.tutorial);
  const location = useLocation();
  const navigate = useNavigate();
  const inTutorial = tutorialActive(tutorial);
  const mailOnly =
    tutorial.status === "offered" || tutorial.phase === "offered";

  useEffect(() => {
    if (!inTutorial) return;
    if (!tutorialRouteAllowed(tutorial, location.pathname)) {
      navigate(mailOnly ? "/correo" : "/", { replace: true });
    }
  }, [inTutorial, tutorial, location.pathname, navigate, mailOnly]);

  return (
    <div className="app-shell mx-auto max-w-lg lg:max-w-none">
      <header className="app-header">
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
          <MailLink highlight={mailOnly} />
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

      <nav className="app-nav order-last lg:order-none" aria-label="Principal">
        {tutorialNavItems().map((item) => {
          const unlocked = isTutorialNavUnlocked(tutorial, item.unlockWhen);
          if (!unlocked) {
            return (
              <span
                key={item.to}
                className="nav-item cursor-not-allowed opacity-35"
                title={tutorialConfig.copy.navLocked}
                data-testid={`nav-locked-${item.mark}`}
                aria-disabled
              >
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-sm bg-white/10 font-display text-[10px] tracking-wide"
                  aria-hidden
                >
                  {item.mark}
                </span>
                {item.label}
              </span>
            );
          }
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `nav-item ${isActive ? "nav-item-active" : ""}`
              }
            >
              <span
                className="flex h-6 w-6 items-center justify-center rounded-sm bg-white/10 font-display text-[10px] tracking-wide"
                aria-hidden
              >
                {item.mark}
              </span>
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
