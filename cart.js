(function () {
  'use strict';

  const CART_VERSION = 1;
  const DEFAULT_STORE = 'amanteigados-livia';

  /** Slug da loja pela URL (/loja/{slug}/... ou ?empresa=). Vazio na loja padrão e em subdomínios. */
  function storeSlugFromLocation() {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromQuery = params.get('empresa') || params.get('slug');
      if (fromQuery) return String(fromQuery).toLowerCase();
      const match = String(window.location.pathname || '').match(/^\/loja\/([a-z0-9-]+)(?:\/|$)/i);
      return match ? match[1].toLowerCase() : '';
    } catch {
      return '';
    }
  }

  // Cada loja tem o seu carrinho: lojas em /loja/{slug} no mesmo domínio não misturam itens.
  // A loja padrão mantém a chave antiga, então os carrinhos já existentes continuam valendo.
  const STORE_SLUG = storeSlugFromLocation();
  const STORAGE_KEY = STORE_SLUG && STORE_SLUG !== DEFAULT_STORE
    ? `amanteigados_carrinho_v1:${STORE_SLUG}`
    : 'amanteigados_carrinho_v1';
  const LEGACY_KEY = 'amanteigadosLivia.demoCart.v1';

  let memoryCart = { version: CART_VERSION, items: [] };
  let storageDisabled = false;

  function emptyCart() {
    return { version: CART_VERSION, items: [] };
  }

  /** Opções escolhidas (ponto da carne, adicionais): só campos conhecidos, preço em centavos inteiros. */
  function cleanOptions(list) {
    if (!Array.isArray(list)) return [];
    return list
      .map((o) => ({
        g: String(o?.g ?? ''),
        i: String(o?.i ?? ''),
        gt: String(o?.gt ?? '').slice(0, 60),
        n: String(o?.n ?? '').slice(0, 60),
        p: Number.isInteger(o?.p) && o.p >= 0 ? o.p : 0,
      }))
      .filter((o) => o.g && o.i && o.n);
  }

  function cleanNote(note) {
    return String(note ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
  }

  /** Mesma loja + mesmo produto + mesmas opções/observação = mesma linha da sacola. */
  function lineKeyOf(productId, options, note) {
    const sig = options.map((o) => `${o.g}:${o.i}`).sort().join(',');
    const n = cleanNote(note);
    return sig || n ? `${productId}#${sig}#${n}` : String(productId);
  }

  function extrasCents(options) {
    return (options || []).reduce((sum, o) => sum + (Number.isInteger(o.p) ? o.p : 0), 0);
  }

  function cloneCart(cart) {
    return {
      version: CART_VERSION,
      items: (cart.items || []).map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        name: item.name || null,
        image: item.image || null,
        unitPrice: item.unitPrice ?? null,
        options: cleanOptions(item.options),
        note: cleanNote(item.note),
        lineKey: item.lineKey || lineKeyOf(item.productId, cleanOptions(item.options), item.note),
      })),
    };
  }

  function isValidId(productId) {
    if (typeof productId === 'string') return productId.trim() !== '';
    if (typeof productId === 'number') return Number.isFinite(productId);
    return false;
  }

  function isValidQty(quantity) {
    return Number.isInteger(quantity) && quantity > 0;
  }

  function migrate(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return emptyCart();
    const seen = new Set();
    const items = [];
    for (const rawItem of raw.items) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const productId = rawItem.productId ?? rawItem.id_produto ?? rawItem.id;
      const quantity = rawItem.quantity ?? rawItem.quantidade;
      const options = cleanOptions(rawItem.options);
      const note = cleanNote(rawItem.note);
      const lineKey = lineKeyOf(productId, options, note);
      if (!isValidId(productId) || !isValidQty(quantity) || seen.has(lineKey)) continue;
      seen.add(lineKey);
      items.push({
        productId,
        quantity,
        name: typeof rawItem.name === 'string' ? rawItem.name : null,
        image: typeof rawItem.image === 'string' ? rawItem.image : null,
        unitPrice: Number.isFinite(rawItem.unitPrice) ? rawItem.unitPrice : null,
        options,
        note,
        lineKey,
      });
    }
    return { version: CART_VERSION, items };
  }

  function readStore(store, key) {
    if (storageDisabled || !store) return undefined;
    try { return store.getItem(key); } catch { storageDisabled = true; return undefined; }
  }

  function writeStore(store, key, value) {
    if (storageDisabled || !store) return;
    try { store.setItem(key, JSON.stringify(value)); } catch { storageDisabled = true; }
  }

  function removeStore(store, key) {
    if (storageDisabled || !store) return;
    try { store.removeItem(key); } catch { storageDisabled = true; }
  }

  function updateBadges() {
    const count = memoryCart.items.reduce((sum, item) => sum + item.quantity, 0);
    document.querySelectorAll('.js-cart-count').forEach((badge) => {
      badge.hidden = count <= 0;
      badge.textContent = String(count);
    });
    document.querySelectorAll('.cart-shortcut').forEach((el) => {
      el.setAttribute('aria-label', count === 1 ? 'Carrinho, 1 item' : `Carrinho, ${count} itens`);
    });
  }

  function persist(cart) {
    memoryCart = cloneCart(cart);
    writeStore(window.localStorage, STORAGE_KEY, memoryCart);
    emit();
    return cloneCart(memoryCart);
  }

  function loadCart() {
    const current = readStore(window.localStorage, STORAGE_KEY);
    if (typeof current === 'string' && current) {
      try {
        memoryCart = migrate(JSON.parse(current));
        return cloneCart(memoryCart);
      } catch {
        removeStore(window.localStorage, STORAGE_KEY);
      }
    }
    const legacy = readStore(window.sessionStorage, LEGACY_KEY);
    if (typeof legacy === 'string' && legacy) {
      try {
        memoryCart = migrate(JSON.parse(legacy));
        persist(memoryCart);
        removeStore(window.sessionStorage, LEGACY_KEY);
        return cloneCart(memoryCart);
      } catch {
        removeStore(window.sessionStorage, LEGACY_KEY);
      }
    }
    memoryCart = migrate(memoryCart);
    return cloneCart(memoryCart);
  }

  function catalog() {
    return window.AmanteigadosCatalog || null;
  }

  function snapshot(productId) {
    const Catalog = catalog();
    const product = Catalog?.getProductById?.(productId) || null;
    if (!product) return null;
    const unitPrice = Catalog.getEffectivePrice?.(product);
    return {
      name: product.name || null,
      image: product.image || null,
      unitPrice: Number.isFinite(unitPrice) ? unitPrice : null,
      product,
    };
  }

  function getCartItems() {
    return loadCart().items.map((item) => {
      const snap = snapshot(item.productId);
      const currentPrice = snap?.unitPrice;
      const extras = extrasCents(item.options);
      // item.unitPrice guardado já inclui os extras; o preço do catálogo (vigente) não.
      const basePrice = Number.isFinite(currentPrice)
        ? currentPrice
        : Math.max(0, ((item.unitPrice ?? 0) * 100 - extras) / 100);
      const unitPrice = Math.round(basePrice * 100 + extras) / 100;
      return {
        productId: item.productId,
        lineKey: item.lineKey,
        options: item.options,
        note: item.note,
        extrasUnit: extras / 100,
        baseUnitPrice: basePrice,
        quantity: item.quantity,
        name: snap?.name || item.name || 'Produto',
        image: snap?.image || item.image || null,
        unitPrice,
        effectivePrice: unitPrice,
        subtotal: Math.round(unitPrice * 100) * item.quantity / 100,
        priceChanged: Number.isFinite(item.unitPrice) && Number.isFinite(currentPrice) && item.unitPrice !== unitPrice,
        product: snap?.product || {
          id: item.productId,
          name: item.name || 'Produto',
          image: item.image,
          price: item.unitPrice,
          demo: false,
        },
      };
    });
  }

  function publicCart() {
    const items = getCartItems();
    const total = items.reduce((sum, item) => sum + Math.round(item.subtotal * 100), 0) / 100;
    return { items, count: items.reduce((sum, item) => sum + item.quantity, 0), total, subtotal: total };
  }

  function addItem(productId, quantity, extras) {
    if (!isValidId(productId)) return { ok: false, reason: 'invalid-product' };
    if (!isValidQty(quantity)) return { ok: false, reason: 'invalid-quantity' };
    const Catalog = catalog();
    const snap = snapshot(productId);
    if (Catalog?.isUsableProduct && snap?.product && !Catalog.isUsableProduct(snap.product)) {
      return { ok: false, reason: 'invalid-product' };
    }
    const options = cleanOptions(extras?.options);
    const note = cleanNote(extras?.note);
    const lineKey = lineKeyOf(productId, options, note);
    const unitWithExtras = Number.isFinite(snap?.unitPrice)
      ? Math.round(snap.unitPrice * 100 + extrasCents(options)) / 100
      : null;
    const cart = loadCart();
    const existing = cart.items.find((item) => item.lineKey === lineKey);
    if (existing) {
      existing.quantity += quantity;
      if (snap) {
        existing.name = snap.name;
        existing.image = snap.image;
        existing.unitPrice = unitWithExtras;
      }
    } else {
      cart.items.push({
        productId,
        quantity,
        name: snap?.name || null,
        image: snap?.image || null,
        unitPrice: unitWithExtras,
        options,
        note,
        lineKey,
      });
    }
    persist(cart);
    return { ok: true, cart: publicCart() };
  }

  function updateItem(productId, quantity) {
    if (!isValidQty(quantity)) return { ok: false, reason: 'invalid-quantity' };
    const cart = loadCart();
    const existing = cart.items.find((item) => String(item.lineKey) === String(productId));
    if (!existing) return { ok: false, reason: 'item-not-found' };
    existing.quantity = quantity;
    persist(cart);
    return { ok: true, cart: publicCart() };
  }

  function removeItem(productId) {
    const cart = loadCart();
    cart.items = cart.items.filter((item) => String(item.lineKey) !== String(productId));
    persist(cart);
    return { ok: true, cart: publicCart() };
  }

  function clearCart() {
    persist(emptyCart());
    return { ok: true, cart: publicCart() };
  }

  function emit() {
    if (typeof window === 'undefined') return;
    updateBadges();
    window.dispatchEvent(new CustomEvent('amanteigados:carrinho-atualizado', { detail: publicCart() }));
  }

  const api = {
    loadCart,
    getCartItems,
    addItem,
    updateItem,
    updateQuantity: updateItem,
    removeItem,
    clearCart,
    clear: clearCart,
    getCartCount() { return publicCart().count; },
    getCount() { return publicCart().count; },
    getCartSubtotal() { return publicCart().total; },
    getTotal() { return publicCart().total; },
    getItems: getCartItems,
  };

  window.AmanteigadosCart = Object.freeze(api);
  window.CartStore = window.AmanteigadosCart;
  loadCart();
  updateBadges();
})();
