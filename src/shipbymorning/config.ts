// The fixed frame's configuration. shipbymorning.json is written by the orchestrator;
// builders must not change it (the patch check rejects edits).
import raw from '../../shipbymorning.json';

export type Lang = 'da' | 'en';

export interface SbmConfig {
  slug: string;
  titel: string;
  beskrivelse: string;
  sprog: Lang[];
  nat: string;
  repoUrl: string;
  rapportUrl: string;
  misbrugEmail: string;
  aiIndhold: boolean;
  routes: string[];
}

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@<>"]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

function httpsUrl(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  try {
    return new URL(v).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Validates the config. Throws with the first bad field, so a broken build fails loudly. */
export function parseConfig(input: unknown): SbmConfig {
  const c = input as Record<string, unknown>;
  const fail = (field: string): never => {
    throw new Error(`shipbymorning.json: ugyldigt felt "${field}"`);
  };
  if (!c || typeof c !== 'object') fail('(rod)');
  if (typeof c.slug !== 'string' || !SLUG_RE.test(c.slug)) fail('slug');
  if (typeof c.titel !== 'string' || c.titel.length < 2) fail('titel');
  if (typeof c.beskrivelse !== 'string') fail('beskrivelse');
  if (!Array.isArray(c.sprog) || c.sprog.length === 0 || !c.sprog.every((s) => s === 'da' || s === 'en')) fail('sprog');
  if (typeof c.nat !== 'string' || !DATE_RE.test(c.nat)) fail('nat');
  if (!httpsUrl(c.repoUrl)) fail('repoUrl');
  if (!httpsUrl(c.rapportUrl)) fail('rapportUrl');
  if (typeof c.misbrugEmail !== 'string' || !EMAIL_RE.test(c.misbrugEmail)) fail('misbrugEmail');
  if (typeof c.aiIndhold !== 'boolean') fail('aiIndhold');
  const routes = Array.isArray(c.routes) ? c.routes.filter((r): r is string => typeof r === 'string') : ['/'];
  return {
    slug: c.slug as string,
    titel: c.titel as string,
    beskrivelse: c.beskrivelse as string,
    sprog: c.sprog as Lang[],
    nat: c.nat as string,
    repoUrl: c.repoUrl as string,
    rapportUrl: c.rapportUrl as string,
    misbrugEmail: c.misbrugEmail as string,
    aiIndhold: c.aiIndhold as boolean,
    routes,
  };
}

export const config: SbmConfig = parseConfig(raw);

/** mailto: link for the report button. Prefills subject and the page URL, nothing else. */
export function reportHref(cfg: Pick<SbmConfig, 'misbrugEmail' | 'slug'>, pageUrl: string, lang: Lang): string {
  const subject = lang === 'da' ? `Rapportér misbrug: ${cfg.slug}` : `Report abuse: ${cfg.slug}`;
  const body =
    lang === 'da'
      ? `Side: ${pageUrl}\n\nHvad er problemet? Skriv ikke personoplysninger om andre.\n`
      : `Page: ${pageUrl}\n\nWhat is the problem? Please do not include personal data about others.\n`;
  return `mailto:${cfg.misbrugEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** "30. november 2026" / "30 November 2026". Fixed timezone so build and browser agree. */
export function formatNight(iso: string, lang: Lang): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12));
  return new Intl.DateTimeFormat(lang === 'da' ? 'da-DK' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Copenhagen',
  }).format(date);
}
