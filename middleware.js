/**
 * Multi-tenant + marketing:
 * - cardapio.pedidoprime.com.br → sistema de cardápio (/produtos)
 * - /landing → landing de marketing PedidoPrime (/pedido-prime) no MESMO host
 *   (antes ia para o cardápio de produção, inclusive a partir da homologação)
 * - Domínios de loja: / → /produtos
 */
export const config = {
  matcher: [
    '/',
    '/index',
    '/index.html',
    '/landing',
    '/landing.html',
    '/produtos',
    '/produtos.html',
    '/carrinho',
    '/carrinho.html',
    '/acompanhar',
    '/acompanhar.html',
  ],
};

const PLATFORM_HOSTS = new Set([
  'amanteigadoslivia.vercel.app',
  'localhost',
  '127.0.0.1',
]);

export const CARDAPIO_HOST = 'cardapio.pedidoprime.com.br';
export const CARDAPIO_URL = `https://${CARDAPIO_HOST}/`;
export const LANDING_PATH = '/pedido-prime';

export function requestHost(request) {
  return String(request.headers.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, '');
}

export function isRootPath(path) {
  return path === '/' || path === '/index' || path === '/index.html';
}

export function isLegacyLandingPath(path) {
  return path === '/landing' || path === '/landing.html';
}

/**
 * Decide o redirect. Retorna null quando o middleware não deve interferir.
 * - { pathname, status } redirect no mesmo host
 * - { url, status } redirect absoluto
 */
export function resolveMiddlewareRedirect({ host, path } = {}) {
  const h = String(host || '').toLowerCase();
  const p = String(path || '') || '/';

  // /landing abre a landing de marketing no próprio host (homologação continua na homologação).
  // 307 (temporário): o navegador não memoriza o destino, então dá para mudar a rota depois.
  if (isLegacyLandingPath(p)) {
    return { pathname: LANDING_PATH, status: 307 };
  }

  if (h === CARDAPIO_HOST) {
    // Entrada canônica abre o sistema de produtos.
    if (isRootPath(p)) {
      return { pathname: '/produtos', status: 307 };
    }
    return null;
  }

  if (!h || PLATFORM_HOSTS.has(h) || h.endsWith('.vercel.app')) {
    return null;
  }

  if (isRootPath(p)) {
    return { pathname: '/produtos', status: 307 };
  }

  return null;
}

export default function middleware(request) {
  const host = requestHost(request);
  const url = new URL(request.url);
  const decision = resolveMiddlewareRedirect({ host, path: url.pathname });
  if (!decision) return;

  if (decision.url) {
    return Response.redirect(decision.url, decision.status || 308);
  }

  url.pathname = decision.pathname;
  return Response.redirect(url, decision.status || 307);
}
