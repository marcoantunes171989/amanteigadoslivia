import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';

const source = readFileSync(new URL('../../cart.js', import.meta.url), 'utf8');

function makeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

/** Carrega cart.js numa "página" falsa com o mesmo localStorage (mesmo domínio). */
function loadCart({ pathname, search = '', storage }) {
  const listeners = [];
  const window = {
    location: { pathname, search },
    localStorage: storage,
    sessionStorage: makeStorage(),
    addEventListener: (...args) => listeners.push(args),
    dispatchEvent: () => true,
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    AmanteigadosCatalog: null,
  };
  const document = { querySelectorAll: () => [], addEventListener: () => {} };
  const context = vm.createContext({ window, document, console, CustomEvent: window.CustomEvent, URLSearchParams });
  vm.runInContext(source, context);
  return window.AmanteigadosCart;
}

test('carrinho é separado por loja no mesmo domínio', () => {
  const storage = makeStorage();
  const padrao = loadCart({ pathname: '/produtos', storage });
  const burger = loadCart({ pathname: '/loja/brasa-burger/produtos', storage });

  padrao.addItem('p1', 2);
  assert.equal(padrao.getCartCount(), 2);
  assert.equal(burger.getCartCount(), 0, 'a loja Brasa Burger não herda o carrinho da loja padrão');

  burger.addItem('b1', 1);
  assert.equal(burger.getCartCount(), 1);
  assert.equal(padrao.getCartCount(), 2, 'a loja padrão não recebe itens da Brasa Burger');

  assert.ok('amanteigados_carrinho_v1' in storage.data, 'loja padrão mantém a chave antiga');
  assert.ok('amanteigados_carrinho_v1:brasa-burger' in storage.data, 'loja nova usa chave própria');
});

test('loja padrão por /loja/amanteigados-livia usa a mesma chave antiga', () => {
  const storage = makeStorage();
  const a = loadCart({ pathname: '/produtos', storage });
  a.addItem('p1', 3);
  const b = loadCart({ pathname: '/loja/amanteigados-livia/carrinho', storage });
  assert.equal(b.getCartCount(), 3, 'carrinhos existentes continuam valendo');
});

test('carrinho existente da loja padrão não some', () => {
  const storage = makeStorage({
    amanteigados_carrinho_v1: JSON.stringify({ version: 1, items: [{ productId: 'x', quantity: 4, name: 'X', image: null, unitPrice: 10 }] }),
  });
  const cart = loadCart({ pathname: '/produtos', storage });
  assert.equal(cart.getCartCount(), 4);
});
