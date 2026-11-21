import type { BoxerProfilePayload } from "./boxerTypes";

function csrfToken(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export async function fetchBoxerProfile(boxerId: number): Promise<BoxerProfilePayload> {
  const headers: HeadersInit = {
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
  };
  const token = csrfToken();
  if (token) headers["X-CSRFToken"] = token;

  const response = await fetch(`/api/boxers/${boxerId}/`, {
    credentials: "same-origin",
    headers,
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
