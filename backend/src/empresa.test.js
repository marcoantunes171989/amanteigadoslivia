import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_EMPRESA,
  DEFAULT_TEMA,
  EMPRESA_PADRAO_ID,
  EMPRESA_PADRAO_SLUG,
  mapEmpresa,
  mapTema,
  sanitizeHorario,
  normalizeEmpresaSlug,
  publicEmpresaPayload,
  resolveEmpresa,
  resetEmpresaSchemaCacheForTests,
} from './empresa.js';

test('normalizeEmpresaSlug accepts valid slugs', () => {
  assert.equal(normalizeEmpresaSlug('Amanteigados-Livia'), 'amanteigados-livia');
  assert.equal(normalizeEmpresaSlug('loja-2'), 'loja-2');
  assert.equal(normalizeEmpresaSlug('Bad Slug'), null);
  assert.equal(normalizeEmpresaSlug(''), null);
});

test('mapTema falls back to current Amanteigados defaults', () => {
  const tema = mapTema(null, DEFAULT_EMPRESA);
  assert.equal(tema.cor_primaria, '#800020');
  assert.equal(tema.logo_topo_url, '', 'não existe logo padrão no projeto');
  assert.equal(tema.whatsapp_telefone, '5518981465499');
  assert.equal(tema.nome_exibicao, 'Amanteigados Lívia');
});

test('publicEmpresaPayload keeps stable shape', () => {
  const payload = publicEmpresaPayload(DEFAULT_EMPRESA, DEFAULT_TEMA);
  assert.equal(payload.empresa.slug, EMPRESA_PADRAO_SLUG);
  assert.equal(payload.empresa.id_empresa, EMPRESA_PADRAO_ID);
  assert.equal(payload.tema.cor_primaria_escura, '#650019');
});

test('resolveEmpresa without schema returns default tenant', async () => {
  resetEmpresaSchemaCacheForTests();
  const pool = {
    async query() {
      throw Object.assign(new Error('undefined_table'), { code: '42P01' });
    },
  };
  const resolved = await resolveEmpresa(pool, {});
  assert.equal(resolved.empresa.slug, EMPRESA_PADRAO_SLUG);
  assert.equal(resolved.tema.nome_exibicao, 'Amanteigados Lívia');
});

test('resolveEmpresa maps cardapio host to default Amanteigados tenant', async () => {
  resetEmpresaSchemaCacheForTests();
  const pool = {
    async query() {
      throw Object.assign(new Error('undefined_table'), { code: '42P01' });
    },
  };
  const resolved = await resolveEmpresa(pool, { host: 'cardapio.pedidoprime.com.br' });
  assert.equal(resolved.empresa.slug, EMPRESA_PADRAO_SLUG);
});

test('mapEmpresa tolerates partial rows', () => {
  const empresa = mapEmpresa({ id_empresa: 'x', slug: 'loja-demo' });
  assert.equal(empresa.slug, 'loja-demo');
  assert.equal(empresa.nome_fantasia, 'Amanteigados Lívia');
});

test('mapTema aplica padrões seguros nas opções de cardápio', () => {
  const tema = mapTema(null, DEFAULT_EMPRESA);
  assert.equal(tema.segmento, '');
  assert.equal(tema.layout_cardapio, '');
  assert.equal(tema.status_loja_modo, 'auto');
  assert.equal(tema.mostrar_descricao, true);
  assert.equal(tema.mostrar_selo, true);
  assert.equal(tema.pedido_minimo, null);
});

test('mapTema valida segmento, layout e pedido mínimo vindos do banco', () => {
  const ok = mapTema({
    id_empresa: EMPRESA_PADRAO_ID,
    segmento: 'Pizzaria',
    layout_cardapio: 'galeria',
    mostrar_descricao: false,
    mostrar_selo: false,
    prazo_texto: 'Entrega 40 min',
    pedido_minimo: '30.50',
  }, DEFAULT_EMPRESA);
  assert.equal(ok.segmento, 'pizzaria');
  assert.equal(ok.layout_cardapio, 'galeria');
  assert.equal(ok.mostrar_descricao, false);
  assert.equal(ok.mostrar_selo, false);
  assert.equal(ok.prazo_texto, 'Entrega 40 min');
  assert.equal(ok.pedido_minimo, 30.5);

  const bad = mapTema({
    id_empresa: EMPRESA_PADRAO_ID,
    segmento: '<script>',
    layout_cardapio: 'mosaico',
    pedido_minimo: '-5',
  }, DEFAULT_EMPRESA);
  assert.equal(bad.segmento, '');
  assert.equal(bad.layout_cardapio, '');
  assert.equal(bad.pedido_minimo, null);
});

test('segmento aceita ids novos (a-z, 0-9, hífen) para futuros layouts', () => {
  assert.equal(mapTema({ id_empresa: EMPRESA_PADRAO_ID, segmento: 'cafeteria-premium' }, DEFAULT_EMPRESA).segmento, 'cafeteria-premium');
  assert.equal(mapTema({ id_empresa: EMPRESA_PADRAO_ID, segmento: 'Café Premium!' }, DEFAULT_EMPRESA).segmento, '');
});

test('sanitizeHorario mantém só intervalos HH:MM válidos', () => {
  const out = sanitizeHorario({
    seg: [{ abre: '09:00', fecha: '18:00' }, { abre: '25:00', fecha: '18:00' }, { abre: '10:00', fecha: '10:00' }],
    ter: 'x',
    sab: [{ abre: '22:00', fecha: '02:00' }],
  });
  assert.deepEqual(out.seg, [{ abre: '09:00', fecha: '18:00' }]);
  assert.deepEqual(out.ter, []);
  assert.deepEqual(out.sab, [{ abre: '22:00', fecha: '02:00' }]);
  assert.deepEqual(out.dom, []);
  assert.deepEqual(sanitizeHorario('não é json').seg, []);
});

test('mapTema lê horário e modo de status do banco', () => {
  const tema = mapTema({
    id_empresa: EMPRESA_PADRAO_ID,
    horario_funcionamento: { seg: [{ abre: '08:00', fecha: '17:30' }] },
    status_loja_modo: 'fechado',
  }, DEFAULT_EMPRESA);
  assert.deepEqual(tema.horario_funcionamento.seg, [{ abre: '08:00', fecha: '17:30' }]);
  assert.equal(tema.status_loja_modo, 'fechado');
  assert.equal(mapTema({ id_empresa: EMPRESA_PADRAO_ID, status_loja_modo: 'xyz' }, DEFAULT_EMPRESA).status_loja_modo, 'auto');
});

test('logo antiga removida do projeto é tratada como sem logo', () => {
  const tema = mapTema({
    id_empresa: EMPRESA_PADRAO_ID,
    logo_topo_url: 'assets/brand/logo-topo.jpeg',
    logo_favicon_url: '/assets/brand/logo-topo.jpeg',
  }, DEFAULT_EMPRESA);
  assert.equal(tema.logo_topo_url, '');
  assert.equal(tema.logo_favicon_url, '');
  const nova = mapTema({ id_empresa: EMPRESA_PADRAO_ID, logo_topo_url: '/api/midia/abc' }, DEFAULT_EMPRESA);
  assert.equal(nova.logo_topo_url, '/api/midia/abc');
  assert.equal(nova.logo_favicon_url, '/api/midia/abc');
});
