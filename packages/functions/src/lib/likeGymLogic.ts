/**
 * Pure helpers for the likeGym callable (unit-tested without Firestore).
 */
import {
  creditPublicGymLikeFame,
  isNpcSocialGymId,
  socialConfig,
} from "@boxing-manager/sim-core/social";
import { serverDateIso } from "@boxing-manager/sim-core/serverTime";

export type LikeGymRequest = {
  toGymId: string;
  fromGymId: string;
};

export type LikeGymSuccess = {
  dayKey: string;
  fameGranted: number;
  likesTotal: number;
  targetFame: number;
};

export function likeTargetPath(
  dayKey: string,
  fromGymId: string,
  toGymId: string,
): string {
  return `likes/${dayKey}/byGym/${fromGymId}/targets/${toGymId}`;
}

export function validateLikeGymIds(input: LikeGymRequest): string | null {
  const from = input.fromGymId?.trim() ?? "";
  const to = input.toGymId?.trim() ?? "";
  if (!from || !to) return "Faltan ids de gym";
  if (from === to) return "No puedes darte like a tu propio gym";
  if (isNpcSocialGymId(to) || isNpcSocialGymId(from)) {
    return "Solo se pueden likear gyms reales";
  }
  if (from.length > 64 || to.length > 64) return "Id de gym inválido";
  return null;
}

export function dayKeyForLike(now: Date = new Date()): string {
  return serverDateIso(now);
}

export function applyLikeToPublicGym(input: {
  dayKey: string;
  fame: number;
  likesTotal: number;
  likeFameDate?: string | null;
  likeFameToday?: number;
}): ReturnType<typeof creditPublicGymLikeFame> {
  return creditPublicGymLikeFame(input);
}

export function likeFameLimits(): {
  famePerLike: number;
  dailyFameCap: number;
} {
  return { ...socialConfig.likes };
}
