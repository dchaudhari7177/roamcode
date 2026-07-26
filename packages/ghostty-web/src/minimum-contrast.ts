type Rgb = readonly [number, number, number];

export interface ContrastedTextColor {
  color: string;
  alpha: number;
}

function parseHexColor(value: string): Rgb | undefined {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/iu.exec(value.trim());
  if (!match) return undefined;

  const digits = match[1]!;
  const expanded =
    digits.length === 3
      ? digits
          .split("")
          .map((digit) => `${digit}${digit}`)
          .join("")
      : digits;

  return [
    Number.parseInt(expanded.slice(0, 2), 16),
    Number.parseInt(expanded.slice(2, 4), 16),
    Number.parseInt(expanded.slice(4, 6), 16),
  ];
}

function parseColor(value: string): Rgb | undefined {
  const hex = parseHexColor(value);
  if (hex) return hex;

  // Runtime snapshots use CSS rgb(...) strings. Accept rgba(...) too, matching
  // runtime.ts's color parser; alpha is handled separately by the renderer.
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/iu.exec(value.trim());
  if (!rgb) return undefined;

  return [
    Math.max(0, Math.min(255, Number(rgb[1]))),
    Math.max(0, Math.min(255, Number(rgb[2]))),
    Math.max(0, Math.min(255, Number(rgb[3]))),
  ];
}

function linearChannel(value: number): number {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance([red, green, blue]: Rgb): number {
  return 0.2126 * linearChannel(red) + 0.7152 * linearChannel(green) + 0.0722 * linearChannel(blue);
}

function rgbContrastRatio(first: Rgb, second: Rgb): number {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  return (Math.max(firstLuminance, secondLuminance) + 0.05) / (Math.min(firstLuminance, secondLuminance) + 0.05);
}

function composite(foreground: Rgb, background: Rgb, alpha: number): Rgb {
  return foreground.map((channel, index) =>
    Math.round(channel * alpha + background[index]! * (1 - alpha)),
  ) as unknown as Rgb;
}

export function contrastRatio(foreground: string, background: string): number | undefined {
  const foregroundRgb = parseColor(foreground);
  const backgroundRgb = parseColor(background);
  if (!foregroundRgb || !backgroundRgb) return undefined;
  return rgbContrastRatio(foregroundRgb, backgroundRgb);
}

/**
 * Mirrors Ghostty's renderer-level minimum-contrast behavior: preserve the
 * requested color when it is readable, otherwise use whichever of black or
 * white has the stronger contrast against the cell's effective background.
 *
 * Faint text is measured after alpha compositing. When fainting would violate
 * the requested minimum, the fallback is rendered opaque so the guarantee
 * remains true.
 */
export function resolveMinimumContrast(
  foreground: string,
  background: string,
  requestedMinimum = 1,
  requestedAlpha = 1,
): ContrastedTextColor {
  const minimum = Number.isFinite(requestedMinimum) ? Math.min(21, Math.max(1, requestedMinimum)) : 1;
  const alpha = Number.isFinite(requestedAlpha) ? Math.min(1, Math.max(0, requestedAlpha)) : 1;
  const foregroundRgb = parseColor(foreground);
  const backgroundRgb = parseColor(background);

  if (minimum <= 1 || !foregroundRgb || !backgroundRgb) return { color: foreground, alpha };

  const effectiveForeground = composite(foregroundRgb, backgroundRgb, alpha);
  if (rgbContrastRatio(effectiveForeground, backgroundRgb) >= minimum) {
    return { color: foreground, alpha };
  }

  const black: Rgb = [0, 0, 0];
  const white: Rgb = [255, 255, 255];
  return rgbContrastRatio(black, backgroundRgb) >= rgbContrastRatio(white, backgroundRgb)
    ? { color: "#000000", alpha: 1 }
    : { color: "#ffffff", alpha: 1 };
}
