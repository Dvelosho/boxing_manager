/**
 * Pure helpers for reportGym callable.
 */
import {
  isAllowedReportReason,
  moderationConfig,
} from "@boxing-manager/sim-core/moderation";
import { isNpcSocialGymId } from "@boxing-manager/sim-core/social";
import { serverDateIso } from "@boxing-manager/sim-core/serverTime";

export type ReportGymRequest = {
  targetGymId: string;
  reason: string;
  note?: string;
};

export function dayKeyForReports(now: Date = new Date()): string {
  return serverDateIso(now);
}

export function reportDocId(input: {
  dayKey: string;
  reporterUid: string;
  targetGymId: string;
}): string {
  return `${input.dayKey}_${input.reporterUid}_${input.targetGymId}`;
}

export function reportRateLimitPath(
  reporterUid: string,
  dayKey: string,
): string {
  return `rateLimits/${reporterUid}/reports/${dayKey}`;
}

export function validateReportGymRequest(
  input: ReportGymRequest,
  reporterUid: string,
): string | null {
  const target = input.targetGymId?.trim() ?? "";
  const reason = input.reason?.trim() ?? "";
  if (!reporterUid) return "Debes iniciar sesión";
  if (!target || target.length > 64) return "Gym inválido";
  if (isNpcSocialGymId(target)) {
    return "No se pueden reportar gyms de relleno";
  }
  if (!isAllowedReportReason(reason)) {
    return "Motivo de reporte no válido";
  }
  const note = input.note?.trim() ?? "";
  if (note.length > 280) {
    return "La nota no puede superar 280 caracteres";
  }
  return null;
}

export function maxReportsPerDay(): number {
  return moderationConfig.reports.maxPerDay;
}
