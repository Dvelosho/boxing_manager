import { describe, expect, it } from "vitest";
import { createAnimState } from "../src/render/animations";
import { proceduralHead, proceduralPose } from "../src/render/proceduralFighter";

describe("rig cómic procedural", () => {
  it("idle mantiene guardia baja y cerrada", () => {
    const pose = proceduralPose(createAnimState("idle", 4));
    expect(pose.crouch).toBeGreaterThan(0.4);
    expect(pose.gloveY).toBeGreaterThan(70);
    expect(pose.rearGloveY).toBeGreaterThan(60);
    expect(pose.down).toBe(false);
  });

  it("slip y pull-back se diferencian del idle", () => {
    const idle = proceduralPose(createAnimState("idle"));
    const pull = proceduralPose(createAnimState("dodge_pull", 3));
    pull.lean; // mid-anim lean is strongest early; use frame 0
    const pullEarly = proceduralPose({ ...createAnimState("dodge_pull", 3), frame: 0 });
    const slipL = proceduralPose({ ...createAnimState("dodge_slip_l", 3), frame: 0 });
    const slipR = proceduralPose({ ...createAnimState("dodge_slip_r", 3), frame: 0 });
    expect(pullEarly.lean).toBeLessThan(idle.lean);
    expect(slipL.slipY).toBeLessThan(0);
    expect(slipR.slipY).toBeGreaterThan(0);
    expect(Math.abs(slipL.slipY)).toBeGreaterThan(Math.abs(idle.slipY));
  });

  it("impacto aplasta el torso (squash)", () => {
    const idle = proceduralPose(createAnimState("idle"));
    const hit = proceduralPose({ ...createAnimState("stagger", 3), frame: 0 });
    const body = proceduralPose({ ...createAnimState("hit_body", 3), frame: 0 });
    expect(hit.squashX).toBeGreaterThan(idle.squashX);
    expect(hit.squashY).toBeLessThan(idle.squashY);
    expect(body.squashX).toBeGreaterThan(1.1);
    expect(body.crouch).toBeGreaterThan(idle.crouch);
  });

  it("la cabeza sigue el slip y el crouch", () => {
    const slip = proceduralPose({ ...createAnimState("dodge_slip_l", 3), frame: 0 });
    const head = proceduralHead(slip);
    expect(head.y).toBeLessThan(-40);
    const down = proceduralHead(proceduralPose(createAnimState("kd")));
    expect(down.y).toBeGreaterThan(head.y);
  });
});
