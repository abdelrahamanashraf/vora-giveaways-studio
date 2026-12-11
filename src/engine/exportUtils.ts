import JSZip from 'jszip';
import {
  BrandConfig,
  DEFAULT_ADJUSTMENT,
  FinishMode,
  FitPreset,
  ItemAdjustment,
  Lang,
  ProcessedLogo,
  Product,
  ThemeMode,
} from '../types';
import { loadImageElement } from './logoProcessor';
import { renderProductMockup } from './mockupEngine';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode canvas'));
      },
      type,
      0.95
    );
  });
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export interface ExportRenderContext {
  logo: ProcessedLogo | null;
  iconLogo: ProcessedLogo | null;
  globalFinish: FinishMode;
  fitPreset: FitPreset;
  autoRotate: boolean;
}

export async function downloadSingleMockup(
  product: Product,
  ctxOpts: ExportRenderContext,
  adjustment?: ItemAdjustment
) {
  const canvas = document.createElement('canvas');
  await renderProductMockup(canvas, product, ctxOpts.logo, {
    iconLogo: ctxOpts.iconLogo,
    globalFinish: ctxOpts.globalFinish,
    fitPreset: ctxOpts.fitPreset,
    autoRotate: ctxOpts.autoRotate,
    adjustment: adjustment || DEFAULT_ADJUSTMENT,
    maxWidth: 1400,
  });
  const blob = await canvasToBlob(canvas, 'image/png');
  triggerDownload(blob, `VORA-${slugify(product.nameEn)}.png`);
}

export async function downloadMockupsZip(
  products: Product[],
  ctxOpts: ExportRenderContext,
  adjustments: Record<string, ItemAdjustment>,
  zipName = 'VORA-Giveaway-Mockups.zip'
) {
  const zip = new JSZip();
  const folder = zip.folder('VORA-Mockups') || zip;
  const canvas = document.createElement('canvas');

  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    await renderProductMockup(canvas, p, ctxOpts.logo, {
      iconLogo: ctxOpts.iconLogo,
      globalFinish: ctxOpts.globalFinish,
      fitPreset: ctxOpts.fitPreset,
      autoRotate: ctxOpts.autoRotate,
      adjustment: adjustments[p.id] || DEFAULT_ADJUSTMENT,
      maxWidth: 1100,
    });
    const blob = await canvasToBlob(canvas, 'image/png');
    const prefix = String(i + 1).padStart(2, '0');
    folder.file(`${prefix}-${slugify(p.nameEn)}.png`, blob);
  }

  const content = await zip.generateAsync({ type: 'blob' });
  triggerDownload(content, zipName);
}

export async function downloadCatalogSheet(
  products: Product[],
  brand: BrandConfig,
  ctxOpts: ExportRenderContext,
  adjustments: Record<string, ItemAdjustment>,
  lang: Lang,
  theme: ThemeMode = 'light'
) {
  const isLight = theme === 'light';
  // Minimum 2 columns so the 1060px+ sheet width always fits the header text & client logo badge cleanly
  const cols = products.length <= 2 ? 2 : products.length <= 6 ? 3 : 4;
  const rows = Math.max(1, Math.ceil(products.length / cols));

  const cardW = 460;
  const cardH = 510;
  const gap = 28;
  const padX = 56;
  const headerH = 220;
  const footerH = 96;

  const W = padX * 2 + cols * cardW + (cols - 1) * gap;
  const H = headerH + rows * cardH + (rows - 1) * gap + footerH + 40;

  const sheet = document.createElement('canvas');
  sheet.width = W;
  sheet.height = H;
  const ctx = sheet.getContext('2d')!;

  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  if (isLight) {
    bgGrad.addColorStop(0, '#FAF8F4');
    bgGrad.addColorStop(0.5, '#F4F1EA');
    bgGrad.addColorStop(1, '#EFECE4');
  } else {
    bgGrad.addColorStop(0, '#2E333B');
    bgGrad.addColorStop(0.5, '#272B32');
    bgGrad.addColorStop(1, '#23272E');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.85, 60, 20, W * 0.85, 60, W * 0.45);
  glow.addColorStop(0, isLight ? 'rgba(228, 184, 107, 0.28)' : 'rgba(228, 184, 107, 0.20)');
  glow.addColorStop(1, 'rgba(228, 184, 107, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, headerH + 200);

  try {
    const brandImg = await loadImageElement(brand.logoUrl);
    ctx.save();
    ctx.beginPath();
    ctx.arc(padX + 64, 108, 60, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(brandImg, padX + 4, 48, 120, 120);
    ctx.restore();

    ctx.strokeStyle = 'rgba(200, 146, 62, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(padX + 64, 108, 61, 0, Math.PI * 2);
    ctx.stroke();
  } catch {
    // ignore
  }

  const headlineText =
    (lang === 'ar' ? brand.headlineAr : brand.headlineEn) || 'VORA | Beyond the Ordinary';
  const bioText =
    (lang === 'ar' ? brand.bioAr : brand.bioEn) ||
    'Personalized Gifts & Corporate Giveaway';
  const mottoText = (lang === 'ar' ? brand.mottoAr : brand.mottoEn) || brand.mottoEn;

  ctx.fillStyle = isLight ? '#141C2C' : '#F3F4F6';
  ctx.font = '700 36px "Plus Jakarta Sans", "Cairo", system-ui, sans-serif';
  ctx.fillText(headlineText, padX + 146, 96, W - padX * 2 - 350);

  ctx.fillStyle = isLight ? '#B88433' : '#E6BD72';
  ctx.font = '600 20px "Plus Jakarta Sans", "Cairo", system-ui, sans-serif';
  ctx.fillText(bioText, padX + 146, 134, W - padX * 2 - 350);

  ctx.fillStyle = isLight ? 'rgba(20, 28, 44, 0.62)' : 'rgba(243, 244, 246, 0.65)';
  ctx.font = '500 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    `@${brand.instagramHandle}   ·   WhatsApp ${brand.whatsappDisplay}`,
    padX + 146,
    166,
    W - padX * 2 - 350
  );

  if (ctxOpts.logo) {
    const boxW = 180;
    const boxH = 100;
    const bx = W - padX - boxW;
    const by = 56;
    ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.78)' : 'rgba(255, 255, 255, 0.08)';
    ctx.strokeStyle = isLight ? 'rgba(20, 28, 44, 0.12)' : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 20);
    ctx.fill();
    ctx.stroke();

    const previewLogo = isLight
      ? ctxOpts.logo.variants.smartOnLight
      : ctxOpts.logo.variants.smartOnDark;
    const aspect = previewLogo.width / Math.max(1, previewLogo.height);
    let lw = boxW - 36;
    let lh = lw / aspect;
    if (lh > boxH - 28) {
      lh = boxH - 28;
      lw = lh * aspect;
    }
    ctx.drawImage(previewLogo, bx + (boxW - lw) / 2, by + (boxH - lh) / 2, lw, lh);
  }

  const divGrad = ctx.createLinearGradient(padX, 0, W - padX, 0);
  divGrad.addColorStop(0, 'rgba(200,146,62,0.5)');
  divGrad.addColorStop(0.5, isLight ? 'rgba(20,28,44,0.12)' : 'rgba(255,255,255,0.2)');
  divGrad.addColorStop(1, 'rgba(200,146,62,0.5)');
  ctx.fillStyle = divGrad;
  ctx.fillRect(padX, headerH - 22, W - padX * 2, 1.5);

  const itemCanvas = document.createElement('canvas');
  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = padX + col * (cardW + gap);
    const y = headerH + row * (cardH + gap);

    ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.78)' : 'rgba(255, 255, 255, 0.08)';
    ctx.strokeStyle = isLight ? 'rgba(20, 28, 44, 0.09)' : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 28);
    ctx.fill();
    ctx.stroke();

    const imgBoxPad = 16;
    const imgBoxW = cardW - imgBoxPad * 2;
    const imgBoxH = 390;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(x + imgBoxPad, y + imgBoxPad, imgBoxW, imgBoxH, 20);
    ctx.fill();

    await renderProductMockup(itemCanvas, p, ctxOpts.logo, {
      iconLogo: ctxOpts.iconLogo,
      globalFinish: ctxOpts.globalFinish,
      fitPreset: ctxOpts.fitPreset,
      autoRotate: ctxOpts.autoRotate,
      adjustment: adjustments[p.id] || DEFAULT_ADJUSTMENT,
      maxWidth: 760,
    });

    const aspect = itemCanvas.width / Math.max(1, itemCanvas.height);
    let dw = imgBoxW - 16;
    let dh = dw / aspect;
    if (dh > imgBoxH - 16) {
      dh = imgBoxH - 16;
      dw = dh * aspect;
    }
    ctx.drawImage(
      itemCanvas,
      x + imgBoxPad + (imgBoxW - dw) / 2,
      y + imgBoxPad + (imgBoxH - dh) / 2,
      dw,
      dh
    );

    const title = lang === 'ar' ? p.nameAr : p.nameEn;
    ctx.fillStyle = isLight ? '#141C2C' : '#F3F4F6';
    ctx.font = '700 20px "Plus Jakarta Sans", "Cairo", system-ui, sans-serif';
    ctx.fillText(title.slice(0, 34), x + 22, y + imgBoxH + 54);

    ctx.fillStyle = isLight ? '#B88433' : '#E6BD72';
    ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      `#${String(i + 1).padStart(2, '0')} · VORA Custom Branding`,
      x + 22,
      y + imgBoxH + 80
    );
  }

  ctx.fillStyle = isLight ? 'rgba(20, 28, 44, 0.55)' : 'rgba(243, 244, 246, 0.55)';
  ctx.font = '500 17px "Plus Jakarta Sans", "Cairo", system-ui, sans-serif';
  ctx.fillText(
    `${mottoText}  —  VORA Mockup Studio (@${brand.instagramHandle} · ${brand.whatsappDisplay})`,
    padX,
    H - 36,
    W - padX * 2
  );

  const blob = await canvasToBlob(sheet, 'image/png');
  triggerDownload(blob, 'VORA-Custom-Giveaway-Catalog.png');
}
