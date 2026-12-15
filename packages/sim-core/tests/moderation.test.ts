import { describe, expect, it } from "vitest";
import {
  isAllowedReportReason,
  moderationConfig,
  normalizeGymName,
  reportReasonLabel,
  validateGymName,
} from "../src/moderation.js";

describe("moderation gym names", () => {
  it("normaliza acentos y espacios", () => {
    expect(normalizeGymName("  Café  Norte ")).toBe("cafe norte");
  });

  it("acepta nombres limpios", () => {
    const ok = validateGymName("Gym Norte");
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.name).toBe("Gym Norte");
    expect(ok.nameNormalized).toBe("gym norte");
  });

  it("rechaza denylist y longitud", () => {
    expect(validateGymName("x").ok).toBe(false);
    expect(validateGymName("a".repeat(60)).ok).toBe(false);
    expect(validateGymName("Puta Gym").ok).toBe(false);
    expect(validateGymName("el cabrón del ring").ok).toBe(false);
    expect(validateGymName("Admin").ok).toBe(false);
  });

  it("expone motivos de reporte", () => {
    expect(moderationConfig.reports.maxPerDay).toBeGreaterThan(0);
    expect(isAllowedReportReason("spam")).toBe(true);
    expect(isAllowedReportReason("no-existe")).toBe(false);
    expect(reportReasonLabel("nombre_ofensivo")).toMatch(/ofensivo/i);
  });
});
