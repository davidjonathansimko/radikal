import { allowedVoice, tierOfName, usagePct } from '@/lib/ttsVoices';

describe('voci alese din admin', () => {
  it('accepta doar nume din lista, pe limba lor; altfel vocea implicita', () => {
    expect(allowedVoice('de', 'de-DE-Studio-B')).toBe('de-DE-Studio-B');
    expect(allowedVoice('de', 'en-US-Studio-Q')).toBe('');
    expect(allowedVoice('en', 'en-US-Studio-Q')).toBe('en-US-Studio-Q');
    expect(allowedVoice('de', 'de-DE-Studio-C')).toBe('');
    expect(allowedVoice('ro', 'ro-RO-Chirp3-HD-Orus')).toBe('');
    expect(allowedVoice('de', undefined)).toBe('');
  });

  it('tipul vocii decide cota folosita', () => {
    expect(tierOfName('de-DE-Chirp3-HD-Orus')).toBe('chirp');
    expect(tierOfName('de-DE-Studio-B')).toBe('studio');
    expect(tierOfName('de-DE-Neural2-B')).toBe('neural');
    expect(tierOfName('de-DE-Polyglot-1')).toBe('neural');
    expect(usagePct({ month: '2026-12', chirp: 800000, studio: 0, neural: 0 }, 'chirp')).toBe(80);
  });
});
