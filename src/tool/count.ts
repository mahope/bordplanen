// Example tool logic. Builders replace src/tool/ with the night's tool.

export interface Counts {
  characters: number;
  charactersNoSpaces: number;
  words: number;
  sentences: number;
  readingMinutes: number;
}

const WORDS_PER_MINUTE = 200;

export function count(text: string): Counts {
  const graphemes = [...new Intl.Segmenter('da', { granularity: 'grapheme' }).segment(text)];
  const words = [...new Intl.Segmenter('da', { granularity: 'word' }).segment(text)].filter((s) => s.isWordLike).length;
  const sentences = text.trim()
    ? [...new Intl.Segmenter('da', { granularity: 'sentence' }).segment(text.trim())].filter((s) => s.segment.trim()).length
    : 0;
  return {
    characters: graphemes.length,
    charactersNoSpaces: graphemes.filter((g) => !/^\s+$/.test(g.segment)).length,
    words,
    sentences,
    readingMinutes: words === 0 ? 0 : Math.max(1, Math.round(words / WORDS_PER_MINUTE)),
  };
}
