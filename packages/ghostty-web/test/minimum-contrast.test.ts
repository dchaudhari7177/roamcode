import { describe, expect, it } from "vitest";
import { contrastRatio, resolveMinimumContrast } from "../src/minimum-contrast";

const LIGHT_BACKGROUND = "rgb(247, 246, 243)";

describe("minimum terminal contrast", () => {
  it("preserves colors that already meet the requested ratio", () => {
    expect(resolveMinimumContrast("#383a42", LIGHT_BACKGROUND, 4.5)).toEqual({
      color: "#383a42",
      alpha: 1,
    });
  });

  it("corrects the extended xterm colors used by the Claude screenshot fixture", () => {
    const fixtureColors = [
      "rgb(175, 215, 255)", // 38;5;153
      "rgb(148, 148, 148)", // 38;5;246
      "rgb(128, 128, 128)", // 38;5;244
      "rgb(255, 135, 175)", // 38;5;211
    ];

    for (const color of fixtureColors) {
      const resolved = resolveMinimumContrast(color, LIGHT_BACKGROUND, 4.5);
      expect(resolved.alpha).toBe(1);
      expect(contrastRatio(resolved.color, LIGHT_BACKGROUND)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("accepts the CSS rgb and rgba forms emitted and consumed by the runtime", () => {
    expect(contrastRatio("rgb(0, 0, 0)", "rgba(255, 255, 255, 0.8)")).toBe(21);
    expect(contrastRatio("#000", "#fff")).toBe(21);
  });

  it("handles arbitrary truecolor output independently of the ANSI palette", () => {
    const resolved = resolveMinimumContrast("#b8e2ff", LIGHT_BACKGROUND, 4.5);
    expect(resolved).toEqual({ color: "#000000", alpha: 1 });
    expect(contrastRatio(resolved.color, LIGHT_BACKGROUND)).toBeGreaterThanOrEqual(4.5);
  });

  it("accounts for faint alpha before deciding whether text is readable", () => {
    const resolved = resolveMinimumContrast("#383a42", LIGHT_BACKGROUND, 4.5, 0.6);
    expect(resolved).toEqual({ color: "#000000", alpha: 1 });
  });

  it("uses white when it contrasts more strongly with a dark cell background", () => {
    expect(resolveMinimumContrast("#303030", "#111111", 4.5)).toEqual({
      color: "#ffffff",
      alpha: 1,
    });
  });

  it("preserves current rendering when enforcement is disabled", () => {
    expect(resolveMinimumContrast("#afd7ff", LIGHT_BACKGROUND, 1, 0.6)).toEqual({
      color: "#afd7ff",
      alpha: 0.6,
    });
  });
});
