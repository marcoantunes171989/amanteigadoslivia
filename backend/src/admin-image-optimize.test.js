import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  IMAGE_FILE_ACCEPT,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_EDGE,
  OUTPUT_IMAGE_MIME,
  buildOptimizedFileName,
  computeScaledSize,
  isAcceptedImageFile,
  optimizeImageFile,
} from '../../admin-image-optimize.js';

const adminJs = readFileSync(new URL('../../admin.js', import.meta.url), 'utf8');

test('IMAGE_FILE_ACCEPT covers common phone/PC/tablet extensions', () => {
  for (const token of ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif', '.jpg', '.png', '.webp', '.gif', '.bmp', '.avif']) {
    assert.match(IMAGE_FILE_ACCEPT, new RegExp(token.replace('.', '\\.')));
  }
});

test('isAcceptedImageFile accepts mime or extension and rejects svg', () => {
  assert.equal(isAcceptedImageFile({ type: 'image/jpeg', name: 'a.jpg' }), true);
  assert.equal(isAcceptedImageFile({ type: 'image/png', name: 'a.png' }), true);
  assert.equal(isAcceptedImageFile({ type: 'image/webp', name: 'a.webp' }), true);
  assert.equal(isAcceptedImageFile({ type: 'image/gif', name: 'a.gif' }), true);
  assert.equal(isAcceptedImageFile({ type: 'image/bmp', name: 'a.bmp' }), true);
  assert.equal(isAcceptedImageFile({ type: 'image/avif', name: 'a.avif' }), true);
  assert.equal(isAcceptedImageFile({ type: '', name: 'foto.HEIC' }), false);
  assert.equal(isAcceptedImageFile({ type: '', name: 'foto.jpeg' }), true);
  assert.equal(isAcceptedImageFile({ type: 'image/svg+xml', name: 'x.svg' }), false);
  assert.equal(isAcceptedImageFile({ type: 'application/pdf', name: 'x.pdf' }), false);
  assert.equal(isAcceptedImageFile(null), false);
});

test('computeScaledSize keeps small images and shrinks long edge to MAX_IMAGE_EDGE', () => {
  assert.deepEqual(computeScaledSize(800, 600), { width: 800, height: 600, scaled: false });
  assert.deepEqual(computeScaledSize(MAX_IMAGE_EDGE, 1080), {
    width: MAX_IMAGE_EDGE,
    height: 1080,
    scaled: false,
  });
  const landscape = computeScaledSize(4000, 3000);
  assert.equal(landscape.scaled, true);
  assert.equal(landscape.width, MAX_IMAGE_EDGE);
  assert.equal(landscape.height, Math.round(3000 * (MAX_IMAGE_EDGE / 4000)));
  const portrait = computeScaledSize(1200, 4800);
  assert.equal(portrait.scaled, true);
  assert.equal(portrait.height, MAX_IMAGE_EDGE);
  assert.equal(portrait.width, Math.round(1200 * (MAX_IMAGE_EDGE / 4800)));
  assert.deepEqual(computeScaledSize(0, 10), { width: 1, height: 1, scaled: false });
});

test('buildOptimizedFileName sanitizes and forces extension', () => {
  assert.equal(buildOptimizedFileName('Foto Produto #1.PNG', 'jpg'), 'Foto-Produto-1.jpg');
  assert.equal(buildOptimizedFileName('cookie_final!!.WEBP', 'jpg'), 'cookie_final.jpg');
  assert.equal(buildOptimizedFileName('', 'jpg'), 'imagem.jpg');
});

function makeFakeBitmap(width, height) {
  return {
    width,
    height,
    close() {},
  };
}

function makeFakeCanvasFactory(blobSizes) {
  let call = 0;
  return (w, h) => {
    const canvas = {
      width: w,
      height: h,
      getContext() {
        return {
          drawImage() {},
        };
      },
      toBlob(cb, _mime, _quality) {
        const size = blobSizes[Math.min(call, blobSizes.length - 1)];
        call += 1;
        cb(new Blob([new Uint8Array(size)], { type: OUTPUT_IMAGE_MIME }));
      },
    };
    return canvas;
  };
}

test('optimizeImageFile keeps small jpeg/png/webp under 2MB without re-encoding', async () => {
  const file = new File([new Uint8Array(50_000)], 'cookie.png', { type: 'image/png' });
  const result = await optimizeImageFile(file, {
    createImageBitmap: async () => makeFakeBitmap(800, 600),
    createCanvas: makeFakeCanvasFactory([10]),
  });
  assert.equal(result.optimized, false);
  assert.equal(result.file, file);
  assert.equal(result.bytes, file.size);
  assert.ok(result.bytes <= MAX_IMAGE_BYTES);
});

test('optimizeImageFile re-encodes oversized or non-uploadable formats to jpeg ≤2MB', async () => {
  const big = new File([new Uint8Array(3 * 1024 * 1024)], 'galeria.gif', { type: 'image/gif' });
  const result = await optimizeImageFile(big, {
    createImageBitmap: async () => makeFakeBitmap(3000, 2000),
    createCanvas: makeFakeCanvasFactory([2.5 * 1024 * 1024, 1.2 * 1024 * 1024]),
    File,
  });
  assert.equal(result.optimized, true);
  assert.equal(result.file.type, OUTPUT_IMAGE_MIME);
  assert.ok(result.file.size <= MAX_IMAGE_BYTES);
  assert.equal(result.originalBytes, big.size);
  assert.match(result.file.name, /\.jpg$/i);
  assert.ok(result.width <= MAX_IMAGE_EDGE);
  assert.ok(result.height <= MAX_IMAGE_EDGE);
});

test('optimizeImageFile shrinks dimensions further when quality alone is not enough', async () => {
  const huge = new File([new Uint8Array(5 * 1024 * 1024)], 'banner.bmp', { type: 'image/bmp' });
  // First passes stay over 2MB; later smaller canvas produces under 2MB.
  const sizes = [
    3 * 1024 * 1024,
    2.8 * 1024 * 1024,
    2.6 * 1024 * 1024,
    2.4 * 1024 * 1024,
    2.3 * 1024 * 1024,
    2.2 * 1024 * 1024,
    2.15 * 1024 * 1024,
    2.1 * 1024 * 1024,
    2.05 * 1024 * 1024,
    900_000,
  ];
  const result = await optimizeImageFile(huge, {
    maxBytes: MAX_IMAGE_BYTES,
    createImageBitmap: async () => makeFakeBitmap(4000, 4000),
    createCanvas: makeFakeCanvasFactory(sizes),
    File,
  });
  assert.equal(result.optimized, true);
  assert.ok(result.bytes <= MAX_IMAGE_BYTES);
  assert.ok(result.width < 4000);
});

test('optimizeImageFile rejects unsupported types before decoding', async () => {
  const pdf = new File([new Uint8Array(10)], 'doc.pdf', { type: 'application/pdf' });
  await assert.rejects(() => optimizeImageFile(pdf), /não permitido/i);
});

test('optimizeImageFile fails clearly when still over 2MB after shrink loop', async () => {
  const huge = new File([new Uint8Array(4 * 1024 * 1024)], 'big.png', { type: 'image/png' });
  await assert.rejects(
    () => optimizeImageFile(huge, {
      createImageBitmap: async () => makeFakeBitmap(2000, 2000),
      createCanvas: makeFakeCanvasFactory([3 * 1024 * 1024]),
      File,
    }),
    /no máximo 2 MB/i,
  );
});

test('admin.js wires auto-resize on product and branding image pickers', () => {
  assert.match(adminJs, /from '\.\/admin-image-optimize\.js'/);
  assert.match(adminJs, /optimizeImageFile\(file\)/);
  assert.match(adminJs, /accept:\s*IMAGE_FILE_ACCEPT/);
  assert.match(adminJs, /imageOptimizeHint/);
  assert.match(adminJs, /redimensionadas automaticamente para no máximo 2 MB/);
  assert.doesNotMatch(adminJs, /accept:\s*'image\/jpeg,image\/png,image\/webp'/);
  assert.doesNotMatch(adminJs, /A imagem deve ter no máximo 2 MB\./);
});
