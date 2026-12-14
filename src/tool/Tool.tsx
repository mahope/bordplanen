// Example tool. The night's builders replace everything in src/tool/ (and may add files),
// but keep the export name Tool. Use useLang() for the UI language.
import { useId, useMemo, useState } from 'react';
import { useLang } from '../shipbymorning/Frame';
import { count } from './count';

const text = {
  da: {
    label: 'Din tekst',
    hint: 'Indsæt eller skriv. Tallene opdateres, mens du skriver.',
    characters: 'Tegn',
    noSpaces: 'Uden mellemrum',
    words: 'Ord',
    sentences: 'Sætninger',
    reading: 'Læsetid',
    minutes: (n: number) => (n === 1 ? '1 minut' : `${n} minutter`),
    clear: 'Ryd teksten',
    empty: 'Skriv noget for at se tallene.',
  },
  en: {
    label: 'Your text',
    hint: 'Paste or type. The numbers update as you type.',
    characters: 'Characters',
    noSpaces: 'Without spaces',
    words: 'Words',
    sentences: 'Sentences',
    reading: 'Reading time',
    minutes: (n: number) => (n === 1 ? '1 minute' : `${n} minutes`),
    clear: 'Clear text',
    empty: 'Type something to see the numbers.',
  },
};

export function Tool() {
  const { lang } = useLang();
  const s = text[lang];
  const id = useId();
  const [value, setValue] = useState('');
  const c = useMemo(() => count(value), [value]);
  const nf = new Intl.NumberFormat(lang === 'da' ? 'da-DK' : 'en-GB');

  const stats = [
    { label: s.characters, value: nf.format(c.characters) },
    { label: s.noSpaces, value: nf.format(c.charactersNoSpaces) },
    { label: s.words, value: nf.format(c.words) },
    { label: s.sentences, value: nf.format(c.sentences) },
  ];

  return (
    <section aria-labelledby={`${id}-label`}>
      <label id={`${id}-label`} htmlFor={`${id}-input`} className="block font-medium text-ink">
        {s.label}
      </label>
      <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
        {s.hint}
      </p>
      <textarea
        id={`${id}-input`}
        aria-describedby={`${id}-hint`}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        rows={7}
        spellCheck
        className="mt-3 block w-full resize-y rounded-md border border-line bg-field px-4 py-3 text-base leading-relaxed text-ink placeholder:text-muted focus-visible:border-ink"
      />
      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={() => setValue('')}
          disabled={value === ''}
          className="min-h-11 rounded-md px-3 text-sm text-muted underline-offset-4 hover:text-ink hover:underline disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:no-underline"
        >
          {s.clear}
        </button>
      </div>

      <div aria-live="polite" className="mt-6">
        {value === '' ? (
          <p className="text-muted">{s.empty}</p>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-4">
              {stats.map((st) => (
                <div key={st.label} className="bg-paper px-4 py-3">
                  <dt className="text-sm text-muted">{st.label}</dt>
                  <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">{st.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-ink">
              {s.reading}: <strong className="font-semibold tabular-nums">{s.minutes(c.readingMinutes)}</strong>
            </p>
          </>
        )}
      </div>
    </section>
  );
}
