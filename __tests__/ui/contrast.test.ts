import { dark, light } from '../../src/ui/theme';
import type { Palette } from '../../src/ui/theme';

function rgb(color: string): number[] {
  const m = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(color);
  if (m) {
    return [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  }
  return [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)).concat(1);
}

function over(top: string, base: string): number[] {
  const [r, g, b, a] = rgb(top);
  const [br, bg, bb] = rgb(base);
  return [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a)];
}

function luminance([r, g, b]: number[]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a: number[], b: number[]): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

test.each([
  ['light', light],
  ['dark', dark],
] as [string, Palette][])('%s text meets 4.5:1 on every card', (_, c) => {
  for (const card of [c.today, c.next, c.someday, c.background]) {
    for (const surface of [rgb(card).slice(0, 3), over(c.highlight, card)]) {
      for (const text of [c.ink, c.muted]) {
        expect(contrast(rgb(text).slice(0, 3), surface)).toBeGreaterThanOrEqual(4.5);
      }
    }
  }
});
