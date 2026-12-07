// Contraste de cores (WCAG 2.1) para garantir leitura clara em qualquer loja e segmento.

export function parseHex(value) {
  const text = String(value || '').trim().replace(/^#/, '');
  const full = text.length === 3 ? text.split('').map((c) => c + c).join('') : text;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16));
}

export function toHex(rgb) {
  return `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

export function luminance(hex) {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function mix(hex, target, amount) {
  const from = parseHex(hex);
  const to = parseHex(target);
  if (!from || !to) return hex;
  return toHex(from.map((v, i) => v + (to[i] - v) * amount));
}

/**
 * Escurece (ou clareia) `fg` aos poucos até atingir o contraste mínimo contra `bg`.
 * Mantém a matiz da marca; só muda a luminosidade.
 */
export function ensureContrast(fg, bg, min = 4.5) {
  if (!parseHex(fg) || !parseHex(bg)) return fg;
  if (contrast(fg, bg) >= min) return fg;
  const target = luminance(bg) > 0.4 ? '#000000' : '#ffffff';
  let current = fg;
  for (let step = 0; step < 24 && contrast(current, bg) < min; step += 1) {
    current = mix(current, target, 0.06);
  }
  return current;
}

/** Cor de texto (clara ou escura) com melhor contraste sobre `bg`. */
export function readableOn(bg, light = '#ffffff', dark = '#1a1206') {
  return contrast(light, bg) >= contrast(dark, bg) ? light : dark;
}
