import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";

const NAV: { to: string; label: string; mark: string; end?: boolean }[] = [
  { to: "/", label: "Inicio", mark: "I", end: true },
  { to: "/boxeadores", label: "Boxeadores", mark: "B" },
  { to: "/entrenamiento", label: "Entrenar", mark: "E" },
  { to: "/patrocinadores", label: "Patrocinio", mark: "$" },
  { to: "/evento/nuevo", label: "Pelea", mark: "P" },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const gym = useManagerStore((s) => s.gym);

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
        </div>
        <div className="ml-auto flex items-center gap-2">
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
        {NAV.map((item) => (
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
        ))}
      </nav>

      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
