import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import { sanitizeOpcoes, resolveSelecao } from './produto-opcoes.js';
import { sanitizeDetalhes } from './produto-detalhes.js';
import { priceVendaItem } from './admin-sales.js';
import { AdminError } from './admin-errors.js';
import { contrast, ensureContrast } from './cores.js';
import { legivelTema } from './empresa.js';

const root = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

const BURGER = {
  id: 'p-burger',
  name: 'Brasa Clássico 180g',
  price: 42,
  promotionalPrice: 36,
  details: {
    permite_observacao: true,
    opcoes: sanitizeOpcoes([
      { titulo: 'Ponto da carne', obrigatorio: true, max: 1, itens: [{ nome: 'Mal passado' }, { nome: 'Ao ponto' }, { nome: 'Bem passado' }] },
      { titulo: 'Adicionais', obrigatorio: false, max: 2, itens: [{ nome: 'Bacon', preco_centavos: 400 }, { nome: 'Ovo', preco_centavos: 250 }, { nome: 'Molho da casa', preco_centavos: 0 }] },
    ]),
  },
};

test('sanitizeOpcoes normaliza grupos, ids e preços em centavos', () => {
  const grupos = sanitizeOpcoes([
    { titulo: '  Adicionais  ', max: 99, itens: [{ nome: 'Bacon', preco_centavos: 400 }, { nome: 'Bacon', preco_centavos: -5 }, { nome: '' }] },
    { titulo: '', itens: [{ nome: 'x' }] },
    { titulo: 'Sem itens', itens: [] },
  ]);
  assert.equal(grupos.length, 1);
  assert.equal(grupos[0].id, 'adicionais');
  assert.equal(grupos[0].titulo, 'Adicionais');
  assert.equal(grupos[0].max, 2, 'máximo limitado ao número de itens');
  assert.deepEqual(grupos[0].itens.map((i) => [i.id, i.preco_centavos]), [['bacon', 400], ['bacon-2', 0]]);
  assert.deepEqual(sanitizeOpcoes('lixo'), []);
});

test('detalhes do produto guardam opções e permissão de observação', () => {
  const detalhes = sanitizeDetalhes({
    opcoes: [{ titulo: 'Ponto da carne', obrigatorio: true, max: 1, itens: [{ nome: 'Ao ponto' }] }],
    permite_observacao: true,
  });
  assert.equal(detalhes.opcoes[0].obrigatorio, true);
  assert.equal(detalhes.permite_observacao, true);
  assert.deepEqual(sanitizeDetalhes({ opcoes: [] }), {});
});

test('ponto da carne é obrigatório: pedido sem escolha é recusado', () => {
  assert.throws(
    () => resolveSelecao(BURGER.details.opcoes, []),
    (error) => error instanceof AdminError && error.status === 400 && /Ponto da carne/.test(error.message),
  );
});

test('adicionais respeitam o máximo e opções inexistentes são recusadas', () => {
  const [ponto, adic] = BURGER.details.opcoes;
  const escolha = (grupo, ...ids) => ids.map((item) => ({ grupo: grupo.id, item }));
  assert.throws(
    () => resolveSelecao(BURGER.details.opcoes, [...escolha(ponto, 'ao-ponto'), ...escolha(adic, 'bacon', 'ovo', 'molho-da-casa')]),
    (error) => /até 2/.test(error.message),
  );
  assert.throws(
    () => resolveSelecao(BURGER.details.opcoes, [...escolha(ponto, 'ao-ponto'), { grupo: 'adicionais', item: 'inventado' }]),
    (error) => error instanceof AdminError && error.status === 400,
  );
  assert.throws(
    () => resolveSelecao(BURGER.details.opcoes, [...escolha(ponto, 'ao-ponto', 'mal-passado')]),
    (error) => /até 1/.test(error.message),
  );
});

test('o servidor soma adicionais pagos ao preço vigente e grátis não cobram', () => {
  const [ponto, adic] = BURGER.details.opcoes;
  const item = priceVendaItem(BURGER, {
    // valores vindos do navegador são ignorados: só ids contam
    valor_unitario_centavos: 1,
    opcoes: [
      { grupo: ponto.id, item: 'ao-ponto' },
      { grupo: adic.id, item: 'bacon' },
      { grupo: adic.id, item: 'molho-da-casa' },
    ],
    observacao: ' sem cebola ',
  }, 2);
  assert.equal(item.valor_unitario_centavos, 3600 + 400, 'promoção (36) + bacon (4) + molho grátis');
  assert.equal(item.valor_total_centavos, 8000);
  assert.match(item.nome_produto, /Ponto da carne: Ao ponto/);
  assert.match(item.nome_produto, /Adicionais: Bacon, Molho da casa/);
  assert.match(item.nome_produto, /Obs: sem cebola/);
});

test('produto sem opções: opção inventada é recusada e o preço não muda', () => {
  const simples = { id: 'p1', name: 'Combo Solo', price: 59, promotionalPrice: null, details: null };
  assert.throws(() => priceVendaItem(simples, { opcoes: [{ grupo: 'x', item: 'y' }] }, 1), AdminError);
  const ok = priceVendaItem(simples, {}, 3);
  assert.equal(ok.valor_unitario_centavos, 5900);
  assert.equal(ok.nome_produto, 'Combo Solo');
});

/* ---------- Carrinho ---------- */
function loadCartWithCatalog(products) {
  const storage = new Map();
  const window = {
    location: { pathname: '/loja/brasa-burger/produtos', search: '' },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {},
    dispatchEvent: () => true,
    AmanteigadosCatalog: {
      getProductById: (id) => products.find((p) => p.id === id) || null,
      getEffectivePrice: (p) => (p.promotionalPrice && p.promotionalPrice < p.price ? p.promotionalPrice : p.price),
      isUsableProduct: () => true,
    },
  };
  window.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
  const context = vm.createContext({ window, document: { querySelectorAll: () => [], addEventListener() {} }, console, CustomEvent: window.CustomEvent, URLSearchParams });
  vm.runInContext(root('cart.js'), context);
  return window.AmanteigadosCart;
}

test('carrinho: cada combinação de opções é uma linha e os adicionais entram no total', () => {
  const cart = loadCartWithCatalog([{ id: 'p-burger', name: 'Brasa Clássico 180g', price: 42, promotionalPrice: 36 }]);
  const aoPonto = { options: [{ g: 'ponto', i: 'ao-ponto', gt: 'Ponto da carne', n: 'Ao ponto', p: 0 }, { g: 'adicionais', i: 'bacon', gt: 'Adicionais', n: 'Bacon', p: 400 }] };
  const bemPassado = { options: [{ g: 'ponto', i: 'bem-passado', gt: 'Ponto da carne', n: 'Bem passado', p: 0 }] };

  cart.addItem('p-burger', 1, aoPonto);
  cart.addItem('p-burger', 1, aoPonto);
  cart.addItem('p-burger', 1, bemPassado);
  const items = cart.getCartItems();
  assert.equal(items.length, 2, 'combinações diferentes não se misturam');
  const [com, sem] = items;
  assert.equal(com.quantity, 2);
  assert.equal(com.unitPrice, 40, '36 de promoção + 4 de bacon');
  assert.equal(com.baseUnitPrice, 36);
  assert.equal(com.extrasUnit, 4);
  assert.equal(com.subtotal, 80);
  assert.equal(sem.unitPrice, 36);
  assert.equal(cart.getCartSubtotal(), 116);

  cart.updateItem(com.lineKey, 1);
  assert.equal(cart.getCartSubtotal(), 76);
  cart.removeItem(sem.lineKey);
  assert.equal(cart.getCartItems().length, 1);
});

test('carrinho: produto simples continua identificado pelo próprio id', () => {
  const cart = loadCartWithCatalog([{ id: 'p1', name: 'Combo Solo', price: 59 }]);
  cart.addItem('p1', 1);
  cart.addItem('p1', 2);
  const [item] = cart.getCartItems();
  assert.equal(item.quantity, 3);
  assert.equal(item.lineKey, 'p1');
  cart.updateItem('p1', 5);
  assert.equal(cart.getCartCount(), 5);
  cart.removeItem('p1');
  assert.equal(cart.getCartCount(), 0);
});

/* ---------- Tipografia padrão e paleta legível ---------- */
test('a fonte é a mesma em todos os segmentos: nenhum segmento troca font-family', () => {
  for (const file of ['storefront-premium.css', 'storefront-layouts.css']) {
    const css = root(file);
    const rules = css.match(/\[data-segmento[^{]*\{[^}]*\}|body\[data-segmento[^{]*\{[^}]*\}/g) || [];
    for (const rule of rules) {
      assert.doesNotMatch(rule, /--font-(sans|title|display)\s*:/, `${file}: segmento não redefine a fonte`);
      assert.doesNotMatch(rule, /font-family:[ \t]*(?![ \t]|var\()/, `${file}: segmento não usa família própria`);
      assert.doesNotMatch(rule, /font:[^;]*["']/, `${file}: segmento não usa família própria (font:)`);
    }
  }
  const tema = legivelTema({ cor_primaria: '#800020', cor_fundo: '#fff8f1', cor_texto: '#2d2020', fonte_titulo: 'Pacifico', fonte_corpo: 'Comic Sans MS' });
  assert.equal(tema.fonte_titulo, 'Nunito');
  assert.equal(tema.fonte_corpo, 'Nunito');
});

test('cor da marca e texto de qualquer loja ficam legíveis (contraste mínimo 4,5:1)', () => {
  const claro = legivelTema({ cor_primaria: '#ffd400', cor_primaria_escura: '#ffe066', cor_fundo: '#ffffff', cor_texto: '#bbbbbb' });
  assert.ok(contrast(claro.cor_primaria, '#ffffff') >= 4.5, `primária ${claro.cor_primaria}`);
  assert.ok(contrast(claro.cor_primaria_escura, '#ffffff') >= 4.5);
  assert.ok(contrast(claro.cor_texto, claro.cor_fundo) >= 4.5, `texto ${claro.cor_texto}`);
  // cor que já passa não é alterada
  assert.equal(ensureContrast('#800020', '#ffffff'), '#800020');
});

function segmentTokens(css, segmento) {
  const block = css.match(new RegExp(`\\[data-segmento="${segmento}"\\]\\s*\\{([^}]*)\\}`));
  const tokens = {};
  for (const [, name, value] of (block?.[1] || '').matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,6})\s*;/g)) tokens[name] = value;
  return tokens;
}

test('paleta dos segmentos: botões, ofertas e textos têm contraste legível', () => {
  const css = root('storefront-premium.css');
  const base = { surface: '#ffffff', texto: '#2d2020', 'texto-2': '#6b5a5a', 'on-cta': '#ffffff', economia: '#15803d', erro: '#b42318' };
  const segmentos = ['confeitaria', 'pizzaria', 'acai', 'marmitaria', 'mercado', 'hamburgueria'];
  for (const segmento of segmentos) {
    const tokens = { ...base, ...segmentTokens(css, segmento) };
    if (segmento !== 'hamburgueria') {
      assert.ok(tokens.cta, `${segmento}: define --cta`);
      assert.ok(contrast(tokens.cta, tokens['on-cta']) >= 4.5, `${segmento}: texto do botão (${tokens.cta} x ${tokens['on-cta']})`);
      assert.ok(contrast(tokens.oferta, tokens['oferta-bg']) >= 4.5, `${segmento}: oferta (${tokens.oferta} x ${tokens['oferta-bg']})`);
      assert.ok(contrast(tokens.oferta, tokens.surface) >= 4.5, `${segmento}: preço de oferta no cartão`);
    } else {
      assert.ok(contrast(tokens.cta, tokens['on-cta']) >= 4.5, 'hamburgueria: botão dourado com texto escuro');
      assert.ok(contrast(tokens.oferta, tokens['oferta-bg']) >= 4.5, 'hamburgueria: oferta');
      assert.ok(contrast(tokens.texto, tokens.surface) >= 7, 'hamburgueria: texto principal no cartão escuro');
      assert.ok(contrast(tokens['texto-2'], tokens.surface) >= 4.5, 'hamburgueria: texto secundário');
      assert.ok(contrast(tokens['texto-2'], tokens['surface-soft']) >= 4.5, 'hamburgueria: texto secundário em campos');
      assert.ok(contrast(tokens.economia, tokens.surface) >= 4.5, 'hamburgueria: economia');
      assert.ok(contrast(tokens.erro, tokens.surface) >= 4.5, 'hamburgueria: erro');
      assert.ok(contrast(tokens['gold-ink'], tokens.surface) >= 4.5, 'hamburgueria: dourado como texto');
    }
    assert.ok(contrast(tokens.economia, '#ffffff') >= 4.5 || segmento === 'hamburgueria', `${segmento}: economia`);
  }
  assert.ok(contrast(base.erro, '#ffffff') >= 4.5, 'erro no esquema claro');
});
