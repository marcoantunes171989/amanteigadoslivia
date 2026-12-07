// Detalhes opcionais do produto (ingredientes, alérgenos, validade, etc.).
// Ficam em public.tab_produto_detalhe (migration 0016), ao lado do catálogo, sem alterar o schema app.
import { AdminError } from './admin-errors.js';
import { sanitizeOpcoes } from './produto-opcoes.js';

export const ALERGENOS = Object.freeze([
  'Glúten', 'Leite', 'Ovos', 'Amendoim', 'Soja', 'Castanhas',
  'Nozes', 'Peixe', 'Crustáceos', 'Gergelim', 'Mostarda', 'Sulfitos',
]);

const TEXT_LIMITS = Object.freeze({
  ingredientes: 600,
  rendimento: 60,
  validade: 60,
  conservacao: 300,
  nutricional: 600,
  ideias_presente: 400,
});

const MAX_TRACOS = 8;
const MAX_TRACO_LENGTH = 40;
const MAX_EXTRA_IMAGES = 4;
const MISSING_TABLE_CODES = new Set(['42P01', '42501']);

function cleanText(value, max) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, max);
}

/** Normaliza o objeto vindo do admin ou do banco: só campos conhecidos, só o que tem conteúdo. */
export function sanitizeDetalhes(input) {
  let source = input;
  if (typeof source === 'string') {
    try { source = JSON.parse(source); } catch { source = null; }
  }
  if (!source || typeof source !== 'object' || Array.isArray(source)) return {};

  const out = {};
  for (const [key, max] of Object.entries(TEXT_LIMITS)) {
    const text = cleanText(source[key], max);
    if (text) out[key] = text;
  }

  const allowed = new Set(ALERGENOS);
  const alergenos = Array.isArray(source.alergenos)
    ? [...new Set(source.alergenos.map((item) => cleanText(item, 30)).filter((item) => allowed.has(item)))]
    : [];
  if (alergenos.length) out.alergenos = alergenos;

  const tracosSource = Array.isArray(source.contem_tracos)
    ? source.contem_tracos
    : String(source.contem_tracos ?? '').split(',');
  const tracos = [...new Set(tracosSource.map((item) => cleanText(item, MAX_TRACO_LENGTH)).filter(Boolean))].slice(0, MAX_TRACOS);
  if (tracos.length) out.contem_tracos = tracos;

  const opcoes = sanitizeOpcoes(source.opcoes);
  if (opcoes.length) out.opcoes = opcoes;
  if (source.permite_observacao === true || source.permite_observacao === 'true') out.permite_observacao = true;

  return out;
}

/** Até 4 URLs de fotos adicionais (http(s) ou caminho do app), sem repetir e sem a principal. */
export function sanitizeImagensExtra(input, principalUrl = '') {
  if (!Array.isArray(input)) return [];
  const seen = new Set([String(principalUrl || '')]);
  const out = [];
  for (const item of input) {
    const url = String(item ?? '').trim();
    if (!url || url.length > 2048 || seen.has(url)) continue;
    if (!/^(https?:\/\/|\/)/i.test(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= MAX_EXTRA_IMAGES) break;
  }
  return out;
}

/** Mapa id_produto -> detalhes. Sem a tabela (antes da migration 0016) devolve vazio. */
export async function loadDetalhesMap(queryable) {
  try {
    const result = await queryable.query(
      'SELECT id_produto, detalhes FROM public.tab_produto_detalhe',
    );
    const map = new Map();
    for (const row of result.rows || []) {
      const detalhes = sanitizeDetalhes(row.detalhes);
      if (Object.keys(detalhes).length) map.set(String(row.id_produto), detalhes);
    }
    return map;
  } catch (error) {
    if (MISSING_TABLE_CODES.has(error?.code)) return new Map();
    return new Map();
  }
}

/**
 * Grava (ou remove, se vazio) os detalhes do produto dentro da transação do admin.
 * SAVEPOINT evita que a falta da tabela derrube o resto do salvamento do produto.
 */
export async function saveDetalhes(client, idProduto, input) {
  const detalhes = sanitizeDetalhes(input);
  const isEmpty = Object.keys(detalhes).length === 0;
  await client.query('SAVEPOINT detalhes_produto');
  try {
    if (isEmpty) {
      await client.query('DELETE FROM public.tab_produto_detalhe WHERE id_produto = $1', [idProduto]);
    } else {
      await client.query(
        `-- op:upsert_produto_detalhe
          INSERT INTO public.tab_produto_detalhe (id_produto, detalhes, data_atualizacao)
          VALUES ($1, $2::jsonb, now())
          ON CONFLICT (id_produto) DO UPDATE
            SET detalhes = EXCLUDED.detalhes, data_atualizacao = now()
        `,
        [idProduto, JSON.stringify(detalhes)],
      );
    }
    await client.query('RELEASE SAVEPOINT detalhes_produto');
  } catch (error) {
    await client.query('ROLLBACK TO SAVEPOINT detalhes_produto');
    if (MISSING_TABLE_CODES.has(error?.code)) {
      if (isEmpty) return;
      // Distingue tabela ausente (42P01) de falta de permissão (42501) para facilitar o ajuste no banco.
      let papel = '';
      if (error?.code === '42501') {
        // Informa o role do banco que o app usa (nome de role não é segredo) para o GRANT certo.
        try {
          const who = await client.query('SELECT current_user AS papel');
          papel = who.rows?.[0]?.papel ? ` role do app: ${who.rows[0].papel}` : '';
        } catch {
          papel = '';
        }
      }
      const motivo = error?.code === '42501'
        ? `sem permissão na tabela public.tab_produto_detalhe;${papel}; banco: ${String(error?.message || '').slice(0, 160)}`
        : 'tabela public.tab_produto_detalhe não encontrada';
      throw new AdminError(503, 'schema_unavailable', `Detalhes do produto indisponíveis (${error?.code || 'erro'}: ${motivo}). Aplique a migration 0016 e as permissões (script 06).`);
    }
    throw error;
  }
}
