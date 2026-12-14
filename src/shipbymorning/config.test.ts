import { describe, expect, it } from 'vitest';
import raw from '../../shipbymorning.json';
import { formatNight, parseConfig, reportHref } from './config';

describe('parseConfig', () => {
  it('godkender den medfølgende shipbymorning.json', () => {
    expect(parseConfig(raw).slug).toBe(raw.slug);
  });

  it('afviser repoUrl uden https', () => {
    expect(() => parseConfig({ ...raw, repoUrl: 'http://example.org/x' })).toThrow(/repoUrl/);
  });

  it('afviser ukendt sprog', () => {
    expect(() => parseConfig({ ...raw, sprog: ['de'] })).toThrow(/sprog/);
  });

  it('afviser slug med store bogstaver', () => {
    expect(() => parseConfig({ ...raw, slug: 'Hej' })).toThrow(/slug/);
  });
});

describe('reportHref', () => {
  it('laver et mailto-link med emne og side, og intet andet', () => {
    const href = reportHref({ misbrugEmail: 'misbrug@example.org', slug: 'frist' }, 'https://frist.example.org/', 'da');
    expect(href.startsWith('mailto:misbrug@example.org?subject=')).toBe(true);
    const params = new URLSearchParams(href.split('?')[1]);
    expect(params.get('subject')).toBe('Rapportér misbrug: frist');
    expect(params.get('body')).toContain('Side: https://frist.example.org/');
  });

  it('bruger engelsk tekst på engelsk', () => {
    const href = reportHref({ misbrugEmail: 'a@example.org', slug: 'x1' }, 'https://x', 'en');
    expect(new URLSearchParams(href.split('?')[1]).get('subject')).toBe('Report abuse: x1');
  });
});

describe('formatNight', () => {
  it('skriver datoen på dansk', () => {
    expect(formatNight('2026-12-03', 'da')).toBe('3. december 2026');
  });

  it('skriver datoen på engelsk', () => {
    expect(formatNight('2026-12-03', 'en')).toBe('3 December 2026');
  });
});
