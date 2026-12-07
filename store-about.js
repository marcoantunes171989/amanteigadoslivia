/* "Sobre a loja": dados do estabelecimento preenchidos no painel (descrição, endereço, contato,
   horários, entrega e pagamento). Só mostra o que a loja cadastrou. Dados internos nunca chegam aqui. */
(function () {
  'use strict';

  const PAGAMENTO = {
    pix: 'Pix',
    dinheiro: 'Dinheiro',
    credito: 'Cartão de crédito',
    debito: 'Cartão de débito',
    vale_refeicao: 'Vale-refeição',
    vale_alimentacao: 'Vale-alimentação',
  };

  const brl = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

  function tema() {
    return window.AmanteigadosStorefrontTheme?.tema || {};
  }

  function safeHttp(url) {
    try {
      const parsed = new URL(String(url || ''));
      return /^https?:$/.test(parsed.protocol) ? parsed.toString() : '';
    } catch {
      return '';
    }
  }

  function phoneLabel(digits) {
    const d = String(digits || '').replace(/\D/g, '');
    if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
    return d;
  }

  function addressLine(e) {
    const rua = [e.logradouro, e.numero].filter(Boolean).join(', ');
    const area = [e.complemento, e.bairro].filter(Boolean).join(' · ');
    const cidade = [e.cidade, e.uf].filter(Boolean).join(' - ');
    return [rua, area, cidade, e.cep].filter(Boolean).join(' · ');
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function link(href, text, { external = true } = {}) {
    const a = el('a', 'about-link', text);
    a.href = href;
    if (external) {
      a.target = '_blank';
      a.rel = 'noopener';
    }
    return a;
  }

  function section(title) {
    const wrap = el('section', 'about-section');
    wrap.appendChild(el('h3', null, title));
    return wrap;
  }

  function line(label, content) {
    const row = el('p', 'about-line');
    if (label) row.appendChild(el('strong', null, `${label}: `));
    row.append(content instanceof Node ? content : document.createTextNode(String(content)));
    return row;
  }

  function build() {
    const t = tema();
    const p = t.perfil || {};
    const end = p.endereco || {};
    const ate = p.atendimento || {};
    const pag = p.pagamento || {};
    const root = el('div', 'about-body');
    let count = 0;
    const add = (node) => { if (node) { root.appendChild(node); count += 1; } };

    if (p.slogan || p.descricao) {
      const s = section('A loja');
      if (p.slogan) s.appendChild(el('p', 'about-slogan', p.slogan));
      if (p.descricao) s.appendChild(el('p', 'about-text', p.descricao));
      add(s);
    }

    const endereco = addressLine(end);
    if (end.logradouro && endereco && ate.aceita_retirada !== false) {
      const s = section('Endereço');
      s.appendChild(el('p', 'about-text', endereco));
      if (end.referencia) s.appendChild(el('p', 'about-hint', `Referência: ${end.referencia}`));
      const map = safeHttp(end.mapa_url) || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}`;
      s.appendChild(link(map, 'Como chegar'));
      add(s);
    }

    const contatos = [];
    const wa = String(t.whatsapp_telefone || '').replace(/\D/g, '');
    if (wa) contatos.push(line('WhatsApp', link(`https://wa.me/${wa}`, `+${wa.slice(0, 2)} ${wa.slice(2, 4)} ${wa.slice(4)}`)));
    if (p.telefone) contatos.push(line('Telefone', link(`tel:+${p.telefone.length <= 11 ? `55${p.telefone}` : p.telefone}`, phoneLabel(p.telefone), { external: false })));
    if (p.email) contatos.push(line('E-mail', link(`mailto:${p.email}`, p.email, { external: false })));
    if (p.instagram) contatos.push(line('Instagram', link(`https://instagram.com/${encodeURIComponent(p.instagram)}`, `@${p.instagram}`)));
    if (safeHttp(p.facebook)) contatos.push(line('Facebook', link(safeHttp(p.facebook), 'Abrir página')));
    if (safeHttp(p.site)) contatos.push(line('Site', link(safeHttp(p.site), safeHttp(p.site).replace(/^https?:\/\//, '').replace(/\/$/, ''))));
    if (contatos.length) {
      const s = section('Contato');
      contatos.forEach((row) => s.appendChild(row));
      add(s);
    }

    const Hours = window.AmanteigadosStoreHours;
    if (Hours?.hasSchedule && Hours.hasSchedule(Hours.normalizeSchedule(t.horario_funcionamento))) {
      const s = section('Horário de funcionamento');
      const list = el('ul', 'about-hours');
      Hours.weekSummary(t.horario_funcionamento).forEach((row) => {
        const li = el('li');
        li.append(el('strong', null, row.dias), el('span', null, row.texto));
        list.appendChild(li);
      });
      s.appendChild(list);
      add(s);
    }

    const entrega = [];
    const modos = [];
    if (ate.aceita_retirada !== false) modos.push('retirada');
    if (ate.aceita_entrega !== false) modos.push('entrega');
    if (modos.length === 1) entrega.push(line('Atendimento', modos[0] === 'retirada' ? 'Somente retirada no balcão' : 'Somente entrega'));
    if (ate.aceita_entrega !== false) {
      if (ate.taxa_entrega != null) entrega.push(line('Taxa de entrega', ate.taxa_entrega > 0 ? brl(ate.taxa_entrega) : 'Grátis'));
      if (ate.entrega_gratis_acima != null && ate.entrega_gratis_acima > 0) entrega.push(line('Entrega grátis', `em pedidos a partir de ${brl(ate.entrega_gratis_acima)}`));
      if (ate.tempo_entrega) entrega.push(line('Tempo de entrega', ate.tempo_entrega));
      if (ate.area_entrega) entrega.push(line('Atendemos', ate.area_entrega));
    }
    if (ate.tempo_preparo) entrega.push(line('Tempo de preparo', ate.tempo_preparo));
    if (t.pedido_minimo != null && Number(t.pedido_minimo) > 0) entrega.push(line('Pedido mínimo', brl(Number(t.pedido_minimo))));
    if (entrega.length) {
      const s = section('Retirada e entrega');
      entrega.forEach((row) => s.appendChild(row));
      add(s);
    }

    const formas = (pag.formas || []).map((id) => PAGAMENTO[id]).filter(Boolean);
    if (formas.length || pag.observacao) {
      const s = section('Formas de pagamento');
      if (formas.length) {
        const chips = el('div', 'about-chips');
        formas.forEach((name) => chips.appendChild(el('span', 'about-chip', name)));
        s.appendChild(chips);
      }
      if (pag.observacao) s.appendChild(el('p', 'about-hint', pag.observacao));
      s.appendChild(el('p', 'about-hint', 'O pagamento é combinado direto com a loja.'));
      add(s);
    }

    if (!count) root.appendChild(el('p', 'about-text', 'A loja ainda não preencheu estas informações.'));
    return root;
  }

  let ui = null;

  function ensure() {
    if (ui) return ui;
    const backdrop = el('div', 'about-backdrop');
    backdrop.hidden = true;
    const sheet = el('aside', 'about-sheet');
    sheet.hidden = true;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'Sobre a loja');
    document.body.append(backdrop, sheet);
    backdrop.addEventListener('click', close);
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !sheet.hidden) close();
    });
    ui = { backdrop, sheet };
    return ui;
  }

  function close() {
    if (!ui || ui.sheet.hidden) return;
    ui.sheet.classList.remove('is-open');
    document.body.classList.remove('about-open');
    window.setTimeout(() => {
      ui.sheet.hidden = true;
      ui.backdrop.hidden = true;
      ui.sheet.replaceChildren();
    }, 200);
  }

  function open() {
    const { backdrop, sheet } = ensure();
    const head = el('div', 'about-head');
    head.appendChild(el('h2', null, window.AmanteigadosStorefrontTheme?.nomeExibicao || 'Sobre a loja'));
    const closeBtn = el('button', 'about-close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Fechar');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', close);
    head.appendChild(closeBtn);
    const scroll = el('div', 'about-scroll');
    scroll.appendChild(build());
    sheet.replaceChildren(head, scroll);
    backdrop.hidden = false;
    sheet.hidden = false;
    document.body.classList.add('about-open');
    requestAnimationFrame(() => sheet.classList.add('is-open'));
    closeBtn.focus({ preventScroll: true });
  }

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest?.('[data-store-about]');
    if (!trigger) return;
    event.preventDefault();
    open();
  });

  window.AmanteigadosStoreAbout = Object.freeze({ open, close, build });
})();
