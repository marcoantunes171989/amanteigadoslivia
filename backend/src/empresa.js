import { randomUUID } from 'node:crypto';
import { AdminError } from './admin-errors.js';
import { normalizeWhatsAppPhone } from './whatsapp.js';
import { ensureContrast } from './cores.js';
import { PERFIL_VAZIO, sanitizePerfil, perfilPublico } from './empresa-perfil.js';

/** UUID fixo da empresa padrão (Amanteigados Lívia). */
export const EMPRESA_PADRAO_ID = 'a0000000-0000-4000-8000-000000000001';
export const EMPRESA_PADRAO_SLUG = 'amanteigados-livia';

export const DEFAULT_EMPRESA = Object.freeze({
  id_empresa: EMPRESA_PADRAO_ID,
  slug: EMPRESA_PADRAO_SLUG,
  nome_fantasia: 'Amanteigados Lívia',
  dominio: null,
  ativo: true,
});

export const DEFAULT_TEMA = Object.freeze({
  id_empresa: EMPRESA_PADRAO_ID,
  nome_exibicao: 'Amanteigados Lívia',
  cor_primaria: '#800020',
  cor_primaria_escura: '#650019',
  cor_fundo: '#fff8f1',
  cor_texto: '#2d2020',
  cor_destaque: '#d8a44d',
  logo_topo_url: '',
  logo_favicon_url: '',
  whatsapp_telefone: '5518981465499',
  fonte_titulo: 'Nunito',
  fonte_corpo: 'Nunito',
  segmento: '',
  layout_cardapio: '',
  horario_funcionamento: Object.freeze({ dom: [], seg: [], ter: [], qua: [], qui: [], sex: [], sab: [] }),
  status_loja_modo: 'auto',
  mostrar_descricao: true,
  mostrar_selo: true,
  prazo_texto: '',
  banner_texto: '',
  pedido_minimo: null,
  perfil: PERFIL_VAZIO,
});

// Segmento é livre (a-z, 0-9, hífen): novos layouts são registrados no front (storefront-layouts.js).
export const TEMA_LAYOUTS = Object.freeze(['', 'lista', 'grade', 'galeria']);
export const TEMA_STATUS_MODOS = Object.freeze(['auto', 'aberto', 'fechado']);
export const DIAS_SEMANA = Object.freeze(['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab']);
const HORA_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const SEGMENTO_RE = /^[a-z0-9-]{0,30}$/;

const FONT_SAFE = /^[A-Za-z0-9][A-Za-z0-9 \-_]{0,60}$/;

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

let empresaSchemaReady = false;

export function isHexColor(value) {
  return typeof value === 'string' && HEX_COLOR.test(value.trim());
}

export function normalizeEmpresaSlug(raw) {
  const slug = String(raw || '').trim().toLowerCase();
  if (!slug || !SLUG_RE.test(slug)) return null;
  return slug;
}

/** Normaliza domínio/host (sem protocolo, path ou barra final). */
export function normalizeEmpresaDominio(raw) {
  let value = String(raw || '').trim().toLowerCase();
  if (!value) return null;
  value = value.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/:d+$/, '');
  if (!value || value.includes(' ') || value.includes('/')) return null;
  if (!/^[a-z0-9][a-z0-9.-]{0,250}[a-z0-9]$/.test(value) && !/^[a-z0-9]{1,63}$/.test(value)) {
    return null;
  }
  return value;
}

export function empresaUrlAcesso({ slug, dominio } = {}) {
  const normalizedSlug = normalizeEmpresaSlug(slug) || EMPRESA_PADRAO_SLUG;
  const host = normalizeEmpresaDominio(dominio);
  if (host) return `https://${host}`;
  return `/loja/${normalizedSlug}`;
}

export function mapEmpresa(row) {
  if (!row) {
    return {
      ...DEFAULT_EMPRESA,
      url_path: `/loja/${EMPRESA_PADRAO_SLUG}`,
      url_acesso: empresaUrlAcesso(DEFAULT_EMPRESA),
    };
  }
  const slug = row.slug || EMPRESA_PADRAO_SLUG;
  const dominio = normalizeEmpresaDominio(row.dominio);
  return {
    id_empresa: String(row.id_empresa || EMPRESA_PADRAO_ID),
    slug,
    nome_fantasia: row.nome_fantasia || DEFAULT_EMPRESA.nome_fantasia,
    dominio,
    ativo: row.ativo !== false,
    url_path: `/loja/${slug}`,
    url_acesso: empresaUrlAcesso({ slug, dominio }),
  };
}

function safeSegmento(value, fallback) {
  const text = String(value ?? '').trim().toLowerCase();
  return SEGMENTO_RE.test(text) ? text : fallback;
}

function safeStatusModo(value, fallback) {
  const text = String(value ?? '').trim().toLowerCase();
  return TEMA_STATUS_MODOS.includes(text) ? text : fallback;
}

/** Horário semanal canônico: até 3 intervalos por dia, horas HH:MM válidas. */
export function sanitizeHorario(value, fallback = DEFAULT_TEMA.horario_funcionamento) {
  let source = value;
  if (typeof source === 'string') {
    try { source = JSON.parse(source); } catch { return fallback; }
  }
  if (!source || typeof source !== 'object' || Array.isArray(source)) return fallback;
  const out = {};
  for (const dia of DIAS_SEMANA) {
    const list = Array.isArray(source[dia]) ? source[dia] : [];
    out[dia] = list
      .map((item) => ({ abre: String(item?.abre || '').trim(), fecha: String(item?.fecha || '').trim() }))
      .filter((item) => HORA_RE.test(item.abre) && HORA_RE.test(item.fecha) && item.abre !== item.fecha)
      .slice(0, 3);
  }
  return out;
}

function safeLayout(value, fallback) {
  const text = String(value ?? '').trim().toLowerCase();
  return TEMA_LAYOUTS.includes(text) ? text : fallback;
}

function safeBool(value, fallback) {
  if (value === true || value === 'true' || value === 'on' || value === 1 || value === '1') return true;
  if (value === false || value === 'false' || value === 'off' || value === 0 || value === '0') return false;
  return fallback;
}

function safeShortText(value, fallback) {
  if (value == null) return fallback;
  return String(value).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80);
}

function safePedidoMinimo(value, fallback) {
  if (value === undefined) return fallback;
  if (value === null || String(value).trim() === '') return null;
  const number = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(number) || number < 0 || number > 99999999) return fallback;
  return Math.round(number * 100) / 100;
}

// Caminhos de logo que existiam no projeto e foram removidos: tratados como "sem logo".
const LEGACY_LOGO_PATHS = Object.freeze(['assets/brand/logo-topo.jpeg', 'assets/logo.jpg']);

function safeLogoUrl(value, fallback) {
  const text = String(value || '').trim();
  if (!text || LEGACY_LOGO_PATHS.includes(text.replace(/^\//, ''))) return fallback;
  return text;
}

function safeFont(value, fallback) {
  const text = String(value || '').trim();
  if (!text || !FONT_SAFE.test(text)) return fallback;
  return text;
}

export function mapTema(row, empresa = DEFAULT_EMPRESA) {
  const base = { ...DEFAULT_TEMA, id_empresa: empresa.id_empresa };
  if (!row) return base;
  return {
    id_empresa: String(row.id_empresa || empresa.id_empresa),
    nome_exibicao: row.nome_exibicao || empresa.nome_fantasia || base.nome_exibicao,
    cor_primaria: isHexColor(row.cor_primaria) ? row.cor_primaria : base.cor_primaria,
    cor_primaria_escura: isHexColor(row.cor_primaria_escura) ? row.cor_primaria_escura : base.cor_primaria_escura,
    cor_fundo: isHexColor(row.cor_fundo) ? row.cor_fundo : base.cor_fundo,
    cor_texto: isHexColor(row.cor_texto) ? row.cor_texto : base.cor_texto,
    cor_destaque: isHexColor(row.cor_destaque) ? row.cor_destaque : base.cor_destaque,
    logo_topo_url: safeLogoUrl(row.logo_topo_url, base.logo_topo_url),
    logo_favicon_url: safeLogoUrl(row.logo_favicon_url, '') || safeLogoUrl(row.logo_topo_url, base.logo_favicon_url),
    whatsapp_telefone: normalizeWhatsAppPhone(row.whatsapp_telefone) || base.whatsapp_telefone,
    fonte_titulo: safeFont(row.fonte_titulo, base.fonte_titulo),
    fonte_corpo: safeFont(row.fonte_corpo, base.fonte_corpo),
    segmento: safeSegmento(row.segmento, base.segmento),
    layout_cardapio: safeLayout(row.layout_cardapio, base.layout_cardapio),
    horario_funcionamento: sanitizeHorario(row.horario_funcionamento, base.horario_funcionamento),
    status_loja_modo: safeStatusModo(row.status_loja_modo, base.status_loja_modo),
    mostrar_descricao: safeBool(row.mostrar_descricao, base.mostrar_descricao),
    mostrar_selo: safeBool(row.mostrar_selo, base.mostrar_selo),
    prazo_texto: safeShortText(row.prazo_texto, base.prazo_texto),
    banner_texto: safeShortText(row.banner_texto, base.banner_texto),
    pedido_minimo: safePedidoMinimo(row.pedido_minimo, base.pedido_minimo),
    perfil: sanitizePerfil(row.perfil),
  };
}

/** Resposta pública da loja: sem os dados internos do perfil (razão social, CNPJ, responsável). */
export function semDadosInternos(payload) {
  if (!payload?.tema) return payload;
  return { ...payload, tema: { ...payload.tema, perfil: perfilPublico(payload.tema.perfil) } };
}

/**
 * Tema público legível em qualquer loja: a cor da marca é escurecida só o necessário para o texto
 * branco dos botões (contraste mínimo 4,5:1) e o texto precisa contrastar com o fundo. A tipografia
 * é a mesma para todos os estabelecimentos (a fonte do cadastro não é aplicada na loja).
 */
export function legivelTema(tema) {
  if (!tema || typeof tema !== 'object') return tema;
  const primaria = isHexColor(tema.cor_primaria) ? ensureContrast(tema.cor_primaria, '#ffffff', 4.5) : tema.cor_primaria;
  const fundo = tema.cor_fundo;
  const texto = isHexColor(tema.cor_texto) && isHexColor(fundo) ? ensureContrast(tema.cor_texto, fundo, 4.5) : tema.cor_texto;
  return {
    ...tema,
    cor_primaria: primaria,
    cor_primaria_escura: isHexColor(tema.cor_primaria_escura) && isHexColor(primaria)
      ? ensureContrast(tema.cor_primaria_escura, '#ffffff', 4.5)
      : tema.cor_primaria_escura,
    cor_texto: texto,
    fonte_titulo: DEFAULT_TEMA.fonte_titulo,
    fonte_corpo: DEFAULT_TEMA.fonte_corpo,
  };
}

export function publicEmpresaPayload(empresa, tema) {
  const mapped = mapEmpresa(empresa);
  return {
    empresa: {
      id_empresa: mapped.id_empresa,
      slug: mapped.slug,
      nome_fantasia: mapped.nome_fantasia,
      dominio: mapped.dominio,
      url_path: mapped.url_path,
      url_acesso: mapped.url_acesso,
      ativo: mapped.ativo,
    },
    tema: legivelTema(tema),
  };
}

export async function ensureEmpresaSupport(queryable) {
  if (empresaSchemaReady) return true;
  try {
    const probe = await queryable.query(`
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'tab_empresa'
      LIMIT 1
    `);
    empresaSchemaReady = Boolean(probe.rows[0]);
    return empresaSchemaReady;
  } catch (error) {
    console.warn('[empresa] ensureEmpresaSupport', error?.code || error?.message || error);
    return false;
  }
}

export async function getEmpresaPadrao(queryable) {
  const ready = queryable ? await ensureEmpresaSupport(queryable) : false;
  if (!ready) {
    return publicEmpresaPayload(DEFAULT_EMPRESA, DEFAULT_TEMA);
  }
  try {
    let result;
    try {
      result = await queryable.query(
        `-- op:get_empresa_padrao
          SELECT e.id_empresa, e.slug, e.nome_fantasia, e.dominio, e.ativo,
                 t.*
          FROM public.tab_empresa e
          LEFT JOIN public.tab_empresa_tema t ON t.id_empresa = e.id_empresa
          WHERE e.id_empresa = $1 OR e.slug = $2
          ORDER BY CASE WHEN e.id_empresa = $1 THEN 0 ELSE 1 END
          LIMIT 1
        `,
        [EMPRESA_PADRAO_ID, EMPRESA_PADRAO_SLUG],
      );
    } catch (error) {
      if (error?.code !== '42703') throw error;
      result = await queryable.query(
        `SELECT e.id_empresa, e.slug, e.nome_fantasia, e.ativo, t.*
         FROM public.tab_empresa e
         LEFT JOIN public.tab_empresa_tema t ON t.id_empresa = e.id_empresa
         WHERE e.id_empresa = $1 OR e.slug = $2
         ORDER BY CASE WHEN e.id_empresa = $1 THEN 0 ELSE 1 END
         LIMIT 1`,
        [EMPRESA_PADRAO_ID, EMPRESA_PADRAO_SLUG],
      );
    }
    const row = result.rows[0];
    const empresa = mapEmpresa(row || DEFAULT_EMPRESA);
    const tema = mapTema(row, empresa);
    return publicEmpresaPayload(empresa, tema);
  } catch (error) {
    console.warn('[empresa] getEmpresaPadrao', error?.code || error?.message || error);
    return publicEmpresaPayload(DEFAULT_EMPRESA, DEFAULT_TEMA);
  }
}

async function loadEmpresaRowBySlug(queryable, candidate) {
  const result = await queryable.query(
    `-- op:get_empresa_by_slug
      SELECT e.id_empresa, e.slug, e.nome_fantasia, e.dominio, e.ativo,
             t.*
      FROM public.tab_empresa e
      LEFT JOIN public.tab_empresa_tema t ON t.id_empresa = e.id_empresa
      WHERE e.slug = $1 AND e.ativo = true
      LIMIT 1
    `,
    [candidate],
  );
  return result.rows[0] || null;
}

async function loadEmpresaRowByDominio(queryable, dominio) {
  try {
    const result = await queryable.query(
      `-- op:get_empresa_by_dominio
        SELECT e.id_empresa, e.slug, e.nome_fantasia, e.dominio, e.ativo,
               t.*
        FROM public.tab_empresa e
        LEFT JOIN public.tab_empresa_tema t ON t.id_empresa = e.id_empresa
        WHERE lower(e.dominio) = lower($1) AND e.ativo = true
        LIMIT 1
      `,
      [dominio],
    );
    return result.rows[0] || null;
  } catch (error) {
    // Coluna dominio ainda não migrada.
    if (error?.code === '42703') return null;
    throw error;
  }
}

/**
 * Resolve empresa por slug, domínio (Host) ou default.
 * Fallback permanente: Amanteigados Lívia.
 */
export async function resolveEmpresa(queryable, { slug = '', host = '' } = {}) {
  const ready = queryable ? await ensureEmpresaSupport(queryable) : false;
  if (!ready) {
    return publicEmpresaPayload(DEFAULT_EMPRESA, DEFAULT_TEMA);
  }

  const hostName = normalizeEmpresaDominio(String(host || '').split(',')[0]);
  /** Hosts canônicos → slug (cardapio.* e amanteigadoslivia → loja padrão). */
  const HOST_SLUG_ALIAS = Object.freeze({
    'cardapio.pedidoprime.com.br': EMPRESA_PADRAO_SLUG,
    'amanteigadoslivia.pedidoprime.com.br': EMPRESA_PADRAO_SLUG,
  });
  try {
    // Slug explícito (query/path) tem prioridade sobre o Host da plataforma.
    let candidate = normalizeEmpresaSlug(slug);

    // Sem slug: resolve pelo domínio próprio (Host).
    if (!candidate && hostName) {
      if (HOST_SLUG_ALIAS[hostName]) {
        candidate = HOST_SLUG_ALIAS[hostName];
      } else {
        const byHost = await loadEmpresaRowByDominio(queryable, hostName);
        if (byHost) {
          const empresa = mapEmpresa(byHost);
          return publicEmpresaPayload(empresa, mapTema(byHost, empresa));
        }
        const first = hostName.split('.')[0];
        // Subdomínio de loja (ex.: doce-aurora); cardapio/amanteigadoslivia já resolvem via alias.
        if (first && first !== 'www' && first !== 'localhost') {
          candidate = normalizeEmpresaSlug(first) || HOST_SLUG_ALIAS[`${first}.pedidoprime.com.br`] || null;
        }
      }
    }

    if (!candidate || candidate === EMPRESA_PADRAO_SLUG) {
      return getEmpresaPadrao(queryable);
    }

    let row;
    try {
      row = await loadEmpresaRowBySlug(queryable, candidate);
    } catch (error) {
      if (error?.code !== '42703') throw error;
      const legacy = await queryable.query(
        `SELECT e.id_empresa, e.slug, e.nome_fantasia, e.ativo, t.*
         FROM public.tab_empresa e
         LEFT JOIN public.tab_empresa_tema t ON t.id_empresa = e.id_empresa
         WHERE e.slug = $1 AND e.ativo = true LIMIT 1`,
        [candidate],
      );
      row = legacy.rows[0] || null;
    }
    if (!row) return getEmpresaPadrao(queryable);
    const empresa = mapEmpresa(row);
    return publicEmpresaPayload(empresa, mapTema(row, empresa));
  } catch (error) {
    console.warn('[empresa] resolveEmpresa', error?.code || error?.message || error);
    return getEmpresaPadrao(queryable);
  }
}

export async function listEmpresas(queryable) {
  const ready = await ensureEmpresaSupport(queryable);
  if (!ready) return [mapEmpresa(DEFAULT_EMPRESA)];
  try {
    const result = await queryable.query(
      `-- op:list_empresas
        SELECT id_empresa, slug, nome_fantasia, dominio, ativo
        FROM public.tab_empresa
        ORDER BY nome_fantasia ASC
      `,
    );
    return result.rows.length ? result.rows.map(mapEmpresa) : [mapEmpresa(DEFAULT_EMPRESA)];
  } catch (error) {
    if (error?.code !== '42703') throw error;
    const legacy = await queryable.query(
      `SELECT id_empresa, slug, nome_fantasia, ativo FROM public.tab_empresa ORDER BY nome_fantasia ASC`,
    );
    return legacy.rows.length ? legacy.rows.map(mapEmpresa) : [mapEmpresa(DEFAULT_EMPRESA)];
  }
}

export async function getEmpresaTemaById(queryable, idEmpresa) {
  const id = String(idEmpresa || EMPRESA_PADRAO_ID);
  const ready = await ensureEmpresaSupport(queryable);
  if (!ready) {
    return publicEmpresaPayload(DEFAULT_EMPRESA, DEFAULT_TEMA);
  }
  let result;
  try {
    result = await queryable.query(
      `-- op:get_empresa_tema_by_id
        SELECT e.id_empresa, e.slug, e.nome_fantasia, e.dominio, e.ativo,
               t.*
        FROM public.tab_empresa e
        LEFT JOIN public.tab_empresa_tema t ON t.id_empresa = e.id_empresa
        WHERE e.id_empresa = $1
        LIMIT 1
      `,
      [id],
    );
  } catch (error) {
    if (error?.code !== '42703') throw error;
    result = await queryable.query(
      `SELECT e.id_empresa, e.slug, e.nome_fantasia, e.ativo, t.*
       FROM public.tab_empresa e
       LEFT JOIN public.tab_empresa_tema t ON t.id_empresa = e.id_empresa
       WHERE e.id_empresa = $1
       LIMIT 1`,
      [id],
    );
  }
  if (!result.rows[0]) {
    return getEmpresaPadrao(queryable);
  }
  const empresa = mapEmpresa(result.rows[0]);
  const tema = mapTema(result.rows[0], empresa);
  return publicEmpresaPayload(empresa, tema);
}

function optionalHex(value, label) {
  if (value == null || value === '') return null;
  const text = String(value).trim();
  if (!isHexColor(text)) {
    throw new AdminError(400, 'validation_error', `${label} inválida. Use formato #RRGGBB.`);
  }
  return text;
}

function optionalUrl(value, label) {
  if (value == null) return null;
  const text = String(value).trim();
  if (!text) return null;
  if (text.length > 500) {
    throw new AdminError(400, 'validation_error', `${label} muito longa.`);
  }
  return text;
}

export async function updateEmpresaTema(queryable, idEmpresa, payload = {}) {
  const id = String(idEmpresa || EMPRESA_PADRAO_ID);
  const ready = await ensureEmpresaSupport(queryable);
  if (!ready) {
    throw new AdminError(503, 'schema_unavailable', 'Tema da empresa em atualização.');
  }

  const current = await getEmpresaTemaById(queryable, id);
  const tema = current.tema;

  const next = {
    nome_exibicao: payload.nome_exibicao != null
      ? String(payload.nome_exibicao).trim().slice(0, 120) || tema.nome_exibicao
      : tema.nome_exibicao,
    cor_primaria: optionalHex(payload.cor_primaria, 'Cor primária') || tema.cor_primaria,
    cor_primaria_escura: optionalHex(payload.cor_primaria_escura, 'Cor primária escura') || tema.cor_primaria_escura,
    cor_fundo: optionalHex(payload.cor_fundo, 'Cor de fundo') || tema.cor_fundo,
    cor_texto: optionalHex(payload.cor_texto, 'Cor de texto') || tema.cor_texto,
    cor_destaque: optionalHex(payload.cor_destaque, 'Cor de destaque') || tema.cor_destaque,
    logo_topo_url: optionalUrl(payload.logo_topo_url, 'Logo do topo') || tema.logo_topo_url,
    logo_favicon_url: optionalUrl(payload.logo_favicon_url, 'Favicon') || tema.logo_favicon_url,
    whatsapp_telefone: payload.whatsapp_telefone != null
      ? (normalizeWhatsAppPhone(payload.whatsapp_telefone) || tema.whatsapp_telefone)
      : tema.whatsapp_telefone,
    fonte_titulo: payload.fonte_titulo != null
      ? safeFont(payload.fonte_titulo, tema.fonte_titulo)
      : tema.fonte_titulo,
    fonte_corpo: payload.fonte_corpo != null
      ? safeFont(payload.fonte_corpo, tema.fonte_corpo)
      : tema.fonte_corpo,
  };

  const cardapio = {
    segmento: payload.segmento !== undefined ? safeSegmento(payload.segmento, tema.segmento) : tema.segmento,
    layout_cardapio: payload.layout_cardapio !== undefined
      ? safeLayout(payload.layout_cardapio, tema.layout_cardapio)
      : tema.layout_cardapio,
    mostrar_descricao: safeBool(payload.mostrar_descricao, tema.mostrar_descricao),
    mostrar_selo: safeBool(payload.mostrar_selo, tema.mostrar_selo),
    prazo_texto: safeShortText(payload.prazo_texto, tema.prazo_texto),
    banner_texto: safeShortText(payload.banner_texto, tema.banner_texto),
    pedido_minimo: safePedidoMinimo(payload.pedido_minimo, tema.pedido_minimo),
    horario_funcionamento: payload.horario_funcionamento !== undefined
      ? sanitizeHorario(payload.horario_funcionamento, tema.horario_funcionamento)
      : tema.horario_funcionamento,
    status_loja_modo: payload.status_loja_modo !== undefined
      ? safeStatusModo(payload.status_loja_modo, tema.status_loja_modo)
      : tema.status_loja_modo,
  };

  try {
    await queryable.query(
      `-- op:upsert_empresa_tema
        INSERT INTO public.tab_empresa_tema (
          id_empresa, nome_exibicao, cor_primaria, cor_primaria_escura, cor_fundo,
          cor_texto, cor_destaque, logo_topo_url, logo_favicon_url, whatsapp_telefone,
          fonte_titulo, fonte_corpo
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        ON CONFLICT (id_empresa) DO UPDATE SET
          nome_exibicao = EXCLUDED.nome_exibicao,
          cor_primaria = EXCLUDED.cor_primaria,
          cor_primaria_escura = EXCLUDED.cor_primaria_escura,
          cor_fundo = EXCLUDED.cor_fundo,
          cor_texto = EXCLUDED.cor_texto,
          cor_destaque = EXCLUDED.cor_destaque,
          logo_topo_url = EXCLUDED.logo_topo_url,
          logo_favicon_url = EXCLUDED.logo_favicon_url,
          whatsapp_telefone = EXCLUDED.whatsapp_telefone,
          fonte_titulo = EXCLUDED.fonte_titulo,
          fonte_corpo = EXCLUDED.fonte_corpo,
          data_atualizacao = now()
      `,
      [
        id,
        next.nome_exibicao,
        next.cor_primaria,
        next.cor_primaria_escura,
        next.cor_fundo,
        next.cor_texto,
        next.cor_destaque,
        next.logo_topo_url,
        next.logo_favicon_url,
        next.whatsapp_telefone,
        next.fonte_titulo,
        next.fonte_corpo,
      ],
    );
  } catch (error) {
    // Compatível antes da migration 0010 (sem colunas de tipografia).
    if (error?.code !== '42703') throw error;
    await queryable.query(
      `-- op:upsert_empresa_tema_legacy
        INSERT INTO public.tab_empresa_tema (
          id_empresa, nome_exibicao, cor_primaria, cor_primaria_escura, cor_fundo,
          cor_texto, cor_destaque, logo_topo_url, logo_favicon_url, whatsapp_telefone
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT (id_empresa) DO UPDATE SET
          nome_exibicao = EXCLUDED.nome_exibicao,
          cor_primaria = EXCLUDED.cor_primaria,
          cor_primaria_escura = EXCLUDED.cor_primaria_escura,
          cor_fundo = EXCLUDED.cor_fundo,
          cor_texto = EXCLUDED.cor_texto,
          cor_destaque = EXCLUDED.cor_destaque,
          logo_topo_url = EXCLUDED.logo_topo_url,
          logo_favicon_url = EXCLUDED.logo_favicon_url,
          whatsapp_telefone = EXCLUDED.whatsapp_telefone,
          data_atualizacao = now()
      `,
      [
        id,
        next.nome_exibicao,
        next.cor_primaria,
        next.cor_primaria_escura,
        next.cor_fundo,
        next.cor_texto,
        next.cor_destaque,
        next.logo_topo_url,
        next.logo_favicon_url,
        next.whatsapp_telefone,
      ],
    );
  }

  // Opções de cardápio (migration 0013). Antes dela as colunas não existem: ignora 42703.
  try {
    await queryable.query(
      `-- op:update_empresa_tema_cardapio
        UPDATE public.tab_empresa_tema
           SET segmento = $2,
               layout_cardapio = $3,
               mostrar_descricao = $4,
               mostrar_selo = $5,
               prazo_texto = $6,
               pedido_minimo = $7,
               data_atualizacao = now()
         WHERE id_empresa = $1
      `,
      [
        id,
        cardapio.segmento,
        cardapio.layout_cardapio,
        cardapio.mostrar_descricao,
        cardapio.mostrar_selo,
        cardapio.prazo_texto,
        cardapio.pedido_minimo,
      ],
    );
  } catch (error) {
    // 42703 = coluna ainda não existe; 23514 = constraint da migration anterior (aplicar 0014).
    if (error?.code !== '42703' && error?.code !== '23514') throw error;
  }

  // Horário de atendimento e modo de status (migration 0014), em UPDATE próprio:
  // se só a 0013 foi aplicada, as opções de cardápio acima continuam salvando.
  try {
    await queryable.query(
      `-- op:update_empresa_tema_horario
        UPDATE public.tab_empresa_tema
           SET horario_funcionamento = $2::jsonb,
               status_loja_modo = $3,
               data_atualizacao = now()
         WHERE id_empresa = $1
      `,
      [id, JSON.stringify(cardapio.horario_funcionamento), cardapio.status_loja_modo],
    );
  } catch (error) {
    // 42703 = coluna ainda não existe; 23514 = constraint da migration anterior (aplicar 0014).
    if (error?.code !== '42703' && error?.code !== '23514') throw error;
  }

  // Texto da faixa de ofertas (migration 0015), em UPDATE próprio: se a coluna não existir,
  // horário e opções de cardápio acima continuam salvando.
  try {
    await queryable.query(
      `-- op:update_empresa_tema_banner
        UPDATE public.tab_empresa_tema
           SET banner_texto = $2,
               data_atualizacao = now()
         WHERE id_empresa = $1
      `,
      [id, cardapio.banner_texto],
    );
  } catch (error) {
    if (error?.code !== '42703') throw error;
  }

  // Perfil do estabelecimento (migration 0018): contato, endereço, entrega, pagamento e dados internos.
  // UPDATE próprio: sem a coluna, o restante do tema continua salvando.
  if (payload.perfil !== undefined) {
    const perfil = sanitizePerfil(payload.perfil, tema.perfil);
    try {
      await queryable.query(
        `-- op:update_empresa_tema_perfil
          UPDATE public.tab_empresa_tema
             SET perfil = $2::jsonb,
                 data_atualizacao = now()
           WHERE id_empresa = $1
        `,
        [id, JSON.stringify(perfil)],
      );
    } catch (error) {
      if (error?.code === '42703') {
        throw new AdminError(503, 'schema_unavailable', 'Perfil do estabelecimento indisponível: aplique a migration 0018 (script 09).');
      }
      throw error;
    }
  }

  if (payload.nome_fantasia != null) {
    const nome = String(payload.nome_fantasia).trim().slice(0, 120);
    if (nome) {
      await queryable.query(
        `-- op:update_empresa_nome
          UPDATE public.tab_empresa
          SET nome_fantasia = $2, data_atualizacao = now()
          WHERE id_empresa = $1
        `,
        [id, nome],
      );
    }
  }

  return getEmpresaTemaById(queryable, id);
}

/** Filtro SQL seguro: empresa da sessão OU legado NULL OU empresa padrão. */
export function empresaScopeClause(alias, idEmpresa, paramIndex) {
  const id = String(idEmpresa || EMPRESA_PADRAO_ID);
  return {
    sql: `(${alias}.id_empresa = $${paramIndex} OR ${alias}.id_empresa IS NULL)`,
    params: [id],
  };
}

export async function createEmpresa(queryable, payload = {}) {
  const ready = await ensureEmpresaSupport(queryable);
  if (!ready) {
    throw new AdminError(503, 'schema_unavailable', 'Cadastro de empresa indisponível.');
  }
  const slug = normalizeEmpresaSlug(payload.slug);
  if (!slug) {
    throw new AdminError(400, 'validation_error', 'Slug inválido. Use letras minúsculas, números e hífen.');
  }
  if (slug === EMPRESA_PADRAO_SLUG) {
    throw new AdminError(400, 'validation_error', 'Slug reservado para a empresa padrão.');
  }
  const nome = String(payload.nome_fantasia || payload.nome || '').trim().slice(0, 120);
  if (!nome) {
    throw new AdminError(400, 'validation_error', 'Nome da empresa é obrigatório.');
  }
  const id = String(payload.id_empresa || randomUUID());
  const dominio = normalizeEmpresaDominio(payload.dominio);
  try {
    try {
      await queryable.query(
        `INSERT INTO public.tab_empresa (id_empresa, slug, nome_fantasia, dominio, ativo)
         VALUES ($1, $2, $3, $4, true)`,
        [id, slug, nome, dominio],
      );
    } catch (error) {
      if (error?.code !== '42703') throw error;
      await queryable.query(
        `INSERT INTO public.tab_empresa (id_empresa, slug, nome_fantasia, ativo)
         VALUES ($1, $2, $3, true)`,
        [id, slug, nome],
      );
    }
  } catch (error) {
    if (error?.code === '23505') {
      throw new AdminError(409, 'conflict', 'Já existe empresa com este slug ou domínio.');
    }
    throw error;
  }
  await updateEmpresaTema(queryable, id, {
    nome_exibicao: payload.nome_exibicao || nome,
    nome_fantasia: nome,
    cor_primaria: payload.cor_primaria,
    cor_primaria_escura: payload.cor_primaria_escura,
    cor_fundo: payload.cor_fundo,
    cor_texto: payload.cor_texto,
    cor_destaque: payload.cor_destaque,
    logo_topo_url: payload.logo_topo_url,
    logo_favicon_url: payload.logo_favicon_url,
    whatsapp_telefone: payload.whatsapp_telefone,
    fonte_titulo: payload.fonte_titulo,
    fonte_corpo: payload.fonte_corpo,
    segmento: payload.segmento,
    layout_cardapio: payload.layout_cardapio,
    mostrar_descricao: payload.mostrar_descricao,
    mostrar_selo: payload.mostrar_selo,
    prazo_texto: payload.prazo_texto,
    pedido_minimo: payload.pedido_minimo,
    horario_funcionamento: payload.horario_funcionamento,
    status_loja_modo: payload.status_loja_modo,
    banner_texto: payload.banner_texto,
  });
  return getEmpresaTemaById(queryable, id);
}

export async function updateEmpresa(queryable, idEmpresa, payload = {}) {
  const ready = await ensureEmpresaSupport(queryable);
  if (!ready) {
    throw new AdminError(503, 'schema_unavailable', 'Cadastro de empresa indisponível.');
  }
  const id = String(idEmpresa || '').trim();
  if (!id) throw new AdminError(400, 'validation_error', 'Empresa obrigatória.');

  const current = await getEmpresaTemaById(queryable, id);
  if (!current?.empresa?.id_empresa) {
    throw new AdminError(404, 'not_found', 'Empresa não encontrada.');
  }

  const nome = String(payload.nome_fantasia || payload.nome || current.empresa.nome_fantasia || '').trim().slice(0, 120);
  if (!nome) throw new AdminError(400, 'validation_error', 'Nome da empresa é obrigatório.');

  let slug = current.empresa.slug;
  if (payload.slug != null && String(payload.slug).trim() !== '') {
    slug = normalizeEmpresaSlug(payload.slug);
    if (!slug) {
      throw new AdminError(400, 'validation_error', 'Slug inválido. Use letras minúsculas, números e hífen.');
    }
  }
  if (id === EMPRESA_PADRAO_ID && slug !== EMPRESA_PADRAO_SLUG) {
    throw new AdminError(400, 'validation_error', 'O slug da empresa padrão não pode ser alterado.');
  }
  if (id !== EMPRESA_PADRAO_ID && slug === EMPRESA_PADRAO_SLUG) {
    throw new AdminError(400, 'validation_error', 'Slug reservado para a empresa padrão.');
  }

  const dominio = payload.dominio === undefined
    ? current.empresa.dominio
    : normalizeEmpresaDominio(payload.dominio);

  try {
    try {
      await queryable.query(
        `UPDATE public.tab_empresa
            SET slug = $2,
                nome_fantasia = $3,
                dominio = $4,
                data_atualizacao = now()
          WHERE id_empresa = $1`,
        [id, slug, nome, dominio],
      );
    } catch (error) {
      if (error?.code !== '42703') throw error;
      await queryable.query(
        `UPDATE public.tab_empresa
            SET slug = $2,
                nome_fantasia = $3,
                data_atualizacao = now()
          WHERE id_empresa = $1`,
        [id, slug, nome],
      );
    }
  } catch (error) {
    if (error?.code === '23505') {
      throw new AdminError(409, 'conflict', 'Já existe empresa com este slug ou domínio.');
    }
    throw error;
  }

  await updateEmpresaTema(queryable, id, {
    nome_exibicao: payload.nome_exibicao || nome,
    nome_fantasia: nome,
    cor_primaria: payload.cor_primaria,
    cor_primaria_escura: payload.cor_primaria_escura,
    cor_fundo: payload.cor_fundo,
    cor_texto: payload.cor_texto,
    cor_destaque: payload.cor_destaque,
    logo_topo_url: payload.logo_topo_url,
    logo_favicon_url: payload.logo_favicon_url,
    whatsapp_telefone: payload.whatsapp_telefone,
    fonte_titulo: payload.fonte_titulo,
    fonte_corpo: payload.fonte_corpo,
    segmento: payload.segmento,
    layout_cardapio: payload.layout_cardapio,
    mostrar_descricao: payload.mostrar_descricao,
    mostrar_selo: payload.mostrar_selo,
    prazo_texto: payload.prazo_texto,
    pedido_minimo: payload.pedido_minimo,
    horario_funcionamento: payload.horario_funcionamento,
    status_loja_modo: payload.status_loja_modo,
    banner_texto: payload.banner_texto,
  });
  return getEmpresaTemaById(queryable, id);
}

export async function setEmpresaAtivo(queryable, idEmpresa, ativo) {
  const id = String(idEmpresa || '');
  if (!id) throw new AdminError(400, 'validation_error', 'Empresa obrigatória.');
  if (id === EMPRESA_PADRAO_ID && ativo === false) {
    throw new AdminError(400, 'validation_error', 'A empresa padrão não pode ser desativada.');
  }
  await queryable.query(
    `UPDATE public.tab_empresa SET ativo = $2, data_atualizacao = now() WHERE id_empresa = $1`,
    [id, ativo === true],
  );
  return getEmpresaTemaById(queryable, id);
}

export function resetEmpresaSchemaCacheForTests() {
  empresaSchemaReady = false;
}
