import { randomUUID } from 'node:crypto';
import { AdminError } from './admin-errors.js';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME = Object.freeze(['image/jpeg', 'image/png', 'image/webp']);
export const APP_MEDIA_KEY_PREFIX = 'midia:';

const EXTENSION_BY_MIME = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function resolveImageStoragePath({ pasta, nome_arquivo, extension } = {}) {
  const original = String(nome_arquivo || '').trim().toLowerCase();
  const ext = String(extension || 'jpg');
  if (pasta === 'site/branding') {
    if (original === 'logo-topo.jpeg' || original === 'logo-topo.jpg') {
      return 'site/branding/logo-topo.jpeg';
    }
    if (original === 'logo-rodape.jpeg' || original === 'logo-rodape.jpg') {
      return 'site/branding/logo-rodape.jpeg';
    }
    return `site/branding/${randomUUID()}.${ext}`;
  }
  const folder = pasta === 'site' ? 'site' : 'produtos';
  return `${folder}/${randomUUID()}.${ext}`;
}

export function validateImageUploadMeta({ nome_arquivo, tipo_mime, tamanho_bytes }) {
  const mime = String(tipo_mime || '').toLowerCase();
  if (!ALLOWED_IMAGE_MIME.includes(mime)) {
    throw new AdminError(400, 'validation_error', 'Tipo de arquivo não permitido. Use JPEG, PNG ou WebP.');
  }
  const size = Number(tamanho_bytes);
  if (!Number.isInteger(size) || size <= 0) {
    throw new AdminError(400, 'validation_error', 'Tamanho da imagem inválido.');
  }
  if (size > MAX_IMAGE_BYTES) {
    throw new AdminError(400, 'validation_error', 'A imagem deve ter no máximo 2 MB.');
  }
  const original = String(nome_arquivo || '').trim();
  if (!original) {
    throw new AdminError(400, 'validation_error', 'Nome do arquivo é obrigatório.');
  }
  return {
    mime,
    size,
    extension: EXTENSION_BY_MIME[mime],
  };
}

export function isSupabaseStorageConfigured(env = process.env) {
  const url = String(env.SUPABASE_URL || '').trim();
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return Boolean(url && key && key !== '[SENSITIVE]');
}

export function appMediaConfigKey(midiaId) {
  return `${APP_MEDIA_KEY_PREFIX}${String(midiaId || '').trim()}`;
}

export function createAppSignedImageUpload({ nome_arquivo, tipo_mime, tamanho_bytes, pasta } = {}) {
  const meta = validateImageUploadMeta({ nome_arquivo, tipo_mime, tamanho_bytes });
  const midiaId = randomUUID();
  const pathName = resolveImageStoragePath({
    pasta,
    nome_arquivo,
    extension: meta.extension,
  });
  return {
    path: pathName,
    storage: 'app',
    midia_id: midiaId,
    pasta: String(pasta || 'produtos'),
    nome_arquivo: String(nome_arquivo || `imagem.${meta.extension}`),
    signed_upload_url: `/api/admin/imagens/bin/${midiaId}`,
    public_url: `/api/midia/${midiaId}`,
    token: midiaId,
  };
}

async function getSupabaseAdmin(env = process.env) {
  if (!isSupabaseStorageConfigured(env)) {
    throw new AdminError(503, 'storage_unavailable', 'Armazenamento de imagens não configurado.');
  }
  const url = String(env.SUPABASE_URL).trim();
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY).trim();
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function createSignedImageUpload({ nome_arquivo, tipo_mime, tamanho_bytes, pasta } = {}, env = process.env) {
  if (!isSupabaseStorageConfigured(env)) {
    return createAppSignedImageUpload({ nome_arquivo, tipo_mime, tamanho_bytes, pasta });
  }

  const meta = validateImageUploadMeta({ nome_arquivo, tipo_mime, tamanho_bytes });
  const supabase = await getSupabaseAdmin(env);
  const pathName = resolveImageStoragePath({
    pasta,
    nome_arquivo,
    extension: meta.extension,
  });

  const { data: buckets, error: listError } = await supabase.storage.listBuckets();
  if (listError) {
    throw new AdminError(503, 'storage_unavailable', 'Não foi possível preparar o armazenamento de imagens.');
  }
  const exists = (buckets || []).some((bucket) => bucket.name === 'produto-imagens');
  if (!exists) {
    const { error: bucketError } = await supabase.storage.createBucket('produto-imagens', {
      public: true,
      fileSizeLimit: MAX_IMAGE_BYTES,
      allowedMimeTypes: [...ALLOWED_IMAGE_MIME],
    });
    if (bucketError && !/exist|duplicate|already/i.test(String(bucketError.message || ''))) {
      throw new AdminError(503, 'storage_unavailable', 'Não foi possível preparar o armazenamento de imagens.');
    }
  }

  const { data, error } = await supabase.storage
    .from('produto-imagens')
    .createSignedUploadUrl(pathName, { upsert: true });
  if (error || !data?.signedUrl) {
    throw new AdminError(503, 'storage_unavailable', 'Não foi possível preparar o envio da imagem.');
  }

  const publicUrl = `${String(env.SUPABASE_URL).replace(/\/$/, '')}/storage/v1/object/public/produto-imagens/${pathName}`;
  return {
    path: pathName,
    storage: 'supabase',
    signed_upload_url: data.signedUrl,
    public_url: data.publicUrl || publicUrl,
    token: data.token || null,
  };
}

export async function saveAppMediaBinary(pool, {
  midiaId,
  mime,
  bytes,
  pathName,
  idUsuarioAdmin = null,
} = {}) {
  const id = String(midiaId || '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    throw new AdminError(400, 'validation_error', 'Identificador de mídia inválido.');
  }
  const tipo = String(mime || '').toLowerCase();
  if (!ALLOWED_IMAGE_MIME.includes(tipo)) {
    throw new AdminError(400, 'validation_error', 'Tipo de arquivo não permitido. Use JPEG, PNG ou WebP.');
  }
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes || []);
  if (!buffer.length) {
    throw new AdminError(400, 'validation_error', 'Arquivo de imagem vazio.');
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new AdminError(400, 'validation_error', 'A imagem deve ter no máximo 2 MB.');
  }

  const chave = appMediaConfigKey(id);
  const meta = {
    mime: tipo,
    encoding: 'base64',
    tamanho_bytes: buffer.length,
    path: String(pathName || ''),
    id_usuario_admin: idUsuarioAdmin || null,
    storage: 'app',
  };

  await pool.query(
    `
      INSERT INTO app.tab_configuracao_site (
        id_configuracao_site, chave_configuracao, valor_texto, valor_json, ativo, data_atualizacao
      ) VALUES ($1::uuid, $2, $3, $4::jsonb, true, now())
      ON CONFLICT (chave_configuracao) DO UPDATE
        SET valor_texto = EXCLUDED.valor_texto,
            valor_json = EXCLUDED.valor_json,
            ativo = true,
            data_atualizacao = now()
    `,
    [id, chave, buffer.toString('base64'), JSON.stringify(meta)],
  );

  return {
    midia_id: id,
    public_url: `/api/midia/${id}`,
    tamanho_bytes: buffer.length,
    tipo_mime: tipo,
  };
}

export async function loadAppMediaBinary(pool, midiaId) {
  const id = String(midiaId || '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { rows } = await pool.query(
    `
      SELECT valor_texto, valor_json
      FROM app.tab_configuracao_site
      WHERE chave_configuracao = $1
        AND ativo = true
      LIMIT 1
    `,
    [appMediaConfigKey(id)],
  );
  const row = rows[0];
  if (!row?.valor_texto) return null;
  const mime = String(row.valor_json?.mime || 'application/octet-stream').toLowerCase();
  try {
    const bytes = Buffer.from(String(row.valor_texto), 'base64');
    if (!bytes.length) return null;
    return { mime, bytes };
  } catch {
    return null;
  }
}
