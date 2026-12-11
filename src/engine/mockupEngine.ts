import {
  DEFAULT_ADJUSTMENT,
  FinishMode,
  FitPreset,
  ItemAdjustment,
  Point2D,
  PrintZone,
  ProcessedLogo,
  Product,
} from '../types';
import { loadImageElement } from './logoProcessor';

const imageCache = new Map<string, Promise<HTMLImageElement>>();

export const FIT_PRESET_MULTIPLIER: Record<FitPreset, number> = {
  compact: 0.8,
  balanced: 1.0,
  bold: 1.18,
};

export function getCachedProductImage(url: string): Promise<HTMLImageElement> {
  let cached = imageCache.get(url);
  if (!cached) {
    cached = loadImageElement(url).catch((err) => {
      imageCache.delete(url);
      throw err;
    });
    imageCache.set(url, cached);
  }
  return cached;
}

function computeUnitSquareHomography(quad: [Point2D, Point2D, Point2D, Point2D]): number[] {
  const src: [number, number][] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const [u, v] = src[i];
    const { x, y } = quad[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) pivot = row;
    }
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];

    const diag = A[col][col] || 1e-12;
    for (let j = col; j < n; j++) A[col][j] /= diag;
    b[col] /= diag;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      for (let j = col; j < n; j++) A[row][j] -= factor * A[col][j];
      b[row] -= factor * b[col];
    }
  }

  return [b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1];
}

function projectPoint(H: number[], u: number, v: number): Point2D {
  const denom = H[6] * u + H[7] * v + H[8];
  const inv = denom === 0 ? 1 : 1 / denom;
  return {
    x: (H[0] * u + H[1] * v + H[2]) * inv,
    y: (H[3] * u + H[4] * v + H[5]) * inv,
  };
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  sx0: number,
  sy0: number,
  sx1: number,
  sy1: number,
  sx2: number,
  sy2: number,
  dx0: number,
  dy0: number,
  dx1: number,
  dy1: number,
  dx2: number,
  dy2: number
) {
  const denom = sx0 * (sy1 - sy2) + sx1 * (sy2 - sy0) + sx2 * (sy0 - sy1);
  if (Math.abs(denom) < 1e-6) return;

  const cx = (dx0 + dx1 + dx2) / 3;
  const cy = (dy0 + dy1 + dy2) / 3;
  const expand = (px: number, py: number) => {
    const vx = px - cx;
    const vy = py - cy;
    const len = Math.hypot(vx, vy) || 1;
    return [px + (vx / len) * 0.45, py + (vy / len) * 0.45];
  };
  const [ex0, ey0] = expand(dx0, dy0);
  const [ex1, ey1] = expand(dx1, dy1);
  const [ex2, ey2] = expand(dx2, dy2);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ex0, ey0);
  ctx.lineTo(ex1, ey1);
  ctx.lineTo(ex2, ey2);
  ctx.closePath();
  ctx.clip();

  const a = (dx0 * (sy1 - sy2) + dx1 * (sy2 - sy0) + dx2 * (sy0 - sy1)) / denom;
  const b = (dy0 * (sy1 - sy2) + dy1 * (sy2 - sy0) + dy2 * (sy0 - sy1)) / denom;
  const c = (dx0 * (sx2 - sx1) + dx1 * (sx0 - sx2) + dx2 * (sx1 - sx0)) / denom;
  const d = (dy0 * (sx2 - sx1) + dy1 * (sx0 - sx2) + dy2 * (sx1 - sx0)) / denom;
  const e =
    (dx0 * (sx1 * sy2 - sx2 * sy1) +
      dx1 * (sx2 * sy0 - sx0 * sy2) +
      dx2 * (sx0 * sy1 - sx1 * sy0)) /
    denom;
  const f =
    (dy0 * (sx1 * sy2 - sx2 * sy1) +
      dy1 * (sx2 * sy0 - sx0 * sy2) +
      dy2 * (sx0 * sy1 - sx1 * sy0)) /
    denom;

  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

/**
 * Determines whether a zone prefers a Compact Icon Mark when the user provides dual logos.
 */
function isCompactZone(zone: PrintZone, quadW: number, quadH: number): boolean {
  if (zone.clipShape === 'ellipse') return true;
  const aspect = quadW / Math.max(1, quadH);
  const isNearSquare = aspect >= 0.72 && aspect <= 1.38;
  const label = zone.label.toLowerCase();
  if (label.includes('chest') || label.includes('medallion') || label.includes('hub')) {
    return true;
  }
  return isNearSquare && Math.max(quadW, quadH) < 160;
}

/**
 * Selects the best canvas variant for a zone while PRESERVING original brand colors in Smart Auto mode!
 */
function pickZoneVariantCanvas(
  zone: PrintZone,
  logo: ProcessedLogo,
  requestedFinish: FinishMode
): { canvas: HTMLCanvasElement; isLightStyle: boolean; mode: FinishMode } {
  const isDarkSurface = zone.surface === 'dark_matte' || zone.surface === 'fabric_dark';

  if (requestedFinish === 'auto') {
    return {
      canvas: isDarkSurface ? logo.variants.smartOnDark : logo.variants.smartOnLight,
      isLightStyle: isDarkSurface,
      mode: 'auto',
    };
  }

  if (requestedFinish === 'embroidery') {
    return {
      canvas: isDarkSurface ? logo.variants.embroidery : logo.variants.embroideryOnLight,
      isLightStyle: isDarkSurface,
      mode: 'embroidery',
    };
  }

  return {
    canvas: logo.variants[requestedFinish],
    isLightStyle:
      requestedFinish === 'white' ||
      requestedFinish === 'silver' ||
      requestedFinish === 'gold',
    mode: requestedFinish,
  };
}

/**
 * Evaluates whether the client's logo fits well or feels cramped on a product's primary zone.
 */
export function evaluateProductLogoFit(
  product: Product,
  primaryLogo: ProcessedLogo | null,
  iconLogo: ProcessedLogo | null,
  autoRotate = true
): 'great' | 'tight' {
  if (!primaryLogo || product.zones.length === 0) return 'great';
  const z = product.zones[0];
  const w =
    (Math.hypot(z.corners[1].x - z.corners[0].x, z.corners[1].y - z.corners[0].y) +
      Math.hypot(z.corners[2].x - z.corners[3].x, z.corners[2].y - z.corners[3].y)) /
    2;
  const h =
    (Math.hypot(z.corners[3].x - z.corners[0].x, z.corners[3].y - z.corners[0].y) +
      Math.hypot(z.corners[2].x - z.corners[1].x, z.corners[2].y - z.corners[1].y)) /
    2;
  const zoneAspect = w / Math.max(0.01, h);
  const logoAspect = primaryLogo.width / Math.max(1, primaryLogo.height);

  // If user already supplied an icon mark for circular/square compact zones, fit is great!
  if (iconLogo && (z.clipShape === 'ellipse' || (zoneAspect > 0.7 && zoneAspect < 1.4))) {
    return 'great';
  }

  // Compute area efficiency with or without smart 90° auto-rotation
  const efficiency = (la: number, za: number) => Math.min(la / za, za / la);
  const effNormal = efficiency(logoAspect, zoneAspect);
  const effRot = autoRotate ? efficiency(1 / logoAspect, zoneAspect) : 0;
  const bestEff = Math.max(effNormal, effRot);

  return bestEff < 0.34 ? 'tight' : 'great';
}

/**
 * Prepares an intermediate logo plate sized to fit the target quad aspect ratio,
 * including optional smart 90° orientation for narrow vertical/horizontal surfaces.
 */
function buildFittedLogoPlate(
  logoCanvas: HTMLCanvasElement,
  quadW: number,
  quadH: number,
  adj: ItemAdjustment,
  fitScaleMultiplier: number,
  autoRotate: boolean
): HTMLCanvasElement {
  const plateW = Math.max(180, Math.min(680, Math.round(quadW * 1.5)));
  const plateH = Math.max(180, Math.min(680, Math.round(quadH * 1.5)));
  const plate = document.createElement('canvas');
  plate.width = plateW;
  plate.height = plateH;
  const ctx = plate.getContext('2d')!;

  const logoAspect = logoCanvas.width / Math.max(1, logoCanvas.height);
  const plateAspect = plateW / Math.max(1, plateH);

  // Smart Auto-Orientation: if rotating 90° yields significantly larger readable area on narrow items
  // (e.g., wide horizontal logo on vertical pen barrel or vertical silver keychain bar)
  let autoRotDeg = 0;
  if (autoRotate && Math.abs(adj.rotation) < 5) {
    const areaNormal = Math.min(plateW, plateH * logoAspect) * Math.min(plateH, plateW / logoAspect);
    const areaRot = Math.min(plateW, plateH / logoAspect) * Math.min(plateH, plateW * logoAspect);
    if (areaRot > areaNormal * 1.28) {
      autoRotDeg = 90;
    }
  }

  const totalRot = adj.rotation + autoRotDeg;
  const rotated90 = Math.abs(autoRotDeg) === 90;
  const effLogoAspect = rotated90 ? 1 / logoAspect : logoAspect;

  const padRatio = 0.88;
  const combinedScale = adj.scale * fitScaleMultiplier;
  let drawW: number;
  let drawH: number;
  if (effLogoAspect > plateAspect) {
    drawW = plateW * padRatio * combinedScale;
    drawH = drawW / effLogoAspect;
  } else {
    drawH = plateH * padRatio * combinedScale;
    drawW = drawH * effLogoAspect;
  }

  // If rotated 90°, swap draw dimensions back to unrotated logo local coordinates
  const localW = rotated90 ? drawH : drawW;
  const localH = rotated90 ? drawW : drawH;

  ctx.save();
  ctx.translate(plateW * (0.5 + adj.offsetX), plateH * (0.5 + adj.offsetY));
  if (totalRot !== 0) {
    ctx.rotate((totalRot * Math.PI) / 180);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(logoCanvas, -localW / 2, -localH / 2, localW, localH);
  ctx.restore();

  return plate;
}

export interface RenderMockupOptions {
  iconLogo?: ProcessedLogo | null;
  globalFinish?: FinishMode;
  fitPreset?: FitPreset;
  autoRotate?: boolean;
  adjustment?: ItemAdjustment;
  maxWidth?: number;
  showZoneGuides?: boolean;
  /** Optional 0..1 vertical split ratio for Before/After comparison (left=blank, right=branded) */
  splitRatio?: number | null;
}

export async function renderProductMockup(
  canvas: HTMLCanvasElement,
  product: Product,
  logo: ProcessedLogo | null,
  options: RenderMockupOptions = {}
): Promise<void> {
  const img = await getCachedProductImage(product.imageUrl);
  const maxW = options.maxWidth || 960;
  const scale = Math.min(1, maxW / img.naturalWidth);
  const W = Math.max(1, Math.round(img.naturalWidth * scale));
  const H = Math.max(1, Math.round(img.naturalHeight * scale));

  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }

  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(img, 0, 0, W, H);

  if (!logo && !options.showZoneGuides) return;

  const adj: ItemAdjustment = options.adjustment || DEFAULT_ADJUSTMENT;
  const effectiveFinish: FinishMode =
    adj.finish !== 'auto' ? adj.finish : options.globalFinish || 'auto';
  const fitMultiplier = FIT_PRESET_MULTIPLIER[options.fitPreset || 'balanced'];
  const autoRotate = options.autoRotate !== false;

  // Optional Before/After clip: brand only right side of splitRatio
  const useSplit = typeof options.splitRatio === 'number';
  if (useSplit) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(W * (options.splitRatio as number), 0, W, H);
    ctx.clip();
  }

  for (const zone of product.zones) {
    const quad: [Point2D, Point2D, Point2D, Point2D] = [
      { x: zone.corners[0].x * W, y: zone.corners[0].y * H },
      { x: zone.corners[1].x * W, y: zone.corners[1].y * H },
      { x: zone.corners[2].x * W, y: zone.corners[2].y * H },
      { x: zone.corners[3].x * W, y: zone.corners[3].y * H },
    ];

    if (logo) {
      const topW = Math.hypot(quad[1].x - quad[0].x, quad[1].y - quad[0].y);
      const botW = Math.hypot(quad[2].x - quad[3].x, quad[2].y - quad[3].y);
      const leftH = Math.hypot(quad[3].x - quad[0].x, quad[3].y - quad[0].y);
      const rightH = Math.hypot(quad[2].x - quad[1].x, quad[2].y - quad[1].y);
      const quadW = Math.max(20, (topW + botW) / 2);
      const quadH = Math.max(20, (leftH + rightH) / 2);

      // Dual-logo routing
      let activeLogo = logo;
      if (options.iconLogo) {
        if (adj.logoChoice === 'icon') {
          activeLogo = options.iconLogo;
        } else if (adj.logoChoice !== 'primary' && isCompactZone(zone, quadW, quadH)) {
          activeLogo = options.iconLogo;
        }
      }

      const { canvas: variantCanvas, isLightStyle, mode } = pickZoneVariantCanvas(
        zone,
        activeLogo,
        effectiveFinish
      );

      const plate = buildFittedLogoPlate(
        variantCanvas,
        quadW,
        quadH,
        adj,
        fitMultiplier,
        autoRotate
      );
      const Hmat = computeUnitSquareHomography(quad);

      const layer = document.createElement('canvas');
      layer.width = W;
      layer.height = H;
      const lctx = layer.getContext('2d')!;

      lctx.save();
      lctx.beginPath();
      if (zone.clipShape === 'ellipse') {
        const steps = 36;
        for (let i = 0; i <= steps; i++) {
          const theta = (i / steps) * Math.PI * 2;
          const pt = projectPoint(
            Hmat,
            0.5 + 0.48 * Math.cos(theta),
            0.5 + 0.48 * Math.sin(theta)
          );
          if (i === 0) lctx.moveTo(pt.x, pt.y);
          else lctx.lineTo(pt.x, pt.y);
        }
      } else {
        lctx.moveTo(quad[0].x, quad[0].y);
        lctx.lineTo(quad[1].x, quad[1].y);
        lctx.lineTo(quad[2].x, quad[2].y);
        lctx.lineTo(quad[3].x, quad[3].y);
      }
      lctx.closePath();
      lctx.clip();

      const steps = W > 700 ? 12 : 8;
      const pW = plate.width;
      const pH = plate.height;

      const grid: Point2D[][] = [];
      for (let iy = 0; iy <= steps; iy++) {
        const row: Point2D[] = [];
        const v = iy / steps;
        for (let ix = 0; ix <= steps; ix++) {
          row.push(projectPoint(Hmat, ix / steps, v));
        }
        grid.push(row);
      }

      for (let iy = 0; iy < steps; iy++) {
        const sy0 = (iy / steps) * pH;
        const sy1 = ((iy + 1) / steps) * pH;
        for (let ix = 0; ix < steps; ix++) {
          const sx0 = (ix / steps) * pW;
          const sx1 = ((ix + 1) / steps) * pW;
          const p00 = grid[iy][ix];
          const p10 = grid[iy][ix + 1];
          const p11 = grid[iy + 1][ix + 1];
          const p01 = grid[iy + 1][ix];

          drawTexturedTriangle(
            lctx,
            plate,
            sx0,
            sy0,
            sx1,
            sy0,
            sx1,
            sy1,
            p00.x,
            p00.y,
            p10.x,
            p10.y,
            p11.x,
            p11.y
          );
          drawTexturedTriangle(
            lctx,
            plate,
            sx0,
            sy0,
            sx1,
            sy1,
            sx0,
            sy1,
            p00.x,
            p00.y,
            p11.x,
            p11.y,
            p01.x,
            p01.y
          );
        }
      }
      lctx.restore();

      const baseAlpha = Math.max(0.15, Math.min(1, (zone.opacity ?? 0.9) * adj.opacity));
      ctx.save();

      if (mode === 'deboss') {
        // Blind deboss: recessed top inner shadow + subtle lower light rim
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = baseAlpha * 0.72;
        ctx.drawImage(layer, 0, 0);
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = baseAlpha * 0.2;
        ctx.drawImage(layer, 0, Math.max(1, W * 0.0018));
      } else if (mode === 'embroidery') {
        // Raised stitched look with subtle drop shadow
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = Math.max(1.5, W * 0.003);
        ctx.shadowOffsetY = Math.max(1.2, W * 0.0018);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.min(1, baseAlpha * 1.04);
        ctx.drawImage(layer, 0, 0);
      } else {
        if (isLightStyle && (zone.surface === 'dark_matte' || zone.surface === 'fabric_dark')) {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
          ctx.shadowBlur = Math.max(1, W * 0.0022);
          ctx.shadowOffsetY = Math.max(0.8, W * 0.0012);
        }

        if (
          (zone.surface === 'fabric_light' || zone.surface === 'light_matte') &&
          mode !== 'white' &&
          mode !== 'gold' &&
          mode !== 'silver'
        ) {
          ctx.globalCompositeOperation = 'multiply';
          ctx.globalAlpha = baseAlpha;
          ctx.drawImage(layer, 0, 0);
        } else if (zone.surface === 'metallic' && mode === 'dark') {
          ctx.globalCompositeOperation = 'multiply';
          ctx.globalAlpha = baseAlpha * 0.92;
          ctx.drawImage(layer, 0, 0);
        } else {
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = baseAlpha;
          ctx.drawImage(layer, 0, 0);
        }
      }

      // Subtle product sheen/lighting pass so cylindrical bottles & fabric weave breathe through
      const shade = zone.shadingStrength ?? 0.3;
      if (shade > 0.05 && mode !== 'deboss') {
        ctx.shadowColor = 'transparent';
        ctx.globalCompositeOperation = 'soft-light';
        ctx.globalAlpha = shade * 0.34;
        ctx.drawImage(img, 0, 0, W, H);
      }

      ctx.restore();
    }

    if (options.showZoneGuides) {
      ctx.save();
      ctx.strokeStyle = 'rgba(200, 146, 62, 0.9)';
      ctx.lineWidth = Math.max(1.5, W * 0.003);
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(quad[0].x, quad[0].y);
      ctx.lineTo(quad[1].x, quad[1].y);
      ctx.lineTo(quad[2].x, quad[2].y);
      ctx.lineTo(quad[3].x, quad[3].y);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  if (useSplit) {
    ctx.restore();
    // Draw crisp gold Before/After divider line
    const sx = W * (options.splitRatio as number);
    ctx.save();
    ctx.strokeStyle = '#E4B86B';
    ctx.lineWidth = Math.max(2, W * 0.003);
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, H);
    ctx.stroke();
    ctx.restore();
  }
}
