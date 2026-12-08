// Color helpers for the store's palette: keep text readable whatever colors a store picks.

export type Rgb = [number, number, number];

export const isHex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);

export const hexToRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

export const rgbToHex = ([r, g, b]: Rgb) =>
  '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();

/** WCAG relative luminance */
export const luminance = (hex: string) => {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

const mix = (hex: string, toward: Rgb, amount: number) => {
  const rgb = hexToRgb(hex);
  return rgbToHex(rgb.map((v, i) => v + (toward[i]! - v) * amount) as Rgb);
};

export const WHITE = '#FFFFFF';
export const INK = '#13233A';

/**
 * A filled color (buttons, the current page) and the text to put on it, readable at 4.5:1.
 * Light colors keep dark text; other colors get white text, darkened just enough if needed.
 */
export const readableFill = (hex: string): { fill: string; on: string } => {
  if (contrast(hex, WHITE) >= 4.5) return { fill: hex, on: WHITE };
  if (contrast(hex, INK) >= 4.5 && luminance(hex) > 0.3) return { fill: hex, on: INK };
  let fill = hex;
  for (let step = 1; step <= 20 && contrast(fill, WHITE) < 4.5; step++) fill = mix(hex, [0, 0, 0], step * 0.04);
  return { fill, on: WHITE };
};
