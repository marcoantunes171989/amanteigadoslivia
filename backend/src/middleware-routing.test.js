import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  CARDAPIO_HOST,
  LANDING_PATH,
  isLegacyLandingPath,
  resolveMiddlewareRedirect,
} from '../../middleware.js';

test('cardapio host root opens produtos', () => {
  assert.deepEqual(
    resolveMiddlewareRedirect({ host: CARDAPIO_HOST, path: '/' }),
    { pathname: '/produtos', status: 307 },
  );
});

test('/landing abre a landing de marketing no próprio host (sem sair do ambiente)', () => {
  assert.equal(LANDING_PATH, '/pedido-prime');
  for (const host of [CARDAPIO_HOST, 'amanteigados-livia-homolog.vercel.app', 'amanteigadoslivia.pedidoprime.com.br', 'localhost']) {
    for (const path of ['/landing', '/landing.html']) {
      assert.deepEqual(
        resolveMiddlewareRedirect({ host, path }),
        { pathname: '/pedido-prime', status: 307 },
        `${host}${path}`,
      );
    }
  }
});

test('vercel.json: /landing redireciona relativo para /pedido-prime, sem domínio fixo', () => {
  const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  const landing = config.redirects.filter((item) => item.source === '/landing' || item.source === '/landing.html');
  assert.equal(landing.length, 2);
  for (const item of landing) {
    assert.equal(item.destination, '/pedido-prime');
    assert.equal(item.permanent, false);
  }
});

test('cardapio host keeps /produtos and /admin paths untouched by middleware', () => {
  assert.equal(resolveMiddlewareRedirect({ host: CARDAPIO_HOST, path: '/produtos' }), null);
  assert.equal(resolveMiddlewareRedirect({ host: CARDAPIO_HOST, path: '/carrinho' }), null);
  assert.equal(resolveMiddlewareRedirect({ host: CARDAPIO_HOST, path: '/admin' }), null);
});

test('isLegacyLandingPath reconhece /landing e /landing.html', () => {
  assert.equal(isLegacyLandingPath('/landing'), true);
  assert.equal(isLegacyLandingPath('/landing.html'), true);
  assert.equal(isLegacyLandingPath('/pedido-prime'), false);
});

test('store hosts still send / to /produtos', () => {
  assert.deepEqual(
    resolveMiddlewareRedirect({ host: 'doce-aurora.pedidoprime.com.br', path: '/' }),
    { pathname: '/produtos', status: 307 },
  );
});
