import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('captureVenda não atualiza app.tab_venda.id_empresa (evita 25P02 na TX)', () => {
  const src = readFileSync(new URL('./admin-sales.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /SET id_empresa = COALESCE\(id_empresa/);
  assert.doesNotMatch(src, /op:set_venda_empresa/);
  assert.doesNotMatch(src, /op:set_pedido_numero_empresa/);
  assert.match(src, /linkVendaEmpresa\(/);
  assert.match(src, /coluna draft 0009b/);
});
