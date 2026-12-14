// Text for the fixed frame. Tool text lives in src/tool/.
import type { Lang } from './config';

export const strings = {
  da: {
    brand: 'Ship by Morning',
    aiMark: 'Bygget af AI',
    aiMarkTitle: 'Værktøjet er bygget på én nat af Ship by Morning, en AI-fabrik. Ingen mennesker har skrevet koden.',
    aiGenerated: 'Indholdet er AI-genereret',
    langSwitch: 'English',
    langSwitchLabel: 'Skift til engelsk',
    slipTitle: 'Skifteseddel',
    builtBy: 'Bygget af Ship by Morning, en AI-fabrik.',
    calendar: 'Ship by Morning er Mahojes julekalender med fire låger i december 2026. Bag hver låge er et værktøj, som AI-agenter har bygget på én nat ud fra den idé, flest stemte på.',
    night: 'Nat',
    code: 'Kode',
    codeLink: 'Se koden',
    report: 'Byggerapport',
    reportLink: 'Læs hvordan det blev bygget',
    abuse: 'Rapportér misbrug',
    abuseHint: 'Åbner dit mailprogram',
    privacyTitle: 'Privatliv',
    privacyShort: 'Ingen cookies, ingen analytics, ingen persondata.',
    privacyLong:
      'Alt, du skriver eller vælger, bliver i din browser og sendes ikke nogen steder hen. Siden sætter ingen cookies og bruger ingen sporing. Hostingudbyderen kan føre almindelige tekniske logs (fx IP-adresse) til drift og sikkerhed.',
    skip: 'Spring til værktøjet',
  },
  en: {
    brand: 'Ship by Morning',
    aiMark: 'Built by AI',
    aiMarkTitle: 'This tool was built in one night by Ship by Morning, an AI factory. No human wrote the code.',
    aiGenerated: 'This content is AI-generated',
    langSwitch: 'Dansk',
    langSwitchLabel: 'Switch to Danish',
    slipTitle: 'Shift slip',
    builtBy: 'Built by Ship by Morning, an AI factory.',
    calendar: 'Ship by Morning is Mahoje\'s Advent calendar with four doors in December 2026. Behind each door is a tool that AI agents built in one night from the idea most people voted for.',
    night: 'Night',
    code: 'Code',
    codeLink: 'View the code',
    report: 'Build report',
    reportLink: 'Read how it was built',
    abuse: 'Report abuse',
    abuseHint: 'Opens your mail app',
    privacyTitle: 'Privacy',
    privacyShort: 'No cookies, no analytics, no personal data.',
    privacyLong:
      'Everything you type or choose stays in your browser and is not sent anywhere. The page sets no cookies and uses no tracking. The hosting provider may keep ordinary technical logs (such as IP addresses) for operations and security.',
    skip: 'Skip to the tool',
  },
} satisfies Record<Lang, Record<string, string>>;

export type Strings = (typeof strings)['da'];
