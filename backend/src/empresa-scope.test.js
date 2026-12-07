import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  assertRecursoEmpresa,
  filterRowsByEmpresaIds,
  listIdsByEmpresa,
  resetEmpresaVinculosCacheForTests,
} from './empresa-scope.js';
import { AdminError } from './admin-errors.js';

test('filterRowsByEmpresaIds: null allowedIds mantém todas as linhas', () => {
  const rows = [{ id_produto: '1' }, { id_produto: '2' }];
  assert.deepEqual(filterRowsByEmpresaIds(rows, 'id_produto', null), rows);
});

test('filterRowsByEmpresaIds: Set vazio isola tudo', () => {
  const rows = [{ id_produto: '1' }];
  assert.deepEqual(filterRowsByEmpresaIds(rows, 'id_produto', new Set()), []);
});

test('listIdsByEmpresa: tabela inexistente => null (legado)', async () => {
  resetEmpresaVinculosCacheForTests();
  const queryable = {
    async query() {
      return { rows: [] };
    },
  };
  const ids = await listIdsByEmpresa(queryable, 'tab_produto_empresa', 'id_produto', 'a0000000-0000-4000-8000-000000000001');
  assert.equal(ids, null);
});

test('listIdsByEmpresa: tabela vazia (sem backfill) => null', async () => {
  resetEmpresaVinculosCacheForTests();
  let step = 0;
  const queryable = {
    async query(sql) {
      step += 1;
      if (String(sql).includes('information_schema.tables')) {
        return { rows: [{ '?column?': 1 }] };
      }
      if (String(sql).includes('WHERE id_empresa')) {
        return { rows: [] };
      }
      if (String(sql).includes('LIMIT 1')) {
        return { rows: [] }; // nenhuma linha na tabela
      }
      return { rows: [] };
    },
  };
  const ids = await listIdsByEmpresa(queryable, 'tab_produto_empresa', 'id_produto', 'a0000000-0000-4000-8000-000000000001');
  assert.equal(ids, null);
  assert.ok(step >= 3);
});

test('listIdsByEmpresa: empresa nova sem produtos (tabela já populada) => Set vazio', async () => {
  resetEmpresaVinculosCacheForTests();
  const queryable = {
    async query(sql) {
      if (String(sql).includes('information_schema.tables')) {
        return { rows: [{ '?column?': 1 }] };
      }
      if (String(sql).includes('WHERE id_empresa')) {
        return { rows: [] };
      }
      if (String(sql).includes('LIMIT 1')) {
        return { rows: [{ '?column?': 1 }] }; // outras empresas já têm vínculo
      }
      return { rows: [] };
    },
  };
  const ids = await listIdsByEmpresa(queryable, 'tab_produto_empresa', 'id_produto', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  assert.ok(ids instanceof Set);
  assert.equal(ids.size, 0);
});

test('listIdsByEmpresa: retorna ids da empresa', async () => {
  resetEmpresaVinculosCacheForTests();
  const queryable = {
    async query(sql) {
      if (String(sql).includes('information_schema.tables')) {
        return { rows: [{ '?column?': 1 }] };
      }
      return { rows: [{ id: 'p1' }, { id: 'p2' }] };
    },
  };
  const ids = await listIdsByEmpresa(queryable, 'tab_produto_empresa', 'id_produto', 'a0000000-0000-4000-8000-000000000001');
  assert.deepEqual([...ids].sort(), ['p1', 'p2']);
});

test('assertRecursoEmpresa: bloqueia recurso de outra empresa', async () => {
  resetEmpresaVinculosCacheForTests();
  const queryable = {
    async query(sql) {
      if (String(sql).includes('information_schema.tables')) {
        return { rows: [{ '?column?': 1 }] };
      }
      return { rows: [{ id_empresa: 'empresa-b' }] };
    },
  };
  await assert.rejects(
    () => assertRecursoEmpresa(queryable, 'tab_produto_empresa', 'id_produto', 'p1', 'empresa-a'),
    (error) => error instanceof AdminError && error.status === 403,
  );
});

test('assertRecursoEmpresa: permite recurso da empresa da sessão', async () => {
  resetEmpresaVinculosCacheForTests();
  const queryable = {
    async query(sql) {
      if (String(sql).includes('information_schema.tables')) {
        return { rows: [{ '?column?': 1 }] };
      }
      return { rows: [{ id_empresa: 'empresa-a' }] };
    },
  };
  await assertRecursoEmpresa(queryable, 'tab_produto_empresa', 'id_produto', 'p1', 'empresa-a');
});

test('assertRecursoEmpresa: venda órfã existente é vinculada à empresa da sessão', async () => {
  resetEmpresaVinculosCacheForTests();
  const inserts = [];
  const queryable = {
    async query(sql, params = []) {
      if (String(sql).includes('information_schema.tables')) {
        return { rows: [{ '?column?': 1 }] };
      }
      if (String(sql).includes('FROM public.tab_venda_empresa')) {
        return { rows: [] };
      }
      if (String(sql).includes('FROM app.tab_venda')) {
        return { rows: [{ ok: 1 }] };
      }
      if (String(sql).includes('INSERT INTO public.tab_venda_empresa')) {
        inserts.push(params);
        return { rows: [] };
      }
      return { rows: [] };
    },
  };
  await assertRecursoEmpresa(queryable, 'tab_venda_empresa', 'id_venda', 'v2', 'empresa-a');
  assert.equal(inserts.length, 1);
  assert.equal(inserts[0][0], 'v2');
  assert.equal(inserts[0][1], 'empresa-a');
});
