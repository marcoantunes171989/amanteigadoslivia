import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  appMediaConfigKey,
  createAppSignedImageUpload,
  createSignedImageUpload,
  isSupabaseStorageConfigured,
  loadAppMediaBinary,
  resolveImageStoragePath,
  saveAppMediaBinary,
} from './admin-storage.js';

test('branding uploads keep official topo and rodape storage paths', () => {
  assert.equal(
    resolveImageStoragePath({ pasta: 'site/branding', nome_arquivo: 'logo-topo.jpeg', extension: 'jpg' }),
    'site/branding/logo-topo.jpeg',
  );
  assert.equal(
    resolveImageStoragePath({ pasta: 'site/branding', nome_arquivo: 'logo-rodape.JPEG', extension: 'jpg' }),
    'site/branding/logo-rodape.jpeg',
  );
});

test('non-branding uploads stay in hashed folders', () => {
  const site = resolveImageStoragePath({ pasta: 'site', nome_arquivo: 'hero.jpeg', extension: 'jpg' });
  const product = resolveImageStoragePath({ pasta: 'produtos', nome_arquivo: 'cookie.png', extension: 'png' });
  assert.match(site, /^site\/[0-9a-f-]{36}\.jpg$/);
  assert.match(product, /^produtos\/[0-9a-f-]{36}\.png$/);
});

test('without SUPABASE_* env, upload falls back to app storage URLs', async () => {
  assert.equal(isSupabaseStorageConfigured({}), false);
  const signed = await createSignedImageUpload({
    nome_arquivo: 'cookie.jpg',
    tipo_mime: 'image/jpeg',
    tamanho_bytes: 1200,
    pasta: 'produtos',
  }, {});
  assert.equal(signed.storage, 'app');
  assert.match(signed.signed_upload_url, /^\/api\/admin\/imagens\/bin\/[0-9a-f-]{36}$/i);
  assert.match(signed.public_url, /^\/api\/midia\/[0-9a-f-]{36}$/i);
  assert.match(signed.midia_id, /^[0-9a-f-]{36}$/i);
});

test('createAppSignedImageUpload validates mime and size', () => {
  assert.throws(
    () => createAppSignedImageUpload({
      nome_arquivo: 'x.gif',
      tipo_mime: 'image/gif',
      tamanho_bytes: 100,
    }),
    /JPEG, PNG ou WebP/,
  );
});

test('save and load app media via configuracao_site', async () => {
  const rows = new Map();
  const pool = {
    async query(sql, params) {
      if (/INSERT INTO app\.tab_configuracao_site/i.test(sql)) {
        rows.set(params[1], { valor_texto: params[2], valor_json: JSON.parse(params[3]) });
        return { rows: [] };
      }
      if (/SELECT valor_texto, valor_json/i.test(sql)) {
        const row = rows.get(params[0]);
        return { rows: row ? [row] : [] };
      }
      throw new Error(`unexpected sql: ${sql}`);
    },
  };
  const midiaId = '11111111-1111-4111-8111-111111111111';
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const saved = await saveAppMediaBinary(pool, {
    midiaId,
    mime: 'image/jpeg',
    bytes,
    pathName: 'produtos/x.jpg',
  });
  assert.equal(saved.public_url, `/api/midia/${midiaId}`);
  assert.equal(appMediaConfigKey(midiaId), `midia:${midiaId}`);
  const loaded = await loadAppMediaBinary(pool, midiaId);
  assert.equal(loaded.mime, 'image/jpeg');
  assert.deepEqual([...loaded.bytes], [...bytes]);
});
