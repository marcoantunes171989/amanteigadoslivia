(function () {
  'use strict';

  /** Imagem neutra quando o produto não tem foto (vale para qualquer loja e caminho, inclusive /loja/{slug}). */
  const FALLBACK_IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="28" fill="none" stroke="#a8927a" stroke-width="5"/><circle cx="60" cy="60" r="13" fill="#a8927a"/></svg>',
  );

  const Catalog = window.AmanteigadosCatalog;
  const Cart = window.AmanteigadosCart;
  if (!Catalog || !Cart) return;

  const els = {
    title: document.getElementById('pedidoTitle'),
    count: document.getElementById('pedidoCount'),
    discountRow: document.getElementById('cartDiscountRow'),
    discountValue: document.getElementById('cartDiscountValue'),
    deliveryValue: document.getElementById('cartDeliveryValue'),
    suggest: document.getElementById('cartSuggest'),
    suggestList: document.getElementById('cartSuggestList'),
    modoHint: document.getElementById('modoHint'),
    modoButtons: Array.from(document.querySelectorAll('.sacola-modo [data-modo]')),
    unavailable: document.getElementById('cartUnavailableState'),
    empty: document.getElementById('cartEmptyState'),
    layout: document.getElementById('cartLayout'),
    list: document.getElementById('cartItemsList'),
    subtotalLabel: document.getElementById('subtotalLabel'),
    subtotal: document.getElementById('cartSubtotalValue'),
    total: document.getElementById('cartTotalValue'),
    form: document.getElementById('checkoutForm'),
    name: document.getElementById('checkoutName'),
    phone: document.getElementById('checkoutPhone'),
    modality: document.getElementById('checkoutModality'),
    addressField: document.getElementById('addressField'),
    address: document.getElementById('checkoutAddress'),
    submit: document.getElementById('checkoutBtn'),
    message: document.getElementById('checkoutMessage'),
    live: document.getElementById('cartLiveRegion'),
  };

  let submitting = false;
  let lastWhatsAppUrl = null;

  function announce(text) {
    if (els.live) els.live.textContent = text;
  }

  function showMessage(text, tone) {
    if (!els.message) return;
    els.message.hidden = !text;
    els.message.textContent = text || '';
    els.message.dataset.tone = tone || '';
  }

  function weightLabel(product) {
    if (!product) return '';
    const parts = [];
    if (product.weight) parts.push(product.weight);
    if (product.unit) parts.push(product.unit);
    return parts.join(' ');
  }

  function formatPedidoNumber(venda) {
    if (venda?.numero_pedido != null && Number.isFinite(Number(venda.numero_pedido))) {
      return String(Number(venda.numero_pedido));
    }
    return null;
  }

  function currentEmpresaSlug() {
    try {
      const fromTheme = window.AmanteigadosStorefrontTheme?.empresaSlug;
      if (fromTheme) return String(fromTheme);
      const fromQuery = new URLSearchParams(window.location.search).get('empresa')
        || new URLSearchParams(window.location.search).get('slug');
      if (fromQuery) return String(fromQuery).toLowerCase();
      const match = String(window.location.pathname || '').match(/^\/loja\/([a-z0-9-]+)(?:\/|$)/i);
      return match ? match[1].toLowerCase() : '';
    } catch {
      return '';
    }
  }

  function statusPedidoUrl(venda, telefoneDigits) {
    const base = `${window.location.origin}/acompanhar`;
    const params = new URLSearchParams();
    const numero = formatPedidoNumber(venda);
    if (numero) params.set('numero', numero);
    let phone = String(telefoneDigits || venda?.telefone_cliente || '').replace(/\D/g, '');
    if (phone.startsWith('55') && phone.length >= 12) phone = phone.slice(2);
    if (phone) params.set('telefone', phone);
    const empresa = currentEmpresaSlug();
    if (empresa) params.set('empresa', empresa);
    const query = params.toString();
    return query ? `${base}?${query}` : base;
  }

  function buildWhatsAppMessage({ venda, items, total, nome, modalidade, endereco, telefoneDigits }) {
    const pedido = formatPedidoNumber(venda) || '—';
    const statusUrl = statusPedidoUrl(venda, telefoneDigits);
    const lines = [
      `🍪 *${window.AmanteigadosStorefrontTheme?.nomeExibicao || window.AmanteigadosStorefrontConfig?.nomeExibicao || 'Amanteigados Lívia'}*`,
      '',
      `Olá${nome ? `, *${nome}*` : ''}! Seu pedido está *EM PREPARAÇÃO!* ⏳`,
      '',
      `📦 *Pedido Nº ${pedido}*`,
      '',
      '🛒 *Itens:*',
    ];

    items.forEach((item) => {
      const name = item.product?.name || item.name || 'Produto';
      const weight = weightLabel(item.product) || item.product?.unit || '';
      const sub = Catalog.formatPrice(item.subtotal) || '';
      lines.push(`• ${item.quantity}x ${name}${weight ? ` (${weight})` : ''} — ${sub}`);
      const byGroup = new Map();
      (item.options || []).forEach((o) => {
        if (!byGroup.has(o.gt)) byGroup.set(o.gt, []);
        byGroup.get(o.gt).push(o.p > 0 ? `${o.n} (+${Catalog.formatPrice(o.p / 100)})` : o.n);
      });
      byGroup.forEach((names, title) => lines.push(`   ◦ ${title}: ${names.join(', ')}`));
      if (item.note) lines.push(`   ◦ Obs.: ${item.note}`);
    });

    lines.push('');
    lines.push(`💰 *Total: ${Catalog.formatPrice(total) || 'R$ 0,00'}*`);
    if (modalidade === 'entrega') {
      lines.push(`🚚 Entrega: ${taxaEntregaTexto(total)}${endereco ? ` — ${endereco}` : ''}`);
    } else {
      lines.push('🏪 Retirada');
    }
    lines.push('');
    lines.push('🔗 *Status do pedido:*');
    lines.push(statusUrl);
    lines.push('');
    lines.push('🙏 Obrigado pela preferência, se precisar de algo é só chamar.');
    return lines.join('\n');
  }

  function toWhatsAppMePhone(digits) {
    const d = String(digits || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.startsWith('55')) return d;
    if (d.length === 10 || d.length === 11) return `55${d}`;
    return d;
  }

  function shopWhatsAppPhone() {
    const configured = window.AmanteigadosStorefrontTheme?.whatsappPhone
      || window.AmanteigadosStorefrontConfig?.whatsappPhone
      || window.AmanteigadosWhatsApp?.phone
      || window.AmanteigadosSite?.get?.()?.configuracao?.whatsapp_telefone
      || '5518981465499';
    return String(configured).replace(/\D/g, '') || '5518981465499';
  }

  function maskWhatsApp(raw) {
    const digits = String(raw || '').replace(/\D/g, '').slice(0, 11);
    if (!digits) return '';
    if (digits.length <= 2) return `(${digits}`;
    if (digits.length <= 7) return `(${digits.slice(0, 2)})${digits.slice(2)}`;
    return `(${digits.slice(0, 2)})${digits.slice(2, 7)} - ${digits.slice(7)}`;
  }

  function bindFieldMasks() {
    els.name?.addEventListener('input', () => {
      const start = els.name.selectionStart;
      const end = els.name.selectionEnd;
      els.name.value = String(els.name.value || '').toLocaleUpperCase('pt-BR');
      try { els.name.setSelectionRange(start, end); } catch { /* ignore */ }
    });

    els.phone?.addEventListener('input', () => {
      els.phone.value = maskWhatsApp(els.phone.value);
    });
  }

  function createQtyControl(item) {
    const product = item.product;
    const wrap = document.createElement('div');
    wrap.className = 'qty-ctrl';

    const minus = document.createElement('button');
    minus.type = 'button';
    minus.className = 'is-minus';
    minus.setAttribute('aria-label', `Diminuir ${item.name}`);
    minus.textContent = '−';
    minus.addEventListener('click', () => {
      const step = Catalog.getQuantityStep(product) || 1;
      const next = item.quantity - step;
      if (next <= 0) Cart.removeItem(item.lineKey || item.productId);
      else Cart.updateItem(item.lineKey || item.productId, next);
      renderCart();
    });

    const value = document.createElement('span');
    value.textContent = String(item.quantity);

    const plus = document.createElement('button');
    plus.type = 'button';
    plus.setAttribute('aria-label', `Aumentar ${item.name}`);
    plus.textContent = '+';
    plus.addEventListener('click', () => {
      const step = Catalog.getQuantityStep(product) || 1;
      const max = Catalog.getQuantityMax(product);
      const next = item.quantity + step;
      if (max !== null && next > max) return;
      Cart.updateItem(item.lineKey || item.productId, next);
      renderCart();
    });

    wrap.append(minus, value, plus);
    return wrap;
  }

  /** Preço normal do produto (sem promoção) quando ele é maior que o preço cobrado; senão null. */
  function regularPriceOf(item) {
    const regular = item.product?.price;
    const base = Number.isFinite(item.baseUnitPrice) ? item.baseUnitPrice : item.unitPrice;
    const extras = Number.isFinite(item.extrasUnit) ? item.extrasUnit : 0;
    // Adicionais não entram no desconto: o preço normal também leva os adicionais.
    if (Catalog.isValidPrice(regular) && Catalog.isValidPrice(base) && regular > base) {
      return Math.round(regular * 100 + extras * 100) / 100;
    }
    return null;
  }

  /** Quanto o cliente economizou neste item (preço normal menos preço cobrado, vezes a quantidade). */
  function savingsOf(item) {
    const regular = regularPriceOf(item);
    return regular === null ? 0 : (regular - item.unitPrice) * item.quantity;
  }

  /** Ponto da carne, adicionais (com valor) e observação, logo abaixo do nome do produto. */
  function appendChoiceLines(body, item) {
    const options = Array.isArray(item.options) ? item.options : [];
    if (!options.length && !item.note) return;
    const list = document.createElement('ul');
    list.className = 'pedido-item__opts';
    const byGroup = new Map();
    options.forEach((o) => {
      if (!byGroup.has(o.gt)) byGroup.set(o.gt, []);
      byGroup.get(o.gt).push(o);
    });
    byGroup.forEach((entries, title) => {
      const li = document.createElement('li');
      const label = document.createElement('span');
      label.className = 'pedido-item__opt-label';
      label.textContent = `${title}: `;
      li.appendChild(label);
      li.appendChild(document.createTextNode(entries.map((o) => (o.p > 0 ? `${o.n} (+${Catalog.formatPrice(o.p / 100)})` : o.n)).join(', ')));
      list.appendChild(li);
    });
    if (item.note) {
      const li = document.createElement('li');
      li.className = 'is-note';
      li.textContent = `Obs.: ${item.note}`;
      list.appendChild(li);
    }
    body.appendChild(list);
  }

  function createCartItem(item) {
    const row = document.createElement('article');
    row.className = 'pedido-item';

    const media = document.createElement('div');
    media.className = 'pedido-item__media';
    const img = document.createElement('img');
    img.src = item.image || item.product?.image || FALLBACK_IMG;
    img.alt = '';
    img.loading = 'lazy';
    media.appendChild(img);

    const body = document.createElement('div');
    body.className = 'pedido-item__body';

    const top = document.createElement('div');
    top.className = 'pedido-item__top';
    const name = document.createElement('h2');
    name.className = 'pedido-item__name';
    name.textContent = item.name;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'pedido-item__remove';
    remove.setAttribute('aria-label', `Remover ${item.name}`);
    remove.innerHTML = '<svg class="app-ico" aria-hidden="true"><use href="#i-trash"/></svg>';
    remove.addEventListener('click', () => {
      Cart.removeItem(item.lineKey || item.productId);
      announce('Produto removido');
      renderCart();
    });
    top.append(name, remove);
    body.appendChild(top);

    const unit = weightLabel(item.product);
    if (unit) {
      const meta = document.createElement('p');
      meta.className = 'pedido-item__meta';
      meta.textContent = unit;
      body.appendChild(meta);
    }

    appendChoiceLines(body, item);

    const prices = document.createElement('p');
    prices.className = 'pedido-item__unit';
    const regular = regularPriceOf(item);
    if (regular !== null) {
      const old = document.createElement('s');
      old.textContent = Catalog.formatPrice(regular);
      prices.appendChild(old);
    }
    const now = document.createElement('span');
    now.className = regular !== null ? 'is-offer' : '';
    now.textContent = `${Catalog.formatPrice(item.unitPrice) || '—'} cada`;
    prices.appendChild(now);
    body.appendChild(prices);

    const bottom = document.createElement('div');
    bottom.className = 'pedido-item__bottom';
    const subtotal = document.createElement('strong');
    subtotal.className = 'pedido-item__subtotal';
    subtotal.textContent = Catalog.formatPrice(item.subtotal) || '—';
    bottom.append(createQtyControl(item), subtotal);
    body.appendChild(bottom);

    row.append(media, body);
    return row;
  }

  function formatCents(cents) {
    return Catalog.formatPrice(Math.round(cents) / 100) || 'R$ 0,00';
  }

  /** Subtotal a preço normal, descontos de oferta e total cobrado, em centavos (sem erro de ponto flutuante). */
  function summaryTotals(items) {
    let regularCents = 0;
    let totalCents = 0;
    items.forEach((item) => {
      const regular = regularPriceOf(item);
      regularCents += Math.round((regular === null ? item.unitPrice : regular) * 100) * item.quantity;
      totalCents += Math.round(item.unitPrice * 100) * item.quantity;
    });
    return { regularCents, totalCents, discountCents: Math.max(0, regularCents - totalCents) };
  }

  function currentModo() {
    return els.modality?.value === 'entrega' ? 'entrega' : 'retirada';
  }

  /** Regras de retirada/entrega e taxa cadastradas pelo estabelecimento (painel > Meu estabelecimento). */
  function atendimento() {
    return window.AmanteigadosStorefrontTheme?.tema?.perfil?.atendimento || {};
  }

  /** Texto da taxa para o cliente: grátis, valor ou "a combinar". Não altera o total do pedido. */
  function taxaEntregaTexto(subtotal) {
    const ate = atendimento();
    const taxa = ate.taxa_entrega;
    if (taxa == null) return 'A combinar';
    const gratisAcima = Number(ate.entrega_gratis_acima);
    if (taxa <= 0 || (Number.isFinite(gratisAcima) && gratisAcima > 0 && subtotal >= gratisAcima)) return 'Grátis';
    return `${Catalog.formatPrice(taxa)} (paga na entrega)`;
  }

  function renderModo() {
    const ate = atendimento();
    const podeRetirar = ate.aceita_retirada !== false;
    const podeEntregar = ate.aceita_entrega !== false;
    if (podeRetirar !== podeEntregar && els.modality) {
      // Só um modo disponível: o outro some e o formulário usa o que a loja atende.
      const unico = podeEntregar ? 'entrega' : 'retirada';
      if (els.modality.value !== unico) els.modality.value = unico;
    }
    els.modoButtons.forEach((btn) => {
      const bloqueado = (btn.dataset.modo === 'retirada' && !podeRetirar && podeEntregar)
        || (btn.dataset.modo === 'entrega' && !podeEntregar && podeRetirar);
      btn.hidden = bloqueado;
    });
    const modo = currentModo();
    els.modoButtons.forEach((btn) => btn.setAttribute('aria-pressed', btn.dataset.modo === modo ? 'true' : 'false'));
    const prazo = String(window.AmanteigadosStorefrontTheme?.tema?.prazo_texto || '').trim();
    if (els.modoHint) {
      els.modoHint.textContent = modo === 'entrega'
        ? (ate.tempo_entrega ? `Entrega · ${ate.tempo_entrega}` : 'Entrega a combinar com a loja')
        : (prazo && /retirada/i.test(prazo) ? prazo : `Retirada na loja${prazo ? ` · ${prazo}` : ''}`);
    }
    if (els.deliveryValue) els.deliveryValue.textContent = modo === 'entrega' ? taxaEntregaTexto(Cart.getCartSubtotal()) : 'Grátis na retirada';
    renderPagamento();
    if (els.addressField) els.addressField.hidden = modo !== 'entrega';
  }

  /** Formas de pagamento aceitas pela loja, logo abaixo do total. */
  function renderPagamento() {
    const box = document.getElementById('cartPayInfo');
    if (!box) return;
    const names = { pix: 'Pix', dinheiro: 'Dinheiro', credito: 'Cartão de crédito', debito: 'Cartão de débito', vale_refeicao: 'Vale-refeição', vale_alimentacao: 'Vale-alimentação' };
    const pag = window.AmanteigadosStorefrontTheme?.tema?.perfil?.pagamento || {};
    const formas = (pag.formas || []).map((id) => names[id]).filter(Boolean);
    box.hidden = formas.length === 0;
    if (formas.length) {
      box.textContent = `Pagamento na ${currentModo() === 'entrega' ? 'entrega' : 'retirada'}: ${formas.join(', ')}.${pag.observacao ? ` ${pag.observacao}` : ''}`;
    }
  }

  function setModo(modo) {
    if (!els.modality || els.modality.value === modo) return;
    els.modality.value = modo;
    els.modality.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function createSuggestion(product) {
    const card = document.createElement('article');
    card.className = 'pd-mini';
    const img = document.createElement('img');
    img.src = product.image || FALLBACK_IMG;
    img.alt = '';
    img.loading = 'lazy';
    const name = document.createElement('h4');
    name.textContent = product.name;
    const row = document.createElement('div');
    row.className = 'pd-mini__row';
    const price = document.createElement('strong');
    price.textContent = Catalog.formatPrice(Catalog.getEffectivePrice(product)) || '—';
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'qty-add';
    add.setAttribute('aria-label', `Adicionar ${product.name}`);
    add.textContent = '+';
    add.addEventListener('click', () => {
      Cart.addItem(product.id, Catalog.getQuantityMin(product));
      announce(`${product.name} adicionado`);
      renderCart();
    });
    row.append(price, add);
    card.append(img, name, row);
    return card;
  }

  /** "Complete seu pedido": produtos que ainda não estão na sacola (ofertas e destaques primeiro). */
  function renderSuggestions(items) {
    if (!els.suggest || !els.suggestList) return;
    const inCart = new Set(items.map((item) => item.productId));
    const candidates = (Catalog.getProducts() || [])
      .filter((p) => p && p.active === true && !inCart.has(p.id) && Catalog.isUsableProduct(p)
        && !(Array.isArray(p.details?.opcoes) && p.details.opcoes.length))
      .sort((a, b) => {
        const score = (p) => (regularPriceOf({ product: p, unitPrice: Catalog.getEffectivePrice(p) }) !== null ? 2 : 0) + (p.featured ? 1 : 0);
        return score(b) - score(a);
      })
      .slice(0, 6);
    els.suggestList.replaceChildren(...candidates.map(createSuggestion));
    els.suggest.hidden = candidates.length === 0;
  }

  function renderSavings(items) {
    const box = document.getElementById('cartSavings');
    const text = document.getElementById('cartSavingsText');
    if (!box || !text) return;
    const { discountCents } = summaryTotals(items);
    box.hidden = discountCents <= 0;
    if (discountCents > 0) text.textContent = `Você economizou ${formatCents(discountCents)}`;
  }

  function renderCart() {
    const items = Cart.getCartItems();
    const count = Cart.getCartCount();

    if (els.count) {
      els.count.textContent = count > 0 ? `${count} ${count === 1 ? 'item' : 'itens'}` : '';
    }

    if (!items.length) {
      els.empty.hidden = false;
      els.layout.hidden = true;
      els.list.replaceChildren();
      return;
    }

    els.empty.hidden = true;
    els.layout.hidden = false;
    els.list.replaceChildren();
    const frag = document.createDocumentFragment();
    items.forEach((item) => frag.appendChild(createCartItem(item)));
    els.list.appendChild(frag);

    const { regularCents, totalCents, discountCents } = summaryTotals(items);
    if (els.subtotalLabel) els.subtotalLabel.textContent = 'Subtotal';
    if (els.subtotal) els.subtotal.textContent = formatCents(regularCents);
    if (els.discountRow) els.discountRow.hidden = discountCents <= 0;
    if (els.discountValue) els.discountValue.textContent = `– ${formatCents(discountCents)}`;
    if (els.total) els.total.textContent = formatCents(totalCents);
    renderSavings(items);
    renderModo();
    renderSuggestions(items);
  }

  function cartIdempotencyKey() {
    const items = Cart.getCartItems().map((item) => `${item.lineKey || item.productId}:${item.quantity}`).join('|');
    const storageKey = `amanteigadosLivia.orderKey.${items}`;
    try {
      const existing = sessionStorage.getItem(storageKey);
      if (existing) return existing;
      const created = crypto.randomUUID();
      sessionStorage.setItem(storageKey, created);
      return created;
    } catch {
      return crypto.randomUUID();
    }
  }

  function validateForm() {
    const nome = String(els.name?.value || '').trim().toLocaleUpperCase('pt-BR');
    const telefoneMasked = els.phone?.value?.trim() || '';
    if (!nome) {
      showMessage('Informe seu nome.', 'error');
      els.name?.focus();
      return null;
    }
    const digits = telefoneMasked.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 11) {
      showMessage('Informe um WhatsApp válido com DDD.', 'error');
      els.phone?.focus();
      return null;
    }
    const modalidade = els.modality?.value || 'retirada';
    const endereco = els.address?.value?.trim() || '';
    if (modalidade === 'entrega' && !endereco) {
      showMessage('Informe o endereço para entrega.', 'error');
      els.address?.focus();
      return null;
    }
    return { nome, telefone: telefoneMasked, telefoneDigits: digits, modalidade, endereco };
  }

  async function submitOrder(event) {
    event.preventDefault();
    if (submitting) return;

    const items = Cart.getCartItems();
    if (!items.length) return;

    const formData = validateForm();
    if (!formData) return;

    if (lastWhatsAppUrl && els.submit?.dataset.retry === '1') {
      window.open(lastWhatsAppUrl, '_blank', 'noopener');
      showMessage('Abrimos o WhatsApp novamente. Seu pedido já estava registrado.', 'ok');
      return;
    }

    submitting = true;
    els.submit.disabled = true;
    showMessage('Registrando pedido…', '');

    try {
      const payload = {
        chave_idempotencia: cartIdempotencyKey(),
        nome_cliente: formData.nome,
        telefone_cliente: formData.telefoneDigits,
        modalidade: formData.modalidade,
        endereco_entrega: formData.endereco || null,
        empresa_slug: window.AmanteigadosStorefrontTheme?.empresaSlug
          || window.AmanteigadosStorefrontConfig?.empresaSlug
          || null,
        itens: items.map((item) => ({
          id_produto: item.productId,
          quantidade: item.quantity,
          opcoes: (item.options || []).map((o) => ({ grupo: o.g, item: o.i })),
          observacao: item.note || '',
        })),
      };

      let data = null;
      let registered = false;
      try {
        const response = await fetch('/api/vendas', {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.message || 'Não foi possível registrar o pedido no servidor.');
        }
        registered = true;
      } catch (serverError) {
        // Fallback de validação visual: abre WhatsApp sem numeração oficial quando a API/DB estiver fora.
        console.warn('[carrinho] registro no servidor indisponível', serverError);
        data = { venda: null, duplicated: false, degraded: true };
      }

      const total = Cart.getCartSubtotal();
      const message = buildWhatsAppMessage({
        venda: data?.venda,
        items,
        total,
        nome: formData.nome,
        modalidade: formData.modalidade,
        endereco: formData.endereco,
        telefoneDigits: formData.telefoneDigits,
      });

      // Mensagem de acompanhamento vai para o WhatsApp do cliente informado no formulário.
      const phone = toWhatsAppMePhone(formData.telefoneDigits) || shopWhatsAppPhone();
      const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
      lastWhatsAppUrl = url;

      if (data?.venda?.numero_pedido != null) {
        window.AmanteigadosOrderTrack?.write({
          id_venda: data.venda.id_venda,
          numero_pedido: data.venda.numero_pedido,
          telefone: formData.telefoneDigits,
          nome: formData.nome,
          status_venda: data.venda.status_venda || 'PENDENTE',
        });
      } else {
        window.AmanteigadosOrderTrack?.syncUi?.();
      }

      const opened = window.open(url, '_blank', 'noopener');

      Cart.clearCart();
      lastWhatsAppUrl = null;
      if (els.form) els.form.reset();
      if (els.addressField) els.addressField.hidden = true;
      renderCart();

      const numero = formatPedidoNumber(data?.venda);
      const okText = registered && numero
        ? `Pedido ${numero} registrado. Acompanhe em Acompanhar pedido.`
        : registered
          ? 'Pedido registrado. WhatsApp aberto e carrinho limpo.'
          : 'WhatsApp aberto com o pedido. Carrinho limpo.';
      const emptyCopy = els.empty?.querySelector('p');
      if (emptyCopy) {
        emptyCopy.textContent = okText;
        els.empty.querySelectorAll('a[data-track-cta]').forEach((node) => node.remove());
        if (numero) {
          const trackParams = new URLSearchParams({ numero });
          const phoneDigits = String(formData.telefoneDigits || '').replace(/\D/g, '');
          if (phoneDigits) trackParams.set('telefone', phoneDigits);
          const empresa = currentEmpresaSlug();
          if (empresa) trackParams.set('empresa', empresa);
          const link = document.createElement('a');
          link.href = `/acompanhar?${trackParams.toString()}`;
          link.className = 'cat-chip empty-pedido__cta';
          link.dataset.trackCta = '1';
          link.textContent = 'Acompanhar pedido';
          emptyCopy.insertAdjacentElement('afterend', link);
        }
      }
      announce(okText);

      if (!opened) {
        window.location.href = url;
        return;
      }
    } catch (error) {
      lastWhatsAppUrl = null;
      showMessage(error.message || 'Não foi possível registrar o pedido. Seu carrinho foi mantido.', 'error');
    } finally {
      submitting = false;
      els.submit.disabled = false;
    }
  }

  els.modality?.addEventListener('change', () => {
    const delivery = els.modality.value === 'entrega';
    if (els.addressField) els.addressField.hidden = !delivery;
    renderModo();
  });
  els.modoButtons.forEach((btn) => btn.addEventListener('click', () => setModo(btn.dataset.modo)));

  bindFieldMasks();
  els.form?.addEventListener('submit', submitOrder);

  Cart.loadCart();
  Catalog.hydrateFromCache?.();
  renderCart();

  async function boot() {
    try {
      await Catalog.loadFromApi();
      await window.AmanteigadosSite?.loadFromApi?.().catch(() => {});
    } catch {
      if (!Catalog.getProducts()?.length && !Cart.getCartItems().length) {
        els.unavailable.hidden = false;
        els.empty.hidden = true;
        els.layout.hidden = true;
        return;
      }
    }
    renderCart();
  }

  boot();

  window.addEventListener('amanteigados:catalogo-atualizado', renderCart);
  // A loja pode terminar de carregar depois da primeira pintura: refaz modos de entrega, taxa e pagamento.
  document.addEventListener('amanteigados:theme-ready', () => renderCart());
  window.addEventListener('amanteigados:carrinho-atualizado', renderCart);
})();
