// Designtokens (W3C DTCG 2025.10) i tokens.json er kilden; src/index.css skal
// have præcis de samme farver i lys og mørk, og de vigtige par skal have mindst
// 4,5:1 i kontrast (docs/25-nye-ting.md nr. 12, i fabrik-repoet).
import { describe, expect, it } from 'vitest';
import tokenFil from '../../tokens.json';
import css from '../index.css?raw';

type Color = { $value: { colorSpace: 'oklch'; components: [number, number, number] } };
const tokens = tokenFil as unknown as {
  farve: { lys: Record<string, Color>; moerk: Record<string, Color> };
  skrift: { sans: { $value: string[] } };
  kontrast: { par: Record<string, { $value: string } | string> };
};

/** Tokenets værdi skrevet som i CSS'en: oklch(96.6% 0.006 250). */
function cssValue(c: Color): string {
  const [l, ch, h] = c.$value.components;
  return `oklch(${Number((l * 100).toFixed(2))}% ${ch} ${h})`;
}

/** Variablerne i en blok :root { … } (lys) eller den inde i prefers-color-scheme: dark. */
function vars(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([a-z-]+):\s*([^;]+);/g)) out[m[1]!] = m[2]!.trim();
  return out;
}
const lysBlok = /:root\s*\{([^}]*)\}/.exec(css)![1]!;
const moerkBlok = /prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(css)![1]!;

/** OKLCH til relativ luminans (WCAG 2), via OKLab og lineær sRGB. */
function luminans(c: Color): number {
  const [L, C, H] = c.$value.components;
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const r = clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
  const g = clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
  const bl = clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
}
function kontrast(a: Color, b: Color): number {
  const [x, y] = [luminans(a), luminans(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

describe('designtokens', () => {
  for (const [tema, blok] of [['lys', lysBlok], ['moerk', moerkBlok]] as const) {
    it(`index.css har præcis tokenernes farver i ${tema}`, () => {
      const t = tokens.farve[tema];
      const v = vars(blok);
      expect(Object.keys(v).sort()).toEqual(Object.keys(t).sort());
      for (const [navn, c] of Object.entries(t)) expect(v[navn], navn).toBe(cssValue(c));
    });

    it(`kontrastparrene har mindst 4,5:1 i ${tema}`, () => {
      const par = Object.entries(tokens.kontrast.par).filter(([k]) => !k.startsWith('$'));
      expect(par.length).toBeGreaterThan(3);
      for (const [navn, p] of par) {
        const [forgrund, baggrund] = (p as { $value: string }).$value.split('/') as [string, string];
        const k = kontrast(tokens.farve[tema][forgrund]!, tokens.farve[tema][baggrund]!);
        expect(k, `${tema} ${navn}: ${k.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it('skriften i CSS er tokenets skriftliste', () => {
    const font = /--font-sans:\s*([^;]+);/.exec(css)![1]!.replace(/\s+/g, ' ');
    const forventet = tokens.skrift.sans.$value.map((f) => (/\s/.test(f) ? `'${f}'` : f)).join(', ');
    expect(font).toBe(forventet);
  });

  it('kontrastberegningen rammer kendte værdier (sort/hvid 21:1)', () => {
    const sort = { $value: { colorSpace: 'oklch', components: [0, 0, 0] } } as Color;
    const hvid = { $value: { colorSpace: 'oklch', components: [1, 0, 0] } } as Color;
    expect(kontrast(sort, hvid)).toBeCloseTo(21, 0);
  });
});
