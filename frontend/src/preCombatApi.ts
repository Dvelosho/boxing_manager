import type { PreCombatConfirmBody, PreCombatConfig, PreCombatPayload } from "./preCombatTypes";

function csrfToken(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
  if (match) return decodeURIComponent(match[1]);
  const root = document.getElementById("react-precombat-root");
  return root?.dataset.csrf || null;
}

function authHeaders(extra?: HeadersInit): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
  };
  const token = csrfToken();
  if (token) headers["X-CSRFToken"] = token;
  return { ...headers, ...extra };
}

export async function fetchPreCombat(matchId: number): Promise<PreCombatPayload> {
  const response = await fetch(`/api/matches/${matchId}/precombat/`, {
    credentials: "same-origin",
    headers: authHeaders(),
  });
  if (response.status === 401 || response.status === 403) throw new Error("auth");
  if (response.status === 404) throw new Error("not_found");
  if (!response.ok) throw new Error(`precombat_api_${response.status}`);
  return (await response.json()) as PreCombatPayload;
}

export async function confirmPreCombat(
  matchId: number,
  body: PreCombatConfirmBody,
): Promise<PreCombatConfig> {
  const response = await fetch(`/api/matches/${matchId}/precombat/`, {
    method: "POST",
    credentials: "same-origin",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });
  if (response.status === 401 || response.status === 403) throw new Error("auth");
  if (response.status === 404) throw new Error("not_found");
  if (response.status === 409) {
    const data = (await response.json()) as { config?: PreCombatConfig };
    if (data.config) return data.config;
    throw new Error("already_configured");
  }
  if (response.status === 400) {
    const data = (await response.json().catch(() => ({}))) as {
      errors?: Record<string, string[]>;
      detail?: string;
    };
    const first = data.errors
      ? Object.values(data.errors).flat()[0]
      : data.detail;
    throw new Error(first || "validation_error");
  }
  if (!response.ok) throw new Error(`precombat_api_${response.status}`);
  const data = (await response.json()) as { config: PreCombatConfig };
  return data.config;
}
