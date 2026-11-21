import type { BoxerProfilePayload, BoxerStylePatch } from "./boxerTypes";

function csrfToken(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
  if (match) return decodeURIComponent(match[1]);
  const root = document.getElementById("react-boxer-profile-root");
  const fromDom = root?.dataset.csrf;
  return fromDom || null;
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

export async function fetchBoxerProfile(boxerId: number): Promise<BoxerProfilePayload> {
  const response = await fetch(`/api/boxers/${boxerId}/`, {
    credentials: "same-origin",
    headers: authHeaders(),
  });
  if (response.status === 401 || response.status === 403) {
    throw new Error("auth");
  }
  if (response.status === 404) {
    throw new Error("not_found");
  }
  if (!response.ok) {
    throw new Error(`boxer_api_${response.status}`);
  }
  return (await response.json()) as BoxerProfilePayload;
}

export async function saveBoxerStyle(
  boxerId: number,
  patch: BoxerStylePatch,
): Promise<BoxerProfilePayload> {
  const response = await fetch(`/api/boxers/${boxerId}/`, {
    method: "PATCH",
    credentials: "same-origin",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(patch),
  });
  if (response.status === 401 || response.status === 403) {
    throw new Error("auth");
  }
  if (response.status === 404) {
    throw new Error("not_found");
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
  if (!response.ok) {
    throw new Error(`boxer_api_${response.status}`);
  }
  return (await response.json()) as BoxerProfilePayload;
}
