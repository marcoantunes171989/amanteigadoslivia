// Opções do produto: grupos como "Ponto da carne" (obrigatório) e "Adicionais" (grátis ou pagos).
// Ficam dentro de detalhes.opcoes (public.tab_produto_detalhe.detalhes), sem alterar o schema app.
// O servidor é a fonte do preço: o pedido recalcula tudo a partir do cadastro.
import { AdminError } from './admin-errors.js';

export const MAX_GRUPOS = 6;
export const MAX_ITENS_GRUPO = 14;
export const MAX_OBSERVACAO = 140;
const MAX_PRECO_CENTAVOS = 100000; // R$ 1.000,00 por opção

function cleanText(value, max) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function slugify(text, fallback) {
  const slug = String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || fallback;
}

function uniqueId(base, used) {
  let id = base;
  let n = 2;
  while (used.has(id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  used.add(id);
  return id;
}

function toCentavos(value) {
  if (value == null || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value) : 0;
  return 0;
}

/** Normaliza os grupos vindos do admin ou do banco. Preço em centavos inteiros; 0 = grátis. */
export function sanitizeOpcoes(input) {
  if (!Array.isArray(input)) return [];
  const usedGroups = new Set();
  const out = [];
  for (const rawGroup of input.slice(0, MAX_GRUPOS)) {
    if (!rawGroup || typeof rawGroup !== 'object') continue;
    const titulo = cleanText(rawGroup.titulo, 60);
    if (!titulo) continue;
    const usedItems = new Set();
    const itens = [];
    for (const rawItem of (Array.isArray(rawGroup.itens) ? rawGroup.itens : []).slice(0, MAX_ITENS_GRUPO)) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const nome = cleanText(rawItem.nome, 60);
      if (!nome) continue;
      const preco = Math.min(MAX_PRECO_CENTAVOS, Math.max(0, toCentavos(rawItem.preco_centavos ?? rawItem.preco)));
      itens.push({ id: uniqueId(slugify(rawItem.id || nome, 'item'), usedItems), nome, preco_centavos: preco });
    }
    if (!itens.length) continue;
    const obrigatorio = rawGroup.obrigatorio === true || rawGroup.obrigatorio === 'true';
    let max = Number.parseInt(String(rawGroup.max ?? 1), 10);
    if (!Number.isInteger(max) || max < 1) max = 1;
    max = Math.min(max, itens.length);
    out.push({
      id: uniqueId(slugify(rawGroup.id || titulo, 'grupo'), usedGroups),
      titulo,
      obrigatorio,
      max,
      itens,
    });
  }
  return out;
}

export function sanitizeObservacao(value) {
  return cleanText(value, MAX_OBSERVACAO);
}

/**
 * Valida a seleção do cliente contra os grupos do produto e devolve o acréscimo em centavos.
 * `selecionadas` = [{ grupo, item }] (ids). Lança AdminError 400 se faltar obrigatório,
 * passar do máximo ou citar uma opção que não existe.
 */
export function resolveSelecao(opcoes, selecionadas) {
  const grupos = sanitizeOpcoes(opcoes);
  const lista = Array.isArray(selecionadas) ? selecionadas : [];
  const porGrupo = new Map();
  for (const entry of lista) {
    const grupoId = String(entry?.grupo ?? entry?.g ?? '');
    const itemId = String(entry?.item ?? entry?.i ?? '');
    const grupo = grupos.find((g) => g.id === grupoId);
    const item = grupo?.itens.find((i) => i.id === itemId);
    if (!grupo || !item) {
      throw new AdminError(400, 'validation_error', 'Opção do produto indisponível. Atualize o cardápio e tente de novo.');
    }
    const atuais = porGrupo.get(grupo.id) || [];
    if (atuais.some((i) => i.id === item.id)) continue;
    atuais.push(item);
    porGrupo.set(grupo.id, atuais);
  }

  let extraCentavos = 0;
  const partes = [];
  const escolhidas = [];
  for (const grupo of grupos) {
    const itens = porGrupo.get(grupo.id) || [];
    if (grupo.obrigatorio && itens.length === 0) {
      throw new AdminError(400, 'validation_error', `Escolha uma opção em "${grupo.titulo}".`);
    }
    if (itens.length > grupo.max) {
      throw new AdminError(400, 'validation_error', `"${grupo.titulo}" permite até ${grupo.max} ${grupo.max === 1 ? 'opção' : 'opções'}.`);
    }
    if (!itens.length) continue;
    for (const item of itens) {
      extraCentavos += item.preco_centavos;
      escolhidas.push({ grupo: grupo.id, item: item.id, nome: item.nome, preco_centavos: item.preco_centavos });
    }
    partes.push(`${grupo.titulo}: ${itens.map((i) => i.nome).join(', ')}`);
  }
  return { extraCentavos, escolhidas, resumo: partes.join(' | ') };
}
