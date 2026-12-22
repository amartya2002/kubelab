/**
 * The one rule for text on a coloured fill (buttons, badges, chips): a dark or mid fill carries white text, a light fill
 * carries near-black. "Light" means perceptual lightness (OKLab L) above LIGHT_FILL. Blues and other saturated colours
 * stay on the white side.
 *
 * The same rule exists in CSS (the derived `--*-foreground` tokens at the end of styles/strata.css, same threshold) and in
 * `@pulse/site` (`readableOn`); apps/pulse-web/src/shared/lib/color.test.ts keeps the copies in step.
 */
export const LIGHT_FILL = 0.8;
/** Deepest a coloured chip's fill may be and still carry white text: lighter mid fills are darkened to this. */
export const CHIP_MAX_L = 0.66;
export const DARK_TEXT = "#111111";

const linear = (channel: number) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** A #rrggbb colour as OKLab [L, a, b]. L is lightness, 0 black to 1 white. */
function oklab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16))) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** OKLab lightness (0 black, 1 white) of a #rrggbb colour. */
export const fillLightness = (hex: string): number => oklab(hex)[0];

/** White or near-black text for `hex` (a #rrggbb fill). Anything else gets white. */
export function onFill(hex: string): "#ffffff" | typeof DARK_TEXT {
  return /^#[0-9a-f]{6}/i.test(hex) && fillLightness(hex) > LIGHT_FILL ? DARK_TEXT : "#ffffff";
}

const toSrgb = (c: number) => Math.round(255 * Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)));

/** #rrggbb for an OKLab colour (L, a, b), or null when it falls outside sRGB. */
function fromOklab(L: number, a: number, b: number): string | null {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  if (rgb.some((c) => c < -0.0005 || c > 1.0005)) return null;
  return `#${rgb.map((c) => toSrgb(c).toString(16).padStart(2, "0")).join("")}`;
}

/** The same hue and chroma at a lower lightness (chroma eases off only if the colour would leave sRGB). */
function darken(hex: string, targetL: number): string {
  const [, a, b] = oklab(hex);
  for (let k = 1; k >= 0; k -= 0.05) {
    const out = fromOklab(targetL, a * k, b * k);
    if (out) return out;
  }
  return hex;
}

/**
 * Fill and text for a chip or badge drawn in a user's colour (a Space's statuses, tags, labels). Light fills keep dark
 * text; every other fill is made no lighter than CHIP_MAX_L and carries white. So two similar oranges never end up
 * one with white text and one with black, and the text is always readable.
 */
export function chipColors(hex: string): { background: string; color: "#ffffff" | typeof DARK_TEXT } {
  if (!/^#[0-9a-f]{6}/i.test(hex)) return { background: hex, color: "#ffffff" };
  const lightness = fillLightness(hex);
  if (lightness > LIGHT_FILL) return { background: hex, color: DARK_TEXT };
  return { background: lightness > CHIP_MAX_L ? darken(hex, CHIP_MAX_L) : hex, color: "#ffffff" };
}
