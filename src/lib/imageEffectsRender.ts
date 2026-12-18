// Imaginea proprie a Launcher-ului, cu editarea din admin (lumina, contrast, incetosare, alb-negru, sepia, noise, grain, vignette,
// halation, scurgere de lumina, bare de film), desenata intr-un canvas ca sa o poti descarca asa cum o vezi in previzualizare.

import { effectsFilter } from '@/components/ImageEffectLayers';
import { customBaseFilter, type LauncherCustom } from '@/lib/launcherBg';

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    // Fara asta, canvas-ul ar fi „contaminat" si nu s-ar putea exporta.
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Imaginea nu a putut fi incarcata.'));
    img.src = url;
  });
}

const level = (v: number | undefined, fallback: number) => Math.min(100, Math.max(0, typeof v === 'number' ? v : fallback));

/** Granulatia: pete mici gri, imprastiate, peste toata imaginea. */
function grain(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number) {
  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const t = tile.getContext('2d');
  if (!t) return;
  const data = t.createImageData(256, 256);
  for (let i = 0; i < data.data.length; i += 4) {
    const v = Math.random() * 255;
    data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
    data.data[i + 3] = 255;
  }
  t.putImageData(data, 0, 0);
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, strength);
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export async function renderEditedImage(custom: LauncherCustom, maxEdge = 2400): Promise<Blob> {
  const img = await loadImage(custom.url);
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponibil.');

  const fx = custom.fx;
  const filter = `${customBaseFilter(custom)} ${effectsFilter(fx) ?? ''}`.trim();
  if (filter) ctx.filter = filter;
  ctx.drawImage(img, 0, 0, w, h);
  ctx.filter = 'none';

  // Halation: luminile se difuzeaza usor (o copie incetosata, adunata peste imagine).
  if (fx.effectBloom) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(0.6, level(fx.bloomIntensity, 50) / 200);
    ctx.filter = `blur(${Math.max(4, Math.round(w * 0.012))}px) brightness(1.1) sepia(0.3)`;
    ctx.drawImage(img, 0, 0, w, h);
    ctx.restore();
  }

  if (fx.effectLightLeak) {
    const g = ctx.createRadialGradient(w, 0, 0, w, 0, Math.max(w, h) * 0.8);
    g.addColorStop(0, 'rgba(255,150,60,0.9)');
    g.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(0.9, level(fx.lightLeakIntensity, 50) / 100) * 0.6;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (fx.effectNoise) grain(ctx, w, h, (level(fx.noiseIntensity, 35) / 100) * 0.6);
  if (fx.effectGrain) grain(ctx, w, h, level(fx.grainOpacity, 25) / 100);

  if (fx.effectVignette) {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${level(fx.vignetteIntensity, 45) / 100})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  if (fx.effectLetterbox) {
    const bar = Math.round(h * (Math.min(20, Math.max(2, fx.letterboxSize ?? 8)) / 100));
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, bar);
    ctx.fillRect(0, h - bar, w, bar);
  }

  const png = /\.png(\?|$)/i.test(custom.url);
  return new Promise((resolve, reject) => {
    // Daca imaginea nu a permis citirea (CORS), toBlob arunca o eroare de securitate.
    try {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Imaginea nu a putut fi exportata.'))), png ? 'image/png' : 'image/jpeg', 0.93);
    } catch {
      reject(new Error('Imaginea nu permite descarcarea editata (restrictie de securitate).'));
    }
  });
}

/** Salveaza imaginea editata ca fisier (jpg sau png). */
export async function downloadEditedImage(custom: LauncherCustom, name = 'launcher-bild'): Promise<void> {
  const blob = await renderEditedImage(custom);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.${blob.type === 'image/png' ? 'png' : 'jpg'}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
