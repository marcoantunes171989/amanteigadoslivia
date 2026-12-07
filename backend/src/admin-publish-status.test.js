import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPublicationStatus, homologDeploymentInfo, productionReadiness, syncStatus } from './admin-publish.js';

const ENV_KEYS = [
  'VERCEL', 'VERCEL_ENV', 'VERCEL_GIT_COMMIT_SHA', 'GIT_SHA', 'VERCEL_GIT_COMMIT_REF',
  'VERCEL_GIT_COMMIT_MESSAGE', 'VERCEL_URL', 'PROMOCAO_PROD_HABILITADA', 'VERCEL_RELEASE_TOKEN',
  'VERCEL_TEAM_ID', 'VERCEL_PROD_PROJECT_ID', 'VERCEL_PROD_PROJECT_NAME', 'VERCEL_PROD_DOMAIN',
  'VERCEL_RELEASE_GIT_OWNER', 'VERCEL_RELEASE_GIT_REPO',
];

// Restaura o ambiente só depois que fn termina (inclusive quando fn é assíncrona).
async function withEnv(values, fn) {
  const saved = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  for (const key of ENV_KEYS) delete process.env[key];
  Object.assign(process.env, values);
  try {
    return await fn();
  } finally {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
}

const SHA = '15b4e0ff8a6953b4572d04ef0d5d55b70b328e11';
const RELEASE_ENV = {
  PROMOCAO_PROD_HABILITADA: 'true',
  VERCEL_RELEASE_TOKEN: 'x',
  VERCEL_TEAM_ID: 'team_1',
  VERCEL_PROD_PROJECT_NAME: 'amanteigadoslivia',
  VERCEL_PROD_DOMAIN: 'loja.exemplo.com.br',
  VERCEL_RELEASE_GIT_OWNER: 'dono',
  VERCEL_RELEASE_GIT_REPO: 'repo',
};

test('homologação publicada pela CLI é identificada como "cli", sem SHA', async () => {
  await withEnv({ VERCEL: '1', VERCEL_ENV: 'production', VERCEL_URL: 'app-abc.vercel.app' }, () => {
    const info = homologDeploymentInfo();
    assert.equal(info.git_sha, null);
    assert.equal(info.origem, 'cli');
    assert.equal(info.deployment_url, 'app-abc.vercel.app');
  });
});

test('homologação publicada pelo Git traz SHA, branch e commit', async () => {
  await withEnv({ VERCEL: '1', VERCEL_GIT_COMMIT_SHA: SHA, VERCEL_GIT_COMMIT_REF: 'homologacao', VERCEL_GIT_COMMIT_MESSAGE: 'ajuste do menu' }, () => {
    const info = homologDeploymentInfo();
    assert.equal(info.origem, 'git');
    assert.equal(info.git_sha, SHA);
    assert.equal(info.git_ref, 'homologacao');
    assert.equal(info.commit_mensagem, 'ajuste do menu');
  });
});

test('sincronia compara a versão homologada com a última publicada', () => {
  assert.equal(syncStatus(null, { git_sha: SHA }), 'desconhecida');
  assert.equal(syncStatus(SHA, { git_sha: SHA }), 'em_dia');
  assert.equal(syncStatus(SHA, { git_sha: 'outro' }), 'pendente');
  assert.equal(syncStatus(SHA, null), 'pendente');
});

test('status da produção diz o motivo real do bloqueio (não "não habilitada" com a promoção ligada)', async () => {
  const session = { id_usuario_admin: 'u1', perfil: 'SUPER_ADMIN', protegido: true };
  await withEnv({ PROMOCAO_PROD_HABILITADA: 'false' }, () => {
    const p = productionReadiness({ session });
    assert.equal(p.status, 'Promoção desabilitada');
    assert.equal(p.badge, 'BLOQUEADA');
  });
  await withEnv({ ...RELEASE_ENV, VERCEL: '1' }, () => {
    const p = productionReadiness({ session, prodDatabaseReady: true, prodEnvReady: true });
    assert.equal(p.habilitada, true);
    assert.equal(p.pronta, false);
    assert.equal(p.status, 'Promoção bloqueada');
    assert.match(p.mensagem, /SHA de homologação ausente/);
  });
  await withEnv({ ...RELEASE_ENV, VERCEL: '1', VERCEL_GIT_COMMIT_SHA: SHA }, () => {
    const p = productionReadiness({ session, prodDatabaseReady: true, prodEnvReady: true });
    assert.equal(p.pronta, true);
    assert.equal(p.badge, 'PRONTA');
  });
});

test('GET status: versão em produção vem da última PUBLICADA e migrations ilegíveis viram null', async () => {
  const pool = {
    async query(sql) {
      const text = String(sql);
      if (text.includes('list_publicacoes')) {
        return { rows: [
          { status_publicacao: 'BLOQUEADA', git_sha: 'aaa', data_criacao: '2026-12-01T00:00:00Z', resumo_json: {} },
          { status_publicacao: 'PUBLICADA', git_sha: SHA, data_fim: '2026-10-10T16:47:00Z', resumo_json: { nome_usuario: 'Marco', release: { deployment_id: 'dpl_1' } } },
        ] };
      }
      if (text.includes('schema_migrations')) throw new Error('permission denied');
      if (text.includes('ultima_alteracao')) return { rows: [{ ultima_alteracao: null }] };
      return { rows: [{ total: 1 }] };
    },
  };
  await withEnv({ VERCEL: '1', VERCEL_GIT_COMMIT_SHA: SHA }, async () => {
    const status = await getPublicationStatus(pool, { session: { id_usuario_admin: 'u1', perfil: 'ADMIN' } });
    assert.equal(status.homolog.migrations, null);
    assert.equal(status.producao.git_sha, SHA);
    assert.deepEqual(status.producao.ultima_publicacao, {
      git_sha: SHA, data: '2026-10-10T16:47:00Z', usuario: 'Marco', deployment_id: 'dpl_1',
    });
    assert.equal(status.producao.sincronia, 'em_dia');
  });
});
