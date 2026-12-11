import {
  BadgeBacking,
  ConcreteFinish,
  DEFAULT_LOGO_PREP,
  DominantColor,
  LogoMaskShape,
  LogoPrepSettings,
  ProcessedLogo,
  RgbColor,
} from '../types';

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

/**
 * Removes background using:
 * 1) Border flood-fill (safe for enclosed white areas)
 * 2) Optional enclosed-hole removal (clears trapped white inside O, A, R, P)
 * 3) Explicit Eyedropper-picked colors (erases any clicked color anywhere in the image)
 */
function cleanBackgroundPixels(
  imageData: ImageData,
  opts: {
    removeBackground: boolean;
    removeEnclosedHoles: boolean;
    tolerance: number;
    eyedropperColors: RgbColor[];
  }
): ImageData {
  const { width, height, data } = imageData;
  const total = width * height;
  const hardDist = opts.tolerance * 1.45;
  const softDist = opts.tolerance * 2.15;

  // Step A: Detect outer background color if removeBackground is enabled
  let detectedBg: RgbColor | null = null;
  if (opts.removeBackground) {
    let transparentBorder = 0;
    let borderSamples = 0;
    for (let x = 0; x < width; x += 2) {
      borderSamples += 2;
      if (data[x * 4 + 3] < 30) transparentBorder++;
      if (data[((height - 1) * width + x) * 4 + 3] < 30) transparentBorder++;
    }
    for (let y = 0; y < height; y += 2) {
      borderSamples += 2;
      if (data[y * width * 4 + 3] < 30) transparentBorder++;
      if (data[(y * width + (width - 1)) * 4 + 3] < 30) transparentBorder++;
    }

    if (!(borderSamples > 0 && transparentBorder / borderSamples > 0.6)) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sc = 0;
      const samplePts = [
        [0, 0],
        [width - 1, 0],
        [0, height - 1],
        [width - 1, height - 1],
        [Math.floor(width / 2), 0],
        [Math.floor(width / 2), height - 1],
        [0, Math.floor(height / 2)],
        [width - 1, Math.floor(height / 2)],
      ];
      for (const [sx, sy] of samplePts) {
        const i = (sy * width + sx) * 4;
        if (data[i + 3] > 200) {
          sr += data[i];
          sg += data[i + 1];
          sb += data[i + 2];
          sc++;
        }
      }
      if (sc > 0) {
        detectedBg = { r: sr / sc, g: sg / sc, b: sb / sc };
      }
    }
  }

  const distTo = (i4: number, c: RgbColor) =>
    Math.hypot(data[i4] - c.r, data[i4 + 1] - c.g, data[i4 + 2] - c.b);

  // Step B: Outer border flood-fill for detectedBg
  if (detectedBg) {
    const bg = detectedBg;
    if (opts.removeEnclosedHoles) {
      // Clear both outer border AND enclosed pockets matching background color
      for (let p = 0; p < total; p++) {
        const i4 = p * 4;
        if (data[i4 + 3] < 8) continue;
        const d = distTo(i4, bg);
        if (d <= hardDist) {
          data[i4 + 3] = 0;
        } else if (d <= softDist) {
          const t = (d - hardDist) / Math.max(1, softDist - hardDist);
          data[i4 + 3] = Math.round(data[i4 + 3] * t * t);
        }
      }
    } else {
      const visited = new Uint8Array(total);
      const queue = new Int32Array(total);
      let qHead = 0;
      let qTail = 0;

      const enqueueIfBg = (x: number, y: number) => {
        const p = y * width + x;
        if (visited[p]) return;
        const i4 = p * 4;
        if (data[i4 + 3] < 16 || distTo(i4, bg) <= softDist) {
          visited[p] = 1;
          queue[qTail++] = p;
        }
      };

      for (let x = 0; x < width; x++) {
        enqueueIfBg(x, 0);
        enqueueIfBg(x, height - 1);
      }
      for (let y = 0; y < height; y++) {
        enqueueIfBg(0, y);
        enqueueIfBg(width - 1, y);
      }

      while (qHead < qTail) {
        const p = queue[qHead++];
        const x = p % width;
        const y = (p - x) / width;
        const i4 = p * 4;
        const d = distTo(i4, bg);

        if (d <= hardDist) {
          data[i4 + 3] = 0;
          if (x > 0) enqueueIfBg(x - 1, y);
          if (x < width - 1) enqueueIfBg(x + 1, y);
          if (y > 0) enqueueIfBg(x, y - 1);
          if (y < height - 1) enqueueIfBg(x, y + 1);
        } else if (d <= softDist) {
          const t = (d - hardDist) / Math.max(1, softDist - hardDist);
          data[i4 + 3] = Math.round(data[i4 + 3] * t * t);
        }
      }
    }
  }

  // Step C: Explicit Eyedropper colors (always global across the logo)
  if (opts.eyedropperColors.length > 0) {
    const eyeHard = Math.max(26, opts.tolerance * 1.2);
    const eyeSoft = eyeHard * 1.55;
    for (let p = 0; p < total; p++) {
      const i4 = p * 4;
      if (data[i4 + 3] < 8) continue;
      let minD = Infinity;
      for (const c of opts.eyedropperColors) {
        const d = distTo(i4, c);
        if (d < minD) minD = d;
      }
      if (minD <= eyeHard) {
        data[i4 + 3] = 0;
      } else if (minD <= eyeSoft) {
        const t = (minD - eyeHard) / Math.max(1, eyeSoft - eyeHard);
        data[i4 + 3] = Math.round(data[i4 + 3] * t * t);
      }
    }
  }

  return imageData;
}

/**
 * Extracts up to 5 perceptually distinct dominant colors from non-transparent pixels.
 */
function extractDominantColors(canvas: HTMLCanvasElement): DominantColor[] {
  const ctx = canvas.getContext('2d')!;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
  let totalVisible = 0;

  // Sample every 2nd pixel for speed
  for (let i = 0; i < data.length; i += 8) {
    if (data[i + 3] < 120) continue;
    totalVisible++;
    const qr = Math.round(data[i] / 28) * 28;
    const qg = Math.round(data[i + 1] / 28) * 28;
    const qb = Math.round(data[i + 2] / 28) * 28;
    const key = `${qr},${qg},${qb}`;
    const entry = buckets.get(key);
    if (entry) {
      entry.r += data[i];
      entry.g += data[i + 1];
      entry.b += data[i + 2];
      entry.count++;
    } else {
      buckets.set(key, { r: data[i], g: data[i + 1], b: data[i + 2], count: 1 });
    }
  }

  if (totalVisible === 0) return [];

  const sorted = [...buckets.values()]
    .map((b) => ({
      r: Math.round(b.r / b.count),
      g: Math.round(b.g / b.count),
      b: Math.round(b.b / b.count),
      count: b.count,
    }))
    .sort((a, b) => b.count - a.count);

  const picked: DominantColor[] = [];
  for (const cand of sorted) {
    if (picked.length >= 5) break;
    if (cand.count / totalVisible < 0.015) continue;
    const tooClose = picked.some(
      (p) => Math.hypot(p.r - cand.r, p.g - cand.g, p.b - cand.b) < 52
    );
    if (!tooClose) {
      picked.push({
        hex: rgbToHex(cand.r, cand.g, cand.b),
        r: cand.r,
        g: cand.g,
        b: cand.b,
        ratio: cand.count / totalVisible,
      });
    }
  }
  return picked;
}

/**
 * Applies user-selected per-color swaps (smoothly replacing matching hue/color clusters).
 */
function applyColorSwaps(
  canvas: HTMLCanvasElement,
  colorSwaps: Record<string, string>
): HTMLCanvasElement {
  const entries = Object.entries(colorSwaps).map(([srcHex, dstHex]) => ({
    src: hexToRgb(srcHex),
    dst: hexToRgb(dstHex),
  }));
  if (entries.length === 0) return canvas;

  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(canvas, 0, 0);
  const imgData = ctx.getImageData(0, 0, out.width, out.height);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 14) continue;
    let bestIdx = -1;
    let bestDist = 72;
    for (let j = 0; j < entries.length; j++) {
      const dist = Math.hypot(
        d[i] - entries[j].src.r,
        d[i + 1] - entries[j].src.g,
        d[i + 2] - entries[j].src.b
      );
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = j;
      }
    }
    if (bestIdx >= 0) {
      const blend = Math.max(0, Math.min(1, 1 - bestDist / 72));
      const { dst } = entries[bestIdx];
      d[i] = Math.round(d[i] + (dst.r - d[i]) * blend);
      d[i + 1] = Math.round(d[i + 1] + (dst.g - d[i + 1]) * blend);
      d[i + 2] = Math.round(d[i + 2] + (dst.b - d[i + 2]) * blend);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

/**
 * Auto-trims empty transparent padding around the logo.
 */
function trimCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = src.getContext('2d')!;
  const { width, height } = src;
  const data = ctx.getImageData(0, 0, width, height).data;

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 14) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        found = true;
      }
    }
  }

  if (!found) return src;

  const pad = Math.max(4, Math.round(Math.max(maxX - minX, maxY - minY) * 0.03));
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(width - sx, maxX - minX + 1 + pad * 2);
  const sh = Math.min(height - sy, maxY - minY + 1 + pad * 2);

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  out.getContext('2d')!.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
  return out;
}

function applyMaskShape(src: HTMLCanvasElement, mask: LogoMaskShape): HTMLCanvasElement {
  if (mask === 'none') return src;
  const w = src.width;
  const h = src.height;
  const size = mask === 'circle' ? Math.min(w, h) : 0;
  const out = document.createElement('canvas');
  out.width = mask === 'circle' ? size : w;
  out.height = mask === 'circle' ? size : h;
  const ctx = out.getContext('2d')!;
  ctx.save();
  ctx.beginPath();
  if (mask === 'circle') {
    ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(src, (size - w) / 2, (size - h) / 2);
  } else {
    const r = Math.min(w, h) * 0.18;
    ctx.roundRect(1, 1, w - 2, h - 2, r);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(src, 0, 0);
  }
  ctx.restore();
  return out;
}

function appendSlogan(
  src: HTMLCanvasElement,
  sloganText: string,
  textColor: string
): HTMLCanvasElement {
  const clean = sloganText.trim();
  if (!clean) return src;

  const fontSize = Math.max(18, Math.round(Math.min(src.width * 0.11, src.height * 0.24)));
  const gap = Math.round(fontSize * 0.55);
  const extraH = Math.round(fontSize * 1.45 + gap);

  const out = document.createElement('canvas');
  out.width = Math.max(src.width, Math.round(clean.length * fontSize * 0.72));
  out.height = src.height + extraH;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(src, (out.width - src.width) / 2, 0);

  ctx.fillStyle = textColor;
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "Cairo", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, out.width / 2, src.height + gap + fontSize * 0.55);
  return out;
}

function wrapWithBadgeBacking(
  src: HTMLCanvasElement,
  backing: BadgeBacking
): HTMLCanvasElement {
  if (backing === 'none') return src;

  const padX = Math.round(Math.max(src.width, src.height) * 0.22);
  const padY = Math.round(Math.max(src.width, src.height) * 0.18);

  let w = src.width + padX * 2;
  let h = src.height + padY * 2;
  if (backing === 'white_circle') {
    const diam = Math.round(Math.hypot(src.width, src.height) * 1.18);
    w = diam;
    h = diam;
  }

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;

  ctx.save();
  ctx.beginPath();
  if (backing === 'white_circle') {
    ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
  } else {
    ctx.roundRect(2, 2, w - 4, h - 4, Math.min(w, h) * 0.28);
  }
  ctx.closePath();

  if (backing === 'frosted_pill') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.84)');
    g.addColorStop(1, 'rgba(235, 240, 248, 0.72)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = Math.max(2, w * 0.01);
    ctx.stroke();
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.85, '#F5F7FA');
    g.addColorStop(1, '#E6EBF2');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 28, 44, 0.12)';
    ctx.lineWidth = Math.max(1.5, w * 0.008);
    ctx.stroke();
  }

  ctx.drawImage(src, (w - src.width) / 2, (h - src.height) / 2);

  // Subtle epoxy domed specular highlight across upper arc
  ctx.clip();
  const dome = ctx.createLinearGradient(0, 0, 0, h * 0.48);
  dome.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
  dome.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = dome;
  ctx.fillRect(0, 0, w, h * 0.48);
  ctx.restore();

  return out;
}

/**
 * COLOR-SAFE SMART ADAPTATION:
 * Preserves colorful brand elements (orange, blue, green, gold, red, etc.) in their EXACT original colors,
 * while intelligently flipping ONLY neutral dark pixels (like black text) to crisp white on dark items,
 * or neutral pure-white pixels to charcoal on light items.
 */
function createSmartColorAdaptedVariant(
  base: HTMLCanvasElement,
  targetSurface: 'dark' | 'light'
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = base.width;
  out.height = base.height;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(base, 0, 0);

  const imgData = ctx.getImageData(0, 0, out.width, out.height);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 12) continue;
    const [, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);

    if (targetSurface === 'dark') {
      // Flip ONLY neutral dark pixels (black/charcoal text & dark outlines) -> crisp white/silver!
      if (s < 0.22 && l < 0.38) {
        const lift = 1 - l / 0.38;
        const target = Math.round(235 + 18 * lift);
        d[i] = Math.round(d[i] + (target - d[i]) * Math.min(1, lift * 1.45));
        d[i + 1] = Math.round(d[i + 1] + (target - d[i + 1]) * Math.min(1, lift * 1.45));
        d[i + 2] = Math.round(d[i + 2] + (target - d[i + 2]) * Math.min(1, lift * 1.45));
      } else if (l < 0.22 && s >= 0.22) {
        // Very dark navy/maroon brand color on black item: brighten slightly so it stays legible & colorful
        d[i] = Math.min(255, Math.round(d[i] * 1.65 + 48));
        d[i + 1] = Math.min(255, Math.round(d[i + 1] * 1.65 + 48));
        d[i + 2] = Math.min(255, Math.round(d[i + 2] * 1.65 + 48));
      }
    } else {
      // On light surfaces: flip ONLY neutral pure-white pixels -> crisp charcoal!
      if (s < 0.18 && l > 0.84) {
        const drop = (l - 0.84) / 0.16;
        const target = 28;
        d[i] = Math.round(d[i] + (target - d[i]) * Math.min(1, drop * 1.4));
        d[i + 1] = Math.round(d[i + 1] + (target - d[i + 1]) * Math.min(1, drop * 1.4));
        d[i + 2] = Math.round(d[i + 2] + (target - d[i + 2]) * Math.min(1, drop * 1.4));
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

function createMonochromeVariant(
  base: HTMLCanvasElement,
  kind: 'white' | 'silver' | 'gold' | 'dark' | 'deboss'
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = base.width;
  out.height = base.height;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(base, 0, 0);

  ctx.globalCompositeOperation = 'source-in';
  const grad = ctx.createLinearGradient(0, 0, out.width, out.height);

  if (kind === 'white') {
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.5, '#F5F7FA');
    grad.addColorStop(1, '#E6ECF2');
  } else if (kind === 'silver') {
    grad.addColorStop(0, '#F8FAFC');
    grad.addColorStop(0.28, '#CBD5E1');
    grad.addColorStop(0.55, '#F1F5F9');
    grad.addColorStop(0.8, '#94A3B8');
    grad.addColorStop(1, '#E2E8F0');
  } else if (kind === 'gold') {
    grad.addColorStop(0, '#FCE8B6');
    grad.addColorStop(0.32, '#E5B96B');
    grad.addColorStop(0.58, '#F6DA97');
    grad.addColorStop(0.84, '#BD873E');
    grad.addColorStop(1, '#E9C177');
  } else if (kind === 'deboss') {
    // Blind deboss / recessed leather press
    grad.addColorStop(0, 'rgba(10, 12, 16, 0.72)');
    grad.addColorStop(0.6, 'rgba(24, 28, 36, 0.55)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.22)');
  } else {
    grad.addColorStop(0, '#1D2430');
    grad.addColorStop(0.5, '#11161F');
    grad.addColorStop(1, '#232B38');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.globalCompositeOperation = 'source-over';
  return out;
}

/**
 * Adds a subtle diagonal satin-stitch thread texture over a color-safe logo for realistic embroidery previews.
 */
function createEmbroideryVariant(base: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = base.width;
  out.height = base.height;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(base, 0, 0);

  // Build diagonal woven thread micro-pattern
  const patCanvas = document.createElement('canvas');
  patCanvas.width = 6;
  patCanvas.height = 6;
  const pctx = patCanvas.getContext('2d')!;
  pctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  pctx.lineWidth = 1.2;
  pctx.beginPath();
  pctx.moveTo(0, 6);
  pctx.lineTo(6, 0);
  pctx.stroke();
  pctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
  pctx.beginPath();
  pctx.moveTo(0, 3);
  pctx.lineTo(3, 0);
  pctx.moveTo(3, 6);
  pctx.lineTo(6, 3);
  pctx.stroke();

  const pattern = ctx.createPattern(patCanvas, 'repeat');
  if (pattern) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.globalCompositeOperation = 'source-over';
  }
  return out;
}

function analyzeColorProfile(canvas: HTMLCanvasElement): {
  avgLuminance: number;
  hasChromaticColors: boolean;
} {
  const ctx = canvas.getContext('2d')!;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let lumSum = 0;
  let count = 0;
  let chromaticCount = 0;

  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3] > 60) {
      const [, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      lumSum += l;
      count++;
      if (s > 0.22 && l > 0.12 && l < 0.92) chromaticCount++;
    }
  }
  return {
    avgLuminance: count > 0 ? lumSum / count : 0.5,
    hasChromaticColors: count > 0 && chromaticCount / count > 0.08,
  };
}

/**
 * Full client-side logo processing pipeline:
 * Crop -> BG Removal (outer + optional holes + eyedropper) -> Extract Dominant Colors ->
 * Apply Color Swaps -> Auto-Trim -> Mask -> Optional Slogan -> Optional Badge Backing ->
 * Synthesize Color-Safe Smart & Print Technique Variants.
 */
export async function processLogoImage(
  src: string,
  fileName: string,
  partialOpts: Partial<LogoPrepSettings> = {}
): Promise<ProcessedLogo> {
  const opts: LogoPrepSettings = { ...DEFAULT_LOGO_PREP, ...partialOpts };
  const img = await loadImageElement(src);

  const natW = img.naturalWidth || 512;
  const natH = img.naturalHeight || 512;

  // Apply normalized crop rect first
  const cx = Math.max(0, Math.min(0.9, opts.crop.x));
  const cy = Math.max(0, Math.min(0.9, opts.crop.y));
  const cw = Math.max(0.1, Math.min(1 - cx, opts.crop.w));
  const ch = Math.max(0.1, Math.min(1 - cy, opts.crop.h));

  const srcX = Math.round(cx * natW);
  const srcY = Math.round(cy * natH);
  const srcW = Math.max(1, Math.round(cw * natW));
  const srcH = Math.max(1, Math.round(ch * natH));

  const MAX_DIM = 760;
  const scale = Math.min(1, MAX_DIM / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, w, h);

  if (opts.removeBackground || opts.eyedropperColors.length > 0) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const cleaned = cleanBackgroundPixels(imgData, {
      removeBackground: opts.removeBackground,
      removeEnclosedHoles: opts.removeEnclosedHoles,
      tolerance: opts.tolerance,
      eyedropperColors: opts.eyedropperColors,
    });
    ctx.putImageData(cleaned, 0, 0);
  }

  // Extract dominant palette BEFORE applying color swaps so UI swatches remain stable
  const dominantColors = extractDominantColors(work);
  const swapped = applyColorSwaps(work, opts.colorSwaps);
  const trimmed = trimCanvas(swapped);
  const masked = applyMaskShape(trimmed, opts.maskShape);

  const { avgLuminance, hasChromaticColors } = analyzeColorProfile(masked);

  // Build base canvases with optional slogan & badge backing
  const originalBase = wrapWithBadgeBacking(
    appendSlogan(masked, opts.sloganText, avgLuminance < 0.4 ? '#141C2C' : '#FFFFFF'),
    opts.badgeBacking
  );

  // Smart color-safe variants (if badge backing is active, logo sits on bright badge so use light-surface contrast!)
  const smartDarkInner =
    opts.badgeBacking !== 'none'
      ? createSmartColorAdaptedVariant(masked, 'light')
      : createSmartColorAdaptedVariant(masked, 'dark');
  const smartLightInner = createSmartColorAdaptedVariant(masked, 'light');

  const smartOnDark = wrapWithBadgeBacking(
    appendSlogan(
      smartDarkInner,
      opts.sloganText,
      opts.badgeBacking !== 'none' ? '#141C2C' : '#F8FAFC'
    ),
    opts.badgeBacking
  );
  const smartOnLight = wrapWithBadgeBacking(
    appendSlogan(smartLightInner, opts.sloganText, '#141C2C'),
    opts.badgeBacking
  );

  const monoTarget = appendSlogan(masked, opts.sloganText, '#FFFFFF');

  const variants: ProcessedLogo['variants'] = {
    original: originalBase,
    smartOnDark,
    smartOnLight,
    white: createMonochromeVariant(monoTarget, 'white'),
    silver: createMonochromeVariant(monoTarget, 'silver'),
    gold: createMonochromeVariant(monoTarget, 'gold'),
    deboss: createMonochromeVariant(monoTarget, 'deboss'),
    embroidery: createEmbroideryVariant(smartOnDark),
    embroideryOnLight: createEmbroideryVariant(smartOnLight),
    dark: createMonochromeVariant(monoTarget, 'dark'),
  };

  return {
    fileName,
    width: originalBase.width,
    height: originalBase.height,
    avgLuminance,
    hasChromaticColors,
    dominantColors,
    variants,
  };
}

export function getSampleVoraLogoDataUrl(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 260">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#F7DDA1"/>
        <stop offset="50%" stop-color="#E4B66A"/>
        <stop offset="100%" stop-color="#BA843E"/>
      </linearGradient>
    </defs>
    <path d="M112 42h44c12 0 22 7 29 19l33 56-22 32c-8 10-22 10-30 0L112 42z" fill="url(#g)"/>
    <path d="M270 42h-40c-14 0-26 9-31 23l-11 28 24 38 58-89z" fill="url(#g)"/>
    <path d="M294 8l7 21 21 7-21 7-7 21-7-21-21-7 21-7z" fill="url(#g)"/>
    <text x="210" y="218" text-anchor="middle" fill="#141C2C" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-weight="800" font-size="52" letter-spacing="22">VORA</text>
    <text x="210" y="248" text-anchor="middle" fill="#C8923E" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-weight="600" font-size="16" letter-spacing="3">LEAVE AN IMPRESSION</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
