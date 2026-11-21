import { useEffect, useState, useTransition } from "react";
import { fetchDashboard, shiftIsoDate } from "../api";
import type { DashboardPayload } from "../types";
import { GymHero } from "./GymHero";
import { WeekCalendar } from "./WeekCalendar";

type Status = "loading" | "ready" | "error" | "auth";

export function DashboardApp() {
  const [payload, setPayload] = useState<DashboardPayload | null>(null);
  const [weekStart, setWeekStart] = useState<string | undefined>(undefined);
  const [status, setStatus] = useState<Status>("loading");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    fetchDashboard(weekStart)
      .then((data) => {
        if (cancelled) return;
        startTransition(() => {
          setPayload(data);
          setStatus("ready");
        });
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setStatus(err.message === "auth" ? "auth" : "error");
      });
    return () => {
      cancelled = true;
    };
  }, [weekStart]);

  if (status === "auth") {
    return (
      <div className="dash-island dash-island--msg">
        <p>
          Sesión requerida. <a href="/accounts/login/">Inicia sesión</a> para ver el
          panel.
        </p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="dash-island dash-island--msg">
        <p>No se pudo cargar el calendario. Recarga la página.</p>
      </div>
    );
  }

  if (!payload || status === "loading") {
    return (
      <div className="dash-island dash-island--msg" aria-busy="true">
        <p>Cargando panel…</p>
      </div>
    );
  }

  return (
    <div className={`dash-island${pending ? " is-pending" : ""}`}>
      <GymHero gym={payload.gym} />
      <WeekCalendar
        days={payload.days}
        weekStart={payload.week_start}
        weekEnd={payload.week_end}
        onPrevWeek={() => setWeekStart(shiftIsoDate(payload.week_start, -7))}
        onNextWeek={() => setWeekStart(shiftIsoDate(payload.week_start, 7))}
        onThisWeek={() => setWeekStart(undefined)}
      />
    </div>
  );
}
