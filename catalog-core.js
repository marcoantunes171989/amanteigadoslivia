// ===================== CATALOG CORE (FASE 4A.1) =====================
// Camada de regras puras do catálogo — SEM DOM. Responsabilidade única:
// resolver a fonte de dados atual (GET /api/catalogo em HOMOLOG) e
// expor preço/quantidade/lookup de produto como funções puras, para que
// produtos.js e carrinho.js nunca dupliquem essas regras
// (ver docs/cart-spec.md, seções 24-26).
//
// Nunca deve conter: document, createElement, querySelector,
// getElementById, innerHTML, textContent, replaceChildren,
// addEventListener, classes CSS, toast, badge ou qualquer renderização.
//
// Carregar este script ANTES de cart.js e produtos.js (ver produtos.html).
(function () {
  'use strict';

  // ---- Fonte de dados ----
  // O snapshot síncrono de window.CATALOG_DATA permanece como fallback
  // defensivo. A tela de HOMOLOG chama loadFromApi() e só então renderiza.
  // Se a API falhar, o chamador deve exibir indisponibilidade — nunca
  // substituir silenciosamente por dados fake.
  function emptyCatalogSource() {
    return { mode: null, categories: [], products: [] };
  }

  function applyCatalogSource(source) {
    if (!source || typeof source !== 'object') {
      CATALOG_SOURCE = emptyCatalogSource();
      return CATALOG_SOURCE;
    }
    CATALOG_SOURCE = {
      mode: typeof source.mode === 'string' ? source.mode : null,
      categories: Array.isArray(source.categories) ? source.categories : [],
      products: Array.isArray(source.products) ? source.products : [],
    };
    return CATALOG_SOURCE;
  }

  function currentEmpresaSlug() {
    try {
      const fromTheme = window.AmanteigadosStorefrontTheme?.empresaSlug;
      if (fromTheme) return String(fromTheme);
      const params = new URLSearchParams(window.location.search);
      const fromQuery = params.get('empresa') || params.get('slug');
      if (fromQuery) return fromQuery;
      const match = String(window.location.pathname || '').match(/^\/loja\/([a-z0-9-]+)(?:\/|$)/i);
      if (match) return match[1];
      // Domínio próprio: sem slug no path — a API resolve pelo Host.
      return '';
    } catch {
      return '';
    }
  }

  /** Loja/tenant (subdomínio ou /loja/{slug}): nunca pintar o demo da Amanteigados. */
  function isTenantStorefrontContext() {
    try {
      const slug = currentEmpresaSlug();
      if (slug && slug !== 'amanteigados-livia') return true;
      const host = String(location.hostname || '').toLowerCase();
      if (!host || host === 'localhost' || host === '127.0.0.1') return false;
      if (host === 'amanteigadoslivia.vercel.app' || host.endsWith('.vercel.app')) {
        return Boolean(slug && slug !== 'amanteigados-livia');
      }
      // Domínio próprio / subdomínio pedidoprime = loja.
      return true;
    } catch {
      return false;
    }
  }

  function loadCatalogSource() {
    const data = (typeof window !== 'undefined' && window.CATALOG_DATA) || null;
    if (data?.mode === 'demo' && isTenantStorefrontContext()) {
      return applyCatalogSource(null);
    }
    return applyCatalogSource(data);
  }

  let CATALOG_SOURCE = emptyCatalogSource();
  loadCatalogSource();

  const CATALOG_CACHE_PREFIX = 'amanteigados_catalogo_live_v2:';

  function catalogCacheKey(slug = currentEmpresaSlug()) {
    const host = (typeof location !== 'undefined' && location.hostname) || 'local';
    return `${CATALOG_CACHE_PREFIX}${slug || host}`;
  }

  function readLiveCache() {
    try {
      const raw = window.localStorage.getItem(catalogCacheKey());
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.payload?.mode !== 'live' || !Array.isArray(parsed.payload.products)) return null;
      if (parsed.empresaSlug && parsed.empresaSlug !== currentEmpresaSlug()) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function writeLiveCache(data) {
    if (!data || data.mode !== 'live') return;
    try {
      const slug = currentEmpresaSlug();
      window.localStorage.setItem(catalogCacheKey(slug), JSON.stringify({
        empresaSlug: slug,
        payload: {
          mode: 'live',
          categories: data.categories,
          products: data.products,
          revisao_catalogo: data.revisao_catalogo || null,
        },
        timestamp: Date.now(),
        revision: data.revisao_catalogo || null,
      }));
    } catch {
      // cache visual é best-effort
    }
  }

  function hydrateFromCache() {
    const cached = readLiveCache();
    if (!cached?.payload) return null;
    applyCatalogSource(cached.payload);
    if (typeof window !== 'undefined') {
      window.CATALOG_DATA = cached.payload;
    }
    return cached;
  }

  // Busca antecipada iniciada no <head> da página (window.__catalogoPrefetch): usada uma única vez,
  // só quando a URL for a mesma. Assim o cardápio não espera CSS e scripts para começar a carregar.
  function takePrefetched(url) {
    try {
      const pre = window.__catalogoPrefetch;
      if (!pre || pre.url !== url || !pre.promise) return null;
      window.__catalogoPrefetch = null;
      return pre.promise;
    } catch {
      return null;
    }
  }

  async function loadFromApi() {
    const slug = currentEmpresaSlug();
    const url = slug ? `/api/catalogo?empresa=${encodeURIComponent(slug)}` : '/api/catalogo';
    let response = null;
    const prefetched = takePrefetched(url);
    if (prefetched) {
      try { response = await prefetched; } catch { response = null; }
    }
    if (!response) {
      response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
    }
    if (!response.ok) {
      if (!CATALOG_SOURCE.products.length) applyCatalogSource(null);
      throw new Error('catalog_unavailable');
    }
    let data;
    try {
      data = await response.json();
    } catch {
      if (!CATALOG_SOURCE.products.length) applyCatalogSource(null);
      throw new Error('catalog_unavailable');
    }
    applyCatalogSource(data);
    writeLiveCache(data);
    if (typeof window !== 'undefined') {
      window.CATALOG_DATA = data;
      window.dispatchEvent(new CustomEvent('amanteigados:catalogo-atualizado', { detail: CATALOG_SOURCE }));
    }
    return CATALOG_SOURCE;
  }

  function getMode() {
    return CATALOG_SOURCE.mode;
  }
  function getCategories() {
    return CATALOG_SOURCE.categories;
  }
  function getProducts() {
    return CATALOG_SOURCE.products;
  }
  // Regra única de id válido (Fase 4A.1.1) — string não vazia (após trim)
  // ou number finito. Nunca converte tipo (1 !== '1'); string em branco
  // ('   ') é inválida. Reaproveitada por getProductById() e
  // isUsableProduct() para nunca haver dois critérios divergentes de id
  // entre catalog-core.js e cart.js.
  function isValidProductId(productId) {
    if (typeof productId === 'string') return productId.trim() !== '';
    if (typeof productId === 'number') return Number.isFinite(productId);
    return false;
  }

  function getProductById(productId) {
    if (!isValidProductId(productId)) return null;
    return CATALOG_SOURCE.products.find((p) => p && p.id === productId) || null;
  }

  // ---- Preço ----
  const priceFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

  // 0 é preço válido — nunca tratar como "sem preço".
  function isValidPrice(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0;
  }

  function formatPrice(value) {
    return isValidPrice(value) ? priceFormatter.format(value) : null;
  }

  // Preço efetivamente cobrado: o promocional só é válido quando existe um
  // preço-base válido E o promocional é estritamente menor que ele — nunca
  // interpreta promotionalPrice isolado (sem price) como promoção real.
  function getEffectivePrice(product) {
    const regular = product.price;
    const promo = product.promotionalPrice;
    if (isValidPrice(regular) && isValidPrice(promo) && promo < regular) {
      return promo;
    }
    if (isValidPrice(regular)) {
      return regular;
    }
    return null;
  }

  // ---- Quantidade — helpers básicos (defaults técnicos, sem validar comercialmente) ----
  function getQuantityMin(product) {
    return Number.isInteger(product?.minQuantity) && product.minQuantity > 0 ? product.minQuantity : 1;
  }
  function getQuantityStep(product) {
    return Number.isInteger(product?.quantityStep) && product.quantityStep > 0 ? product.quantityStep : 1;
  }
  function getQuantityMax(product) {
    return Number.isInteger(product?.maxQuantity) && product.maxQuantity > 0 ? product.maxQuantity : null;
  }
  function clampQuantity(product, value) {
    const min = getQuantityMin(product);
    const max = getQuantityMax(product);
    let v = value;
    if (v < min) v = min;
    if (max !== null && v > max) v = max;
    return v;
  }

  // ---- Consistência comercial de quantidade (Fase 4A.0.2 / 4A.1) ----
  // Diferente de getQuantityMin/Step/Max acima (que sempre caem para um
  // default técnico quando o campo está ausente/inválido): aqui um campo
  // EXPLICITAMENTE preenchido porém inválido reprova o produto, em vez de
  // ser mascarado silenciosamente pelo default.
  function isConsistentQuantityRange(product) {
    const rawMin = product?.minQuantity;
    const rawStep = product?.quantityStep;
    const rawMax = product?.maxQuantity;

    if (rawMin !== null && rawMin !== undefined) {
      if (!Number.isInteger(rawMin) || rawMin <= 0) return false;
    }
    if (rawStep !== null && rawStep !== undefined) {
      if (!Number.isInteger(rawStep) || rawStep <= 0) return false;
    }

    const min = getQuantityMin(product);
    const step = getQuantityStep(product);

    if (rawMax !== null && rawMax !== undefined) {
      if (!Number.isInteger(rawMax) || rawMax < min) return false;
      if ((rawMax - min) % step !== 0) return false;
    }
    return true;
  }

  // Uma quantidade só está "na grade" quando é um inteiro positivo válido
  // E o produto tem configuração de quantidade comercialmente consistente
  // E ela pertence exatamente a min + n*step (dentro de max, se existir).
  function isQuantityOnGrid(product, quantity) {
    if (typeof quantity !== 'number' || !Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity <= 0) {
      return false;
    }
    if (!isConsistentQuantityRange(product)) return false;
    const min = getQuantityMin(product);
    const step = getQuantityStep(product);
    const max = getQuantityMax(product);
    if (quantity < min) return false;
    if ((quantity - min) % step !== 0) return false;
    if (max !== null && quantity > max) return false;
    return true;
  }

  // Normalização para OPERAÇÕES INTERNAS CONTROLADAS apenas (addItem,
  // updateItem, merge) — nunca para "consertar" um valor lido do storage
  // (ver docs/cart-spec.md, seção 13: sanitizeCart() valida e remove,
  // nunca normaliza). Convenção de arredondamento: Math.round() nativo do
  // JS (.5 arredonda para cima).
  function normalizeQuantityToGrid(product, rawQuantity) {
    if (
      typeof rawQuantity !== 'number' ||
      !Number.isFinite(rawQuantity) ||
      !Number.isInteger(rawQuantity) ||
      rawQuantity <= 0
    ) {
      return null;
    }
    if (!isConsistentQuantityRange(product)) return null;

    const min = getQuantityMin(product);
    const step = getQuantityStep(product);
    const max = getQuantityMax(product);

    let n = Math.round((rawQuantity - min) / step);
    if (n < 0) n = 0;
    let normalized = min + n * step;
    if (max !== null && normalized > max) normalized = max;

    // Falha defensiva: o resultado precisa pertencer à grade antes de
    // ser devolvido (nunca inventar uma quantidade fora dela).
    return isQuantityOnGrid(product, normalized) ? normalized : null;
  }

  // ---- Produto utilizável pelo carrinho (docs/cart-spec.md, seção 9) ----
  // Não exige pricingMode (não implementado).
  function isUsableProduct(product) {
    if (!product || typeof product !== 'object') return false;
    if (!isValidProductId(product.id)) return false;
    if (product.active !== true) return false;
    if (!isValidPrice(getEffectivePrice(product))) return false;
    if (!isConsistentQuantityRange(product)) return false;
    return true;
  }

  const AmanteigadosCatalog = {
    loadFromApi,
    hydrateFromCache,
    getMode,
    getCategories,
    getProducts,
    getProductById,
    isValidProductId,

    isValidPrice,
    formatPrice,
    getEffectivePrice,

    getQuantityMin,
    getQuantityStep,
    getQuantityMax,
    clampQuantity,

    isConsistentQuantityRange,
    isQuantityOnGrid,
    normalizeQuantityToGrid,
    isUsableProduct,
  };

  window.AmanteigadosCatalog = Object.freeze(AmanteigadosCatalog);
})();
