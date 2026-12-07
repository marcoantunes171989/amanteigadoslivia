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
    shell: document.getElementById('appShell'),
    rail: document.getElementById('categoryRail'),
    sections: document.getElementById('catalogSections'),
    loading: document.getElementById('catalogLoading'),
    unavailable: document.getElementById('catalogUnavailable'),
    orderBar: document.getElementById('orderBar'),
    orderCount: document.getElementById('orderBarCount'),
    orderTotal: document.getElementById('orderBarTotal'),
    orderCta: document.getElementById('orderBarCta'),
    live: document.getElementById('liveRegion'),
    menuToggle: document.getElementById('menuToggle'),
    menuClose: document.getElementById('menuClose'),
    menuSheet: document.getElementById('menuSheet'),
    menuBackdrop: document.getElementById('menuBackdrop'),
    meta: document.getElementById('storeMeta'),
    hours: document.getElementById('storeHours'),
    hoursLabel: document.getElementById('storeStatusLabel'),
    hoursList: document.getElementById('storeHoursList'),
    minimo: document.getElementById('storeMin'),
    prazo: document.getElementById('storePrazo'),
    search: document.getElementById('catalogSearch'),
    banner: document.getElementById('promoBanner'),
    bannerEyebrow: document.getElementById('promoBannerEyebrow'),
    bannerText: document.getElementById('promoBannerText'),
  };

  const Layouts = window.AmanteigadosLayouts;
  const Hours = window.AmanteigadosStoreHours;

  let activeCategory = 'all';
  let pinnedCategory = null; // categoria escolhida por toque; vale até o cliente rolar por conta própria
  let railSignature = '';
  let searchTerm = '';

  function announce(text) {
    if (els.live) els.live.textContent = text;
  }

  /* ---------- Configuração por empresa / segmento ----------
     O layout vem do segmento (storefront-layouts.js); opções do admin vencem o padrão. */
  function currentTema() {
    return window.AmanteigadosStorefrontTheme?.tema || {};
  }

  function themeInput() {
    const tema = currentTema();
    const cfg = window.AmanteigadosStorefrontConfig || {};
    return { ...tema, segmento: tema.segmento ?? cfg.segmento, layout_cardapio: tema.layout_cardapio ?? cfg.layoutCardapio };
  }

  function uiConfig() {
    const tema = currentTema();
    const cfg = window.AmanteigadosStorefrontConfig || {};
    const resolved = Layouts
      ? Layouts.resolve(themeInput())
      : { def: { id: 'padrao', tagline: '', highlights: [] }, cardLayout: 'lista', copy: { offers: 'Em oferta', featured: 'Mais pedidos', bannerEyebrow: 'Ofertas da semana', search: 'Buscar no cardápio', menu: 'Cardápio' } };
    const pick = (a, b, fallback) => (a ?? b ?? fallback);
    return {
      layout: resolved.cardLayout,
      copy: resolved.copy,
      def: resolved.def,
      showDescription: pick(tema.mostrar_descricao, cfg.mostrarDescricao, true) !== false,
      showBadge: pick(tema.mostrar_selo, cfg.mostrarSelo, true) !== false,
    };
  }

  function applySegment() {
    if (!Layouts) return;
    Layouts.apply(themeInput());
    if (els.search) els.search.placeholder = uiConfig().copy.search;
  }

  /* ---------- Cabeçalho: status, pedido mínimo e prazo ---------- */
  function renderHours() {
    if (!els.hours || !Hours) return;
    const tema = currentTema();
    const status = Hours.computeStatus(tema.horario_funcionamento, tema.status_loja_modo);
    if (!status.configured) {
      els.hours.hidden = true;
      return;
    }
    els.hours.hidden = false;
    els.hours.classList.toggle('is-open', status.open);
    els.hours.classList.toggle('is-closed', !status.open);
    els.hoursLabel.textContent = status.label;
    els.hoursList.replaceChildren();
    if (tema.status_loja_modo === 'aberto' || tema.status_loja_modo === 'fechado') {
      const li = document.createElement('li');
      li.textContent = tema.status_loja_modo === 'aberto' ? 'Atendimento aberto neste momento.' : 'Pedidos pausados neste momento.';
      els.hoursList.appendChild(li);
    }
    if (Hours.hasSchedule(Hours.normalizeSchedule(tema.horario_funcionamento))) {
      Hours.weekSummary(tema.horario_funcionamento).forEach((row) => {
        const li = document.createElement('li');
        const days = document.createElement('strong');
        days.textContent = row.dias;
        const text = document.createElement('span');
        text.textContent = row.texto;
        li.append(days, text);
        els.hoursList.appendChild(li);
      });
    }
  }

  function renderStoreMeta() {
    if (!els.meta) return;
    const tema = currentTema();
    const cfg = window.AmanteigadosStorefrontConfig || {};
    renderHours();
    const minimo = Number(tema.pedido_minimo ?? cfg.pedidoMinimo);
    const hasMin = Number.isFinite(minimo) && minimo > 0;
    if (els.minimo) {
      els.minimo.hidden = !hasMin;
      els.minimo.textContent = hasMin ? `Pedido mín. ${Catalog.formatPrice(minimo)}` : '';
    }
    const prazo = String(tema.prazo_texto || cfg.prazoTexto || '').trim();
    if (els.prazo) {
      els.prazo.hidden = !prazo;
      els.prazo.textContent = prazo;
    }
    els.meta.hidden = els.hours.hidden && !hasMin && !prazo;
  }

  /* ---------- Dados ---------- */
  function isValidProduct(p) {
    return !!p
      && typeof p === 'object'
      && (typeof p.id === 'string' || typeof p.id === 'number')
      && typeof p.name === 'string'
      && p.name.trim() !== ''
      && p.active === true;
  }

  function getActiveProducts() {
    return (Catalog.getProducts() || []).filter(isValidProduct);
  }

  function getAvailableCategories() {
    const active = getActiveProducts();
    return (Catalog.getCategories() || [])
      .filter((c) => c && c.active === true)
      .filter((c) => active.some((p) => p.categoryId === c.id))
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  function categoryName(product) {
    return (Catalog.getCategories() || []).find((c) => c.id === product.categoryId)?.name || '';
  }

  /** Unidade/porção reais; vazio quando o cadastro não informa (nunca "un" genérico). */
  function weightLabel(product) {
    const parts = [];
    if (product.weight) parts.push(product.weight);
    if (product.unit) parts.push(product.unit);
    return parts.join(' · ');
  }

  function offerInfo(product) {
    const regular = product.price;
    const effective = Catalog.getEffectivePrice(product);
    const onSale = Catalog.isValidPrice(regular) && Catalog.isValidPrice(effective) && effective < regular;
    const pct = onSale && regular > 0 ? Math.round((1 - effective / regular) * 100) : 0;
    const saved = onSale ? Math.round((regular - effective) * 100) / 100 : 0;
    return { onSale, regular, effective, pct, saved };
  }

  function descriptionOf(product) {
    return String(product.shortDescription || product.description || '').trim();
  }

  /** Grupos de opções cadastrados no produto (ponto da carne, adicionais, tamanho...). */
  function optionGroups(product) {
    return Array.isArray(product?.details?.opcoes) ? product.details.opcoes : [];
  }

  function hasChoices(product) {
    return optionGroups(product).length > 0;
  }

  function qtyInCart(productId) {
    const item = Cart.getCartItems().find((entry) => entry.productId === productId);
    return item ? item.quantity : 0;
  }

  function setQuantity(product, nextQty) {
    const current = qtyInCart(product.id);
    if (nextQty <= 0) {
      if (current > 0) Cart.removeItem(product.id);
      announce(`${product.name} removido`);
      return;
    }
    const clamped = Catalog.clampQuantity(product, nextQty);
    if (current === 0) {
      Cart.addItem(product.id, clamped);
    } else {
      Cart.updateItem(product.id, clamped);
    }
    announce(`${product.name}: ${clamped}`);
  }

  /* ---------- Controles ---------- */
  /** wide: versão que ocupa a largura da foto (lista) — botão "+ Adicionar" ou pílula "− 1 +". */
  function createQtyControl(product, { wide = false } = {}) {
    if (hasChoices(product)) {
      // Produto com opções (ponto da carne, adicionais...): o cliente escolhe na tela do produto.
      const pick = document.createElement('button');
      pick.type = 'button';
      pick.className = 'qty-add qty-add--pick' + (wide ? ' qty-add--wide' : '');
      pick.setAttribute('aria-label', `Escolher opções de ${product.name}`);
      if (wide) {
        const plusIcon = document.createElement('span');
        plusIcon.setAttribute('aria-hidden', 'true');
        plusIcon.textContent = '+';
        pick.append(plusIcon, document.createTextNode('Escolher'));
      } else {
        pick.textContent = '+';
      }
      pick.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        openDetail(product);
      });
      return pick;
    }
    const qty = qtyInCart(product.id);
    if (qty <= 0) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'qty-add' + (wide ? ' qty-add--wide' : '');
      btn.setAttribute('aria-label', `Adicionar ${product.name}`);
      if (wide) {
        const plusIcon = document.createElement('span');
        plusIcon.setAttribute('aria-hidden', 'true');
        plusIcon.textContent = '+';
        btn.append(plusIcon, document.createTextNode('Adicionar'));
      } else {
        btn.textContent = '+';
      }
      btn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        setQuantity(product, Catalog.getQuantityMin(product));
        renderAll();
      });
      return btn;
    }

    const wrap = document.createElement('div');
    wrap.className = 'qty-ctrl' + (wide ? ' qty-ctrl--wide' : '');
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', `Quantidade de ${product.name}`);

    const minus = document.createElement('button');
    minus.type = 'button';
    minus.className = 'is-minus';
    minus.setAttribute('aria-label', 'Diminuir');
    minus.textContent = '−';
    minus.addEventListener('click', (event) => {
      event.stopPropagation();
      setQuantity(product, qty - Catalog.getQuantityStep(product));
      renderAll();
    });

    const value = document.createElement('span');
    value.textContent = String(qty);

    const plus = document.createElement('button');
    plus.type = 'button';
    plus.setAttribute('aria-label', 'Aumentar');
    plus.textContent = '+';
    plus.addEventListener('click', (event) => {
      event.stopPropagation();
      const max = Catalog.getQuantityMax(product);
      const step = Catalog.getQuantityStep(product);
      const next = qty + step;
      if (max !== null && next > max) return;
      setQuantity(product, next);
      renderAll();
    });
    {
      const max = Catalog.getQuantityMax(product);
      plus.disabled = max !== null && qty + Catalog.getQuantityStep(product) > max;
      if (plus.disabled) plus.setAttribute('aria-label', 'Quantidade máxima atingida');
    }

    wrap.append(minus, value, plus);
    return wrap;
  }

  /** Preço: promocional em destaque, original riscado e, na lista, a economia em texto pequeno. */
  function createPrice(product, { inline = false } = {}) {
    const offer = offerInfo(product);
    const box = document.createElement('div');
    box.className = 'price-box' + (inline ? ' price-box--inline' : '');
    const line = document.createElement('div');
    line.className = 'price-box__line';

    const now = document.createElement('p');
    now.className = 'product-card__price' + (offer.onSale ? ' is-offer' : '');
    now.textContent = Catalog.formatPrice(offer.effective) || '—';

    if (offer.onSale) {
      const old = document.createElement('s');
      old.className = 'price-box__old';
      old.textContent = Catalog.formatPrice(offer.regular);
      old.setAttribute('aria-label', `De ${Catalog.formatPrice(offer.regular)}`);
      if (inline) line.append(now, old);
      else box.append(old);
    } else if (inline) {
      line.append(now);
    }
    if (inline) {
      box.appendChild(line);
    } else {
      box.appendChild(now);
    }
    if (inline && offer.onSale && uiConfig().showBadge) {
      const save = document.createElement('p');
      save.className = 'product-card__save';
      save.textContent = `Economize ${Catalog.formatPrice(offer.saved)}`;
      box.appendChild(save);
    }
    return box;
  }

  function createBadge(product, cfg) {
    if (!cfg.showBadge) return null;
    const offer = offerInfo(product);
    let text = '';
    if (offer.onSale && offer.pct > 0) text = `-${offer.pct}%`;
    else if (product.featured === true) text = 'Destaque';
    if (!text) return null;
    const tag = document.createElement('span');
    tag.className = 'product-badge' + (offer.onSale ? ' is-offer' : '');
    tag.textContent = text;
    return tag;
  }

  function createMedia(product, cfg, size) {
    const media = document.createElement('div');
    media.className = 'product-card__media';
    const img = document.createElement('img');
    img.src = product.image || FALLBACK_IMG;
    img.alt = product.name;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.width = size;
    img.height = size;
    media.appendChild(img);
    const badge = createBadge(product, cfg);
    if (badge) media.appendChild(badge);
    return media;
  }

  function makeOpenable(el, product) {
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `Ver detalhes de ${product.name}`);
    el.addEventListener('click', (event) => {
      if (event.target.closest('button, .qty-ctrl')) return;
      openDetail(product);
    });
    el.addEventListener('keydown', (event) => {
      if (event.target !== el) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openDetail(product);
      }
    });
  }

  /** Card vertical (carrossel): destaques e layout "grade". */
  function createProductCard(product, cfg) {
    const article = document.createElement('article');
    article.className = 'product-card';
    article.dataset.productId = String(product.id);

    const name = document.createElement('h3');
    name.className = 'product-card__name';
    name.textContent = product.name;

    const row = document.createElement('div');
    row.className = 'product-card__row';
    row.append(createPrice(product), createQtyControl(product));

    article.appendChild(createMedia(product, cfg, 160));
    article.appendChild(name);
    const meta = weightLabel(product);
    if (meta) {
      const p = document.createElement('p');
      p.className = 'product-card__meta';
      p.textContent = meta;
      article.appendChild(p);
    }
    article.appendChild(row);
    makeOpenable(article, product);
    return article;
  }

  /** Card de galeria (2 colunas): foto alta, nome, descrição curta e preço. */
  function createGalleryItem(product, cfg) {
    const article = createProductCard(product, cfg);
    article.classList.add('product-card--gallery');
    const description = descriptionOf(product);
    if (cfg.showDescription && description) {
      const desc = document.createElement('p');
      desc.className = 'product-card__desc';
      desc.textContent = description;
      article.querySelector('.product-card__name')?.after(desc);
    }
    return article;
  }

  /** Item de lista: texto à esquerda; foto à direita com selo e botão de adicionar sobre ela. */
  function createListItem(product, cfg) {
    const article = document.createElement('article');
    article.className = 'product-card product-card--list';
    article.dataset.productId = String(product.id);

    const body = document.createElement('div');
    body.className = 'product-card__body';

    const name = document.createElement('h3');
    name.className = 'product-card__name';
    name.textContent = product.name;
    body.appendChild(name);

    const description = descriptionOf(product);
    if (cfg.showDescription && description) {
      const desc = document.createElement('p');
      desc.className = 'product-card__desc';
      desc.textContent = description;
      body.appendChild(desc);
    }

    const meta = weightLabel(product);
    if (meta) {
      const p = document.createElement('p');
      p.className = 'product-card__meta';
      p.textContent = meta;
      body.appendChild(p);
    }
    const priceRow = document.createElement('div');
    priceRow.className = 'price-row';
    body.appendChild(createPrice(product, { inline: true }));

    // Foto e, logo abaixo dela, o controle de quantidade com a mesma largura da foto.
    const side = document.createElement('div');
    side.className = 'product-card__side';
    side.appendChild(createMedia(product, cfg, 112));
    side.appendChild(createQtyControl(product, { wide: true }));
    const minQty = Catalog.getQuantityMin(product);
    if (minQty > 1) {
      const note = document.createElement('span');
      note.className = 'qty-min';
      note.textContent = `mín. ${minQty}`;
      side.appendChild(note);
    }

    article.append(body, side);
    makeOpenable(article, product);
    return article;
  }

  /* ---------- Detalhe do produto (tela cheia) ---------- */
  let detail = null;

  function ensureDetail() {
    if (detail) return detail;
    const screen = document.createElement('aside');
    screen.className = 'pd-screen';
    screen.hidden = true;
    screen.setAttribute('role', 'dialog');
    screen.setAttribute('aria-modal', 'true');
    screen.setAttribute('aria-label', 'Detalhes do produto');
    document.body.appendChild(screen);
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !screen.hidden) closeDetail();
    });
    detail = { screen, product: null };
    return detail;
  }

  function closeDetail() {
    if (!detail || detail.screen.hidden) return;
    detail.screen.classList.remove('is-open');
    document.body.classList.remove('pd-open');
    window.setTimeout(() => {
      detail.screen.hidden = true;
      detail.screen.replaceChildren();
    }, 200);
  }

  function createMiniCard(product) {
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
    add.addEventListener('click', (event) => {
      event.stopPropagation();
      if (hasChoices(product)) {
        openDetail(product);
        return;
      }
      setQuantity(product, qtyInCart(product.id) + Catalog.getQuantityMin(product));
      renderAll();
      add.textContent = '✓';
    });
    row.append(price, add);
    card.append(img, name, row);
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Ver ${product.name}`);
    card.addEventListener('click', (event) => {
      if (event.target.closest('button')) return;
      openDetail(product);
    });
    return card;
  }

  function whatsappAllergyLink(product) {
    const phone = String(
      window.AmanteigadosStorefrontTheme?.whatsappPhone
      || window.AmanteigadosStorefrontConfig?.whatsappPhone
      || '',
    ).replace(/\D/g, '');
    if (!phone) return '';
    const text = `Olá! Tenho uma dúvida sobre alergia ou ingredientes: ${product.name}`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  }

  function detailsSection(title, build) {
    const section = document.createElement('section');
    section.className = 'pd-section';
    const h3 = document.createElement('h3');
    h3.textContent = title;
    section.appendChild(h3);
    build(section);
    return section;
  }

  function accordion(title, text) {
    const item = document.createElement('details');
    item.className = 'pd-acc';
    const summary = document.createElement('summary');
    summary.textContent = title;
    const body = document.createElement('p');
    body.textContent = text;
    item.append(summary, body);
    return item;
  }

  /** Ingredientes, alérgenos, validade, conservação etc. — só o que o estabelecimento cadastrou. */
  function appendProductDetails(info, product) {
    const d = product.details || {};
    const chips = info.querySelector('.pd-chips') || (() => {
      const list = document.createElement('div');
      list.className = 'pd-chips';
      info.querySelector('.pd-desc')?.after(list) || info.appendChild(list);
      return list;
    })();
    [d.rendimento, d.validade].filter(Boolean).forEach((text) => {
      const span = document.createElement('span');
      span.textContent = text;
      chips.appendChild(span);
    });
    if (!chips.childElementCount) chips.remove();

    if (d.ingredientes) {
      info.appendChild(detailsSection('Ingredientes', (section) => {
        const p = document.createElement('p');
        p.textContent = d.ingredientes;
        section.appendChild(p);
      }));
    }

    const hasAllergens = (d.alergenos && d.alergenos.length) || (d.contem_tracos && d.contem_tracos.length);
    if (hasAllergens) {
      info.appendChild(detailsSection('Alérgenos e intolerâncias', (section) => {
        const addRow = (label, items, outline) => {
          if (!items || !items.length) return;
          const row = document.createElement('div');
          row.className = 'pd-allergen-row';
          const strong = document.createElement('strong');
          strong.textContent = label;
          row.appendChild(strong);
          items.forEach((name) => {
            const chip = document.createElement('span');
            chip.className = 'pd-allergen' + (outline ? ' is-outline' : '');
            chip.textContent = name;
            row.appendChild(chip);
          });
          section.appendChild(row);
        };
        addRow('Contém:', d.alergenos, false);
        addRow('Pode conter traços de:', d.contem_tracos, true);
        const link = whatsappAllergyLink(product);
        if (link) {
          const a = document.createElement('a');
          a.className = 'pd-allergen-link';
          a.href = link;
          a.target = '_blank';
          a.rel = 'noopener';
          a.textContent = 'Tem alguma alergia? Fale com a loja →';
          section.appendChild(a);
        }
      }));
    }

    const accordions = [];
    if (d.nutricional) accordions.push(accordion('Informação nutricional', d.nutricional));
    if (d.conservacao) accordions.push(accordion('Conservação e validade', [d.conservacao, d.validade].filter(Boolean).join(' · ')));
    if (d.ideias_presente) accordions.push(accordion('Ideias para presentear', d.ideias_presente));
    if (accordions.length) {
      const wrap = document.createElement('div');
      wrap.className = 'pd-accs';
      accordions.forEach((node) => wrap.appendChild(node));
      info.appendChild(wrap);
    }
  }

  /**
   * Grupos de opções do produto (ex.: "Ponto da carne" obrigatório, "Adicionais" grátis ou pagos)
   * e observação do cliente. Devolve null quando o produto não tem opções nem observação.
   */
  function buildChoices(product, onChange) {
    const groups = optionGroups(product);
    const allowNote = product?.details?.permite_observacao === true;
    if (!groups.length && !allowNote) return null;

    const picked = new Map(groups.map((group) => [group.id, new Set()]));
    const root = document.createElement('div');
    root.className = 'pd-choices';
    const boxes = new Map();

    const priceText = (cents) => (cents > 0 ? `+ ${Catalog.formatPrice(cents / 100)}` : 'Grátis');

    function limitHint(group) {
      if (group.max === 1) return group.obrigatorio ? 'Escolha 1' : 'Opcional · escolha até 1';
      return group.obrigatorio ? `Escolha de 1 até ${group.max}` : `Opcional · até ${group.max}`;
    }

    function syncGroup(group) {
      const chosen = picked.get(group.id);
      const box = boxes.get(group.id);
      box.classList.remove('is-invalid');
      box.querySelector('.pd-choice__error').hidden = true;
      const full = chosen.size >= group.max;
      box.querySelectorAll('input').forEach((input) => {
        const isOn = chosen.has(input.value);
        input.checked = isOn;
        input.closest('.pd-choice__item').classList.toggle('is-on', isOn);
        if (input.type === 'checkbox') input.disabled = full && !isOn;
      });
    }

    groups.forEach((group) => {
      const section = document.createElement('section');
      section.className = 'pd-choice';
      section.setAttribute('role', group.max === 1 && group.obrigatorio ? 'radiogroup' : 'group');
      section.setAttribute('aria-label', group.titulo);

      const head = document.createElement('div');
      head.className = 'pd-choice__head';
      const title = document.createElement('h3');
      title.textContent = group.titulo;
      const tag = document.createElement('span');
      tag.className = 'pd-choice__tag' + (group.obrigatorio ? ' is-required' : '');
      tag.textContent = group.obrigatorio ? 'Obrigatório' : 'Opcional';
      head.append(title, tag);
      const hint = document.createElement('p');
      hint.className = 'pd-choice__hint';
      hint.textContent = limitHint(group);
      const error = document.createElement('p');
      error.className = 'pd-choice__error';
      error.setAttribute('role', 'alert');
      error.hidden = true;
      error.textContent = group.max === 1 ? 'Escolha uma opção para continuar.' : 'Escolha ao menos uma opção para continuar.';

      const list = document.createElement('div');
      list.className = 'pd-choice__list';
      const radio = group.max === 1 && group.obrigatorio;
      group.itens.forEach((item) => {
        const label = document.createElement('label');
        label.className = 'pd-choice__item';
        const input = document.createElement('input');
        input.type = radio ? 'radio' : 'checkbox';
        input.name = `opt-${group.id}`;
        input.value = item.id;
        const name = document.createElement('span');
        name.className = 'pd-choice__name';
        name.textContent = item.nome;
        const price = document.createElement('span');
        price.className = 'pd-choice__price' + (item.preco_centavos > 0 ? '' : ' is-free');
        price.textContent = priceText(item.preco_centavos);
        label.append(input, name, price);
        input.addEventListener('change', () => {
          const chosen = picked.get(group.id);
          if (group.max === 1) {
            chosen.clear();
            if (input.checked) chosen.add(item.id);
          } else if (input.checked) {
            chosen.add(item.id);
          } else {
            chosen.delete(item.id);
          }
          syncGroup(group);
          onChange();
        });
        list.appendChild(label);
      });

      section.append(head, hint, list, error);
      boxes.set(group.id, section);
      root.appendChild(section);
    });

    let noteInput = null;
    if (allowNote) {
      const wrap = document.createElement('section');
      wrap.className = 'pd-choice pd-choice--note';
      const label = document.createElement('label');
      label.className = 'pd-choice__head';
      const title = document.createElement('h3');
      title.textContent = 'Alguma observação?';
      const tag = document.createElement('span');
      tag.className = 'pd-choice__tag';
      tag.textContent = 'Opcional';
      label.append(title, tag);
      noteInput = document.createElement('textarea');
      noteInput.className = 'pd-choice__note';
      noteInput.rows = 2;
      noteInput.maxLength = 140;
      noteInput.placeholder = 'Ex.: sem cebola, molho à parte';
      noteInput.setAttribute('aria-label', 'Observação para este item');
      wrap.append(label, noteInput);
      root.appendChild(wrap);
    }

    return {
      node: root,
      extraCents() {
        let sum = 0;
        groups.forEach((group) => {
          group.itens.forEach((item) => { if (picked.get(group.id).has(item.id)) sum += item.preco_centavos; });
        });
        return sum;
      },
      validate() {
        let firstInvalid = null;
        groups.forEach((group) => {
          if (group.obrigatorio && picked.get(group.id).size === 0) {
            const box = boxes.get(group.id);
            box.classList.add('is-invalid');
            box.querySelector('.pd-choice__error').hidden = false;
            firstInvalid = firstInvalid || box;
          }
        });
        if (firstInvalid) {
          firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
          announce('Escolha as opções obrigatórias');
          return false;
        }
        return true;
      },
      selection() {
        const options = [];
        groups.forEach((group) => {
          group.itens.forEach((item) => {
            if (picked.get(group.id).has(item.id)) {
              options.push({ g: group.id, i: item.id, gt: group.titulo, n: item.nome, p: item.preco_centavos });
            }
          });
        });
        return { options, note: noteInput ? noteInput.value : '' };
      },
    };
  }

  function openDetail(product) {
    const ui = ensureDetail();
    ui.product = product;
    const cfg = uiConfig();
    const offer = offerInfo(product);
    const step = Catalog.getQuantityStep(product);
    const min = Catalog.getQuantityMin(product);
    const max = Catalog.getQuantityMax(product);
    let qty = min;

    const screen = ui.screen;
    screen.replaceChildren();

    const scroll = document.createElement('div');
    scroll.className = 'pd-screen__scroll';

    const hero = document.createElement('div');
    hero.className = 'pd-hero';
    const photos = (Array.isArray(product.images) && product.images.length ? product.images : [product.image])
      .filter(Boolean);
    if (photos.length > 1) {
      // Galeria: fotos lado a lado com rolagem por toque e pontos indicando a posição.
      const track = document.createElement('div');
      track.className = 'pd-gallery';
      photos.forEach((url, index) => {
        const slide = document.createElement('img');
        slide.src = url;
        slide.alt = `${product.name} — foto ${index + 1} de ${photos.length}`;
        slide.decoding = 'async';
        if (index > 0) slide.loading = 'lazy';
        track.appendChild(slide);
      });
      const dots = document.createElement('div');
      dots.className = 'pd-dots';
      dots.setAttribute('aria-hidden', 'true');
      photos.forEach((_, index) => {
        const dot = document.createElement('i');
        if (index === 0) dot.className = 'is-on';
        dots.appendChild(dot);
      });
      track.addEventListener('scroll', () => {
        const index = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
        dots.querySelectorAll('i').forEach((dot, i) => dot.classList.toggle('is-on', i === index));
      }, { passive: true });
      hero.append(track, dots);
    } else {
      const img = document.createElement('img');
      img.src = photos[0] || FALLBACK_IMG;
      img.alt = product.name;
      img.decoding = 'async';
      hero.appendChild(img);
    }
    const badge = createBadge(product, cfg);
    if (badge) hero.appendChild(badge);
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'pd-back';
    back.setAttribute('aria-label', 'Voltar ao cardápio');
    back.innerHTML = '<svg class="app-ico" aria-hidden="true"><use href="#i-back"/></svg>';
    back.addEventListener('click', closeDetail);
    hero.appendChild(back);

    const info = document.createElement('div');
    info.className = 'pd-info';

    const category = categoryName(product);
    if (category) {
      const eyebrow = document.createElement('p');
      eyebrow.className = 'pd-eyebrow';
      eyebrow.textContent = category;
      info.appendChild(eyebrow);
    }

    const title = document.createElement('h2');
    title.className = 'pd-title';
    title.textContent = product.name;
    info.appendChild(title);

    const priceRow = document.createElement('div');
    priceRow.className = 'pd-price-row';
    priceRow.appendChild(createPrice(product, { inline: true }));
    info.appendChild(priceRow);
    if (offer.onSale && cfg.showBadge) {
      const pill = document.createElement('p');
      pill.className = 'pd-offer-pill';
      pill.textContent = `-${offer.pct}% · Economize ${Catalog.formatPrice(offer.saved)}`;
      info.appendChild(pill);
    }

    const description = descriptionOf(product);
    if (description) {
      const p = document.createElement('p');
      p.className = 'pd-desc';
      p.textContent = description;
      info.appendChild(p);
    }

    const chips = [];
    const unit = weightLabel(product);
    if (unit) chips.push(unit);
    if (product.productionTime) chips.push(String(product.productionTime));
    if (chips.length) {
      const list = document.createElement('div');
      list.className = 'pd-chips';
      chips.forEach((text) => {
        const span = document.createElement('span');
        span.textContent = text;
        list.appendChild(span);
      });
      info.appendChild(list);
    }

    const choices = buildChoices(product, () => refresh());
    if (choices) info.appendChild(choices.node);

    appendProductDetails(info, product);

    // "Combina com": outros produtos da mesma categoria (ou os mais vendidos, se a categoria for pequena).
    const all = getActiveProducts().filter((p) => p.id !== product.id);
    const same = all.filter((p) => p.categoryId === product.categoryId);
    const pairs = same.concat(all.filter((p) => p.categoryId !== product.categoryId)).slice(0, 6);
    if (pairs.length) {
      const section = document.createElement('section');
      section.className = 'pd-pair';
      const h3 = document.createElement('h3');
      h3.textContent = 'Combina com';
      const rail = document.createElement('div');
      rail.className = 'pd-pair__rail';
      pairs.forEach((p) => rail.appendChild(createMiniCard(p)));
      section.append(h3, rail);
      info.appendChild(section);
    }

    scroll.append(hero, info);

    const footer = document.createElement('div');
    footer.className = 'pd-footer';
    const ctrl = document.createElement('div');
    ctrl.className = 'qty-ctrl pd-footer__qty';
    ctrl.setAttribute('role', 'group');
    ctrl.setAttribute('aria-label', 'Quantidade');
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.className = 'is-minus';
    minus.setAttribute('aria-label', 'Diminuir');
    minus.textContent = '−';
    const value = document.createElement('span');
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.setAttribute('aria-label', 'Aumentar');
    plus.textContent = '+';
    ctrl.append(minus, value, plus);

    const cta = document.createElement('button');
    cta.type = 'button';
    cta.className = 'pd-footer__cta';

    function refresh() {
      value.textContent = String(qty);
      const unit = Math.round((offer.effective || 0) * 100) + (choices ? choices.extraCents() : 0);
      const total = (unit * qty) / 100;
      cta.textContent = `Adicionar ${Catalog.formatPrice(total) || ''}`.trim();
      minus.disabled = qty <= min;
      plus.disabled = max !== null && qty + step > max;
    }
    minus.addEventListener('click', () => {
      qty = Math.max(min, qty - step);
      refresh();
    });
    plus.addEventListener('click', () => {
      if (max !== null && qty + step > max) return;
      qty += step;
      refresh();
    });
    cta.addEventListener('click', () => {
      if (choices) {
        // Opções obrigatórias precisam estar escolhidas; cada combinação vira uma linha própria na sacola.
        if (!choices.validate()) return;
        const result = Cart.addItem(product.id, Catalog.clampQuantity(product, qty), choices.selection());
        if (result?.ok === false) {
          announce('Não foi possível adicionar este item');
          return;
        }
        announce(`${product.name} adicionado`);
      } else {
        setQuantity(product, qtyInCart(product.id) + qty);
      }
      closeDetail();
      renderAll();
    });
    refresh();

    footer.append(ctrl, cta);
    screen.append(scroll, footer);

    screen.hidden = false;
    document.body.classList.add('pd-open');
    requestAnimationFrame(() => {
      screen.classList.add('is-open');
      scroll.scrollTop = 0;
    });
  }

  /* ---------- Seções ---------- */
  function createRail(products, cfg) {
    const rail = document.createElement('div');
    rail.className = 'product-rail';
    rail.setAttribute('tabindex', '0');
    rail.setAttribute('role', 'list');
    products.forEach((product) => {
      const card = createProductCard(product, cfg);
      const wrapper = document.createElement('div');
      wrapper.setAttribute('role', 'listitem');
      wrapper.className = 'product-rail__item';
      wrapper.appendChild(card);
      rail.appendChild(wrapper);
    });
    return rail;
  }

  function createGallery(products, cfg) {
    const grid = document.createElement('div');
    grid.className = 'product-gallery';
    grid.setAttribute('role', 'list');
    products.forEach((product) => {
      const wrapper = document.createElement('div');
      wrapper.setAttribute('role', 'listitem');
      wrapper.appendChild(createGalleryItem(product, cfg));
      grid.appendChild(wrapper);
    });
    return grid;
  }

  function createList(products, cfg) {
    const list = document.createElement('div');
    list.className = 'product-list';
    list.setAttribute('role', 'list');
    products.forEach((product) => {
      const item = createListItem(product, cfg);
      const wrapper = document.createElement('div');
      wrapper.setAttribute('role', 'listitem');
      wrapper.appendChild(item);
      list.appendChild(wrapper);
    });
    return list;
  }

  function createSection(title, products, options = {}) {
    if (!products.length) return null;
    const cfg = uiConfig();
    const section = document.createElement('section');
    section.className = 'section-block';
    if (options.id) section.id = options.id;
    if (options.categoryId) section.dataset.categoryId = options.categoryId;

    const head = document.createElement('div');
    head.className = 'section-head';
    const h2 = document.createElement('h2');
    h2.textContent = title;
    head.appendChild(h2);

    const asRail = options.rail === true || (options.rail !== false && cfg.layout === 'grade');
    let body;
    if (asRail) body = createRail(products, cfg);
    else if (cfg.layout === 'galeria') body = createGallery(products, cfg);
    else body = createList(products, cfg);
    section.append(head, body);
    return section;
  }

  /* ---------- Banner de ofertas ---------- */
  function renderPromoBanner(offers) {
    if (!els.banner) return;
    const tema = currentTema();
    const custom = String(tema.banner_texto || '').trim();
    let text = custom;
    if (!text && offers.length) {
      const top = Math.max(...offers.map((p) => offerInfo(p).pct));
      text = top > 0
        ? `Até ${top}% off em ${offers.length} ${offers.length === 1 ? 'produto' : 'produtos'}`
        : '';
    }
    els.banner.hidden = !text || Boolean(searchTerm);
    if (!text) return;
    els.bannerEyebrow.textContent = uiConfig().copy.bannerEyebrow || 'Ofertas da semana';
    els.bannerText.textContent = text;
  }

  /* ---------- Categorias + scrollspy ---------- */
  /**
   * Base da barra de categorias na posição em que ela fica fixa (colada sob o cabeçalho).
   * Não usa a posição atual: no topo da página a barra ainda não está fixa e daria um valor maior.
   */
  function railOffset() {
    const top = parseFloat(window.getComputedStyle(els.rail).top) || 0;
    return top + els.rail.offsetHeight;
  }

  function setActiveCategory(id, { keepVisible = true } = {}) {
    activeCategory = id;
    let activeBtn = null;
    els.rail.querySelectorAll('.cat-chip').forEach((btn) => {
      const on = btn.dataset.category === String(id);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) activeBtn = btn;
    });
    // Mantém o chip ativo visível dentro da barra (só rolagem horizontal da própria barra).
    if (keepVisible && activeBtn) {
      const rail = els.rail;
      const left = activeBtn.offsetLeft - (rail.clientWidth - activeBtn.offsetWidth) / 2;
      rail.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
    }
  }

  function scrollToCategory(id) {
    pinnedCategory = id;
    setActiveCategory(id);
    if (id === 'all') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById(`section-${id}`);
    if (!target) return;
    const top = target.getBoundingClientRect().top + window.scrollY - railOffset() - 6;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }

  function renderCategories() {
    const categories = getAvailableCategories();
    const signature = categories.map((c) => `${c.id}:${c.name}`).join('|');
    if (signature === railSignature && els.rail.childElementCount) {
      setActiveCategory(activeCategory, { keepVisible: false });
      return;
    }
    railSignature = signature;
    els.rail.replaceChildren();

    const makeChip = (id, label) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-chip';
      btn.dataset.category = String(id);
      btn.textContent = label;
      btn.addEventListener('click', () => scrollToCategory(id));
      return btn;
    };

    els.rail.appendChild(makeChip('all', 'Todos'));
    categories.forEach((category) => els.rail.appendChild(makeChip(category.id, category.name)));
    setActiveCategory(activeCategory, { keepVisible: false });
  }

  /** A categoria ativa na barra acompanha a seção que está sob a barra ao rolar entre os produtos. */
  function updateCategoryFromScroll() {
    if (pinnedCategory !== null) return;
    const sections = Array.from(els.sections.querySelectorAll('.section-block[data-category-id]'));
    if (!sections.length) return;
    const line = railOffset() + 12;
    let current = 'all';
    sections.forEach((section) => {
      if (section.getBoundingClientRect().top <= line) current = section.dataset.categoryId;
    });
    // No fim da página a última categoria vira a ativa, mesmo que sua seção seja curta.
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    if (atBottom && window.scrollY > 0) current = sections[sections.length - 1].dataset.categoryId;
    if (current !== activeCategory) setActiveCategory(current);
  }

  function bindScrollSpy() {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      // setTimeout (e não rAF): continua funcionando em abas/painéis com animação pausada.
      window.setTimeout(() => {
        ticking = false;
        updateCategoryFromScroll();
      }, 50);
    };
    // Rolagem feita pelo cliente (dedo, roda do mouse ou teclado) solta a categoria escolhida no chip.
    ['wheel', 'touchstart', 'keydown'].forEach((name) => {
      window.addEventListener(name, () => { pinnedCategory = null; }, { passive: true });
    });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
  }

  /* ---------- Busca (somente pelo nome do produto) ---------- */
  function normalizeText(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function bindSearch() {
    if (!els.search) return;
    let timer = 0;
    els.search.addEventListener('input', () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        searchTerm = els.search.value || '';
        renderAll();
      }, 120);
    });
  }

  function renderSections() {
    const all = getActiveProducts().slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const categories = getAvailableCategories();
    els.sections.replaceChildren();

    if (!all.length) {
      els.sections.hidden = true;
      els.unavailable.hidden = false;
      els.unavailable.querySelector('h2').textContent = 'Nenhum produto disponível';
      els.unavailable.querySelector('p').textContent = 'Volte em breve — o cardápio está sendo atualizado.';
      return;
    }

    els.unavailable.hidden = true;
    els.sections.hidden = false;

    const frag = document.createDocumentFragment();
    const term = normalizeText(searchTerm.trim());

    if (term) {
      const found = all.filter((p) => normalizeText(p.name).includes(term));
      const section = createSection(`Resultados (${found.length})`, found, { rail: false });
      if (section) {
        frag.appendChild(section);
      } else {
        const empty = document.createElement('div');
        empty.className = 'catalog-state';
        const h2 = document.createElement('h2');
        h2.textContent = 'Nada encontrado';
        const p = document.createElement('p');
        p.textContent = 'Tente outro nome ou limpe a busca.';
        empty.append(h2, p);
        frag.appendChild(empty);
      }
      els.sections.appendChild(frag);
      return;
    }

    const shown = new Set();
    const offers = all.filter((p) => offerInfo(p).onSale);
    const offersSection = createSection(uiConfig().copy.offers, offers, { rail: false });
    if (offersSection) {
      frag.appendChild(offersSection);
      offers.forEach((p) => shown.add(p.id));
    }

    // Só destaques reais, sem repetir ofertas — nunca completa a lista com o resto do cardápio.
    const featured = all.filter((p) => (p.featured === true || p.destaque === true) && !shown.has(p.id)).slice(0, 8);
    const featuredSection = createSection(uiConfig().copy.featured, featured, { rail: true });
    if (featuredSection) frag.appendChild(featuredSection);

    categories.forEach((category) => {
      const list = all.filter((p) => p.categoryId === category.id);
      const section = createSection(category.name, list, {
        id: `section-${category.id}`,
        categoryId: category.id,
      });
      if (section) frag.appendChild(section);
    });

    els.sections.appendChild(frag);
    updateCategoryFromScroll();
  }

  function renderOrderBar() {
    const count = Cart.getCartCount();
    const total = Cart.getCartSubtotal();
    const empty = count <= 0;
    els.shell.classList.toggle('is-empty-cart', empty);
    // A barra do rodapé só aparece quando há itens; o acesso à sacola é feito por ela.
    els.orderBar.hidden = empty;
    els.orderBar.classList.toggle('order-bar--empty', empty);
    if (els.orderCta) {
      els.orderCta.setAttribute('aria-disabled', empty ? 'true' : 'false');
      els.orderCta.classList.toggle('is-disabled', empty);
      if (empty) els.orderCta.setAttribute('tabindex', '-1');
      else els.orderCta.removeAttribute('tabindex');
    }
    els.orderCount.textContent = empty
      ? 'Sacola vazia'
      : (count === 1 ? '1 item' : `${count} itens`);
    els.orderTotal.textContent = empty
      ? 'R$ 0,00'
      : (Catalog.formatPrice(total) || 'R$ 0,00');
  }

  function renderAll() {
    renderStoreMeta();
    renderPromoBanner(getActiveProducts().filter((p) => offerInfo(p).onSale));
    renderCategories();
    renderSections();
    renderOrderBar();
  }

  function syncShopWhatsAppLink() {
    const phone = String(
      window.AmanteigadosStorefrontConfig?.whatsappPhone
      || window.AmanteigadosWhatsApp?.phone
      || '5518981465499',
    ).replace(/\D/g, '');
    document.querySelectorAll('[data-wa-shop]').forEach((link) => {
      link.href = `https://wa.me/${phone}`;
    });
  }

  // Atalho do painel só aparece em navegador que já entrou no /admin (dica gravada pelo admin.js).
  // É apenas visual: o acesso real continua protegido pelo login no servidor.
  function syncAdminShortcut() {
    const foot = document.getElementById('menuAdminFoot');
    if (!foot) return;
    let logged = false;
    try { logged = window.localStorage.getItem('admin_logged_hint') === '1'; } catch { logged = false; }
    foot.hidden = !logged;
  }

  function bindMenu() {
    const open = () => {
      if (!els.menuSheet) return;
      syncAdminShortcut();
      els.menuSheet.hidden = false;
      els.menuBackdrop.hidden = false;
      document.body.classList.add('menu-open');
      els.menuToggle?.setAttribute('aria-expanded', 'true');
      requestAnimationFrame(() => els.menuSheet.classList.add('is-open'));
    };
    const close = () => {
      if (!els.menuSheet) return;
      els.menuSheet.classList.remove('is-open');
      document.body.classList.remove('menu-open');
      els.menuToggle?.setAttribute('aria-expanded', 'false');
      window.setTimeout(() => {
        els.menuSheet.hidden = true;
        if (els.menuBackdrop) els.menuBackdrop.hidden = true;
      }, 180);
    };
    els.menuToggle?.addEventListener('click', () => {
      if (els.menuSheet.hidden) open();
      else close();
    });
    els.menuClose?.addEventListener('click', close);
    els.menuBackdrop?.addEventListener('click', close);
    els.menuSheet?.querySelectorAll('a').forEach((link) => link.addEventListener('click', close));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !els.menuSheet?.hidden) close();
    });
    syncShopWhatsAppLink();
  }

  async function boot() {
    bindMenu();
    bindSearch();
    bindScrollSpy();
    applySegment();
    renderStoreMeta();
    Cart.loadCart();
    Catalog.hydrateFromCache?.();
    // Só pinta cedo com cache live da própria loja — nunca o demo Amanteigados.
    if (Catalog.getMode() === 'live' && Catalog.getProducts()?.length) {
      els.loading.hidden = true;
      els.unavailable.hidden = true;
      renderAll();
    }

    try {
      await Catalog.loadFromApi();
      els.loading.hidden = true;
      els.unavailable.hidden = true;
      renderAll();
    } catch {
      els.loading.hidden = true;
      if (Catalog.getMode() === 'live' && Catalog.getProducts()?.length) {
        els.unavailable.hidden = true;
        renderAll();
      } else {
        els.unavailable.hidden = false;
        els.sections.hidden = true;
      }
    }
  }

  window.addEventListener('amanteigados:catalogo-atualizado', renderAll);
  document.addEventListener('amanteigados:theme-ready', () => {
    applySegment();
    renderStoreMeta();
    if (!els.sections.hidden) renderAll();
  });
  // Mantém aberto/fechado atualizado sem recarregar a página.
  window.setInterval(renderHours, 60000);
  window.addEventListener('amanteigados:carrinho-atualizado', () => {
    renderOrderBar();
    // Atualiza só o controle de quantidade, sem perder o scroll dos carrosséis.
    document.querySelectorAll('.product-card').forEach((card) => {
      const id = card.dataset.productId;
      const product = Catalog.getProductById(id) || Catalog.getProductById(Number(id));
      if (!product) return;
      const control = card.querySelector('.qty-add, .qty-ctrl');
      if (control) control.replaceWith(createQtyControl(product, { wide: Boolean(control.closest('.product-card--list')) }));
    });
  });

  boot();
})();
