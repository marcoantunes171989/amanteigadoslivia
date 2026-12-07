import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALERGENOS, loadDetalhesMap, saveDetalhes, sanitizeDetalhes, sanitizeImagensExtra } from './produto-detalhes.js';
import { mapCatalogRows } from './catalog.js';

test('sanitizeDetalhes mantém só campos conhecidos e com conteúdo', () => {
  const out = sanitizeDetalhes({
    ingredientes: '  Farinha, manteiga, açúcar  ',
    alergenos: ['Glúten', 'Leite', 'Marte', 'Leite'],
    contem_tracos: 'Amendoim, Castanhas, , Amendoim',
    rendimento: 'Rende ~12 unid.',
    validade: '',
    campo_estranho: 'x',
  });
  assert.deepEqual(out, {
    ingredientes: 'Farinha, manteiga, açúcar',
    alergenos: ['Glúten', 'Leite'],
    contem_tracos: ['Amendoim', 'Castanhas'],
    rendimento: 'Rende ~12 unid.',
  });
  assert.deepEqual(sanitizeDetalhes(null), {});
  assert.deepEqual(sanitizeDetalhes('não é json'), {});
  assert.ok(ALERGENOS.includes('Glúten'));
});

test('sanitizeDetalhes limita o tamanho dos textos', () => {
  const out = sanitizeDetalhes({ ingredientes: 'a'.repeat(5000), conservacao: 'b'.repeat(5000) });
  assert.equal(out.ingredientes.length, 600);
  assert.equal(out.conservacao.length, 300);
});

test('sanitizeImagensExtra aceita até 4 URLs válidas, sem repetir a principal', () => {
  const urls = sanitizeImagensExtra(
    ['https://x/a.jpg', 'https://x/a.jpg', '/api/midia/1', 'javascript:alert(1)', 'https://x/p.jpg', 'https://x/b.jpg', 'https://x/c.jpg', 'https://x/d.jpg'],
    'https://x/p.jpg',
  );
  assert.deepEqual(urls, ['https://x/a.jpg', '/api/midia/1', 'https://x/b.jpg', 'https://x/c.jpg']);
});

test('loadDetalhesMap devolve vazio quando a tabela ainda não existe', async () => {
  const queryable = { query: async () => { const e = new Error('no table'); e.code = '42P01'; throw e; } };
  assert.equal((await loadDetalhesMap(queryable)).size, 0);
});

test('loadDetalhesMap lê detalhes por produto', async () => {
  const queryable = { query: async () => ({ rows: [{ id_produto: 'p1', detalhes: { ingredientes: 'Ovos' } }, { id_produto: 'p2', detalhes: {} }] }) };
  const map = await loadDetalhesMap(queryable);
  assert.deepEqual(map.get('p1'), { ingredientes: 'Ovos' });
  assert.equal(map.has('p2'), false);
});

test('saveDetalhes usa savepoint e falha com mensagem clara sem a tabela', async () => {
  const calls = [];
  const client = {
    query: async (sql) => {
      calls.push(String(sql).trim().split('\n')[0]);
      if (String(sql).includes('upsert_produto_detalhe')) { const e = new Error('x'); e.code = '42P01'; throw e; }
      return { rows: [] };
    },
  };
  await assert.rejects(() => saveDetalhes(client, 'p1', { ingredientes: 'Ovos' }), /migration 0016/);
  assert.ok(calls.includes('SAVEPOINT detalhes_produto'));
  assert.ok(calls.includes('ROLLBACK TO SAVEPOINT detalhes_produto'));
  // vazio + sem tabela: não derruba o salvamento do produto
  const client2 = { query: async (sql) => { if (String(sql).includes('DELETE')) { const e = new Error('x'); e.code = '42P01'; throw e; } return { rows: [] }; } };
  await saveDetalhes(client2, 'p1', {});
});

test('mapCatalogRows expõe todas as fotos (principal primeiro) e os detalhes', () => {
  const payload = mapCatalogRows({
    categories: [{ id_categoria: 'c1', nome_categoria: 'Clássicos', slug_categoria: 'classicos', ativo: true }],
    products: [{ id_produto: 'p1', id_categoria: 'c1', nome_produto: 'Biscoito', slug_produto: 'biscoito', ativo: true }],
    images: [
      { id_imagem: 'i2', id_produto: 'p1', url_imagem: 'https://x/2.jpg', ordem_exibicao: 2, principal: false },
      { id_imagem: 'i1', id_produto: 'p1', url_imagem: 'https://x/1.jpg', ordem_exibicao: 0, principal: true },
      { id_imagem: 'i3', id_produto: 'p1', url_imagem: 'https://x/3.jpg', ordem_exibicao: 1, principal: false },
    ],
    prices: [{ id_produto: 'p1', valor_centavos: 2000, promocional: false, ativo: true }],
    detalhes: new Map([['p1', { ingredientes: 'Farinha' }]]),
  });
  const product = payload.products[0];
  assert.equal(product.image, 'https://x/1.jpg');
  assert.deepEqual(product.images, ['https://x/1.jpg', 'https://x/3.jpg', 'https://x/2.jpg']);
  assert.deepEqual(product.details, { ingredientes: 'Farinha' });
});
