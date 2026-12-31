// Vocile (DOAR de barbat) pe care le poti alege din admin la generarea audio, pe limba. Folosit si in browser, si pe server.
// Cota gratuita pe luna e SEPARATA pe tip: Chirp 3 HD 1 mil., Studio 1 mil., Neural2 + Polyglot 1 mil. (impreuna).
// Dupa cota: Chirp 3 HD 30 USD / mil., Studio 160 USD / mil., Neural2 / Polyglot 16 USD / mil.

export type VoiceTier = 'chirp' | 'studio' | 'neural';

export interface VoiceOption {
  /** Numele Google al vocii; gol = vocea implicita a limbii. */
  name: string;
  label: string;
  tier: VoiceTier;
}

export const VOICE_TIER_INFO: Record<VoiceTier, { title: string; freePerMonth: number; usdPerMillion: number }> = {
  chirp: { title: 'Chirp 3 HD', freePerMonth: 1_000_000, usdPerMillion: 30 },
  studio: { title: 'Studio', freePerMonth: 1_000_000, usdPerMillion: 160 },
  neural: { title: 'Neural2 / Polyglot', freePerMonth: 1_000_000, usdPerMillion: 16 },
};

export const VOICE_LANGS = ['de', 'en'] as const;
export type VoiceLang = (typeof VOICE_LANGS)[number];

/** Implicit: ce se folosea pana acum (Chirp 3 HD, cu Neural2 ca rezerva). */
export const VOICE_OPTIONS: Record<VoiceLang, VoiceOption[]> = {
  de: [
    { name: '', label: 'Implicit (Chirp 3 HD · Iapetus)', tier: 'chirp' },
    { name: 'de-DE-Chirp3-HD-Orus', label: 'Chirp 3 HD · Orus', tier: 'chirp' },
    { name: 'de-DE-Chirp3-HD-Charon', label: 'Chirp 3 HD · Charon', tier: 'chirp' },
    { name: 'de-DE-Chirp3-HD-Fenrir', label: 'Chirp 3 HD · Fenrir', tier: 'chirp' },
    { name: 'de-DE-Chirp3-HD-Puck', label: 'Chirp 3 HD · Puck', tier: 'chirp' },
    { name: 'de-DE-Chirp3-HD-Enceladus', label: 'Chirp 3 HD · Enceladus', tier: 'chirp' },
    { name: 'de-DE-Chirp3-HD-Algenib', label: 'Chirp 3 HD · Algenib', tier: 'chirp' },
    { name: 'de-DE-Chirp3-HD-Alnilam', label: 'Chirp 3 HD · Alnilam', tier: 'chirp' },
    { name: 'de-DE-Chirp3-HD-Schedar', label: 'Chirp 3 HD · Schedar', tier: 'chirp' },
    { name: 'de-DE-Chirp3-HD-Umbriel', label: 'Chirp 3 HD · Umbriel', tier: 'chirp' },
    { name: 'de-DE-Chirp3-HD-Rasalgethi', label: 'Chirp 3 HD · Rasalgethi', tier: 'chirp' },
    { name: 'de-DE-Chirp3-HD-Sadaltager', label: 'Chirp 3 HD · Sadaltager', tier: 'chirp' },
    { name: 'de-DE-Chirp3-HD-Achird', label: 'Chirp 3 HD · Achird', tier: 'chirp' },
    { name: 'de-DE-Studio-B', label: 'Studio · B (bărbat)', tier: 'studio' },
    { name: 'de-DE-Neural2-B', label: 'Neural2 · B (bărbat)', tier: 'neural' },
    { name: 'de-DE-Neural2-D', label: 'Neural2 · D (bărbat)', tier: 'neural' },
    { name: 'de-DE-Neural2-H', label: 'Neural2 · H (bărbat)', tier: 'neural' },
    { name: 'de-DE-Polyglot-1', label: 'Polyglot · 1 (bărbat)', tier: 'neural' },
  ],
  en: [
    { name: '', label: 'Implicit (Chirp 3 HD · Enceladus)', tier: 'chirp' },
    { name: 'en-US-Chirp3-HD-Orus', label: 'Chirp 3 HD · Orus', tier: 'chirp' },
    { name: 'en-US-Chirp3-HD-Charon', label: 'Chirp 3 HD · Charon', tier: 'chirp' },
    { name: 'en-US-Chirp3-HD-Fenrir', label: 'Chirp 3 HD · Fenrir', tier: 'chirp' },
    { name: 'en-US-Chirp3-HD-Puck', label: 'Chirp 3 HD · Puck', tier: 'chirp' },
    { name: 'en-US-Chirp3-HD-Iapetus', label: 'Chirp 3 HD · Iapetus', tier: 'chirp' },
    { name: 'en-US-Chirp3-HD-Algenib', label: 'Chirp 3 HD · Algenib', tier: 'chirp' },
    { name: 'en-US-Chirp3-HD-Alnilam', label: 'Chirp 3 HD · Alnilam', tier: 'chirp' },
    { name: 'en-US-Chirp3-HD-Schedar', label: 'Chirp 3 HD · Schedar', tier: 'chirp' },
    { name: 'en-US-Chirp3-HD-Umbriel', label: 'Chirp 3 HD · Umbriel', tier: 'chirp' },
    { name: 'en-US-Chirp3-HD-Rasalgethi', label: 'Chirp 3 HD · Rasalgethi', tier: 'chirp' },
    { name: 'en-US-Chirp3-HD-Sadaltager', label: 'Chirp 3 HD · Sadaltager', tier: 'chirp' },
    { name: 'en-US-Chirp3-HD-Achird', label: 'Chirp 3 HD · Achird', tier: 'chirp' },
    { name: 'en-US-Studio-Q', label: 'Studio · Q (bărbat)', tier: 'studio' },
    { name: 'en-GB-Studio-B', label: 'Studio · GB-B (bărbat, britanic)', tier: 'studio' },
    { name: 'en-US-Neural2-A', label: 'Neural2 · A (bărbat)', tier: 'neural' },
    { name: 'en-US-Neural2-D', label: 'Neural2 · D (bărbat)', tier: 'neural' },
    { name: 'en-US-Neural2-I', label: 'Neural2 · I (bărbat)', tier: 'neural' },
    { name: 'en-US-Neural2-J', label: 'Neural2 · J (bărbat)', tier: 'neural' },
    { name: 'en-US-Polyglot-1', label: 'Polyglot · 1 (bărbat)', tier: 'neural' },
  ],
};

export const tierOfName = (name: string): VoiceTier => (/Chirp3/i.test(name) ? 'chirp' : /Studio/i.test(name) ? 'studio' : /Neural2|Polyglot/i.test(name) ? 'neural' : 'chirp');

/** Numele ales e permis pentru limba aceea? (serverul nu accepta nume inventate; gol = implicit) */
export function allowedVoice(language: string, name: unknown): string {
  if (typeof name !== 'string' || !name) return '';
  const list = VOICE_OPTIONS[language as VoiceLang];
  return list?.some((v) => v.name === name) ? name : '';
}

/** Cate caractere s-au trimis luna aceasta, pe tip de voce. */
export interface TtsUsage {
  month: string;
  chirp: number;
  studio: number;
  neural: number;
}

/** Cat la suta din cota gratuita a tipului s-a folosit. */
export const usagePct = (u: TtsUsage, tier: VoiceTier): number => (u[tier] / VOICE_TIER_INFO[tier].freePerMonth) * 100;
