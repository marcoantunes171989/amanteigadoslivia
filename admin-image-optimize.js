// Otimização de imagem no painel (produto/branding): aceita várias extensões,
// redimensiona e comprime no cliente até no máximo 2 MB, logo após a seleção.

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_IMAGE_EDGE = 1920;
export const OUTPUT_IMAGE_MIME = 'image/jpeg';

/** accept= do input file: formatos comuns de celular/tablet/PC. */
export const IMAGE_FILE_ACCEPT = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/avif',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.bmp',
  '.avif',
].join(',');

const ACCEPTED_EXT = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;

export function isAcceptedImageFile(file) {
  if (!file) return false;
  const type = String(file.type || '').toLowerCase();
  if (type === 'image/svg+xml') return false;
  if (type.startsWith('image/')) return true;
  return ACCEPTED_EXT.test(String(file.name || ''));
}

export function computeScaledSize(width, height, maxEdge = MAX_IMAGE_EDGE) {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return { width: 1, height: 1, scaled: false };
  }
  const edge = Math.max(w, h);
  if (edge <= maxEdge) {
    return { width: Math.round(w), height: Math.round(h), scaled: false };
  }
  const ratio = maxEdge / edge;
  return {
    width: Math.max(1, Math.round(w * ratio)),
    height: Math.max(1, Math.round(h * ratio)),
    scaled: true,
  };
}

export function buildOptimizedFileName(originalName, extension = 'jpg') {
  const base = String(originalName || 'imagem')
    .trim()
    .replace(/\.[^.]+$/, '')
    .replace(/[^\w\-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'imagem';
  const ext = String(extension || 'jpg').replace(/^\./, '').toLowerCase();
  return `${base}.${ext}`;
}

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (!blob) reject(new Error('Falha ao gerar a imagem otimizada.'));
        else resolve(blob);
      }, mime, quality);
      return;
    }
    reject(new Error('Canvas sem suporte a toBlob neste ambiente.'));
  });
}

/**
 * Redimensiona/comprime o arquivo selecionado para caber em maxBytes.
 * deps opcionais permitem teste em Node sem DOM real.
 */
export async function optimizeImageFile(file, deps = {}) {
  const maxBytes = Number(deps.maxBytes) > 0 ? Number(deps.maxBytes) : MAX_IMAGE_BYTES;
  const maxEdge = Number(deps.maxEdge) > 0 ? Number(deps.maxEdge) : MAX_IMAGE_EDGE;
  if (!file) throw new Error('Arquivo de imagem é obrigatório.');
  if (!isAcceptedImageFile(file)) {
    throw new Error('Tipo de arquivo não permitido. Use JPEG, PNG, WebP, GIF, BMP ou AVIF.');
  }

  const createImageBitmapFn = deps.createImageBitmap || (typeof createImageBitmap === 'function' ? createImageBitmap : null);
  if (!createImageBitmapFn) {
    throw new Error('Este dispositivo não suporta otimização de imagem.');
  }

  const bitmap = await createImageBitmapFn(file);
  try {
    let { width, height, scaled } = computeScaledSize(bitmap.width, bitmap.height, maxEdge);
    const uploadableType = ['image/jpeg', 'image/png', 'image/webp'].includes(String(file.type || '').toLowerCase());
    const alreadyOk = !scaled && file.size <= maxBytes && uploadableType;
    if (alreadyOk) {
      return {
        file,
        optimized: false,
        width: bitmap.width,
        height: bitmap.height,
        originalBytes: file.size,
        bytes: file.size,
      };
    }

    const createCanvas = deps.createCanvas || ((w, h) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      return canvas;
    });

    const FileCtor = deps.File || (typeof File !== 'undefined' ? File : null);
    if (!FileCtor) throw new Error('File API indisponível.');

    let quality = 0.9;
    let blob = null;
    let canvas = createCanvas(width, height);
    let ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Não foi possível preparar o redimensionamento.');
    ctx.drawImage(bitmap, 0, 0, width, height);

    for (let step = 0; step < 8; step += 1) {
      blob = await canvasToBlob(canvas, OUTPUT_IMAGE_MIME, quality);
      if (blob.size <= maxBytes) break;
      quality = Math.max(0.45, quality - 0.1);
    }

    while (blob && blob.size > maxBytes && Math.max(width, height) > 720) {
      width = Math.max(1, Math.round(width * 0.82));
      height = Math.max(1, Math.round(height * 0.82));
      canvas = createCanvas(width, height);
      ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0, width, height);
      blob = await canvasToBlob(canvas, OUTPUT_IMAGE_MIME, Math.max(0.55, quality));
    }

    if (!blob || blob.size > maxBytes) {
      throw new Error('Não foi possível reduzir a imagem para no máximo 2 MB.');
    }

    const out = new FileCtor([blob], buildOptimizedFileName(file.name, 'jpg'), {
      type: OUTPUT_IMAGE_MIME,
      lastModified: Date.now(),
    });
    return {
      file: out,
      optimized: true,
      width,
      height,
      originalBytes: file.size,
      bytes: out.size,
    };
  } finally {
    if (typeof bitmap.close === 'function') bitmap.close();
  }
}
