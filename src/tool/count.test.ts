import { describe, expect, it } from 'vitest';
import { count } from './count';

describe('count', () => {
  it('giver nul for tom tekst', () => {
    expect(count('')).toEqual({ characters: 0, charactersNoSpaces: 0, words: 0, sentences: 0, readingMinutes: 0 });
  });

  it('tæller æøå og emoji som ét tegn hver', () => {
    const c = count('Blåbær 👍🏽');
    expect(c.characters).toBe(8);
    expect(c.charactersNoSpaces).toBe(7);
    expect(c.words).toBe(1);
  });

  it('tæller sætninger og ord', () => {
    const c = count('Det er nat. Fabrikken bygger! Er den færdig?');
    expect(c.sentences).toBe(3);
    expect(c.words).toBe(8);
  });

  it('runder læsetid op til mindst ét minut', () => {
    expect(count('ord').readingMinutes).toBe(1);
    expect(count(Array(450).fill('ord').join(' ')).readingMinutes).toBe(2);
  });
});
