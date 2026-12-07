import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COOKIE_NAME, signSession } from './admin-auth.js';
import { handleAdminUploadBin, handleAdminUploadUrl, handlePublicMidia } from './admin-http.js';

const SECRET = 'test-admin-session-secret-for-storage-upload';

function mockResponse() {
  return {
    statusCode: 0,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    end(payload) {
      this.body = typeof payload === 'string' || Buffer.isBuffer(payload)
        ? payload
        : String(payload || '');
      try {
        if (typeof this.body === 'string' && this.body.startsWith('{')) {
          this.json = JSON.parse(this.body);
        }
      } catch { /* ignore */ }
    },
  };
}

function sessionHeaders() {
  process.env.ADMIN_SESSION_SECRET = SECRET;
  const token = signSession(SECRET, {
    id_usuario_admin: 'u1',
    perfil_usuario: 'SUPER_ADMIN',
    nome_usuario: 'Tester',
  });
  return {
    cookie: `${COOKIE_NAME}=${token}`,
    origin: 'https://cardapio.pedidoprime.com.br',
    host: 'cardapio.pedidoprime.com.br',
  };
}

test('upload-url without supabase returns app storage contract', async () => {
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const response = mockResponse();
  await handleAdminUploadUrl({
    method: 'POST',
    headers: sessionHeaders(),
    body: {
      nome_arquivo: 'cookie.jpg',
      tipo_mime: 'image/jpeg',
      tamanho_bytes: 2048,
      pasta: 'produtos',
    },
  }, response, { getPool: () => ({ query: async () => ({ rows: [] }) }) });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json.storage, 'app');
  assert.match(response.json.signed_upload_url, /\/api\/admin\/imagens\/bin\//);
  assert.match(response.json.public_url, /\/api\/midia\//);
});

test('upload-bin saves bytes and public midia serves them', async () => {
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const store = new Map();
  const pool = {
    async query(sql, params) {
      if (/INSERT INTO app\.tab_configuracao_site/i.test(sql)) {
        store.set(params[1], { valor_texto: params[2], valor_json: JSON.parse(params[3]) });
        return { rows: [] };
      }
      if (/SELECT valor_texto, valor_json/i.test(sql)) {
        const row = store.get(params[0]);
        return { rows: row ? [row] : [] };
      }
      return { rows: [] };
    },
  };

  const midiaId = '22222222-2222-4222-8222-222222222222';
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9, 0x01, 0x02]);
  const put = mockResponse();
  await handleAdminUploadBin({
    method: 'PUT',
    url: `/api/admin/imagens/bin/${midiaId}`,
    query: { slug: `imagens/bin/${midiaId}` },
    headers: {
      ...sessionHeaders(),
      'content-type': 'image/jpeg',
      'x-image-pasta': 'produtos',
      'x-image-nome': 'cookie.jpg',
    },
    body: bytes,
  }, put, { getPool: () => pool });
  assert.equal(put.statusCode, 200);
  assert.equal(put.json.ok, true);
  assert.equal(put.json.public_url, `/api/midia/${midiaId}`);

  const get = mockResponse();
  await handlePublicMidia({
    method: 'GET',
    url: `/api/midia/${midiaId}`,
    query: { id: midiaId },
    headers: {},
  }, get, { getPool: () => pool });
  assert.equal(get.statusCode, 200);
  assert.equal(get.headers['Content-Type'], 'image/jpeg');
  assert.ok(Buffer.isBuffer(get.body) || typeof get.body === 'string');
  const out = Buffer.isBuffer(get.body) ? get.body : Buffer.from(get.body);
  assert.deepEqual([...out], [...bytes]);
});
