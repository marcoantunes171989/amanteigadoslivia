import crypto, { randomUUID } from 'node:crypto';
import {
  buildSessionCookie,
  clearSessionCookie,
  isSecureRequest,
  readSession,
  readSessionToken,
  signSession,
} from './admin-auth.js';
import { AUDIT_ACTIONS, AUDIT_CSV_MAX_ROWS, auditPaginationMeta, listProdutoHistorico, parseAuditPagination, recordAudit } from './admin-audit.js';
import { resolveAmbiente } from './ambiente.js';
import { buildProdutoAgendamento, describeProdutoCadastro, executeAdminAction, getAdminCatalog } from './admin-catalog.js';
import { assertSameOrigin, isMutableMethod } from './admin-csrf.js';
import { AdminError, toClientError } from './admin-errors.js';
import { getPublicationStatus, createPublicacao, processDuePublications, promoteToProduction, readinessFromDeps, validatePromotionDryRun } from './admin-publish.js';
import { assertLoginRateLimit, assertPublicFormRateLimit, PEDIDO_TRACK_MAX_ATTEMPTS } from './admin-rate-limit.js';
import { getReports, toCsv } from './admin-reports.js';
import { captureVenda, getPedidoAcompanhamento, listVendas, updateVendaStatus } from './admin-sales.js';
import { cancelPendingScheduledChanges, cancelScheduledChange, listScheduledChanges, parseSaoPauloDateTime, processDueScheduledChanges, scheduleChange } from './admin-schedule.js';
import {
  ALLOWED_IMAGE_MIME,
  MAX_IMAGE_BYTES,
  createSignedImageUpload,
  loadAppMediaBinary,
  resolveImageStoragePath,
  saveAppMediaBinary,
  validateImageUploadMeta,
} from './admin-storage.js';
import { assertSuperAdmin, createUsuario, findUsuarioByLogin, isSuperAdminPerfil, listUsuarios, loadActor, resetUsuarioSenha, SQL_USERS, touchUltimoLogin, updateUsuario } from './admin-users.js';
import { getCatalogPayload } from './catalog.js';
import { broadcastCatalogUpdated, broadcastSiteUpdated, getCatalogRevision } from './catalog-revision.js';
import { executeContentAction, getAdminSiteContent, getPublicSiteContent } from './site-content.js';
import { createSolicitacaoEncomenda, listSolicitacoesEncomenda, updateSolicitacaoStatus } from './encomendas.js';
import {
  DEFAULT_EMPRESA,
  DEFAULT_TEMA,
  EMPRESA_PADRAO_ID,
  createEmpresa,
  getEmpresaTemaById,
  listEmpresas,
  publicEmpresaPayload,
  resolveEmpresa,
  semDadosInternos,
  setEmpresaAtivo,
  updateEmpresa,
  updateEmpresaTema,
} from './empresa.js';
import {
  assertRecursoEmpresa,
  filterRowsByEmpresaIds,
  getUsuarioEmpresaId,
  linkCategoriaEmpresa,
  linkProdutoEmpresa,
  linkUsuarioEmpresa,
  linkVendaEmpresa,
  listIdsByEmpresa,
} from './empresa-scope.js';
import { hashPassword, verifyPassword } from './password.js';

async function resolveUsuarioEmpresaId(pool, idUsuarioAdmin) {
  return getUsuarioEmpresaId(pool, idUsuarioAdmin);
}

async function scopedAdminCatalog(pool, idEmpresa) {
  const catalog = await getAdminCatalog(pool);
  const catIds = await listIdsByEmpresa(pool, 'tab_categoria_empresa', 'id_categoria', idEmpresa);
  const prodIds = await listIdsByEmpresa(pool, 'tab_produto_empresa', 'id_produto', idEmpresa);
  if (!catIds && !prodIds) return catalog;
  const categorias = filterRowsByEmpresaIds(catalog.categorias, 'id_categoria', catIds);
  const produtos = filterRowsByEmpresaIds(catalog.produtos, 'id_produto', prodIds);
  return {
    ...catalog,
    categorias,
    produtos,
    resumo: {
      ...(catalog.resumo || {}),
      total_categorias: categorias.length,
      total_produtos: produtos.length,
    },
  };
}

function sessionEmpresaId(session) {
  return session?.id_empresa || EMPRESA_PADRAO_ID;
}

function requestHostName(request) {
  const host = request?.headers?.host || request?.headers?.['x-forwarded-host'] || '';
  return String(Array.isArray(host) ? host[0] : host).split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
}

/** Hosts de plataforma (sem estabelecimento fixo na URL). */
function isPlatformAdminHost(hostName) {
  const host = String(hostName || '').trim().toLowerCase();
  return !host
    || host === 'localhost'
    || host === '127.0.0.1'
    || host === 'cardapio.pedidoprime.com.br'
    || host === 'amanteigadoslivia.vercel.app'
    || host.endsWith('.vercel.app');
}

/**
 * Em subdomínio/domínio de loja, o estabelecimento da URL manda no painel
 * (nome no menu, escopo e cookie). Em host de plataforma, permanece o id da sessão.
 */
async function resolveAdminEmpresaForRequest(pool, request, session) {
  const hostName = requestHostName(request);
  const sessionId = String(sessionEmpresaId(session));
  if (isPlatformAdminHost(hostName)) {
    const payload = await getEmpresaTemaById(pool, sessionId);
    return {
      hostName,
      idEmpresa: String(payload?.empresa?.id_empresa || sessionId),
      empresa: payload?.empresa || null,
      tema: payload?.tema || null,
      rebindSession: false,
    };
  }

  const urlEmpresa = await resolveEmpresa(pool, { host: hostName });
  const hostId = String(urlEmpresa?.empresa?.id_empresa || EMPRESA_PADRAO_ID);
  if (!isSuperAdminPerfil(session) && hostId !== sessionId) {
    throw new AdminError(403, 'forbidden', 'Sessão não pertence a este estabelecimento.');
  }
  return {
    hostName,
    idEmpresa: hostId,
    empresa: urlEmpresa?.empresa || null,
    tema: urlEmpresa?.tema || null,
    rebindSession: hostId !== sessionId,
  };
}

const GENERIC_LOGIN_ERROR = 'Usuário ou senha inválidos.';

let dummyLoginHashPromise = null;
function dummyLoginHash() {
  if (!dummyLoginHashPromise) {
    dummyLoginHashPromise = hashPassword(crypto.randomBytes(16).toString('hex'));
  }
  return dummyLoginHashPromise;
}

function sendJson(response, status, payload) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (typeof response.status === 'function') {
    response.status(status).json(payload);
    return;
  }
  response.statusCode = status;
  response.end(JSON.stringify(payload));
}

function sendText(response, status, contentType, body, { cacheControl = 'no-store' } = {}) {
  response.setHeader('Cache-Control', cacheControl);
  response.setHeader('Content-Type', contentType);
  if (typeof response.status === 'function') {
    response.status(status);
    if (typeof response.send === 'function') {
      response.send(body);
      return;
    }
    response.end(body);
    return;
  }
  response.statusCode = status;
  response.end(body);
}

// Registra no log server-side a falha do banco. Erros já mapeados para AdminError
// 5xx (ex.: 503 database_unavailable) carregam a causa original em `cause`.
// Nada disso vai para a resposta pública.
function logRequestFailure(logDatabaseError, scope, error) {
  if (typeof logDatabaseError !== 'function') return;
  if (!(error instanceof AdminError)) {
    logDatabaseError(scope, error);
    return;
  }
  if (error.status >= 500 && error.cause) {
    logDatabaseError(scope, error.cause);
  }
}

function sendError(response, error) {
  if (error?.code === 'rate_limited' || error?.status === 429) {
    sendJson(response, 429, { error: 'rate_limited', message: 'Muitas tentativas. Tente novamente em instantes.' });
    return;
  }
  const mapped = toClientError(error);
  sendJson(response, mapped.status, mapped.body);
}

export async function readBinaryBody(request) {
  if (request?.body != null) {
    if (Buffer.isBuffer(request.body)) return request.body;
    if (typeof request.body === 'string') return Buffer.from(request.body);
    if (request.body instanceof ArrayBuffer) return Buffer.from(request.body);
    if (ArrayBuffer.isView(request.body)) {
      return Buffer.from(request.body.buffer, request.body.byteOffset, request.body.byteLength);
    }
  }

  if (typeof request?.[Symbol.asyncIterator] !== 'function') {
    return Buffer.alloc(0);
  }

  const chunks = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return chunks.length ? Buffer.concat(chunks) : Buffer.alloc(0);
}

export async function readJsonBody(request) {
  if (request?.body != null) {
    if (Buffer.isBuffer(request.body)) {
      const text = request.body.toString('utf8').trim();
      return text ? JSON.parse(text) : {};
    }
    if (typeof request.body === 'string') {
      const text = request.body.trim();
      return text ? JSON.parse(text) : {};
    }
    if (typeof request.body === 'object') {
      return request.body;
    }
  }

  if (typeof request?.[Symbol.asyncIterator] !== 'function') {
    return {};
  }

  const chunks = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  if (chunks.length === 0) {
    return {};
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  return text ? JSON.parse(text) : {};
}

function firstQueryParam(request, name) {
  const value = request?.query?.[name];
  if (Array.isArray(value)) return String(value[0] || '').trim();
  if (value == null) return '';
  return String(value).trim();
}

function requestId(request) {
  return request?.headers?.['x-request-id'] || randomUUID();
}

export function assertAdminSession(request) {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) {
    throw new AdminError(500, 'internal_error', 'Não foi possível validar a sessão.');
  }
  const token = readSessionToken(request);
  const session = readSession(token, secret);
  if (!session) {
    throw new AdminError(401, 'unauthorized', 'Sessão administrativa ausente ou inválida.');
  }
  return session;
}

function assertAdminCsrf(request) {
  if (isMutableMethod(request.method)) {
    assertSameOrigin(request);
  }
}

function requirePool(getPool) {
  if (typeof getPool !== 'function') {
    throw new AdminError(500, 'internal_error', 'Não foi possível concluir a operação.');
  }
  return getPool();
}

async function withAdmin(request, response, { getPool, logDatabaseError } = {}, fn) {
  try {
    const session = assertAdminSession(request);
    assertAdminCsrf(request);
    const pool = requirePool(getPool);
    await fn({ pool, session, requestId: requestId(request) });
  } catch (error) {
    logRequestFailure(logDatabaseError, '[admin] request failed', error);
    sendError(response, error);
  }
}

function catalogActionName(recurso, acao) {
  const map = {
    'categoria:criar': AUDIT_ACTIONS.CRIAR_CATEGORIA,
    'categoria:editar': AUDIT_ACTIONS.EDITAR_CATEGORIA,
    'categoria:ativar': AUDIT_ACTIONS.ATIVAR_CATEGORIA,
    'categoria:desativar': AUDIT_ACTIONS.DESATIVAR_CATEGORIA,
    'produto:criar': AUDIT_ACTIONS.CRIAR_PRODUTO,
    'produto:editar': AUDIT_ACTIONS.EDITAR_PRODUTO,
    'produto:ativar': AUDIT_ACTIONS.ATIVAR_PRODUTO,
    'produto:desativar': AUDIT_ACTIONS.DESATIVAR_PRODUTO,
  };
  return map[`${recurso}:${acao}`] || `${String(recurso || '').toUpperCase()}_${String(acao || '').toUpperCase()}`;
}

function dadosProdutoAudit(acao, dados) {
  if (acao === 'ativar') return { ...dados, ativo: true };
  if (acao === 'desativar') return { ...dados, ativo: false };
  return dados;
}

function produtoAuditPayload(antes, dados, categorias) {
  const relato = describeProdutoCadastro(antes, dados, categorias);
  return {
    descricao_evento: relato.resumo,
    detalhes_json: {
      data_cadastro: relato.data_cadastro,
      data_alteracao: relato.data_alteracao,
      alteracoes: relato.alteracoes,
    },
  };
}

async function produtoAntesDoCatalogo(pool, id) {
  if (!id) return { produto: null, categorias: [] };
  try {
    const catalogo = await getAdminCatalog(pool);
    return {
      produto: (catalogo.produtos || []).find((item) => String(item.id_produto) === String(id)) || null,
      categorias: catalogo.categorias || [],
    };
  } catch {
    return { produto: null, categorias: [] };
  }
}

async function notifyCatalogChanged(pool) {
  try {
    const revision = await getCatalogRevision(pool);
    await broadcastCatalogUpdated(revision.revisao);
  } catch {
    // best-effort
  }
}

async function applyDueJobsIfNeeded(pool) {
  let applied = false;
  try {
    const due = await pool.query(`
      SELECT 1
      FROM app.tab_alteracao_agendada
      WHERE status_alteracao = 'AGENDADA' AND data_vigencia <= now()
      LIMIT 1
    `);
    if (due.rowCount > 0) {
      const results = await processDueScheduledChanges(pool);
      applied = results.some((item) => item.status === 'APLICADA');
    }
  } catch {
    // tabelas novas podem não existir em testes isolados
  }
  try {
    await processDuePublications(pool);
  } catch {
    // publicação ainda não configurada / tabela ausente
  }
  if (applied) {
    await notifyCatalogChanged(pool);
  }
}

export async function handleAdminLogin(request, response, { getPool, logDatabaseError } = {}) {
  response.setHeader('Cache-Control', 'no-store');

  if (request.method !== 'POST') {
    sendJson(response, 405, { error: 'method_not_allowed' });
    return;
  }

  if (!process.env.ADMIN_SESSION_SECRET) {
    console.error('[admin-auth] missing configuration', {
      code: 'admin_auth_not_configured',
      name: 'Error',
      message: 'admin authentication is not configured',
    });
    sendJson(response, 500, { error: 'internal_error' });
    return;
  }

  let body;
  try {
    body = await readJsonBody(request);
  } catch {
    sendJson(response, 400, { error: 'validation_error', message: 'JSON inválido.' });
    return;
  }

  // Login é por USUÁRIO (normalizado no backend). E-mail não autentica.
  const usuario = typeof body?.usuario === 'string' ? body.usuario.trim() : '';
  const senha = typeof body?.senha === 'string'
    ? body.senha
    : (typeof body?.password === 'string' ? body.password : '');

  try {
    assertLoginRateLimit(request, usuario);
  } catch (error) {
    sendError(response, error);
    return;
  }

  const fail = async (pool) => {
    if (pool) {
      await recordAudit(pool, {
        acao: AUDIT_ACTIONS.LOGIN_FALHA,
        entidade: 'usuario_admin',
        sucesso: false,
        descricao_evento: 'Falha de autenticação administrativa.',
        identificador_requisicao: requestId(request),
      });
    }
    sendJson(response, 401, { error: 'unauthorized', message: GENERIC_LOGIN_ERROR });
  };

  if (!usuario || !senha) {
    sendJson(response, 401, { error: 'unauthorized', message: GENERIC_LOGIN_ERROR });
    return;
  }

  let pool = null;
  try {
    pool = requirePool(getPool);
    const user = await findUsuarioByLogin(pool, usuario);
    // Sempre executa o scrypt, mesmo sem usuário/inativo, para não revelar por tempo se o usuário existe.
    const dummy = await dummyLoginHash();
    const senhaOk = await verifyPassword(
      senha,
      user?.senha_hash || dummy.senha_hash,
      user?.senha_salt || dummy.senha_salt,
    );
    if (!user || user.ativo !== true || !senhaOk) {
      await fail(pool);
      return;
    }

    await touchUltimoLogin(pool, user.id_usuario_admin);

    // Empresa da URL (Host / ?empresa / body.empresa) deve ser respeitada no login.
    const hostName = requestHostName(request);
    const slugUrl = String(body?.empresa || body?.slug || body?.empresa_slug || '').trim();
    const urlEmpresa = await resolveEmpresa(pool, {
      slug: slugUrl,
      host: hostName,
    });
    const userEmpresaId = String(await resolveUsuarioEmpresaId(pool, user.id_usuario_admin));
    const isSuper = isSuperAdminPerfil({ perfil: user.perfil_usuario });
    const urlForcesTenant = Boolean(slugUrl) || !isPlatformAdminHost(hostName);

    if (urlForcesTenant && !isSuper && String(urlEmpresa.empresa.id_empresa) !== userEmpresaId) {
      await fail(pool);
      return;
    }

    const idEmpresa = (isSuper && urlForcesTenant)
      ? String(urlEmpresa.empresa.id_empresa)
      : userEmpresaId;

    await recordAudit(pool, {
      id_usuario_admin: user.id_usuario_admin,
      acao: AUDIT_ACTIONS.LOGIN_SUCESSO,
      entidade: 'usuario_admin',
      id_registro: user.id_usuario_admin,
      sucesso: true,
      descricao_evento: urlForcesTenant
        ? `Login administrativo (${urlEmpresa.empresa.slug}).`
        : 'Login administrativo.',
      identificador_requisicao: requestId(request),
    });

    const token = signSession(process.env.ADMIN_SESSION_SECRET, {
      id_usuario_admin: String(user.id_usuario_admin),
      email: user.email_usuario,
      perfil: user.perfil_usuario,
      protegido: user.protegido === true,
      nome_usuario: user.nome_usuario || null,
      id_empresa: String(idEmpresa),
    });
    response.setHeader('Set-Cookie', buildSessionCookie(token, {
      secure: isSecureRequest(request),
    }));
    sendJson(response, 200, {
      ok: true,
      usuario: {
        id_usuario_admin: String(user.id_usuario_admin),
        nome_usuario: user.nome_usuario,
        email_usuario: user.email_usuario,
        perfil_usuario: user.perfil_usuario,
        protegido: user.protegido === true,
        id_empresa: String(idEmpresa),
      },
      empresa: urlForcesTenant ? urlEmpresa.empresa : undefined,
      tema: urlForcesTenant ? urlEmpresa.tema : undefined,
    });
  } catch (error) {
    if (typeof logDatabaseError === 'function') {
      logDatabaseError('[admin-auth] login failed', error);
    }
    sendError(response, error);
  }
}

export async function handleAdminLogout(request, response, { getPool } = {}) {
  response.setHeader('Cache-Control', 'no-store');

  if (request.method !== 'POST') {
    sendJson(response, 405, { error: 'method_not_allowed' });
    return;
  }

  try {
    const secret = process.env.ADMIN_SESSION_SECRET;
    const session = secret ? readSession(readSessionToken(request), secret) : null;
    if (session && typeof getPool === 'function') {
      await recordAudit(getPool(), {
        id_usuario_admin: session.id_usuario_admin,
        acao: AUDIT_ACTIONS.LOGOUT,
        entidade: 'usuario_admin',
        id_registro: session.id_usuario_admin,
        sucesso: true,
        descricao_evento: 'Logout administrativo.',
        identificador_requisicao: requestId(request),
      });
    }
  } catch {
    // logout always clears the cookie
  }

  response.setHeader('Set-Cookie', clearSessionCookie({
    secure: isSecureRequest(request),
  }));
  sendJson(response, 200, { ok: true });
}

export async function handleAdminSessao(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') {
    sendJson(response, 405, { error: 'method_not_allowed' });
    return;
  }
  try {
    const session = assertAdminSession(request);
    let idEmpresa = sessionEmpresaId(session);
    let empresa = null;
    let tema = null;

    if (typeof deps.getPool === 'function') {
      const pool = requirePool(deps.getPool);
      if (!session.id_empresa) {
        idEmpresa = await resolveUsuarioEmpresaId(pool, session.id_usuario_admin);
      }
      const resolved = await resolveAdminEmpresaForRequest(pool, request, {
        ...session,
        id_empresa: idEmpresa,
      });
      idEmpresa = resolved.idEmpresa;
      empresa = resolved.empresa;
      tema = resolved.tema;
      if (resolved.rebindSession) {
        const token = signSession(process.env.ADMIN_SESSION_SECRET, {
          id_usuario_admin: session.id_usuario_admin,
          email: session.email,
          perfil: session.perfil,
          protegido: session.protegido === true,
          nome_usuario: session.nome_usuario || null,
          id_empresa: String(idEmpresa),
        });
        response.setHeader('Set-Cookie', buildSessionCookie(token, {
          secure: isSecureRequest(request),
        }));
      }
    }

    sendJson(response, 200, {
      autenticado: true,
      ambiente: resolveAmbiente(),
      usuario: {
        id_usuario_admin: session.id_usuario_admin,
        email: session.email,
        perfil: session.perfil,
        protegido: session.protegido === true,
        nome_usuario: session.nome_usuario || null,
        id_empresa: String(idEmpresa),
      },
      empresa,
      tema,
    });
  } catch (error) {
    sendError(response, error);
  }
}

function slugFromReferer(refererHeader) {
  try {
    const raw = Array.isArray(refererHeader) ? refererHeader[0] : refererHeader;
    if (!raw) return '';
    const path = new URL(String(raw), 'http://localhost').pathname || '';
    const match = path.match(/^\/loja\/([a-z0-9-]+)(?:\/|$)/i);
    return match ? match[1].toLowerCase() : '';
  } catch {
    return '';
  }
}

function temaToCss(tema) {
  const t = tema || DEFAULT_TEMA;
  const lines = [
    t.cor_primaria ? `--bordo: ${t.cor_primaria};` : '',
    t.cor_primaria_escura ? `--bordo-escuro: ${t.cor_primaria_escura};` : '',
    t.cor_fundo ? `--creme: ${t.cor_fundo};` : '',
    t.cor_texto ? `--texto: ${t.cor_texto};` : '',
    t.cor_destaque ? `--dourado: ${t.cor_destaque};` : '',
  ].filter(Boolean);
  // html:root vence o :root do storefront.css (cor parametrizada sem flash).
  return `html:root{${lines.join('')}}`;
}

export async function handlePublicEmpresa(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') {
    sendJson(response, 405, { error: 'method_not_allowed' });
    return;
  }
  try {
    const url = new URL(request.url || 'http://localhost/api/empresa', 'http://localhost');
    const host = request.headers?.host || request.headers?.['x-forwarded-host'] || '';
    const payload = await resolveEmpresa(requirePool(deps.getPool), {
      slug: url.searchParams.get('empresa') || url.searchParams.get('slug') || '',
      host: Array.isArray(host) ? host[0] : host,
    });
    sendJson(response, 200, { ok: true, ...semDadosInternos(payload) });
  } catch (error) {
    if (typeof deps.logDatabaseError === 'function') {
      deps.logDatabaseError('[empresa] public request failed', error);
    }
    // Fallback permanente: nunca quebra a loja atual.
    sendJson(response, 200, { ok: true, ...semDadosInternos(publicEmpresaPayload(DEFAULT_EMPRESA, DEFAULT_TEMA)) });
  }
}

/** CSS bloqueante com as cores do estabelecimento (Host / ?empresa / Referer /loja/{slug}). */
export async function handlePublicTemaCss(request, response, deps = {}) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendText(response, 405, 'text/plain; charset=utf-8', 'method_not_allowed');
    return;
  }
  try {
    const url = new URL(request.url || 'http://localhost/api/tema-css', 'http://localhost');
    const host = request.headers?.host || request.headers?.['x-forwarded-host'] || '';
    const slug = url.searchParams.get('empresa')
      || url.searchParams.get('slug')
      || slugFromReferer(request.headers?.referer || request.headers?.Referer)
      || '';
    const payload = await resolveEmpresa(requirePool(deps.getPool), {
      slug,
      host: Array.isArray(host) ? host[0] : host,
    });
    sendText(response, 200, 'text/css; charset=utf-8', temaToCss(payload?.tema), {
      cacheControl: 'public, max-age=30, stale-while-revalidate=300',
    });
  } catch (error) {
    if (typeof deps.logDatabaseError === 'function') {
      deps.logDatabaseError('[tema-css] public request failed', error);
    }
    sendText(response, 200, 'text/css; charset=utf-8', temaToCss(DEFAULT_TEMA));
  }
}

export async function handleAdminEmpresa(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET' && request.method !== 'POST') {
    sendJson(response, 405, { error: 'method_not_allowed' });
    return;
  }

  await withAdmin(request, response, deps, async ({ pool, session }) => {
    const resolved = await resolveAdminEmpresaForRequest(pool, request, session);
    const idEmpresaSessao = resolved.idEmpresa;
    if (resolved.rebindSession) {
      const token = signSession(process.env.ADMIN_SESSION_SECRET, {
        id_usuario_admin: session.id_usuario_admin,
        email: session.email,
        perfil: session.perfil,
        protegido: session.protegido === true,
        nome_usuario: session.nome_usuario || null,
        id_empresa: String(idEmpresaSessao),
      });
      response.setHeader('Set-Cookie', buildSessionCookie(token, {
        secure: isSecureRequest(request),
      }));
    }

    if (request.method === 'GET') {
      const atual = {
        empresa: resolved.empresa,
        tema: resolved.tema,
      };
      const empresas = isSuperAdminPerfil(session)
        ? await listEmpresas(pool)
        : [atual.empresa].filter(Boolean);
      sendJson(response, 200, {
        ok: true,
        ...atual,
        empresas,
      });
      return;
    }

    const body = await readJsonBody(request);
    const acao = String(body?.acao || '').trim();

    if (acao === 'selecionar_empresa') {
      if (!isSuperAdminPerfil(session)) {
        throw new AdminError(403, 'forbidden', 'Somente SUPER_ADMIN pode trocar de empresa.');
      }
      const idEmpresa = String(body?.id_empresa || '').trim() || EMPRESA_PADRAO_ID;
      const selected = await getEmpresaTemaById(pool, idEmpresa);
      const token = signSession(process.env.ADMIN_SESSION_SECRET, {
        id_usuario_admin: session.id_usuario_admin,
        email: session.email,
        perfil: session.perfil,
        protegido: session.protegido === true,
        nome_usuario: session.nome_usuario || null,
        id_empresa: selected.empresa.id_empresa,
      });
      response.setHeader('Set-Cookie', buildSessionCookie(token, {
        secure: isSecureRequest(request),
      }));
      sendJson(response, 200, { ok: true, ...selected });
      return;
    }

    if (acao === 'salvar_tema') {
      let updated;
      try {
        updated = await updateEmpresaTema(pool, idEmpresaSessao, body?.dados || body || {});
      } catch (error) {
        if (error instanceof AdminError) throw error;
        throw new AdminError(500, 'internal_error', `Falha ao salvar tema (${error?.code || 'db'}).`);
      }
      try {
        await recordAudit(pool, {
          id_usuario_admin: session.id_usuario_admin,
          acao: 'alterar_branding',
          entidade: 'empresa_tema',
          id_registro: idEmpresaSessao,
          sucesso: true,
          descricao_evento: 'Tema da empresa atualizado.',
          identificador_requisicao: requestId(request),
        });
      } catch { /* auditoria best-effort */ }
      try {
        await broadcastSiteUpdated(pool);
      } catch { /* ignore */ }
      sendJson(response, 200, { ok: true, ...updated });
      return;
    }

    if (acao === 'criar_empresa') {
      if (!isSuperAdminPerfil(session)) {
        throw new AdminError(403, 'forbidden', 'Somente SUPER_ADMIN pode cadastrar empresa.');
      }
      let created;
      try {
        created = await createEmpresa(pool, body?.dados || body || {});
      } catch (error) {
        if (error instanceof AdminError) throw error;
        throw new AdminError(500, 'internal_error', `Falha ao criar empresa (${error?.code || 'db'}).`);
      }
      try {
        await recordAudit(pool, {
          id_usuario_admin: session.id_usuario_admin,
          acao: 'criar_empresa',
          entidade: 'empresa',
          id_registro: created.empresa.id_empresa,
          sucesso: true,
          descricao_evento: `Empresa ${created.empresa.slug} criada.`,
          identificador_requisicao: requestId(request),
        });
      } catch { /* auditoria best-effort */ }
      sendJson(response, 200, { ok: true, ...created });
      return;
    }

    if (acao === 'editar_empresa') {
      if (!isSuperAdminPerfil(session)) {
        throw new AdminError(403, 'forbidden', 'Somente SUPER_ADMIN pode editar empresa.');
      }
      const idEmpresa = String(body?.id_empresa || body?.dados?.id_empresa || '').trim();
      let updated;
      try {
        updated = await updateEmpresa(pool, idEmpresa, body?.dados || body || {});
      } catch (error) {
        if (error instanceof AdminError) throw error;
        throw new AdminError(500, 'internal_error', `Falha ao editar empresa (${error?.code || 'db'}).`);
      }
      try {
        await recordAudit(pool, {
          id_usuario_admin: session.id_usuario_admin,
          acao: 'editar_empresa',
          entidade: 'empresa',
          id_registro: updated.empresa.id_empresa,
          sucesso: true,
          descricao_evento: `Empresa ${updated.empresa.slug} atualizada.`,
          identificador_requisicao: requestId(request),
        });
      } catch { /* auditoria best-effort */ }
      sendJson(response, 200, { ok: true, ...updated });
      return;
    }

    if (acao === 'ativar_empresa' || acao === 'desativar_empresa') {
      if (!isSuperAdminPerfil(session)) {
        throw new AdminError(403, 'forbidden', 'Somente SUPER_ADMIN pode ativar/desativar empresa.');
      }
      const idEmpresa = String(body?.id_empresa || '').trim();
      const updated = await setEmpresaAtivo(pool, idEmpresa, acao === 'ativar_empresa');
      sendJson(response, 200, { ok: true, ...updated });
      return;
    }

    if (acao === 'vincular_usuario') {
      if (!isSuperAdminPerfil(session)) {
        throw new AdminError(403, 'forbidden', 'Somente SUPER_ADMIN pode vincular usuários.');
      }
      const idUsuario = String(body?.id_usuario_admin || body?.id_usuario || '').trim();
      const idEmpresa = String(body?.id_empresa || idEmpresaSessao).trim();
      if (!idUsuario) throw new AdminError(400, 'validation_error', 'Usuário obrigatório.');
      await linkUsuarioEmpresa(pool, idUsuario, idEmpresa);
      sendJson(response, 200, { ok: true, id_usuario_admin: idUsuario, id_empresa: idEmpresa });
      return;
    }

    if (acao === 'backfill_vinculos_padrao') {
      if (!isSuperAdminPerfil(session)) {
        throw new AdminError(403, 'forbidden', 'Somente SUPER_ADMIN pode sincronizar vínculos.');
      }
      const idPadrao = EMPRESA_PADRAO_ID;
      await pool.query(`
        INSERT INTO public.tab_usuario_empresa (id_usuario_admin, id_empresa)
        SELECT u.id_usuario_admin, $1 FROM app.tab_usuario_admin u
        ON CONFLICT (id_usuario_admin) DO NOTHING
      `, [idPadrao]);
      await pool.query(`
        INSERT INTO public.tab_categoria_empresa (id_categoria, id_empresa)
        SELECT c.id_categoria, $1 FROM app.tab_categoria c
        ON CONFLICT (id_categoria) DO NOTHING
      `, [idPadrao]);
      await pool.query(`
        INSERT INTO public.tab_produto_empresa (id_produto, id_empresa)
        SELECT p.id_produto, $1 FROM app.tab_produto p
        ON CONFLICT (id_produto) DO NOTHING
      `, [idPadrao]);
      await pool.query(`
        INSERT INTO public.tab_venda_empresa (id_venda, id_empresa)
        SELECT v.id_venda, $1 FROM app.tab_venda v
        ON CONFLICT (id_venda) DO NOTHING
      `, [idPadrao]);
      sendJson(response, 200, { ok: true, id_empresa: idPadrao });
      return;
    }

    throw new AdminError(400, 'validation_error', 'Ação de empresa inválida.');
  });
}

export async function handleAdminCatalog(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET' && request.method !== 'POST') {
    sendJson(response, 405, { error: 'method_not_allowed' });
    return;
  }

  await withAdmin(request, response, deps, async ({ pool, session, requestId: reqId }) => {
    if (request.method === 'GET') {
      const idEmpresa = sessionEmpresaId(session);
      const historicoId = new URL(request.url || 'http://localhost/api/admin/catalogo', 'http://localhost').searchParams.get('historico');
      if (historicoId) {
        await assertRecursoEmpresa(pool, 'tab_produto_empresa', 'id_produto', historicoId, idEmpresa);
        const eventos = await listProdutoHistorico(pool, historicoId);
        sendJson(response, 200, { ok: true, id_produto: historicoId, eventos });
        return;
      }
      sendJson(response, 200, {
        ...(await scopedAdminCatalog(pool, idEmpresa)),
        sessao: {
          id_usuario_admin: session.id_usuario_admin || null,
          email: session.email || null,
          perfil: session.perfil || null,
          protegido: session.protegido === true,
          nome_usuario: session.nome_usuario || null,
          id_empresa: idEmpresa,
        },
      });
      return;
    }

    let body;
    try {
      body = await readJsonBody(request);
    } catch {
      sendJson(response, 400, { error: 'validation_error', message: 'JSON inválido.' });
      return;
    }

    const dados = body.dados || body;
    const aplicar = String(dados.aplicar || body.aplicar || 'agora').toLowerCase();
    const recurso = body.recurso;
    const acao = body.acao;
    const id = body.id || body.id_categoria || body.id_produto || dados.id_categoria || dados.id_produto;

    const snapshotProduto = recurso === 'produto'
      ? await produtoAntesDoCatalogo(pool, id)
      : { produto: null, categorias: [] };

    if (aplicar === 'agendar') {
      const idEmpresaAgenda = sessionEmpresaId(session);
      if (id) {
        if (recurso === 'categoria') {
          await assertRecursoEmpresa(pool, 'tab_categoria_empresa', 'id_categoria', id, idEmpresaAgenda);
        } else if (recurso === 'produto') {
          await assertRecursoEmpresa(pool, 'tab_produto_empresa', 'id_produto', id, idEmpresaAgenda);
        }
      }
      const vigencia = parseSaoPauloDateTime(dados.data_agendada || body.data_agendada, dados.hora_agendada || body.hora_agendada);
      let dadosAgendamento = { ...dados, recurso, acao, id };
      if (recurso === 'produto' && acao === 'editar' && snapshotProduto.produto) {
        // Campos que não são o valor de venda continuam só no delta. Preço,
        // promoção, data e hora entram sempre, para a próxima edição mostrar
        // o que foi agendado.
        dadosAgendamento = { ...buildProdutoAgendamento(snapshotProduto.produto, dados), recurso, acao, id };
      }
      const scheduled = await scheduleChange(pool, {
        id_usuario_admin: session.id_usuario_admin,
        tipo_entidade: recurso === 'categoria' ? 'CATEGORIA' : 'PRODUTO',
        id_registro: id || randomUUID(),
        data_vigencia: vigencia,
        dados_alteracao: dadosAgendamento,
      });
      if (id) {
        await cancelPendingScheduledChanges(pool, id, { exceptId: scheduled.id_alteracao_agendada });
      }
      const auditProduto = recurso === 'produto'
        ? produtoAuditPayload(snapshotProduto.produto, dadosProdutoAudit(acao, dados), snapshotProduto.categorias)
        : null;
      await recordAudit(pool, {
        id_usuario_admin: session.id_usuario_admin,
        acao: AUDIT_ACTIONS.AGENDAR_ALTERACAO,
        entidade: recurso,
        id_registro: scheduled.id_registro,
        sucesso: true,
        descricao_evento: auditProduto?.descricao_evento || 'Alteração agendada.',
        detalhes_json: auditProduto?.detalhes_json || null,
        identificador_requisicao: reqId,
      });
      sendJson(response, 200, { ok: true, agendada: true, alteracao: scheduled });
      return;
    }

    const idEmpresa = sessionEmpresaId(session);
    const mutatesExisting = id && ['editar', 'excluir', 'ativar', 'desativar', 'remover'].includes(String(acao || ''));
    if (mutatesExisting) {
      if (recurso === 'categoria') {
        await assertRecursoEmpresa(pool, 'tab_categoria_empresa', 'id_categoria', id, idEmpresa);
      } else if (recurso === 'produto') {
        await assertRecursoEmpresa(pool, 'tab_produto_empresa', 'id_produto', id, idEmpresa);
      }
    }

    const result = await executeAdminAction(pool, body);
    if (id && (recurso === 'produto' || recurso === 'categoria') && String(acao || '') === 'editar') {
      await cancelPendingScheduledChanges(pool, id);
    }
    if (result?.categoria?.id_categoria) {
      await linkCategoriaEmpresa(pool, result.categoria.id_categoria, idEmpresa);
    }
    if (result?.produto?.id_produto) {
      await linkProdutoEmpresa(pool, result.produto.id_produto, idEmpresa);
    }
    const auditProduto = recurso === 'produto'
      ? produtoAuditPayload(snapshotProduto.produto, dadosProdutoAudit(acao, dados), snapshotProduto.categorias)
      : null;
    await recordAudit(pool, {
      id_usuario_admin: session.id_usuario_admin,
      acao: catalogActionName(recurso, acao),
      entidade: recurso,
      id_registro: result?.categoria?.id_categoria || result?.produto?.id_produto || id,
      sucesso: true,
      descricao_evento: auditProduto?.descricao_evento || 'Alteração imediata de catálogo.',
      detalhes_json: auditProduto?.detalhes_json || null,
      identificador_requisicao: reqId,
    });
    await notifyCatalogChanged(pool);
    sendJson(response, 200, { ok: true, ...result });
  });
}

export async function handleAdminVendas(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  await withAdmin(request, response, deps, async ({ pool, session, requestId: reqId }) => {
    const resolved = await resolveAdminEmpresaForRequest(pool, request, session);
    const idEmpresa = resolved.idEmpresa;
    if (resolved.rebindSession) {
      const token = signSession(process.env.ADMIN_SESSION_SECRET, {
        id_usuario_admin: session.id_usuario_admin,
        email: session.email,
        perfil: session.perfil,
        protegido: session.protegido === true,
        nome_usuario: session.nome_usuario || null,
        id_empresa: String(idEmpresa),
      });
      response.setHeader('Set-Cookie', buildSessionCookie(token, {
        secure: isSecureRequest(request),
      }));
    }

    if (request.method === 'GET') {
      const url = new URL(request.url || 'http://localhost/api/admin/vendas', 'http://localhost');
      let vendas = await listVendas(pool, {
        ...Object.fromEntries(url.searchParams.entries()),
        id_empresa: idEmpresa,
      });
      // Não filtra de novo só por vínculo: listVendas já inclui órfãos com coluna id_empresa.
      sendJson(response, 200, { vendas });
      return;
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method_not_allowed' });
      return;
    }
    const body = await readJsonBody(request);
    const idVenda = body.id_venda || body.id;
    await assertRecursoEmpresa(pool, 'tab_venda_empresa', 'id_venda', idVenda, idEmpresa);
    const venda = await updateVendaStatus(pool, idVenda, body.status_venda || body.status);
    await recordAudit(pool, {
      id_usuario_admin: session.id_usuario_admin,
      acao: venda.status_venda === 'CONFIRMADA' ? AUDIT_ACTIONS.CONFIRMAR_VENDA : AUDIT_ACTIONS.CANCELAR_VENDA,
      entidade: 'venda',
      id_registro: venda.id_venda,
      sucesso: true,
      identificador_requisicao: reqId,
    });
    sendJson(response, 200, { ok: true, venda });
  });
}

export async function handleAdminRelatorios(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  await withAdmin(request, response, deps, async ({ pool, session }) => {
    if (request.method !== 'GET') {
      sendJson(response, 405, { error: 'method_not_allowed' });
      return;
    }
    const url = new URL(request.url || 'http://localhost/api/admin/relatorios', 'http://localhost');
    const query = Object.fromEntries(url.searchParams.entries());
    // Registros de auditoria só para SUPER_ADMIN: negado antes de qualquer consulta.
    const incluirAuditoria = isSuperAdminPerfil(session);
    if (!incluirAuditoria && query.secao === 'auditoria') {
      throw new AdminError(403, 'forbidden', 'Operação não permitida para este usuário.');
    }
    const reports = await getReports(pool, query, {
      incluirAuditoria,
      idEmpresa: sessionEmpresaId(session),
    });
    if (query.formato === 'csv') {
      const secao = query.secao || 'vendas';
      let csv = '';
      if (secao === 'produtos') {
        csv = toCsv(reports.produtos, [
          { key: 'nome_produto', label: 'Produto' },
          { key: 'quantidade', label: 'Quantidade' },
          { key: 'receita_centavos', label: 'Receita centavos' },
        ]);
      } else if (secao === 'auditoria') {
        csv = toCsv(reports.auditoria, [
          { key: 'data_evento', label: 'Data' },
          { key: 'acao', label: 'Acao' },
          { key: 'entidade', label: 'Entidade' },
          { key: 'sucesso', label: 'Sucesso' },
          { key: 'descricao_evento', label: 'Descricao' },
        ]);
      } else {
        csv = toCsv(reports.vendas.por_dia, [
          { key: 'dia', label: 'Dia' },
          { key: 'pedidos', label: 'Pedidos' },
          { key: 'confirmadas', label: 'Confirmadas' },
          { key: 'faturamento_centavos', label: 'Faturamento centavos' },
        ]);
      }
      sendText(response, 200, 'text/csv; charset=utf-8', csv);
      return;
    }
    sendJson(response, 200, reports);
  });
}

export async function handleAdminAuditoria(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  await withAdmin(request, response, deps, async ({ pool, session }) => {
    // Auditoria (JSON e CSV) é exclusiva de SUPER_ADMIN: negado antes de qualquer consulta.
    assertSuperAdmin(session);
    if (request.method !== 'GET') {
      sendJson(response, 405, { error: 'method_not_allowed' });
      return;
    }
    const url = new URL(request.url || 'http://localhost/api/admin/auditoria', 'http://localhost');
    const query = Object.fromEntries(url.searchParams.entries());
    const { pagina, limite } = parseAuditPagination(query);
    const params = [];
    const where = [];
    if (query.acao) {
      params.push(query.acao);
      where.push(`acao = $${params.length}`);
    }
    if (query.entidade) {
      params.push(query.entidade);
      where.push(`entidade = $${params.length}`);
    }
    if (query.sucesso === 'true' || query.sucesso === 'false') {
      params.push(query.sucesso === 'true');
      where.push(`sucesso = $${params.length}`);
    }
    if (query.usuario) {
      params.push(`%${query.usuario}%`);
      where.push(`(u.login_usuario ILIKE $${params.length} OR u.email_usuario ILIKE $${params.length} OR u.nome_usuario ILIKE $${params.length})`);
    }
    if (query.periodo === 'hoje') {
      where.push(`a.data_evento >= date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'`);
    } else if (query.periodo === '7d') {
      where.push(`a.data_evento >= now() - interval '7 days'`);
    } else if (query.periodo === '30d') {
      where.push(`a.data_evento >= now() - interval '30 days'`);
    } else if (query.periodo === 'mes') {
      where.push(`a.data_evento >= date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const fromSql = `FROM app.tab_auditoria_admin a
      LEFT JOIN app.tab_usuario_admin u ON u.id_usuario_admin = a.id_usuario_admin
      ${whereSql}`;
    const countResult = await pool.query(
      `-- op:count_auditoria
      SELECT COUNT(*)::int AS total
      ${fromSql}`,
      params,
    );
    const total = Number(countResult.rows[0]?.total || 0);
    if (query.formato === 'csv') {
      const csvParams = [...params, AUDIT_CSV_MAX_ROWS];
      const csvResult = await pool.query(
        `-- op:list_auditoria_csv
      SELECT a.id_auditoria, a.id_usuario_admin, u.nome_usuario, u.email_usuario,
             a.acao, a.entidade, a.id_registro, a.sucesso, a.descricao_evento, a.data_evento
      ${fromSql}
      ORDER BY a.data_evento DESC
      LIMIT $${csvParams.length}`,
        csvParams,
      );
      sendText(response, 200, 'text/csv; charset=utf-8', toCsv(csvResult.rows, [
        { key: 'data_evento', label: 'Data' },
        { key: 'email_usuario', label: 'Usuario' },
        { key: 'acao', label: 'Acao' },
        { key: 'entidade', label: 'Entidade' },
        { key: 'id_registro', label: 'Registro' },
        { key: 'sucesso', label: 'Sucesso' },
        { key: 'descricao_evento', label: 'Descricao' },
      ]));
      return;
    }
    const offset = (pagina - 1) * limite;
    const listParams = [...params, limite, offset];
    const result = await pool.query(
      `-- op:list_auditoria
      SELECT a.id_auditoria, a.id_usuario_admin, u.nome_usuario, u.email_usuario,
             a.acao, a.entidade, a.id_registro, a.sucesso, a.descricao_evento, a.data_evento
      ${fromSql}
      ORDER BY a.data_evento DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams,
    );
    sendJson(response, 200, {
      eventos: result.rows,
      paginacao: auditPaginationMeta(total, pagina),
    });
  });
}

export async function handleAdminUsuarios(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  await withAdmin(request, response, deps, async ({ pool, session, requestId: reqId }) => {
    // Gestão de Usuários (GET, criação, edição, ativação, reset de senha) é exclusiva de SUPER_ADMIN.
    // Checa a sessão e, em seguida, o perfil atual no banco antes de qualquer operação.
    assertSuperAdmin(session);
    const actor = await loadActor(pool, session);
    assertSuperAdmin(actor);
    if (request.method === 'GET') {
      const usuarios = await listUsuarios(pool);
      const idEmpresa = sessionEmpresaId(session);
      const userIds = await listIdsByEmpresa(pool, 'tab_usuario_empresa', 'id_usuario_admin', idEmpresa);
      const scoped = userIds
        ? usuarios.filter((user) => userIds.has(String(user.id_usuario_admin)))
        : usuarios;
      sendJson(response, 200, { usuarios: scoped, id_empresa: idEmpresa });
      return;
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method_not_allowed' });
      return;
    }
    const body = await readJsonBody(request);
    const acao = body.acao;
    let result;
    if (acao === 'criar') {
      result = { usuario: await createUsuario(pool, body.dados || body, actor) };
      // Usuário pertence à empresa selecionada na sessão (1 empresa por vez).
      const idEmpresaDestino = String(sessionEmpresaId(session));
      await linkUsuarioEmpresa(pool, result.usuario.id_usuario_admin, idEmpresaDestino);
      await recordAudit(pool, {
        id_usuario_admin: actor.id_usuario_admin,
        acao: AUDIT_ACTIONS.CRIAR_USUARIO,
        entidade: 'usuario_admin',
        id_registro: result.usuario.id_usuario_admin,
        sucesso: true,
        identificador_requisicao: reqId,
      });
    } else if (acao === 'editar') {
      const previous = await pool.query(SQL_USERS.getById, [body.id]);
      result = { usuario: await updateUsuario(pool, body.id, body.dados || body, actor) };
      const prevAtivo = previous.rows[0]?.ativo === true;
      const nextAtivo = result.usuario.ativo === true;
      await recordAudit(pool, {
        id_usuario_admin: actor.id_usuario_admin,
        acao: AUDIT_ACTIONS.EDITAR_USUARIO,
        entidade: 'usuario_admin',
        id_registro: result.usuario.id_usuario_admin,
        sucesso: true,
        identificador_requisicao: reqId,
      });
      if (prevAtivo !== nextAtivo) {
        await recordAudit(pool, {
          id_usuario_admin: actor.id_usuario_admin,
          acao: nextAtivo ? AUDIT_ACTIONS.ATIVAR_USUARIO : AUDIT_ACTIONS.DESATIVAR_USUARIO,
          entidade: 'usuario_admin',
          id_registro: result.usuario.id_usuario_admin,
          sucesso: true,
          identificador_requisicao: reqId,
        });
      }
    } else if (acao === 'redefinir_senha') {
      result = await resetUsuarioSenha(pool, body.id, body.senha || body.dados?.senha, actor);
      await recordAudit(pool, {
        id_usuario_admin: actor.id_usuario_admin,
        acao: AUDIT_ACTIONS.RESETAR_SENHA,
        entidade: 'usuario_admin',
        id_registro: body.id,
        sucesso: true,
        identificador_requisicao: reqId,
      });
    } else if (acao === 'excluir' || acao === 'deletar' || acao === 'delete') {
      throw new AdminError(403, 'forbidden', 'Operação não permitida para este usuário.');
    } else {
      throw new AdminError(400, 'validation_error', 'Ação de usuário inválida.');
    }
    sendJson(response, 200, { ok: true, ...result });
  });
}

export async function handleAdminAlteracoes(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  await withAdmin(request, response, deps, async ({ pool, session, requestId: reqId }) => {
    if (request.method === 'GET') {
      const url = new URL(request.url || 'http://localhost/api/admin/alteracoes-agendadas', 'http://localhost');
      sendJson(response, 200, {
        alteracoes: await listScheduledChanges(pool, {
          status: url.searchParams.get('status') || undefined,
          id_registro: url.searchParams.get('id_registro') || undefined,
        }),
      });
      return;
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method_not_allowed' });
      return;
    }
    const body = await readJsonBody(request);
    if (body.acao === 'cancelar') {
      const alteracao = await cancelScheduledChange(pool, body.id || body.id_alteracao_agendada);
      await recordAudit(pool, {
        id_usuario_admin: session.id_usuario_admin,
        acao: AUDIT_ACTIONS.CANCELAR_ALTERACAO,
        entidade: 'alteracao_agendada',
        id_registro: alteracao.id_alteracao_agendada,
        sucesso: true,
        identificador_requisicao: reqId,
      });
      sendJson(response, 200, { ok: true, alteracao });
      return;
    }
    throw new AdminError(400, 'validation_error', 'Ação inválida.');
  });
}

export async function handleAdminPublicacoes(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  await withAdmin(request, response, deps, async ({ pool, session, requestId: reqId }) => {
    // Publicações (status, validar, publicar, agendar/registrar) são exclusivas de SUPER_ADMIN.
    // Negado ANTES de qualquer efeito: sem auditoria, sem INSERT, sem reserva de release, sem Vercel.
    assertSuperAdmin(session);
    if (request.method === 'GET') {
      sendJson(response, 200, await getPublicationStatus(pool, { session, ...readinessFromDeps(deps) }));
      return;
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method_not_allowed' });
      return;
    }
    const body = await readJsonBody(request);
    if (body.acao === 'validar' && !body.persistir) {
      // Readiness so do servidor (deps); qualquer prodDatabaseReady/prodEnvReady no body e ignorado.
      const dryRun = validatePromotionDryRun({ session, requestedSha: body.git_sha, ...readinessFromDeps(deps) });
      await recordAudit(pool, {
        id_usuario_admin: session.id_usuario_admin,
        acao: AUDIT_ACTIONS.VALIDAR_PUBLICACAO,
        entidade: 'publicacao',
        sucesso: dryRun.status === 'VALIDADA',
        descricao_evento: dryRun.motivo || dryRun.status,
        detalhes_json: { status: dryRun.status, git_sha: dryRun.git_sha, checks: dryRun.checks },
        identificador_requisicao: reqId,
      });
      sendJson(response, 200, dryRun);
      return;
    }
    if (body.acao === 'publicar') {
      await recordAudit(pool, {
        id_usuario_admin: session.id_usuario_admin,
        acao: AUDIT_ACTIONS.TENTAR_PUBLICACAO,
        entidade: 'publicacao',
        sucesso: false,
        descricao_evento: 'Tentativa de atualizar produção.',
        detalhes_json: { git_sha: body.git_sha || null },
        identificador_requisicao: reqId,
      });
      const promotion = await promoteToProduction(pool, body, session, deps);
      await recordAudit(pool, {
        id_usuario_admin: session.id_usuario_admin,
        acao: AUDIT_ACTIONS.PUBLICACAO_HML_PROD,
        entidade: 'publicacao',
        id_registro: promotion.publicacao?.id_publicacao,
        sucesso: promotion.ok === true,
        descricao_evento: promotion.ok ? 'PUBLICADA' : (promotion.mensagem || 'BLOQUEADA'),
        detalhes_json: { status: promotion.status, git_sha: body.git_sha || null, checks: promotion.checks },
        identificador_requisicao: reqId,
      });
      sendJson(response, promotion.httpStatus || 409, {
        ok: promotion.ok === true,
        status: promotion.status,
        error: promotion.error,
        message: promotion.mensagem,
        checks: promotion.checks,
        publicacao: promotion.publicacao,
      });
      return;
    }
    const publicacao = await createPublicacao(pool, body, session, deps);
    await recordAudit(pool, {
      id_usuario_admin: session.id_usuario_admin,
      acao: AUDIT_ACTIONS.PUBLICACAO_HML_PROD,
      entidade: 'publicacao',
      id_registro: publicacao.id_publicacao,
      sucesso: publicacao.status_publicacao !== 'ERRO' && publicacao.status_publicacao !== 'BLOQUEADA',
      descricao_evento: publicacao.mensagem_erro || 'Registro de publicação.',
      identificador_requisicao: reqId,
    });
    sendJson(response, 200, { ok: true, publicacao });
  });
}

export async function handleAdminUploadUrl(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  await withAdmin(request, response, deps, async () => {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method_not_allowed' });
      return;
    }
    const body = await readJsonBody(request);
    const payload = await createSignedImageUpload(body);
    sendJson(response, 200, payload);
  });
}

export async function handleAdminUploadBin(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  await withAdmin(request, response, deps, async ({ pool, session }) => {
    if (request.method !== 'PUT' && request.method !== 'POST') {
      sendJson(response, 405, { error: 'method_not_allowed' });
      return;
    }

    const fromQuery = firstQueryParam(request, 'id');
    const fromSlug = firstQueryParam(request, 'slug');
    const fromPath = String(fromSlug || request?.url || '').match(/imagens\/bin\/([^/?#]+)/)?.[1] || '';
    const midiaId = decodeURIComponent(fromQuery || fromPath || '').trim();
    const pasta = String(request?.headers?.['x-image-pasta'] || firstQueryParam(request, 'pasta') || 'produtos').trim();
    const nomeArquivo = String(request?.headers?.['x-image-nome'] || firstQueryParam(request, 'nome') || 'imagem.jpg').trim();
    if (!midiaId) {
      throw new AdminError(400, 'validation_error', 'Identificador de mídia é obrigatório.');
    }
    const tipoMime = String(request?.headers?.['content-type'] || 'image/jpeg')
      .split(';')[0]
      .trim()
      .toLowerCase();

    const bytes = await readBinaryBody(request);
    validateImageUploadMeta({
      nome_arquivo: nomeArquivo,
      tipo_mime: tipoMime,
      tamanho_bytes: bytes.length,
    });

    const extension = tipoMime === 'image/png' ? 'png' : tipoMime === 'image/webp' ? 'webp' : 'jpg';
    const pathName = resolveImageStoragePath({ pasta, nome_arquivo: nomeArquivo, extension });
    const saved = await saveAppMediaBinary(pool, {
      midiaId,
      mime: tipoMime,
      bytes,
      pathName,
      idUsuarioAdmin: session?.id_usuario_admin || null,
    });
    sendJson(response, 200, { ok: true, ...saved });
  });
}

export async function handlePublicMidia(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'public, max-age=86400, immutable');
  try {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      sendJson(response, 405, { error: 'method_not_allowed' });
      return;
    }
    const pool = requirePool(deps.getPool);
    const fromQuery = firstQueryParam(request, 'id');
    const fromUrl = String(request?.url || '').match(/\/api\/midia\/([^/?#]+)/)?.[1] || '';
    const midiaId = decodeURIComponent(fromQuery || fromUrl || '').trim();
    const media = await loadAppMediaBinary(pool, midiaId);
    if (!media || !ALLOWED_IMAGE_MIME.includes(media.mime) || media.bytes.length > MAX_IMAGE_BYTES) {
      sendJson(response, 404, { error: 'not_found', message: 'Imagem não encontrada.' });
      return;
    }
    response.statusCode = 200;
    response.setHeader('Content-Type', media.mime);
    response.setHeader('Content-Length', String(media.bytes.length));
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    response.end(media.bytes);
  } catch (error) {
    logRequestFailure(deps.logDatabaseError, '[midia] request failed', error);
    sendError(response, error);
  }
}

async function notifySiteChanged(pool) {
  try {
    const revision = await getCatalogRevision(pool);
    await broadcastSiteUpdated(revision.revisao);
  } catch {
    // best-effort
  }
}

function contentAuditAction(acao) {
  const key = String(acao || '').toLowerCase();
  if (key === 'alterar_branding') return AUDIT_ACTIONS.ALTERAR_BRANDING;
  if (key === 'alterar_galeria' || key === 'salvar_imagem') return AUDIT_ACTIONS.ALTERAR_GALERIA;
  if (key === 'salvar_configuracao') return AUDIT_ACTIONS.ALTERAR_CONFIGURACAO_SITE;
  return AUDIT_ACTIONS.EDITAR_CONTEUDO_SITE;
}

export async function handleAdminConteudo(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  await withAdmin(request, response, deps, async ({ pool, session, requestId: reqId }) => {
    assertSuperAdmin(session);
    if (request.method === 'GET') {
      sendJson(response, 200, await getAdminSiteContent(pool));
      return;
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method_not_allowed' });
      return;
    }
    const body = await readJsonBody(request);
    const result = await executeContentAction(pool, body);
    await recordAudit(pool, {
      id_usuario_admin: session.id_usuario_admin,
      acao: contentAuditAction(body.acao),
      entidade: 'conteudo_site',
      id_registro: result.conteudo?.id_conteudo_site || result.imagem?.id_conteudo_imagem || result.configuracao?.id_configuracao_site || null,
      sucesso: true,
      descricao_evento: 'Conteúdo institucional atualizado.',
      identificador_requisicao: reqId,
    });
    await notifySiteChanged(pool);
    sendJson(response, 200, { ok: true, ...result });
  });
}

export async function handleAdminSolicitacoes(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  await withAdmin(request, response, deps, async ({ pool, session, requestId: reqId }) => {
    assertSuperAdmin(session);
    if (request.method === 'GET') {
      const url = new URL(request.url || 'http://localhost/api/admin/solicitacoes', 'http://localhost');
      const solicitacoes = await listSolicitacoesEncomenda(pool, Object.fromEntries(url.searchParams.entries()));
      sendJson(response, 200, { solicitacoes });
      return;
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method_not_allowed' });
      return;
    }
    const body = await readJsonBody(request);
    const solicitacao = await updateSolicitacaoStatus(pool, body.id_solicitacao_encomenda || body.id, body.status_solicitacao || body.status);
    await recordAudit(pool, {
      id_usuario_admin: session.id_usuario_admin,
      acao: AUDIT_ACTIONS.ALTERAR_SOLICITACAO,
      entidade: 'solicitacao_encomenda',
      id_registro: solicitacao.id_solicitacao_encomenda,
      sucesso: true,
      descricao_evento: `Status ${solicitacao.status_solicitacao}.`,
      identificador_requisicao: reqId,
    });
    sendJson(response, 200, { ok: true, solicitacao });
  });
}

export async function handlePublicSiteContent(request, response, { getPool, logDatabaseError } = {}) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') {
    sendJson(response, 405, { error: 'method_not_allowed' });
    return;
  }
  try {
    sendJson(response, 200, await getPublicSiteContent(requirePool(getPool)));
  } catch (error) {
    if (typeof logDatabaseError === 'function') {
      logDatabaseError('[conteudo-site] request failed', error);
    }
    sendJson(response, 503, { error: 'content_unavailable' });
  }
}

export async function handlePublicEncomenda(request, response, { getPool, logDatabaseError } = {}) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') {
    sendJson(response, 405, { error: 'method_not_allowed' });
    return;
  }
  try {
    assertPublicFormRateLimit(request);
    const body = await readJsonBody(request);
    const solicitacao = await createSolicitacaoEncomenda(requirePool(getPool), body);
    sendJson(response, 200, { ok: true, solicitacao });
  } catch (error) {
    logRequestFailure(logDatabaseError, '[encomendas] request failed', error);
    sendError(response, error);
  }
}

function requestResource(request) {
  const queryValue = request?.query?.recurso || request?.query?.slug;
  if (typeof queryValue === 'string' && queryValue) return queryValue;
  const url = String(request?.url || '');
  if (url.includes('conteudo-site')) return 'conteudo-site';
  if (url.includes('/encomendas')) return 'encomendas';
  return '';
}

export async function handlePublicVenda(request, response, deps = {}) {
  if (requestResource(request) === 'encomendas') {
    await handlePublicEncomenda(request, response, deps);
    return;
  }
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') {
    sendJson(response, 405, { error: 'method_not_allowed' });
    return;
  }
  try {
    const body = await readJsonBody(request);
    const pool = requirePool(deps.getPool);
    const host = request?.headers?.host || request?.headers?.['x-forwarded-host'] || '';
    const empresaCtx = await resolveEmpresa(pool, {
      slug: body?.empresa_slug || body?.empresa || '',
      host: Array.isArray(host) ? host[0] : host,
    });
    const result = await captureVenda(pool, {
      ...body,
      id_empresa: empresaCtx.empresa.id_empresa,
    });
    if (result?.venda?.id_venda) {
      await linkVendaEmpresa(pool, result.venda.id_venda, empresaCtx.empresa.id_empresa);
    }
    sendJson(response, 200, { ok: true, ...result });
  } catch (error) {
    logRequestFailure(deps.logDatabaseError, '[vendas] request failed', error);
    sendError(response, error);
  }
}

export async function handlePublicPedido(request, response, deps = {}) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') {
    sendJson(response, 405, { error: 'method_not_allowed' });
    return;
  }
  try {
    assertPublicFormRateLimit(request, 'pedido-acompanhamento', { max: PEDIDO_TRACK_MAX_ATTEMPTS });
    const url = new URL(request.url || 'http://localhost/api/pedido', 'http://localhost');
    const pool = requirePool(deps.getPool);
    const host = request?.headers?.host || request?.headers?.['x-forwarded-host'] || '';
    const slug = url.searchParams.get('empresa')
      || url.searchParams.get('slug')
      || slugFromReferer(request.headers?.referer || request.headers?.Referer)
      || '';
    const empresaCtx = await resolveEmpresa(pool, {
      slug,
      host: Array.isArray(host) ? host[0] : host,
    });
    const result = await getPedidoAcompanhamento(pool, {
      numero_pedido: url.searchParams.get('numero') || url.searchParams.get('numero_pedido'),
      telefone: url.searchParams.get('telefone') || url.searchParams.get('whatsapp'),
      id_empresa: empresaCtx.empresa.id_empresa,
    });
    // Sana órfãos encontrados: garante vínculo para o próximo avanço no admin.
    try {
      if (result?.venda?.id_venda) {
        await linkVendaEmpresa(pool, result.venda.id_venda, empresaCtx.empresa.id_empresa);
      }
      if (Array.isArray(result?.pedidos)) {
        for (const item of result.pedidos) {
          if (item?.venda?.id_venda) {
            await linkVendaEmpresa(pool, item.venda.id_venda, empresaCtx.empresa.id_empresa);
          }
        }
      }
    } catch {
      // best-effort: não derruba a consulta
    }
    sendJson(response, 200, { ok: true, ...result });
  } catch (error) {
    logRequestFailure(deps.logDatabaseError, '[pedido] request failed', error);
    sendError(response, error);
  }
}

export async function handleCatalogRevision(request, response, { getPool, logDatabaseError } = {}) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') {
    sendJson(response, 405, { error: 'method_not_allowed' });
    return;
  }
  try {
    const pool = requirePool(getPool);
    await applyDueJobsIfNeeded(pool);
    sendJson(response, 200, await getCatalogRevision(pool));
  } catch (error) {
    if (typeof logDatabaseError === 'function') {
      logDatabaseError('[catalog-revisao] request failed', error);
    }
    sendJson(response, 503, { error: 'catalog_unavailable' });
  }
}

export async function handlePublicCatalog(request, response, deps = {}) {
  if (requestResource(request) === 'conteudo-site') {
    await handlePublicSiteContent(request, response, deps);
    return;
  }
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') {
    sendJson(response, 405, { error: 'method_not_allowed' });
    return;
  }
  try {
    const pool = requirePool(deps.getPool);
    await applyDueJobsIfNeeded(pool);
    const url = new URL(request.url || 'http://localhost/api/catalogo', 'http://localhost');
    const host = request?.headers?.host || request?.headers?.['x-forwarded-host'] || '';
    const empresaCtx = await resolveEmpresa(pool, {
      slug: url.searchParams.get('empresa') || url.searchParams.get('slug') || '',
      host: Array.isArray(host) ? host[0] : host,
    });
    sendJson(response, 200, await getCatalogPayload(pool, { idEmpresa: empresaCtx.empresa.id_empresa }));
  } catch (error) {
    if (typeof deps.logDatabaseError === 'function') {
      deps.logDatabaseError('[catalog-api] database request failed', error);
    }
    sendJson(response, 503, { error: 'catalog_unavailable' });
  }
}

function secretsMatch(provided, expected) {
  if (!expected) return false;
  const a = Buffer.from(String(provided || ''));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length) {
    crypto.timingSafeEqual(b, b);
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function assertInternalSecret(request) {
  const internal = String(process.env.INTERNAL_JOB_SECRET || '').trim();
  const cron = String(process.env.CRON_SECRET || '').trim();
  if (!internal && !cron) {
    throw new AdminError(500, 'internal_error', 'Job interno não configurado.');
  }
  const provided = String(
    request?.headers?.['x-internal-job-secret']
    || String(request?.headers?.authorization || '').replace(/^Bearer\s+/i, ''),
  ).trim();
  if (secretsMatch(provided, internal) || secretsMatch(provided, cron)) {
    return;
  }
  throw new AdminError(401, 'unauthorized', 'Não autorizado.');
}

export async function handleProcessScheduledChanges(request, response, { getPool, logDatabaseError } = {}) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST' && request.method !== 'GET') {
    sendJson(response, 405, { error: 'method_not_allowed' });
    return;
  }
  try {
    assertInternalSecret(request);
    const results = await processDueScheduledChanges(requirePool(getPool));
    if (results.some((item) => item.status === 'APLICADA')) {
      await notifyCatalogChanged(requirePool(getPool));
    }
    sendJson(response, 200, { ok: true, results });
  } catch (error) {
    if (typeof logDatabaseError === 'function') {
      logDatabaseError('[jobs] scheduled changes failed', error);
    }
    sendError(response, error);
  }
}

export async function handleProcessPublications(request, response, { getPool, logDatabaseError } = {}) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST' && request.method !== 'GET') {
    sendJson(response, 405, { error: 'method_not_allowed' });
    return;
  }
  try {
    assertInternalSecret(request);
    const result = await processDuePublications(requirePool(getPool));
    sendJson(response, 200, { ok: true, ...result });
  } catch (error) {
    if (typeof logDatabaseError === 'function') {
      logDatabaseError('[jobs] publications failed', error);
    }
    sendError(response, error);
  }
}
