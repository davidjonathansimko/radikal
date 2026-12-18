// Traduceri la cerere, din admin (DeepL, prin ruta /api/translate care are si cache).

/** Traduce o lista de texte din romana (sau alta limba sursa) in limba ceruta. Arunca o eroare clara daca nu merge. */
export async function deeplTranslate(texts: string[], target: string, source = 'ro'): Promise<string[]> {
  const res = await fetch('/api/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: texts, targetLang: target, sourceLang: source }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = (typeof data?.error === 'string' && data.error) || (typeof data?.details === 'string' && data.details.slice(0, 160)) || `raspuns ${res.status}`;
    throw new Error(`DeepL: ${reason}`);
  }
  const out = Array.isArray(data.translatedText) ? (data.translatedText as string[]) : [String(data.translatedText ?? '')];
  return texts.map((t, i) => (t && t.trim() ? out[i] ?? t : t));
}
