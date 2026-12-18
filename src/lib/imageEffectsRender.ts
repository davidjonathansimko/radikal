// Imaginea proprie a Launcher-ului, cu editarea din admin (lumina, contrast, incetosare, alb-negru, sepia, noise, grain, vignette,
// halation, scurgere de lumina, bare de film), desenata intr-un canvas ca sa o poti descarca asa cum o vezi in previzualizare.
// Pentru GIF-uri animate, fiecare cadru este editat la fel si rezultatul se salveaza tot ca GIF animat.

import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import { effectsFilter } from '@/components/ImageEffectLayers';
import { customBaseFilter, type LauncherCustom } from '@/lib/launcherBg';

type Drawable = CanvasImageSource & { width?: number; height?: number };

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

/** Deseneaza o sursa (imagine sau cadru de GIF) cu toate setarile de editare. */
function paintEdited(ctx: CanvasRenderingContext2D, src: Drawable, w: number, h: number, custom: LauncherCustom) {
  const fx = custom.fx;
  ctx.clearRect(0, 0, w, h);
  const filter = `${customBaseFilter(custom)} ${effectsFilter(fx) ?? ''}`.trim();
  ctx.filter = filter || 'none';
  ctx.drawImage(src, 0, 0, w, h);
  ctx.filter = 'none';

  // Halation: luminile se difuzeaza usor (o copie incetosata, adunata peste imagine).
  if (fx.effectBloom) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(0.6, level(fx.bloomIntensity, 50) / 200);
    ctx.filter = `blur(${Math.max(4, Math.round(w * 0.012))}px) brightness(1.1) sepia(0.3)`;
    ctx.drawImage(src, 0, 0, w, h);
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
}

function makeCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas indisponibil.');
  return { canvas, ctx };
}

export async function renderEditedImage(custom: LauncherCustom, maxEdge = 2400): Promise<Blob> {
  const img = await loadImage(custom.url);
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);
  const { canvas, ctx } = makeCanvas(w, h);
  paintEdited(ctx, img, w, h, custom);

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

export const isGifUrl = (url: string) => /\.gif(\?|$)/i.test(url);

const GIF_MAX_EDGE = 540;
const GIF_MAX_FRAMES = 120;

interface DecodedFrame {
  bitmap: ImageBitmap;
  delay: number;
}

/** Decodeaza toate cadrele unui GIF (Chromium: ImageDecoder). Intoarce null daca browserul nu poate. */
async function decodeGifFrames(url: string): Promise<DecodedFrame[] | null> {
  const Decoder = (window as any).ImageDecoder;
  if (!Decoder) return null;
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) throw new Error('GIF-ul nu a putut fi descarcat.');
  const buffer = await res.arrayBuffer();
  const decoder = new Decoder({ data: buffer, type: 'image/gif' });
  await decoder.tracks.ready;
  const count: number = decoder.tracks.selectedTrack?.frameCount ?? 1;
  if (count < 2) {
    decoder.close?.();
    return null;
  }
  const step = Math.max(1, Math.ceil(count / GIF_MAX_FRAMES));
  const frames: DecodedFrame[] = [];
  let pending = 0;
  for (let i = 0; i < count; i++) {
    const { image } = await decoder.decode({ frameIndex: i });
    // Durata e in microsecunde; cadrele sarite se aduna la cel pastrat.
    pending += (image.duration ?? 100000) / 1000;
    if (i % step === 0 || i === count - 1) {
      const bitmap = await createImageBitmap(image);
      frames.push({ bitmap, delay: Math.max(20, Math.round(pending)) });
      pending = 0;
    }
    image.close?.();
  }
  decoder.close?.();
  return frames;
}

const tick = () => new Promise<void>((r) => window.setTimeout(r, 0));

/** GIF animat, editat cadru cu cadru. Intoarce null daca nu se poate (atunci se foloseste imaginea statica). */
export async function renderEditedGif(custom: LauncherCustom, onProgress?: (done: number, total: number) => void): Promise<Blob | null> {
  const frames = await decodeGifFrames(custom.url);
  if (!frames || frames.length < 2) return null;
  try {
    const first = frames[0].bitmap;
    const scale = Math.min(1, GIF_MAX_EDGE / Math.max(first.width, first.height));
    const w = Math.max(2, Math.round(first.width * scale));
    const h = Math.max(2, Math.round(first.height * scale));
    const { ctx } = makeCanvas(w, h);
    const encoder = GIFEncoder();
    for (let i = 0; i < frames.length; i++) {
      paintEdited(ctx, frames[i].bitmap, w, h, custom);
      const { data } = ctx.getImageData(0, 0, w, h);
      const palette = quantize(data, 256);
      const index = applyPalette(data, palette);
      encoder.writeFrame(index, w, h, { palette, delay: frames[i].delay, repeat: 0 });
      onProgress?.(i + 1, frames.length);
      await tick();
    }
    encoder.finish();
    return new Blob([encoder.bytes() as BlobPart], { type: 'image/gif' });
  } finally {
    frames.forEach((f) => f.bitmap.close?.());
  }
}

function saveBlob(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Salveaza imaginea editata (jpg, png sau GIF animat). Intoarce o nota daca GIF-ul a trebuit salvat ca imagine statica. */
export async function downloadEditedImage(
  custom: LauncherCustom,
  name = 'launcher-bild',
  onProgress?: (done: number, total: number) => void,
): Promise<string | null> {
  let notice: string | null = null;
  if (isGifUrl(custom.url)) {
    try {
      const gif = await renderEditedGif(custom, onProgress);
      if (gif) {
        saveBlob(gif, `${name}.gif`);
        return null;
      }
      notice = 'Acest browser nu poate prelucra GIF-ul animat (foloseste Chrome sau Edge). Am salvat o imagine statica.';
    } catch {
      notice = 'GIF-ul animat nu a putut fi prelucrat. Am salvat o imagine statica.';
    }
  }
  const blob = await renderEditedImage(custom);
  saveBlob(blob, `${name}.${blob.type === 'image/png' ? 'png' : 'jpg'}`);
  return notice;
}
