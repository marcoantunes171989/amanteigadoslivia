import { getPool, logDatabaseError } from './catalogo.js';
import {
  handleAdminAlteracoes,
  handleAdminAuditoria,
  handleAdminCatalog,
  handleAdminConteudo,
  handleAdminEmpresa,
  handleAdminLogin,
  handleAdminLogout,
  handleAdminPublicacoes,
  handleAdminRelatorios,
  handleAdminSolicitacoes,
  handleAdminSessao,
  handleAdminUploadBin,
  handleAdminUploadUrl,
  handleAdminUsuarios,
  handleAdminVendas,
} from '../backend/src/admin-http.js';
import { getProdReadiness } from '../backend/src/prod-readiness.js';
import { createVercelReleaseClient } from '../backend/src/vercel-release.js';

export const ADMIN_ROUTES = {
  login: handleAdminLogin,
  logout: handleAdminLogout,
  sessao: handleAdminSessao,
  catalogo: handleAdminCatalog,
  vendas: handleAdminVendas,
  relatorios: handleAdminRelatorios,
  auditoria: handleAdminAuditoria,
  usuarios: handleAdminUsuarios,
  'alteracoes-agendadas': handleAdminAlteracoes,
  publicacoes: handleAdminPublicacoes,
  'imagens/upload-url': handleAdminUploadUrl,
  'imagens/bin': handleAdminUploadBin,
  conteudo: handleAdminConteudo,
  solicitacoes: handleAdminSolicitacoes,
  empresa: handleAdminEmpresa,
};

function firstQueryValue(value) {
  if (Array.isArray(value)) return value.filter(Boolean).join('/');
  if (typeof value === 'string' && value.trim()) {
    return value.replace(/^\/+|\/+$/g, '');
  }
  return '';
}

export function adminPathFromRequest(request) {
  const fromQuery = firstQueryValue(request?.query?.slug)
    || firstQueryValue(request?.query?.path);
  const raw = fromQuery || (() => {
    const url = String(request?.url || '');
    const match = url.match(/\/api\/admin\/([^?]+)/);
    return match ? match[1].replace(/\/+$/, '') : '';
  })();
  // /imagens/bin/:id → mesma rota de upload binário
  if (/^imagens\/bin(?:\/|$)/.test(raw)) return 'imagens/bin';
  return raw;
}

// Readiness PROD e cliente de release vem SEMPRE do servidor, avaliados por requisicao.
// Nada disso le body/query/header. `deps` explicitos (testes) tem precedencia.
export function withServerReleaseDeps(deps = {}, env = process.env) {
  const readiness = getProdReadiness(env);
  return {
    ...deps,
    prodDatabaseReady: deps.prodDatabaseReady ?? readiness.prodDatabaseReady,
    prodEnvReady: deps.prodEnvReady ?? readiness.prodEnvReady,
    // Fail-closed: sem PROMOCAO_PROD_HABILITADA=true / config completa, o cliente nao faz fetch.
    vercelReleaseClient: deps.vercelReleaseClient ?? createVercelReleaseClient({ env }),
  };
}

export function createAdminHandler(deps = { getPool, logDatabaseError }) {
  return async function handler(request, response) {
    const pathName = adminPathFromRequest(request);
    const route = Object.hasOwn(ADMIN_ROUTES, pathName) ? ADMIN_ROUTES[pathName] : null;
    if (!route) {
      response.statusCode = 404;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify({ error: 'not_found' }));
      return;
    }
    await route(request, response, withServerReleaseDeps(deps));
  };
}

export default createAdminHandler();
