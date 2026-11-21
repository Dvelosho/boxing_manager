import type { DashboardPayload } from "./types";

function csrfToken(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export async function fetchDashboard(weekStart?: string): Promise<DashboardPayload> {
  const params = new URLSearchParams();
  if (weekStart) params.set("week_start", weekStart);
  const qs = params.toString();
  const url = qs ? `/api/dashboard/?${qs}` : "/api/dashboard/";
  const headers: HeadersInit = {
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
  };
  const token = csrfToken();
  if (token) headers["X-CSRFToken"] = token;

  const response = await fetch(url, {
    credentials: "same-origin",
    headers,
  });
  if (response.status === 401 || response.status === 403) {
    throw new Error("auth");
  }
  if (!response.ok) {
    throw new Error(`dashboard_api_${response.status}`);
  }
  return (await response.json()) as DashboardPayload;
}

/** Shift an ISO date (YYYY-MM-DD) by N days without timezone surprises. */
export function shiftIsoDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}
