/**
 * Basic gym-name moderation (denylist ES/LATAM + normalization).
 * Shared by web-app and Cloud Functions.
 */
import { z } from "zod";
import moderationJson from "../data/moderation.json" with { type: "json" };

const ModerationConfigSchema = z.object({
  version: z.string(),
  gymName: z.object({
    minLength: z.number().int().positive(),
    maxLength: z.number().int().positive(),
    denylist: z.array(z.string().min(1)).min(1),
  }),
  reports: z.object({
    maxPerDay: z.number().int().positive(),
    reasons: z.array(z.string().min(1)).min(1),
  }),
});

export type ModerationConfig = z.infer<typeof ModerationConfigSchema>;

export const moderationConfig: ModerationConfig =
  ModerationConfigSchema.parse(moderationJson);

/** Strip accents / collapse whitespace for comparison and nameNormalized. */
export function normalizeGymName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/** Collapse punctuation/leet-ish separators so "p.u.t.a" still matches. */
function compactForDenylist(normalized: string): string {
  return normalized.replace(/[^a-z0-9áéíóúüñ\s]/gi, "").replace(/\s+/g, " ");
}

function denylistHit(normalized: string): string | null {
  const compact = compactForDenylist(normalized);
  for (const raw of moderationConfig.gymName.denylist) {
    const term = normalizeGymName(raw);
    if (!term) continue;
    if (compact === term) return raw;
    // Whole-word / phrase boundary on spaces.
    const re = new RegExp(
      `(^|\\s)${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s|$)`,
      "i",
    );
    if (re.test(compact)) return raw;
  }
  return null;
}

export type GymNameValidation =
  | { ok: true; name: string; nameNormalized: string }
  | { ok: false; reason: string };

/**
 * Validate a gym display name for create/rename (client + server).
 * Trims and enforces length / denylist on the normalized form.
 */
export function validateGymName(raw: string): GymNameValidation {
  const name = raw.trim().replace(/\s+/g, " ");
  const { minLength, maxLength } = moderationConfig.gymName;
  if (name.length < minLength) {
    return {
      ok: false,
      reason: `El nombre debe tener al menos ${minLength} caracteres`,
    };
  }
  if (name.length > maxLength) {
    return {
      ok: false,
      reason: `El nombre no puede superar ${maxLength} caracteres`,
    };
  }
  const nameNormalized = normalizeGymName(name);
  if (!nameNormalized) {
    return { ok: false, reason: "Nombre de gym inválido" };
  }
  const hit = denylistHit(nameNormalized);
  if (hit) {
    return {
      ok: false,
      reason: "Ese nombre no está permitido. Elige otro.",
    };
  }
  return { ok: true, name, nameNormalized };
}

export type ReportReason = string;

export function isAllowedReportReason(reason: string): boolean {
  return moderationConfig.reports.reasons.includes(reason);
}

export function reportReasonLabel(reason: string): string {
  switch (reason) {
    case "nombre_ofensivo":
      return "Nombre ofensivo";
    case "spam":
      return "Spam o publicidad";
    case "suplantacion":
      return "Suplantación";
    case "otro":
      return "Otro";
    default:
      return reason;
  }
}
