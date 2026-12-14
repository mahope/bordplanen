// The fixed Ship by Morning frame around every tool: header with AI mark, the tool, and the
// shift slip footer (build info, code, build report, privacy, report abuse).
// Builders do not edit this folder; gates check that the data-shipbymorning-* markers exist.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { config, formatNight, reportHref, type Lang } from './config';
import { strings, type Strings } from './strings';

interface LangState {
  lang: Lang;
  t: Strings;
}

const LangContext = createContext<LangState>({ lang: config.sprog[0] ?? 'da', t: strings[config.sprog[0] ?? 'da'] });

/** Current UI language and frame strings, for use inside the tool. */
export function useLang(): LangState {
  return useContext(LangContext);
}

function Moon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className="shrink-0">
      <path
        d="M15.5 3.2a8.6 8.6 0 1 0 5.3 13.6 7.2 7.2 0 0 1-5.3-13.6Z"
        fill="currentColor"
      />
      <circle cx="18.6" cy="5.4" r="1.6" className="fill-lamp" />
    </svg>
  );
}

/** Marks a block of AI-generated output (design.md 5.1 #10). Use around generated content. */
export function AiGenerated({ children }: { children: ReactNode }) {
  const { t } = useLang();
  return (
    <div data-shipbymorning-ai-output="" className="rounded-md border border-line bg-surface">
      <p className="border-b border-line px-4 py-2 text-sm text-muted">{t.aiGenerated}</p>
      <div className="p-4">{children}</div>
    </div>
  );
}

export function Frame({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(config.sprog[0] ?? 'da');
  const t = strings[lang];
  const other: Lang | undefined = config.sprog.find((l) => l !== lang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${config.titel} | ${t.brand}`;
  }, [lang, t.brand]);

  const pageUrl = typeof window === 'undefined' ? '' : window.location.origin + window.location.pathname;

  return (
    <LangContext.Provider value={{ lang, t }}>
      <a
        href="#vaerktoej"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:rounded-md focus:bg-ink focus:px-4 focus:py-2 focus:text-paper"
      >
        {t.skip}
      </a>
      <div className="mx-auto flex min-h-dvh max-w-[46rem] flex-col px-5 sm:px-8">
        <header className="flex items-center justify-between gap-4 py-5">
          <span className="flex items-center gap-2 font-semibold tracking-tight text-ink">
            <Moon />
            {t.brand}
          </span>
          <div className="flex items-center gap-2">
            {other ? (
              <button
                type="button"
                onClick={() => setLang(other)}
                title={t.langSwitchLabel}
                lang={other}
                className="min-h-11 rounded-md px-3 text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
              >
                {t.langSwitch}
              </button>
            ) : null}
            <span
              data-shipbymorning-ai=""
              title={t.aiMarkTitle}
              className="rounded-full bg-lamp px-3 py-1 text-sm font-medium text-lamp-ink"
            >
              {t.aiMark}
            </span>
          </div>
        </header>

        <main id="vaerktoej" className="flex-1 pb-16 pt-6 sm:pt-10">
          <h1 className="text-balance text-[2.25rem] font-bold leading-[1.1] tracking-[-0.02em] text-ink sm:text-[3rem]">
            {config.titel}
          </h1>
          {config.beskrivelse ? (
            <p className="mt-3 max-w-[60ch] text-pretty text-lg leading-relaxed text-muted">{config.beskrivelse}</p>
          ) : null}
          <div className="mt-10">{children}</div>
        </main>

        <footer data-shipbymorning-footer="" className="slip mb-6 rounded-b-lg bg-surface px-5 pb-5 pt-7 sm:px-6">
          <h2 className="sr-only">{t.slipTitle}</h2>
          <p className="font-medium text-ink">{t.builtBy}</p>
          <p className="mt-1 max-w-[60ch] text-pretty text-sm text-muted">{t.calendar}</p>
          <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted">{t.night}</dt>
              <dd className="tabular-nums text-ink">{formatNight(config.nat, lang)}</dd>
            </div>
            <div>
              <dt className="text-muted">{t.code}</dt>
              <dd>
                <a className="link" href={config.repoUrl} rel="noopener noreferrer">
                  {t.codeLink}
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t.report}</dt>
              <dd>
                <a data-shipbymorning-build-report="" className="link" href={config.rapportUrl} rel="noopener noreferrer">
                  {t.reportLink}
                </a>
              </dd>
            </div>
          </dl>

          <details data-shipbymorning-privacy="" className="mt-5 border-t border-dashed border-line pt-4 text-sm">
            <summary className="cursor-pointer text-ink">
              <span className="font-medium">{t.privacyTitle}:</span> {t.privacyShort}
            </summary>
            <p className="mt-2 max-w-[60ch] leading-relaxed text-muted">{t.privacyLong}</p>
          </details>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <a
              data-shipbymorning-report=""
              href={reportHref(config, pageUrl, lang)}
              className="inline-flex min-h-11 items-center rounded-md border border-ink px-4 text-sm font-medium text-ink hover:bg-ink hover:text-paper"
            >
              {t.abuse}
            </a>
            <span className="text-sm text-muted">{t.abuseHint}</span>
          </div>
        </footer>
      </div>
    </LangContext.Provider>
  );
}
