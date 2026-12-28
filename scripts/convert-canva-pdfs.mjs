import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = process.cwd();
const PDF_DIR = path.join(ROOT, 'canva-templates');
const OUT_IMG_DIR = path.join(ROOT, 'public', 'canva-templates');
const OUT_MANIFEST = path.join(ROOT, 'src', 'data', 'canvaTemplates.ts');

// Exact 0-based indices of stock model photo drawImage calls per Canva PDF
const PHOTO_DRAW_INDICES = {
  'Beige_and_Blue_Scrapbook_Photo_Booth_Instagram_Story.pdf': [4, 5, 6, 8, 9, 10],
  'Beige_and_Blue_Vintage_Photo_Booth_Instagram_Post.pdf': [3, 4, 5, 6],
  'Beige_and_White_Aesthetic_Flower_Girl_Friends_Photobox_Photo_Strip.pdf': [0, 1, 2, 3],
  'Beige_Vintage_Romantic_Couple_Photo_Collage_Phone_Wallpaper.pdf': [1, 3, 4],
  'Black_and_White_Minimalist_Portrait_Photo_Booth_Your_Story.pdf': [1, 2, 3, 4, 5, 6, 7, 8],
  'Black_and_White_Photo_Booth_Strip_Couple_Instagram_Post.pdf': [1, 2, 3, 4],
  'Brown_and_White_Minimalist_Polka_Dot_Photo_Booth_Strip_Instagram_Story.pdf': [1, 2, 3, 4],
  'Dark_Blue_and_White_Elegant_Festive_Grand_Opening_Photo_Studio_Photostrip.pdf': [1, 2, 3, 4],
  'Dark_Red_and_White_Playful_Photo_Collage_Bookmark.pdf': [0, 1, 2, 3],
  'Grey_Minimalist_Aesthetic_Photo_Collage_Instagram_Story.pdf': [2, 3, 4],
  'Maroon_Beige_and_Cream_Vintage_Photo_Booth_Instagram_Story.pdf': [7, 8, 9, 10],
  'Maroon_Rose_Gold_And_White_Elegant_Photo_Booth_Strip_Collage_Instagram_Story.pdf': [1, 2, 3, 4],
  'Maroon_White_and_Monochrome_Retro_Polka_Dot_Photo_Booth_Strip_Instagram_Story.pdf': [0, 1, 2, 3],
  'Monochrome_Modern_Photo_Booth_Portrait_Instagram_Post.pdf': [1, 2, 3, 4],
  'Photo_Booth_Print_Effect_Portrait_Photo_Instagram_Post.pdf': [1],
  'Pink_Retro_Minimalist_Photo_Booth_Save_the_Date_Wedding_Invitation.pdf': [1, 2, 3],
  'Purple_and_Beige_Playful_Birthday_Photo_Booth_Instagram_Post.pdf': [1, 2, 3, 4, 5, 6, 7, 8],
  'Red_and_White_Modern_Fashion_Photo_Booth_Instagram_Story.pdf': [1, 2, 3, 4, 5, 6, 7, 8],
  'Red_Photo_Booth_Photo_Strip_Video_Effect_Instagram_Story.pdf': [2, 3, 4, 5],
  'Red_White_and_Black_Scrapbook_Photo_Booth_Instagram_Story.pdf': [1, 2, 3],
  'Vintage_Aesthetic_Christmas_Portrait_Photo_Collage.pdf': [3, 4, 5, 9, 10, 11],
  'Vintage_Aesthetic_Film_Photo_Collage_Instagram_Post.pdf': [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  'White_and_Black_Minimalist_Friendship_Photo_Collage.pdf': [5, 7, 8, 9, 10, 11, 12],
  'White_Minimalist_Fashion_Photo_Collage.pdf': [3, 6, 9, 12],
};

const TWIN_STRIP_SLUGS = new Set([
  'black-and-white-minimalist-portrait-photo-booth-your-story',
  'purple-and-beige-playful-birthday-photo-booth-instagram-post',
  'red-and-white-modern-fashion-photo-booth-instagram-story',
]);

class NodeCanvasFactory {
  create(width, height) {
    const canvas = createCanvas(Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height)));
    const context = canvas.getContext('2d');
    return { canvas, context };
  }

  reset(canvasAndContext, width, height) {
    canvasAndContext.canvas.width = Math.max(1, Math.ceil(width));
    canvasAndContext.canvas.height = Math.max(1, Math.ceil(height));
  }

  destroy(canvasAndContext) {
    canvasAndContext.canvas.width = 0;
    canvasAndContext.canvas.height = 0;
    canvasAndContext.canvas = null;
    canvasAndContext.context = null;
  }
}

function toSlug(filename) {
  return filename
    .replace(/\.pdf$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toTitle(filename) {
  return filename
    .replace(/\.pdf$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferCategory(filename, width, height) {
  const ratio = width / height;
  const lower = filename.toLowerCase();
  if (
    lower.includes('strip') ||
    lower.includes('photostrip') ||
    lower.includes('photobox') ||
    lower.includes('bookmark') ||
    ratio < 0.48
  ) {
    return 'strip';
  }
  if (lower.includes('story') || lower.includes('wallpaper') || ratio < 0.7) {
    return 'story';
  }
  return 'post';
}

function getDrawRect(img, args) {
  if (args.length === 2) {
    return [args[0], args[1], img.width, img.height];
  }
  if (args.length === 4) {
    return [args[0], args[1], args[2], args[3]];
  }
  if (args.length === 8) {
    return [args[4], args[5], args[6], args[7]];
  }
  return [0, 0, img?.width || 1, img?.height || 1];
}

function normalizeRotation(rawDeg) {
  let rot = rawDeg;
  while (rot > 45) rot -= 90;
  while (rot <= -45) rot += 90;
  return rot;
}

async function renderMattePass(page, viewport, canvasFactory, width, height, photoSet, matteColor) {
  const { canvas, context } = canvasFactory.create(width, height);
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, width, height);

  const origDrawImage = context.drawImage.bind(context);
  const origFillRect = context.fillRect.bind(context);
  let drawCounter = 0;

  context.drawImage = function (img, ...args) {
    const idx = drawCounter++;
    if (photoSet.has(idx)) {
      const [dx, dy, dw, dh] = getDrawRect(img, args);
      context.save();
      context.fillStyle = matteColor;
      origFillRect(dx, dy, dw, dh);
      context.restore();
      return;
    }
    return origDrawImage(img, ...args);
  };

  await page.render({
    canvasContext: context,
    viewport,
    canvasFactory,
  }).promise;

  context.drawImage = origDrawImage;
  const imgData = context.getImageData(0, 0, width, height).data;
  canvasFactory.destroy({ canvas, context });
  return imgData;
}

function combineBlackWhiteMattes(blackData, whiteData, width, height) {
  const outCanvas = createCanvas(width, height);
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(width, height);
  const out = outImg.data;
  const len = width * height * 4;

  let transparentPx = 0;
  for (let i = 0; i < len; i += 4) {
    const rb = blackData[i];
    const gb = blackData[i + 1];
    const bb = blackData[i + 2];
    const rw = whiteData[i];
    const gw = whiteData[i + 1];
    const bw = whiteData[i + 2];

    const delta = Math.max(0, Math.min(1, (rw - rb + (gw - gb) + (bw - bb)) / (3 * 255)));
    const alpha = 1 - delta;

    if (alpha <= 0.005) {
      out[i] = 0;
      out[i + 1] = 0;
      out[i + 2] = 0;
      out[i + 3] = 0;
      transparentPx++;
    } else if (alpha >= 0.995) {
      out[i] = rb;
      out[i + 1] = gb;
      out[i + 2] = bb;
      out[i + 3] = 255;
    } else {
      out[i] = Math.min(255, Math.max(0, Math.round(rb / alpha)));
      out[i + 1] = Math.min(255, Math.max(0, Math.round(gb / alpha)));
      out[i + 2] = Math.min(255, Math.max(0, Math.round(bb / alpha)));
      out[i + 3] = Math.round(alpha * 255);
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return { buffer: outCanvas.toBuffer('image/png'), transparentPx };
}

async function probeSlotGeometry(page, probeViewport, canvasFactory, probeW, probeH, targetIdx) {
  const { canvas, context } = canvasFactory.create(probeW, probeH);
  const origFillRect = context.fillRect.bind(context);

  // Skip all vector fills/strokes so foreground shapes never occlude the clipped slot box
  context.fill = () => {};
  context.stroke = () => {};
  context.fillRect = () => {};
  context.strokeRect = () => {};
  context.fillText = () => {};
  context.strokeText = () => {};

  let cur = 0;
  let rotation = 0;

  context.drawImage = function (img, ...args) {
    if (cur++ === targetIdx) {
      const t = context.getTransform();
      const rawDeg = (Math.atan2(t.b, t.a) * 180) / Math.PI;
      rotation = normalizeRotation(rawDeg);
      const [dx, dy, dw, dh] = getDrawRect(img, args);
      context.save();
      context.globalAlpha = 1;
      context.globalCompositeOperation = 'source-over';
      context.fillStyle = '#FF00FF';
      origFillRect(dx, dy, dw, dh);
      context.restore();
    }
  };

  await page.render({
    canvasContext: context,
    viewport: probeViewport,
    canvasFactory,
  }).promise;

  const data = context.getImageData(0, 0, probeW, probeH).data;
  canvasFactory.destroy({ canvas, context });

  const rad = (rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  let cnt = 0;

  for (let y = 0; y < probeH; y++) {
    const py = y + 0.5;
    const rowOff = y * probeW * 4;
    for (let x = 0; x < probeW; x++) {
      const k = rowOff + x * 4;
      if (data[k] > 200 && data[k + 1] < 55 && data[k + 2] > 200 && data[k + 3] > 180) {
        const px = x + 0.5;
        const u = px * cos + py * sin;
        const v = -px * sin + py * cos;
        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
        cnt++;
      }
    }
  }

  if (cnt === 0) {
    throw new Error(`ZERO PIXELS detected for slot draw#${targetIdx}`);
  }

  const uMid = (minU + maxU) / 2;
  const vMid = (minV + maxV) / 2;
  const cx = (uMid * cos - vMid * sin) / probeW;
  const cy = (uMid * sin + vMid * cos) / probeH;
  // Slight bleed (~2.5 probe px) so photo edges tuck cleanly under the cutout border
  const w = (maxU - minU + 2.5) / probeW;
  const h = (maxV - minV + 2.5) / probeH;

  return {
    cx: Number(cx.toFixed(5)),
    cy: Number(cy.toFixed(5)),
    w: Number(w.toFixed(5)),
    h: Number(h.toFixed(5)),
    rotation: Number(rotation.toFixed(2)),
    zIndex: targetIdx,
    photoIndex: 0,
  };
}

function assignPhotoIndices(slug, rawSlots) {
  if (rawSlots.length === 0) return { shotCount: 1, slots: rawSlots };

  if (TWIN_STRIP_SLUGS.has(slug) && rawSlots.length === 8) {
    let stripA = rawSlots.filter((s) => s.cx < 0.5).sort((a, b) => a.cy - b.cy);
    let stripB = rawSlots.filter((s) => s.cx >= 0.5).sort((a, b) => a.cy - b.cy);
    // Fallback for tilted overlapping twin strips: split by rotation sign
    if (stripA.length !== 4 || stripB.length !== 4) {
      stripA = rawSlots.filter((s) => s.rotation < 0).sort((a, b) => a.cy - b.cy);
      stripB = rawSlots.filter((s) => s.rotation >= 0).sort((a, b) => a.cy - b.cy);
    }
    if (stripA.length === 4 && stripB.length === 4) {
      stripA.forEach((s, i) => {
        s.photoIndex = i;
      });
      stripB.forEach((s, i) => {
        s.photoIndex = i;
      });
      return {
        shotCount: 4,
        slots: [...rawSlots].sort((a, b) => a.zIndex - b.zIndex),
      };
    }
  }

  // Group into rows where cy differs by < 0.07, sort rows top-to-bottom, columns left-to-right
  const byY = [...rawSlots].sort((a, b) => a.cy - b.cy);
  const rows = [];
  for (const slot of byY) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(slot.cy - lastRow.avgY) < 0.07) {
      lastRow.items.push(slot);
      lastRow.avgY =
        lastRow.items.reduce((sum, item) => sum + item.cy, 0) / lastRow.items.length;
    } else {
      rows.push({ avgY: slot.cy, items: [slot] });
    }
  }

  const ordered = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.cx - b.cx);
    ordered.push(...row.items);
  }

  const shotCount = Math.min(6, ordered.length);
  ordered.forEach((slot, idx) => {
    slot.photoIndex = idx % shotCount;
  });

  // Keep slots ordered by zIndex ascending so overlapping strips paint back-to-front
  return {
    shotCount,
    slots: [...rawSlots].sort((a, b) => a.zIndex - b.zIndex),
  };
}

function pickDefaultGrid(width, height, shotCount) {
  if (shotCount <= 2) return 'pair-2';
  if (shotCount === 3) return 'stack-3';
  const ratio = width / height;
  if (ratio < 0.5) return 'strip-4';
  if (ratio < 0.72) return 'stack-3';
  return 'grid-2x2';
}

async function main() {
  await fs.mkdir(OUT_IMG_DIR, { recursive: true });

  const entries = (await fs.readdir(PDF_DIR))
    .filter((name) => name.toLowerCase().endsWith('.pdf'))
    .sort((a, b) => a.localeCompare(b));

  if (entries.length === 0) {
    throw new Error(`No PDF files found in ${PDF_DIR}`);
  }

  const standardFontDir = path.join(ROOT, 'node_modules', 'pdfjs-dist', 'standard_fonts');
  const standardFontDataUrl = pathToFileURL(standardFontDir + path.sep).href;
  const canvasFactory = new NodeCanvasFactory();

  const specs = [];

  for (const filename of entries) {
    const drawIndices = PHOTO_DRAW_INDICES[filename];
    if (!drawIndices || drawIndices.length === 0) {
      throw new Error(`Missing PHOTO_DRAW_INDICES entry for ${filename}`);
    }

    const pdfPath = path.join(PDF_DIR, filename);
    const data = new Uint8Array(await fs.readFile(pdfPath));
    const loadingTask = pdfjsLib.getDocument({
      data,
      standardFontDataUrl,
      canvasFactory,
      useSystemFonts: true,
      verbosity: 0,
    });

    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });

    // Target ~900px width, capped at 1800px height
    let scale = 900 / baseViewport.width;
    if (baseViewport.height * scale > 1800) {
      scale = 1800 / baseViewport.height;
    }

    const viewport = page.getViewport({ scale });
    const width = Math.max(1, Math.round(viewport.width));
    const height = Math.max(1, Math.round(viewport.height));

    const photoSet = new Set(drawIndices);

    // Dual-matte extraction (black vs white) preserves semi-transparent overlays/shadows/stickers
    const blackData = await renderMattePass(
      page,
      viewport,
      canvasFactory,
      width,
      height,
      photoSet,
      '#000000',
    );
    const whiteData = await renderMattePass(
      page,
      viewport,
      canvasFactory,
      width,
      height,
      photoSet,
      '#FFFFFF',
    );

    const { buffer: pngBuffer, transparentPx } = combineBlackWhiteMattes(
      blackData,
      whiteData,
      width,
      height,
    );

    const slug = toSlug(filename);
    const outFile = `${slug}.png`;
    await fs.writeFile(path.join(OUT_IMG_DIR, outFile), pngBuffer);

    // Half-scale geometry probe for exact oriented bounding boxes
    const probeW = Math.max(1, Math.round(width / 2));
    const probeH = Math.max(1, Math.round(height / 2));
    const probeViewport = page.getViewport({ scale: scale * (probeW / width) });

    const rawSlots = [];
    for (const targetIdx of drawIndices) {
      const slot = await probeSlotGeometry(
        page,
        probeViewport,
        canvasFactory,
        probeW,
        probeH,
        targetIdx,
      );
      rawSlots.push(slot);
    }

    const { shotCount, slots } = assignPhotoIndices(slug, rawSlots);
    const category = inferCategory(filename, width, height);
    const defaultGrid = pickDefaultGrid(width, height, shotCount);
    const cutoutPct = ((transparentPx / (width * height)) * 100).toFixed(1);

    specs.push({
      id: slug,
      title: toTitle(filename),
      imageUrl: `/canva-templates/${outFile}?v=2`,
      width,
      height,
      category,
      defaultGrid,
      shotCount,
      slots,
    });

    console.log(
      `✓ ${outFile} (${width}x${height}) | cutout=${cutoutPct}% | slots=${slots.length} | shots=${shotCount}`,
    );
    await loadingTask.destroy();
  }

  const manifestContent = `// Auto-generated by scripts/convert-canva-pdfs.mjs
import type { CanvaOverlayGridId } from '../types/booth';

export type CanvaTemplateCategory = 'strip' | 'story' | 'post';

export interface CanvaPhotoSlot {
  cx: number;
  cy: number;
  w: number;
  h: number;
  rotation: number;
  zIndex: number;
  photoIndex: number;
}

export interface CanvaTemplateSpec {
  id: string;
  title: string;
  imageUrl: string;
  width: number;
  height: number;
  category: CanvaTemplateCategory;
  defaultGrid: CanvaOverlayGridId;
  shotCount: number;
  slots: CanvaPhotoSlot[];
}

export const CANVA_TEMPLATES: CanvaTemplateSpec[] = ${JSON.stringify(specs, null, 2)};
`;

  await fs.writeFile(OUT_MANIFEST, manifestContent, 'utf8');
  console.log(`\nGenerated manifest with ${specs.length} cutout templates at ${OUT_MANIFEST}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
