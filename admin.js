import { readSidebarCollapsed, writeSidebarCollapsed, ENCOMENDA_TIPO_LABELS, QUANTIDADE_MINIMA_DEFAULT, QUANTIDADE_MINIMA_KEY, formatIsoToBrDate, formatWhatsAppMaskDisplay, normalizeQuantidadeMinimaMap, isAgendamentoFuturo, saoPauloDateTimeParts } from './ui-core.js';
import {
  DATA_LOAD_ERROR_MESSAGE,
  DIALOG_CLOSE_LABEL,
  PROD_PUBLISH_CONFIRMATION,
  canAccessGestao,
  canAccessNavGroup,
  canAccessReportTab,
  canAccessView,
  canEnableProductionUpdateButton,
  creatablePerfisFor,
  decideSessionErrorAction,
  PIN_HINT,
  SENHA_HINT,
  isPerfilComPin,
  perfilBadgeLabel,
  perfilFormLabel,
  pinValidationMessage,
  publicationBadgeClass,
  publicationStatusLabel,
  releaseCheckTone,
  requestStatusBadgeClass,
  requestStatusLabel,
  resolveAllowedReportTab,
  resolveAllowedView,
  saleStatusBadgeClass,
  saleStatusLabel,
  sessionDisplayName,
  shouldCloseDialogOnBackdrop,
  shouldRunLiveOpsPoll,
  vendasLiveSignature,
  solicitacoesLiveSignature,
  newVendaIds,
  LIVE_OPS_POLL_MS,
  productFormUsesEmbalagens,
  rememberProductFormLayout,
  clearProductFormLayout,
} from './admin-session-ui.js';
import {
  DASHBOARD_CUSTOM_ID,
  DASHBOARD_EMPTY_INSIGHTS,
  DASHBOARD_PERIODS,
  DASHBOARD_PERIOD_DEFAULT,
  buildDashboardModel,
  createLatestGate,
  customDashboardRange,
  dashboardQuery,
  dashboardRange,
  formatAxisBrl,
  formatAxisCount,
  formatBrl,
  formatDayKey,
  formatDeltaText,
  formatPercent,
  formatPeriodLabel,
  niceMax,
  previousDashboardRange,
  validateCustomPeriod,
} from './admin-dashboard.js';
import {
  VIEW_RESOURCES,
  createDirtyViews,
  createViewCache,
  createViewNavigator,
  isFormField,
} from './admin-view-cache.js';
import {
  IMAGE_FILE_ACCEPT,
  MAX_IMAGE_BYTES,
  isAcceptedImageFile,
  optimizeImageFile,
} from './admin-image-optimize.js';

  const loginView = document.getElementById('loginView');
  const appView = document.getElementById('appView');
  const loginForm = document.getElementById('loginForm');
  const loginError = document.getElementById('loginError');
  const loginButton = document.getElementById('loginButton');
  const logoutButton = document.getElementById('logoutButton');
  const menuToggle = document.getElementById('menuToggle');
  const adminSidebar = document.getElementById('adminSidebar');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');
  const toastRegion = document.getElementById('toastRegion');
  const formDialog = document.getElementById('formDialog');
  const resourceForm = document.getElementById('resourceForm');
  const views = {
    overview: document.getElementById('overviewView'),
    categories: document.getElementById('categoriesView'),
    products: document.getElementById('productsView'),
    branding: document.getElementById('brandingView'),
    homeContent: document.getElementById('homeContentView'),
    encomendasContent: document.getElementById('encomendasContentView'),
    festasContent: document.getElementById('festasContentView'),
    personalizadosContent: document.getElementById('personalizadosContentView'),
    sales: document.getElementById('salesView'),
    requests: document.getElementById('requestsView'),
    reports: document.getElementById('reportsView'),
    publications: document.getElementById('publicationsView'),
    audit: document.getElementById('auditView'),
    users: document.getElementById('usersView'),
    empresas: document.getElementById('empresasView'),
  };

  const TITLES = {
    overview: ['Painel', 'Dashboard', 'Indicadores e desempenho da operação.'],
    categories: ['Catálogo', 'Categorias', 'Organize as categorias ativas do cardápio.'],
    products: ['Catálogo', 'Produtos', 'Gerencie nomes, preços, imagens e disponibilidade.'],
    branding: ['Conteúdo', 'Meu estabelecimento', 'Dados, contato, endereço, entrega, pagamento e aparência da loja.'],
    homeContent: ['Conteúdo', 'Página Inicial', 'Hero, destaques e chamadas da home.'],
    encomendasContent: ['Conteúdo', 'Encomendas', 'Chamada, galeria e textos da seção.'],
    festasContent: ['Conteúdo', 'Festas', 'Aniversário, presente, celebrações, eventos e lembranças.'],
    personalizadosContent: ['Conteúdo', 'Personalizados', 'Descrição, CTA e galeria de trabalhos.'],
    sales: ['Operação', 'Vendas', 'Acompanhe pedidos e o status de cada venda.'],
    requests: ['Operação', 'Solicitações', 'Pedidos de encomenda, festas e personalizados.'],
    reports: ['Análise', 'Relatórios', 'Acompanhe o desempenho do negócio.'],
    publications: ['Gestão', 'Publicações', 'Controle a validação e a promoção das versões homologadas para produção.'],
    audit: ['Gestão', 'Auditoria', 'Consulte o histórico de ações administrativas.'],
    users: ['Gestão', 'Usuários', 'Gerencie acessos do painel.'],
    empresas: ['Gestão', 'Empresas', 'Cadastre estabelecimentos, URL de acesso e cores.'],
  };

  // Última requisição de Dashboard vence: respostas antigas são descartadas (ver createLatestGate).
  const dashboardGate = createLatestGate();
  const state = {
    view: 'overview',
    catalog: { resumo: {}, categorias: [], produtos: [] },
    reports: null,
    vendas: [],
    solicitacoes: [],
    requestStatus: 'NOVA',
    conteudo: { configuracoes: [], conteudos: [] },
    empresa: { empresa: null, tema: null, empresas: [] },
    loginEmpresaSlug: '',
    loginEmpresa: null,
    loginTema: null,
    usuarios: [],
    auditoria: [],
    publicacoes: null,
    promotionDryRun: null,
    productQuery: '',
    productFilter: 'todos',
    dashboardPeriod: DASHBOARD_PERIOD_DEFAULT,
    dashboard: null,
    dashboardCustom: { inicio: '', fim: '' },
    dashboardCustomRange: null,
    dashboardCustomError: '',
    dashboardLoading: false,
    dashboardError: false,
    salesPeriod: 'hoje',
    salesStatus: 'todos',
    reportTab: 'visao',
    reportPeriod: '30d',
    reportStart: '',
    reportEnd: '',
    auditPeriod: '',
    auditUser: '',
    auditAction: '',
    auditEntity: '',
    auditResult: '',
    auditPage: 1,
    auditPagination: { pagina: 1, limite: 10, total: 0, total_paginas: 1 },
    slugManual: false,
    pendingFile: null,
    sessao: null,
    formDirty: false,
  };

  // Cache só em memória (ver admin-view-cache.js). Limpo no logout para não vazar dados entre sessões.
  const viewCache = createViewCache();
  const viewDirty = createDirtyViews();

  function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === 'className') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'htmlFor') node.htmlFor = value;
      else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
      else node.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children) {
      if (child) node.append(child);
    }
    return node;
  }

  function svgEl(tag, attrs = {}, children = []) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    node.append(...children);
    return node;
  }

  function svgIcon(d) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.8');
    path.setAttribute('stroke-linecap', 'round');
    svg.append(path);
    return svg;
  }

  function closeIconBtn(onClose) {
    return el('button', {
      type: 'button',
      className: 'dialog-close',
      'aria-label': DIALOG_CLOSE_LABEL,
      onClick: onClose,
    }, [svgIcon('M6 6l12 12M18 6 6 18')]);
  }

  function dialogFrame({ eyebrow, title, description, children, cancelLabel = 'Cancelar', submitLabel = 'Salvar', onClose, size = 'medium', badge = null }) {
    const close = onClose || (() => formDialog.close());
    formDialog.className = `admin-dialog is-${size}`;
    return el('div', { className: 'dialog-body' }, [
      el('header', { className: 'dialog-header' }, [
        el('div', { className: 'dialog-heading' }, [
          eyebrow ? el('p', { className: 'eyebrow', text: eyebrow }) : null,
          el('div', { className: 'dialog-title-line' }, [
            el('h2', { text: title }),
            badge,
          ]),
          description ? el('p', { className: 'dialog-description', text: description }) : null,
        ]),
        closeIconBtn(close),
      ]),
      el('div', { className: 'dialog-fields' }, [
        ...(Array.isArray(children) ? children : [children]),
        el('p', { id: 'formError', className: 'form-error', hidden: true }),
      ]),
      el('footer', { className: 'dialog-actions' }, [
        el('button', { className: 'btn btn-ghost', type: 'button', text: cancelLabel, onClick: close }),
        el('button', { className: 'btn btn-primary', type: 'submit', text: submitLabel }),
      ]),
    ]);
  }

  function createBtn(label, onClick) {
    return el('button', { className: 'btn btn-primary btn-create', type: 'button', onClick }, [
      svgIcon('M12 5v14M5 12h14'),
      el('span', { text: label }),
    ]);
  }

  function editBtn(onClick, label = 'Editar') {
    return el('button', { className: 'btn btn-ghost btn-small btn-edit', type: 'button', onClick }, [
      svgIcon('M4 20h4L18 10l-4-4L4 16v4Zm11-13 4 4'),
      el('span', { text: label }),
    ]);
  }

  function pageHeading(view, actions = []) {
    const titles = TITLES[view] || TITLES.overview;
    return el('div', { className: 'page-heading' }, [
      el('div', { className: 'page-heading-copy' }, [
        el('p', { className: 'eyebrow', text: titles[0] }),
        el('h2', { text: titles[1] }),
        el('p', { className: 'muted', text: titles[2] || '' }),
      ]),
      actions.filter(Boolean).length ? el('div', { className: 'page-heading-actions' }, actions.filter(Boolean)) : null,
    ]);
  }

  function markFormPristine() {
    state.formDirty = false;
  }

  function bindFormDirty() {
    markFormPristine();
  }

  function askTypedConfirm({ title, description, confirmPhrase, confirmLabel = 'Confirmar' }) {
    const dialog = document.getElementById('confirmDialog');
    const form = document.getElementById('confirmForm');
    if (!dialog || !form) return Promise.resolve(false);
    dialog.className = 'admin-dialog is-small';
    return new Promise((resolve) => {
      const finish = (value) => {
        dialog.close();
        resolve(value);
      };
      const typedInput = el('input', {
        id: 'typedConfirm',
        name: 'typed_confirm',
        type: 'text',
        autocomplete: 'off',
        spellcheck: 'false',
        required: true,
      });
      const submitBtn = el('button', { className: 'btn btn-primary', type: 'submit', text: confirmLabel, disabled: true });
      typedInput.addEventListener('input', () => {
        submitBtn.disabled = typedInput.value !== confirmPhrase;
      });
      form.replaceChildren(el('div', { className: 'dialog-body' }, [
        el('div', { className: 'dialog-header' }, [
          el('div', { className: 'dialog-heading' }, [
            el('p', { className: 'eyebrow', text: 'Confirmação de alto risco' }),
            el('h2', { text: title }),
            description ? el('p', { className: 'dialog-description', text: description }) : null,
          ]),
          closeIconBtn(() => finish(false)),
        ]),
        el('div', { className: 'dialog-fields' }, [
          field('typed_confirm', `Digite ${confirmPhrase}`, typedInput),
        ]),
        el('div', { className: 'dialog-actions' }, [
          el('button', { className: 'btn btn-ghost', type: 'button', text: 'Cancelar', onClick: () => finish(false) }),
          submitBtn,
        ]),
      ]));
      const onSubmit = (event) => {
        event.preventDefault();
        if (typedInput.value !== confirmPhrase) return;
        form.removeEventListener('submit', onSubmit);
        finish(true);
      };
      form.addEventListener('submit', onSubmit);
      dialog.showModal();
      typedInput.focus();
    });
  }

  function askConfirm({ title, description, confirmLabel = 'Confirmar', danger = false }) {
    const dialog = document.getElementById('confirmDialog');
    const form = document.getElementById('confirmForm');
    if (!dialog || !form) return Promise.resolve(false);
    dialog.className = 'admin-dialog is-small';
    return new Promise((resolve) => {
      const finish = (value) => {
        dialog.close();
        resolve(value);
      };
      form.replaceChildren(el('div', { className: 'dialog-body' }, [
        el('div', { className: 'dialog-header' }, [
          el('div', { className: 'dialog-heading' }, [
            el('p', { className: 'eyebrow', text: 'Confirmação' }),
            el('h2', { text: title }),
            description ? el('p', { className: 'dialog-description', text: description }) : null,
          ]),
          closeIconBtn(() => finish(false)),
        ]),
        el('div', { className: 'dialog-fields' }),
        el('div', { className: 'dialog-actions' }, [
          el('button', { className: 'btn btn-ghost', type: 'button', value: 'cancel', text: 'Cancelar', onClick: () => finish(false) }),
          el('button', { className: danger ? 'btn btn-danger' : 'btn btn-primary', type: 'submit', value: 'confirm', text: confirmLabel }),
        ]),
      ]));
      const onSubmit = (event) => {
        event.preventDefault();
        form.removeEventListener('submit', onSubmit);
        finish(true);
      };
      form.addEventListener('submit', onSubmit);
      dialog.showModal();
    });
  }

  function toast(message, success = true) {
    const variant = success === 'warning' ? ' is-warning' : success ? ' is-success' : ' is-error';
    const node = el('div', { className: `toast${variant}`, text: message });
    toastRegion.append(node);
    setTimeout(() => node.remove(), 4200);
  }

  function money(centavos) {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format((Number(centavos) || 0) / 100);
  }

  function formatDate(value) {
    if (!value) return '—';
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
  }

  function formatDateOnly(value) {
    if (!value) return '—';
    return formatIsoToBrDate(value) || '—';
  }

  function slugFromName(name) {
    return String(name || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function isSafeImageUrl(url) {
    if (!url) return false;
    if (url.startsWith('assets/') || url.startsWith('/')) return true;
    try {
      const parsed = new URL(url, window.location.origin);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  function thumb(url, alt) {
    if (isSafeImageUrl(url)) return el('img', { className: 'thumb', src: url, alt: alt || '' });
    return el('div', { className: 'thumb placeholder', text: 'Sem imagem' });
  }

  // Leituras (GET) idênticas em andamento compartilham a mesma resposta:
  // duas telas pedindo o catálogo ao mesmo tempo viram uma só chamada ao servidor.
  const inflightGets = new Map();

  async function request(url, options = {}) {
    // Qualquer escrita torna os dados em memória vencidos: a próxima entrada na tela revalida em background.
    if (options.method && options.method !== 'GET') viewCache.invalidateAll();
    const isRead = (!options.method || options.method === 'GET') && !options.body;
    if (!isRead) {
      // Leitura iniciada antes da escrita pode trazer dado antigo: não reaproveitar depois dela.
      inflightGets.clear();
      return sendRequest(url, options);
    }
    const pending = inflightGets.get(url);
    if (pending) return pending;
    const promise = sendRequest(url, options).finally(() => {
      if (inflightGets.get(url) === promise) inflightGets.delete(url);
    });
    inflightGets.set(url, promise);
    return promise;
  }

  async function sendRequest(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
      ...options,
    });
    const contentType = response.headers.get('content-type') || '';
    let payload = null;
    if (contentType.includes('application/json')) {
      try { payload = await response.json(); } catch { payload = null; }
    } else {
      payload = await response.text();
    }
    if (!response.ok) {
      const error = new Error(payload?.message || payload?.error || 'request_failed');
      error.status = response.status;
      error.code = payload?.error || 'request_failed';
      error.payload = payload;
      const action = decideSessionErrorAction(response.status);
      if (action === 'login' && !String(url).includes('/api/admin/login')) {
        showLogin();
      }
      throw error;
    }
    return payload;
  }

  function hideDataError() {
    document.getElementById('dataErrorBanner')?.classList.add('hidden');
  }

  function showDataError() {
    document.getElementById('dataErrorBanner')?.classList.remove('hidden');
  }

  function establishmentDisplayName() {
    const tema = state.empresa?.tema || state.loginTema;
    const empresa = state.empresa?.empresa || state.loginEmpresa;
    return String(
      tema?.nome_exibicao
      || empresa?.nome_fantasia
      || 'Painel Administrativo',
    ).trim() || 'Painel Administrativo';
  }

  // Logo só aparece quando houver imagem cadastrada e carregada; nunca há logo padrão no projeto.
  function bindAdminLogo(img) {
    if (img.dataset.logoBound === '1') return;
    img.dataset.logoBound = '1';
    img.addEventListener('load', () => { img.hidden = false; });
    img.addEventListener('error', () => { img.hidden = true; });
  }

  function renderSidebarBrand() {
    const nome = establishmentDisplayName();
    const tema = state.empresa?.tema || state.loginTema;
    const logo = absoluteAssetUrl(tema?.logo_topo_url || tema?.logo_favicon_url);
    const nameEl = document.getElementById('sidebarEmpresaNome');
    const logoEl = document.getElementById('sidebarLogo');
    if (nameEl) nameEl.textContent = nome;
    if (logoEl) {
      bindAdminLogo(logoEl);
      if (logo) {
        if (logoEl.getAttribute('src') !== logo) logoEl.src = logo;
      } else {
        logoEl.removeAttribute('src');
        logoEl.hidden = true;
      }
      logoEl.alt = nome;
    }
  }

  function applySessionChrome() {
    const session = currentSession();
    // Menu lateral: Gerente/Administrador veem Dashboard + Catálogo + Operação(Vendas).
    // Conteúdo, Análise, Gestão e Solicitações ficam só para SUPER_ADMIN (HTML já nasce oculto).
    document.querySelectorAll('.nav-group[data-nav-group]').forEach((group) => {
      const name = group.dataset.navGroup;
      group.classList.toggle('hidden', !canAccessNavGroup(name, session));
    });
    document.querySelectorAll('.nav-btn[data-requires-super="true"]').forEach((button) => {
      const view = button.dataset.view;
      button.classList.toggle('hidden', !canAccessView(view, session));
    });
    state.view = resolveAllowedView(state.view, session);
    state.reportTab = resolveAllowedReportTab(state.reportTab, session);
    renderSidebarBrand();
    renderAdminUser();
  }

  async function logout() {
    closeUserSheet();
    clearProductFormLayout(window.localStorage);
    try { await request('/api/admin/logout', { method: 'POST' }); } catch { /* still return */ }
    showLogin();
  }

  function closeUserSheet(options = {}) {
    const sheet = document.getElementById('adminUserMenu');
    const trigger = document.getElementById('adminUserTrigger');
    if (sheet) sheet.hidden = true;
    trigger?.setAttribute('aria-expanded', 'false');
    if (options.restoreFocus) trigger?.focus();
  }

  function isPhoneAdmin() {
    return window.matchMedia('(max-width: 720px)').matches;
  }

  function renderAdminUser() {
    const mount = document.getElementById('adminUser');
    if (!mount) return;
    const session = currentSession();
    if (!session.id_usuario_admin && !session.email) {
      mount.hidden = true;
      mount.replaceChildren();
      return;
    }
    mount.hidden = false;
    const name = sessionDisplayName(session);
    const menu = document.getElementById('adminUserMenu');
    const wasOpen = Boolean(menu && !menu.hidden);
    mount.replaceChildren(
      el('button', {
        type: 'button',
        className: 'admin-user-trigger',
        id: 'adminUserTrigger',
        'aria-haspopup': 'menu',
        'aria-expanded': wasOpen ? 'true' : 'false',
        'aria-controls': 'adminUserMenu',
        'aria-label': `Conta de ${name}`,
        onClick: (event) => {
          event.stopPropagation();
          const sheet = document.getElementById('adminUserMenu');
          const trigger = document.getElementById('adminUserTrigger');
          const willOpen = Boolean(sheet?.hidden);
          if (sheet) sheet.hidden = !willOpen;
          trigger?.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        },
      }, [
        el('span', { className: 'admin-user-name', text: name }),
        el('span', { className: 'admin-user-chevron', 'aria-hidden': 'true' }, [svgIcon('M6 9l6 6 6-6')]),
      ]),
      el('div', {
        className: 'admin-user-sheet',
        id: 'adminUserMenu',
        hidden: !wasOpen,
        role: 'menu',
        'aria-label': 'Menu da conta',
        onClick: (event) => event.stopPropagation(),
      }, [
        el('button', {
          className: 'admin-user-logout',
          type: 'button',
          role: 'menuitem',
          onClick: logout,
        }, [
          svgIcon('M15 5h4v14h-4M10 12h9M12 8l4 4-4 4'),
          el('span', { text: 'Sair' }),
        ]),
      ]),
    );
  }

  function closeDrawer() {
    adminSidebar.classList.remove('is-open');
    sidebarBackdrop.classList.add('hidden');
    document.body.classList.remove('drawer-locked');
    menuToggle?.setAttribute('aria-expanded', 'false');
  }

  function openDrawer() {
    closeUserSheet();
    adminSidebar.classList.add('is-open');
    sidebarBackdrop.classList.remove('hidden');
    document.body.classList.add('drawer-locked');
    menuToggle?.setAttribute('aria-expanded', 'true');
  }

  function applySidebarCollapsed(collapsed) {
    document.getElementById('appView')?.classList.toggle('is-collapsed', collapsed);
    const button = document.getElementById('sidebarCollapse');
    if (button) {
      button.setAttribute('aria-pressed', collapsed ? 'true' : 'false');
      button.setAttribute('data-tooltip', collapsed ? 'Expandir menu' : 'Recolher menu');
      const label = button.querySelector('span');
      if (label) label.textContent = collapsed ? 'Expandir menu' : 'Recolher menu';
    }
  }

  function activeNavGroup() {
    return document.querySelector(`.nav-group .nav-btn[data-view="${state.view}"]`)?.closest('.nav-group') ?? null;
  }

  // Accordion exclusivo: no máximo um grupo aberto. openGroup = null recolhe todos.
  function updateNavGroups(openGroup) {
    const activeGroup = activeNavGroup();
    document.querySelectorAll('.nav-group').forEach((group) => {
      const isOpen = group === openGroup;
      group.classList.toggle('is-open', isOpen);
      group.classList.toggle('has-active', group === activeGroup);
      group.querySelector('.nav-group-toggle')?.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });
  }

  function setView(view) {
    // Acesso programático a view de Gestão sem SUPER_ADMIN cai no Dashboard (fail closed).
    view = resolveAllowedView(view, currentSession());
    state.view = view;
    document.querySelectorAll('.nav-btn[data-view]').forEach((button) => {
      const active = button.dataset.view === view;
      button.classList.toggle('is-active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    updateNavGroups(activeNavGroup());
    Object.entries(views).forEach(([name, node]) => {
      node.classList.toggle('hidden', name !== view);
    });
    const titles = TITLES[view];
    document.getElementById('viewEyebrow').textContent = titles[0];
    document.getElementById('viewTitle').textContent = titles[1];
    const subtitle = document.getElementById('viewSubtitle');
    if (subtitle) subtitle.textContent = titles[2] || '';
    document.getElementById('viewBreadcrumb').textContent = `Início / ${titles[0]} / ${titles[1]}`;
    closeDrawer();
    closeUserSheet();
    // Render imediato a partir do cache (ou esqueleto no 1º acesso); a revalidação não bloqueia o clique.
    enterView(view);
    syncLiveOpsWatch();
  }

  // ---- Live ops: Vendas/Solicitações atualizam com a tela aberta (sem F5) ----
  let liveOpsTimer = null;
  let liveOpsInFlight = false;

  function stopLiveOpsWatch() {
    if (liveOpsTimer) {
      clearInterval(liveOpsTimer);
      liveOpsTimer = null;
    }
  }

  function syncLiveOpsWatch() {
    stopLiveOpsWatch();
    if (!shouldRunLiveOpsPoll({ view: state.view, documentHidden: document.hidden })) return;
    liveOpsTimer = setInterval(() => {
      softRefreshLiveOps().catch(() => {});
    }, LIVE_OPS_POLL_MS);
  }

  async function softRefreshLiveOps() {
    if (liveOpsInFlight) return;
    if (!shouldRunLiveOpsPoll({ view: state.view, documentHidden: document.hidden })) return;
    liveOpsInFlight = true;
    try {
      if (state.view === 'sales') {
        const previous = state.vendas || [];
        const before = vendasLiveSignature(previous);
        const payload = await request(
          `/api/admin/vendas?periodo=${encodeURIComponent(state.salesPeriod)}&status=${encodeURIComponent(state.salesStatus)}`,
        );
        if (state.view !== 'sales') return;
        const next = payload.vendas || [];
        state.vendas = next;
        viewCache.mark('sales', cacheKeyOf('sales'));
        if (vendasLiveSignature(next) !== before) {
          const novos = newVendaIds(previous, next);
          paintView('sales');
          if (novos.length) {
            const first = next.find((item) => String(item.id_venda) === novos[0]);
            const label = first?.numero_pedido != null ? `Pedido ${first.numero_pedido}` : 'Novo pedido';
            toast(`${label} recebido.`);
          }
        }
        return;
      }
      if (state.view === 'requests') {
        const before = solicitacoesLiveSignature(state.solicitacoes);
        const payload = await request('/api/admin/solicitacoes');
        if (state.view !== 'requests') return;
        const next = payload.solicitacoes || [];
        state.solicitacoes = next;
        viewCache.mark('requests', cacheKeyOf('requests'));
        if (solicitacoesLiveSignature(next) !== before) paintView('requests');
      }
    } finally {
      liveOpsInFlight = false;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    syncLiveOpsWatch();
    softRefreshLiveOps().catch(() => {});
  });

  function badge(active) {
    return el('span', { className: active ? 'badge badge-ok' : 'badge badge-off', text: active ? 'Ativo' : 'Inativo' });
  }

  function metric(label, value) {
    return el('article', { className: 'card' }, [
      el('span', { text: label }),
      el('strong', { text: String(value ?? 0) }),
    ]);
  }

  function emptyState(text) {
    return el('p', { className: 'empty', text });
  }

  function periodQuery() {
    const params = new URLSearchParams({ periodo: state.reportPeriod === 'personalizado' ? '30d' : state.reportPeriod });
    if (state.reportPeriod === 'personalizado') {
      if (state.reportStart) params.set('data_inicio', state.reportStart);
      if (state.reportEnd) params.set('data_fim', state.reportEnd);
    }
    return params;
  }

  function periodFilters(onChange) {
    const options = [
      ['hoje', 'Hoje'],
      ['7d', '7 dias'],
      ['30d', '30 dias'],
      ['mes', 'Este mês'],
      ['personalizado', 'Personalizado'],
    ];
    return el('div', { className: 'period-filters' }, [
      ...options.map(([id, label]) => el('button', {
        className: `chip${state.reportPeriod === id ? ' is-active' : ''}`,
        type: 'button',
        text: label,
        onClick: () => { state.reportPeriod = id; onChange(); },
      })),
      state.reportPeriod === 'personalizado' ? el('div', { className: 'period-custom' }, [
        field('reportStart', 'Data inicial', el('input', {
          id: 'reportStart', type: 'date', value: state.reportStart,
          onChange: (event) => { state.reportStart = event.target.value; onChange(); },
        })),
        field('reportEnd', 'Data final', el('input', {
          id: 'reportEnd', type: 'date', value: state.reportEnd,
          onChange: (event) => { state.reportEnd = event.target.value; onChange(); },
        })),
      ]) : null,
    ]);
  }

  function chart(rows, key) {
    const max = Math.max(1, ...rows.map((row) => Number(row[key] || 0)));
    if (!rows.length) return emptyState('Nenhuma venda encontrada para este período.');
    return el('div', { className: 'chart' }, rows.map((row) => el('div', {
      className: `chart-bar${key.includes('faturamento') ? ' is-alt' : ''}`,
      title: `${row.dia}: ${row[key]}`,
      style: `height:${Math.max(8, (Number(row[key] || 0) / max) * 132)}px`,
    })));
  }

  // Loaders: só gravam em state se isCurrent() ainda for verdadeiro (resposta obsoleta não sobrescreve), e retornam se aplicaram.
  async function loadCatalog(isCurrent = () => true) {
    const catalog = await request('/api/admin/catalogo');
    if (!isCurrent()) return false;
    state.catalog = catalog;
    if (state.catalog?.sessao) {
      applySessaoPayload({
        usuario: {
          ...currentSession(),
          ...state.catalog.sessao,
        },
      });
    }
    return true;
  }

  function currentSession() {
    return state.sessao || {};
  }

  function isSelfUser(user) {
    return Boolean(user?.id_usuario_admin && String(currentSession().id_usuario_admin) === String(user.id_usuario_admin));
  }

  function canResetProtectedPassword(user) {
    return user?.protegido === true
      && isSelfUser(user)
      && currentSession().perfil === 'SUPER_ADMIN';
  }

  async function loadReports(isCurrent = () => true) {
    const reports = await request(`/api/admin/relatorios?${periodQuery()}`);
    if (!isCurrent()) return false;
    state.reports = reports;
    return true;
  }

  // Duas leituras de relatório em paralelo: período atual e anterior equivalente (só intervalo, sem backend novo).
  // O catálogo não depende do período e NÃO é recarregado aqui.
  // Retorna false quando a resposta já ficou obsoleta (o usuário trocou o período no meio).
  async function loadDashboard(range) {
    const latest = dashboardGate.next();
    state.dashboardLoading = true;
    state.dashboardError = false;
    try {
      const [atual, previo] = await Promise.all([
        request(`/api/admin/relatorios?${dashboardQuery(range)}`),
        request(`/api/admin/relatorios?${dashboardQuery(previousDashboardRange(range))}`),
      ]);
      if (!latest.isLatest()) return false;
      state.dashboard = { range, atual, anterior: previo };
      return true;
    } catch (error) {
      // Cancelamento por nova seleção não é erro para o usuário.
      if (!latest.isLatest()) return false;
      state.dashboardError = true;
      throw error;
    } finally {
      if (latest.isLatest()) state.dashboardLoading = false;
    }
  }

  // Período vigente da tela: presets sempre "agora"; personalizado só após "Aplicar".
  function currentDashboardRange() {
    if (state.dashboardPeriod === DASHBOARD_CUSTOM_ID && state.dashboardCustomRange) return state.dashboardCustomRange;
    if (state.dashboardPeriod === DASHBOARD_CUSTOM_ID) state.dashboardPeriod = DASHBOARD_PERIOD_DEFAULT;
    return dashboardRange(state.dashboardPeriod);
  }

  // Clique em preset: feedback visual imediato, depois a consulta. Personalizado só mostra os campos.
  function selectDashboardPeriod(id) {
    state.dashboardPeriod = id;
    state.dashboardCustomError = '';
    if (id === DASHBOARD_CUSTOM_ID) {
      keepDashboardFocus(renderDashboardToolbar);
      return;
    }
    refreshDashboardPeriod(dashboardRange(id));
  }

  function applyCustomDashboardPeriod() {
    const { inicio, fim } = state.dashboardCustom;
    state.dashboardCustomError = validateCustomPeriod(inicio, fim) || '';
    if (state.dashboardCustomError) {
      keepDashboardFocus(renderDashboardToolbar);
      return;
    }
    state.dashboardCustomRange = customDashboardRange(inicio, fim);
    refreshDashboardPeriod(state.dashboardCustomRange);
  }

  async function refreshDashboardPeriod(range) {
    // loadDashboard marca "atualizando" de forma síncrona antes do primeiro await, então o toolbar já reflete o estado.
    const pending = loadDashboard(range);
    keepDashboardFocus(renderDashboardToolbar);
    try {
      if (await pending && state.view === 'overview') renderOverview();
    } catch (error) {
      if (state.view === 'overview') keepDashboardFocus(renderDashboardToolbar);
      if (decideSessionErrorAction(error.status) === 'login') {
        showLogin();
        return;
      }
      toast(error.message || DATA_LOAD_ERROR_MESSAGE, false);
    }
  }

  // Mantém o foco no controle que o usuário usava quando o cabeçalho é reconstruído.
  function keepDashboardFocus(render) {
    const key = document.activeElement?.dataset?.focusKey;
    render();
    if (key) views.overview.querySelector(`[data-focus-key="${key}"]`)?.focus({ preventScroll: true });
  }

  async function loadSales(isCurrent = () => true) {
    const payload = await request(`/api/admin/vendas?periodo=${encodeURIComponent(state.salesPeriod)}&status=${encodeURIComponent(state.salesStatus)}`);
    if (!isCurrent()) return false;
    state.vendas = payload.vendas || [];
    return true;
  }

  async function loadUsers(isCurrent = () => true) {
    const payload = await request('/api/admin/usuarios');
    if (!isCurrent()) return false;
    state.usuarios = payload.usuarios || [];
    return true;
  }

  function auditFetchQuery() {
    const params = new URLSearchParams();
    if (state.auditPeriod) params.set('periodo', state.auditPeriod);
    if (state.auditUser) params.set('usuario', state.auditUser);
    if (state.auditAction) params.set('acao', state.auditAction);
    if (state.auditEntity) params.set('entidade', state.auditEntity);
    if (state.auditResult) params.set('sucesso', state.auditResult);
    params.set('pagina', String(state.auditPage || 1));
    params.set('limite', '10');
    return params;
  }

  async function loadAudit(isCurrent = () => true) {
    const payload = await request(`/api/admin/auditoria?${auditFetchQuery()}`);
    if (!isCurrent()) return false;
    state.auditoria = payload.eventos || [];
    state.auditPagination = payload.paginacao || { pagina: 1, limite: 10, total: 0, total_paginas: 1 };
    return true;
  }

  async function loadPublications(isCurrent = () => true) {
    const publicacoes = await request('/api/admin/publicacoes');
    if (!isCurrent()) return false;
    state.publicacoes = publicacoes;
    return true;
  }

  async function loadContent(isCurrent = () => true) {
    const conteudo = await request('/api/admin/conteudo');
    if (!isCurrent()) return false;
    state.conteudo = conteudo;
    return true;
  }

  async function loadEmpresa(isCurrent = () => true) {
    const payload = await request('/api/admin/empresa');
    if (!isCurrent()) return false;
    state.empresa = {
      empresa: payload.empresa || null,
      tema: payload.tema || null,
      empresas: payload.empresas || [],
    };
    if (payload.empresa?.id_empresa && state.sessao) {
      state.sessao.id_empresa = payload.empresa.id_empresa;
    }
    renderSidebarBrand();
    return true;
  }

  async function loadRequests(isCurrent = () => true) {
    const payload = await request('/api/admin/solicitacoes');
    if (!isCurrent()) return false;
    state.solicitacoes = payload.solicitacoes || [];
    return true;
  }

  const RESOURCE_LOADERS = {
    catalog: (isCurrent) => loadCatalog(isCurrent),
    dashboard: () => loadDashboard(currentDashboardRange()),
    content: (isCurrent) => loadContent(isCurrent),
    empresa: (isCurrent) => loadEmpresa(isCurrent),
    sales: (isCurrent) => loadSales(isCurrent),
    requests: (isCurrent) => loadRequests(isCurrent),
    reports: (isCurrent) => loadReports(isCurrent),
    publications: (isCurrent) => loadPublications(isCurrent),
    audit: (isCurrent) => loadAudit(isCurrent),
    users: (isCurrent) => loadUsers(isCurrent),
  };

  // Chave do cache: identifica o filtro/período que gerou os dados. Dados de outro filtro não são reaproveitados.
  function cacheKeyOf(resource) {
    switch (resource) {
      case 'sales': return `${state.salesPeriod}|${state.salesStatus}`;
      case 'reports': return periodQuery().toString();
      case 'audit': return auditFetchQuery().toString();
      case 'dashboard': {
        const custom = state.dashboardCustomRange;
        if (state.dashboardPeriod === DASHBOARD_CUSTOM_ID && custom) return `custom|${custom.inicio.getTime()}|${custom.fim.getTime()}`;
        return state.dashboardPeriod;
      }
      default: return 'default';
    }
  }

  async function loadResource(name, isCurrent) {
    const applied = await RESOURCE_LOADERS[name](isCurrent);
    if (applied) viewCache.mark(name, cacheKeyOf(name));
    return applied;
  }

  // Pinta a view a partir de state (já carregado). Só a view ativa é desenhada.
  function renderOverviewIfCurrent(dashboardAtual) {
    if (dashboardAtual && state.view === 'overview') renderOverview();
  }

  function paintView(view) {
    if (view === 'overview') renderOverviewIfCurrent(state.dashboard);
    else if (view === 'categories') renderCategories();
    else if (view === 'products') renderProducts();
    else if (['branding', 'homeContent', 'encomendasContent', 'festasContent', 'personalizadosContent'].includes(view)) renderContentView();
    else if (view === 'sales') renderSales();
    else if (view === 'requests') renderRequests();
    else if (view === 'reports') renderReports();
    else if (view === 'publications') renderPublications();
    else if (view === 'audit') renderAudit();
    else if (view === 'users') renderUsers();
    else if (view === 'empresas') renderEmpresas();
  }

  // Primeiro acesso sem dados: estrutura da tela imediatamente, sem overlay e sem bloquear o menu.
  function renderViewSkeleton(view) {
    views[view].replaceChildren(
      pageHeading(view),
      el('div', { className: 'view-skeleton', role: 'status', 'aria-live': 'polite', 'aria-label': 'Carregando dados' }, [
        el('div', { className: 'skeleton view-skeleton-block' }),
        el('div', { className: 'skeleton view-skeleton-line' }),
        el('div', { className: 'skeleton view-skeleton-line' }),
      ]),
    );
  }

  function renderViewLoadError(view) {
    views[view].replaceChildren(pageHeading(view), emptyState(DATA_LOAD_ERROR_MESSAGE));
  }

  function filteredRequests() {
    if (!state.requestStatus) return state.solicitacoes;
    return state.solicitacoes.filter((item) => item.status_solicitacao === state.requestStatus);
  }

  // Ao reentrar (clique no menu): pinta o que já está em memória e revalida só o vencido. Ver admin-view-cache.js.
  const viewNavigator = createViewNavigator({
    cache: viewCache,
    dirty: viewDirty,
    currentView: () => state.view,
    resourcesFor: (view) => VIEW_RESOURCES[view] || [],
    keyOf: cacheKeyOf,
    load: loadResource,
    paint: paintView,
    skeleton: renderViewSkeleton,
    onError: handleViewError,
  });

  function enterView(view) {
    hideDataError();
    return viewNavigator.enter(view);
  }

  // Recarga explícita (ação do usuário, escrita ou erro "Tentar novamente"): sempre renderiza o resultado.
  function refreshView() {
    hideDataError();
    return viewNavigator.refresh(state.view);
  }

  function handleViewError(error, { view, hasData }) {
    const action = decideSessionErrorAction(error.status);
    if (action === 'login') {
      showLogin();
      return;
    }
    // Com dados anteriores, a tela continua visível; sem dados, mostra o estado de erro no lugar do esqueleto.
    if (!hasData) renderViewLoadError(view);
    if (action === 'retry') {
      showDataError();
      toast(DATA_LOAD_ERROR_MESSAGE, false);
      return;
    }
    if (action === 'forbidden') {
      toast(error.message || 'Sem permissão para esta ação.', false);
      return;
    }
    if (action === 'rate_limit') {
      toast(error.message || 'Muitas tentativas. Tente novamente em instantes.', false);
      return;
    }
    toast(error.message || DATA_LOAD_ERROR_MESSAGE, false);
  }

  // Logout/401: nada de dados administrativos em memória para a próxima sessão.
  function clearAdminData() {
    prefetchToken += 1; // interrompe a pré-carga da sessão anterior
    inflightGets.clear();
    viewCache.clear();
    viewDirty.clearAll();
    state.catalog = { resumo: {}, categorias: [], produtos: [] };
    state.reports = null;
    state.vendas = [];
    state.solicitacoes = [];
    state.conteudo = { configuracoes: [], conteudos: [] };
    state.empresa = { empresa: null, tema: null, empresas: [] };
    state.usuarios = [];
    state.auditoria = [];
    state.publicacoes = null;
    state.dashboard = null;
  }

  function renderOverview() {
    const data = state.dashboard;
    if (!data) return;
    const model = buildDashboardModel({
      range: data.range,
      atual: data.atual,
      anterior: data.anterior,
      catalogoProdutos: state.catalog.produtos || [],
    });
    const fin = model.financeiro;
    const sections = [
      dashSection('Resultado do período', [
        el('div', { className: 'dash-kpis' }, [
          kpiCard('Faturamento', formatBrl(fin.faturamento.atual), fin.faturamento, 'money'),
          kpiCard('Pedidos', String(fin.pedidos.atual), fin.pedidos, 'count'),
          kpiCard('Ticket médio', formatBrl(fin.ticket.atual), fin.ticket, 'money'),
          kpiCard('Vendas confirmadas', String(fin.confirmadas.atual), fin.confirmadas, 'count'),
        ]),
      ]),
      dashSection('Catálogo atual', [
        el('div', { className: 'dash-kpis dash-kpis--compact' }, [
          metric('Produtos ativos', model.catalogo.produtos_ativos),
          metric('Categorias ativas', model.catalogo.categorias_ativas),
          metric('Produtos em destaque', model.catalogo.destaques),
          metric('Promoções ativas', model.catalogo.promocoes_ativas),
        ]),
        el('p', { className: 'dash-note', text: `${model.catalogo.sem_imagem} sem imagem · ${model.catalogo.sem_preco_vigente} sem preço vigente` }),
      ]),
      dashSection('Evolução', [
        el('div', { className: 'dash-grid' }, [
          dashCard('Faturamento por dia', model.temFaturamento
            ? revenueChart(model.serie)
            : dashEmpty('Sem vendas confirmadas no período', 'Os gráficos serão exibidos assim que houver vendas confirmadas.')),
          dashCard('Pedidos por dia', model.temPedidos
            ? orderBars(model.serie)
            : dashEmpty('Sem pedidos no período', 'Os gráficos serão exibidos assim que houver pedidos.')),
        ]),
      ]),
      dashSection('Vendas e produtos', [
        el('div', { className: 'dash-grid' }, [
          dashCard('Produtos mais vendidos', model.topProdutos.length
            ? rankingList(model.topProdutos)
            : dashEmpty('Sem produtos vendidos', 'O ranking aparece quando houver vendas confirmadas.')),
          dashCard('Vendas por categoria', model.categorias.length
            ? categoryList(model.categorias)
            : dashEmpty('Sem categorias vendidas', 'A distribuição aparece quando houver vendas confirmadas.')),
        ]),
      ]),
      dashSection('Insights e desempenho', [
        el('div', { className: 'dash-grid' }, [
          dashCard('Insights', model.insights.length
            ? el('ul', { className: 'dash-insights' }, model.insights.map((text) => el('li', { text })))
            : el('p', { className: 'muted dash-note', text: DASHBOARD_EMPTY_INSIGHTS })),
          dashCard('Desempenho de produtos', performanceList(model)),
        ]),
      ]),
    ];
    keepDashboardFocus(() => views.overview.replaceChildren(dashboardToolbarNode(), ...sections));
    views.overview.setAttribute('aria-busy', String(state.dashboardLoading));
  }

  // Toolbar de período: nó próprio, trocado no lugar (não remonta os cards a cada clique).
  function renderDashboardToolbar() {
    const current = views.overview.querySelector(':scope > .dash-toolbar');
    const next = dashboardToolbarNode();
    if (current) current.replaceWith(next);
    else views.overview.prepend(next);
    views.overview.setAttribute('aria-busy', String(state.dashboardLoading));
  }

  function dashboardToolbarNode() {
    const selected = state.dashboardPeriod;
    const options = [...DASHBOARD_PERIODS, { id: DASHBOARD_CUSTOM_ID, label: 'Personalizado' }];
    const periodo = state.dashboard?.range ? formatPeriodLabel(state.dashboard.range) : '';
    let status = null;
    if (state.dashboardLoading) status = el('span', { className: 'dash-status', role: 'status', text: 'Atualizando...' });
    else if (state.dashboardError) status = el('span', { className: 'dash-status is-error', role: 'alert', text: 'Não foi possível atualizar o período. Selecione o período novamente para tentar outra vez.' });
    return el('div', { className: 'dash-toolbar' }, [
      el('div', { className: 'dash-toolbar-main' }, [
        el('div', { className: 'period-filters', role: 'group', 'aria-label': 'Período do dashboard' }, options.map((option) => el('button', {
          className: `chip${selected === option.id ? ' is-active' : ''}`,
          type: 'button',
          'aria-pressed': selected === option.id ? 'true' : 'false',
          'data-focus-key': `period:${option.id}`,
          text: option.label,
          onClick: () => selectDashboardPeriod(option.id),
        }))),
        dashboardCustomForm(selected === DASHBOARD_CUSTOM_ID),
      ]),
      el('div', { className: 'dash-toolbar-meta' }, [
        el('p', { className: 'dash-period', text: periodo ? `Período: ${periodo}` : '' }),
        status,
      ]),
    ]);
  }

  // Campos compactos do período personalizado. A consulta só roda em "Aplicar" (sem request a cada tecla).
  // Renderizado sempre (ativo ou não) para reservar a altura da linha no desktop/notebook e evitar
  // o "pulo" vertical do restante do dashboard ao alternar entre os períodos. Ver .dash-period-custom.is-inactive.
  function dashboardCustomForm(active) {
    const { inicio, fim } = state.dashboardCustom;
    const erro = active ? state.dashboardCustomError : null;
    const onDate = (field) => (event) => { state.dashboardCustom[field] = event.target.value; };
    return el('form', {
      className: `dash-period-custom${active ? '' : ' is-inactive'}`,
      novalidate: true,
      'aria-label': 'Período personalizado',
      'aria-hidden': active ? null : 'true',
      inert: active ? null : true,
      onSubmit: (event) => { event.preventDefault(); if (active) applyCustomDashboardPeriod(); },
    }, [
      el('label', { className: 'field' }, [
        el('span', { text: 'Data inicial' }),
        el('input', { type: 'date', name: 'inicio', value: inicio, disabled: !active, tabindex: active ? null : '-1', 'data-focus-key': 'custom:inicio', 'aria-invalid': erro ? 'true' : null, onInput: onDate('inicio'), onChange: onDate('inicio') }),
      ]),
      el('label', { className: 'field' }, [
        el('span', { text: 'Data final' }),
        el('input', { type: 'date', name: 'fim', value: fim, disabled: !active, tabindex: active ? null : '-1', 'data-focus-key': 'custom:fim', 'aria-invalid': erro ? 'true' : null, onInput: onDate('fim'), onChange: onDate('fim') }),
      ]),
      el('button', { type: 'submit', className: 'btn btn-primary btn-small', text: 'Aplicar', disabled: !active, tabindex: active ? null : '-1', 'data-focus-key': 'custom:apply' }),
      erro ? el('p', { className: 'dash-error', role: 'alert', text: erro }) : null,
    ]);
  }

  function dashSection(title, children) {
    return el('section', { className: 'dash-section' }, [el('h3', { text: title }), ...children]);
  }

  function dashCard(title, body, note = null) {
    return el('article', { className: 'card dash-card' }, [
      el('div', { className: 'dash-card-head' }, [
        el('h4', { text: title }),
        note ? el('span', { className: 'muted dash-note', text: note }) : null,
      ]),
      body,
    ]);
  }

  function kpiCard(label, value, delta, kind) {
    return el('article', { className: 'card dash-kpi' }, [
      el('span', { text: label }),
      el('strong', { text: value }),
      el('small', {
        className: `dash-delta is-${delta.base ? delta.status : 'none'}`,
        text: formatDeltaText(delta, kind),
      }),
    ]);
  }

  function dashEmpty(title, description) {
    return el('div', { className: 'dash-empty' }, [
      svgIcon('M4 19h16M7 16V9m5 7V5m5 11v-4'),
      el('strong', { text: title }),
      el('span', { text: description }),
    ]);
  }

  // Eixo X com rótulos espaçados (no máximo ~7) para não sobrepor em períodos longos.
  function xAxis(serie) {
    const step = Math.max(1, Math.ceil(serie.length / 7));
    return el('div', { className: 'dash-xaxis', 'aria-hidden': 'true' }, serie.map((row, index) => el('span', {
      text: index % step === 0 ? formatDayKey(row.dia) : '',
    })));
  }

  function chartFrame(max, axisFormat, plot, serie) {
    return el('div', { className: 'dash-chart' }, [
      el('div', { className: 'dash-yaxis', 'aria-hidden': 'true' }, [
        el('span', { text: axisFormat(max) }),
        el('span', { text: axisFormat(max / 2) }),
        el('span', { text: axisFormat(0) }),
      ]),
      el('div', { className: 'dash-plot-wrap' }, [plot, xAxis(serie)]),
    ]);
  }

  // Área/linha em SVG (escala 0-100 esticada) + pontos e colunas transparentes com tooltip nativo.
  function revenueChart(serie) {
    const max = niceMax(Math.max(0, ...serie.map((row) => row.faturamento_centavos)));
    const n = serie.length;
    const points = serie.map((row, index) => ({
      x: ((index + 0.5) / n) * 100,
      y: 100 - (max ? (row.faturamento_centavos / max) * 100 : 0),
    }));
    const line = points.map((p, index) => `${index ? 'L' : 'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
    const area = `${line} L${points[n - 1].x.toFixed(2)},100 L${points[0].x.toFixed(2)},100 Z`;
    const svg = svgEl('svg', { class: 'dash-line', viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, [
      svgEl('path', { class: 'dash-area', d: area }),
      svgEl('path', { class: 'dash-stroke', d: line }),
    ]);
    const dots = serie.map((row, index) => (row.faturamento_centavos > 0
      ? el('span', { className: 'dash-dot', style: `left:${points[index].x}%;bottom:${100 - points[index].y}%` })
      : null));
    const hits = serie.map((row) => el('div', {
      className: 'dash-col',
      title: `${formatDayKey(row.dia)}: ${formatBrl(row.faturamento_centavos)} (${row.confirmadas} confirmada(s))`,
    }));
    const plot = el('div', { className: 'dash-plot' }, [svg, ...dots, el('div', { className: 'dash-cols' }, hits)]);
    return chartFrame(max, formatAxisBrl, plot, serie);
  }

  function orderBars(serie) {
    const max = niceMax(Math.max(0, ...serie.map((row) => row.pedidos)));
    const cols = serie.map((row) => el('div', {
      className: 'dash-col',
      title: `${formatDayKey(row.dia)}: ${row.pedidos} pedido(s)`,
    }, [el('span', { className: 'dash-col-fill', style: `height:${max ? (row.pedidos / max) * 100 : 0}%` })]));
    const plot = el('div', { className: 'dash-plot' }, [el('div', { className: 'dash-cols' }, cols)]);
    return chartFrame(max, formatAxisCount, plot, serie);
  }

  function rankingList(items) {
    const maxQty = Math.max(1, ...items.map((item) => item.quantidade));
    return el('ol', { className: 'dash-rank' }, items.map((item, index) => el('li', {}, [
      el('span', { className: 'dash-rank-pos', text: String(index + 1), 'aria-hidden': 'true' }),
      el('div', { className: 'dash-rank-main' }, [
        el('strong', { text: item.nome_produto }),
        el('span', { className: 'muted', text: `${item.quantidade} un. · ${formatBrl(item.receita_centavos)} · ${formatPercent(item.participacao)} do faturamento` }),
        el('span', { className: 'dash-bar-track', 'aria-hidden': 'true' }, [
          el('span', { className: 'dash-bar-fill', style: `width:${(item.quantidade / maxQty) * 100}%` }),
        ]),
      ]),
    ])));
  }

  function categoryList(items) {
    return el('ul', { className: 'dash-rank' }, items.map((item) => el('li', {}, [
      el('span', { className: 'dash-rank-pos dash-rank-pos--muted', text: '•', 'aria-hidden': 'true' }),
      el('div', { className: 'dash-rank-main' }, [
        el('strong', { text: item.nome }),
        el('span', { className: 'muted', text: `${formatBrl(item.receita_centavos)} · ${formatPercent(item.participacao)} do faturamento · ${item.quantidade} un.` }),
        el('span', { className: 'dash-bar-track', 'aria-hidden': 'true' }, [
          el('span', { className: 'dash-bar-fill', style: `width:${Math.min(100, item.participacao || 0)}%` }),
        ]),
      ]),
    ])));
  }

  function performanceList(model) {
    if (!model.temFaturamento) {
      return dashEmpty('Sem vendas confirmadas no período', 'O desempenho por produto aparece quando houver vendas confirmadas.');
    }
    const maisVendido = model.topProdutos[0];
    const maiorFat = model.maiorFaturamento;
    const semVenda = model.semVenda;
    const rows = [
      ['Maior faturamento', maiorFat ? `${maiorFat.nome_produto} · ${formatBrl(maiorFat.receita_centavos)}` : '—'],
      ['Maior quantidade', maisVendido ? `${maisVendido.nome_produto} · ${maisVendido.quantidade} un.` : '—'],
      ['Ativos sem venda', String(semVenda.length)],
    ];
    return el('div', { className: 'dash-performance' }, [
      el('ul', { className: 'dash-list' }, rows.map(([label, value]) => el('li', {}, [
        el('span', { className: 'muted', text: label }),
        el('strong', { text: value }),
      ]))),
      semVenda.length
        ? el('p', { className: 'muted dash-note', text: `Sem venda no período: ${semVenda.slice(0, 5).map((item) => item.nome_produto).join(', ')}${semVenda.length > 5 ? ` e mais ${semVenda.length - 5}` : ''}.` })
        : null,
    ]);
  }

  function simpleTable(headers, rows) {
    return el('table', {}, [
      el('thead', {}, [el('tr', {}, headers.map((h) => el('th', { text: h })))]),
      el('tbody', {}, rows.map((row) => el('tr', {}, row.map((cell) => el('td', { text: String(cell ?? '—') }))))),
    ]);
  }

  function renderCategories() {
    const rows = state.catalog.categorias || [];
    views.categories.replaceChildren(
      pageHeading('categories', [
        createBtn('+ Nova categoria', () => openCategoryForm()),
      ]),
      el('div', { className: 'toolbar' }, [
        el('p', { className: 'muted', text: `${rows.length} categoria(s)` }),
      ]),
      el('div', { className: 'table-wrap' }, [
        rows.length ? simpleTable(['Nome', 'Slug', 'Ordem', 'Ativo'], rows.map((item) => [item.nome_categoria, item.slug_categoria, item.ordem_exibicao, item.ativo ? 'Ativo' : 'Inativo'])) : emptyState('Nenhuma categoria cadastrada.'),
        rows.length ? el('div', { className: 'category-cards' }, rows.map((category) => el('article', { className: 'mobile-card' }, [
          el('strong', { text: category.nome_categoria }),
          badge(category.ativo),
          categoryActions(category),
        ]))) : null,
      ]),
    );
    if (rows.length) {
      const tbody = views.categories.querySelector('tbody');
      [...tbody.children].forEach((tr, index) => {
        tr.lastChild.replaceWith(el('td', {}, [categoryActions(rows[index])]));
      });
    }
  }

  function categoryActions(category) {
    return el('div', { className: 'actions' }, [
      editBtn(() => openCategoryForm(category)),
      el('button', { className: 'btn btn-ghost btn-small', type: 'button', text: category.ativo ? 'Desativar' : 'Ativar', onClick: () => mutate('categoria', category.ativo ? 'desativar' : 'ativar', category.id_categoria) }),
    ]);
  }

  /** Preço do produto: com promoção mostra o preço normal riscado e o promocional em destaque. */
  function productPrice(product) {
    if (!product.preco_normal) return el('span', { className: 'muted', text: '—' });
    if (product.promocao_ativa && product.preco_promocional) {
      return el('span', { className: 'price-line' }, [
        el('s', { className: 'muted', text: `R$ ${product.preco_normal}` }),
        el('b', { text: ` R$ ${product.preco_promocional}` }),
      ]);
    }
    return el('span', { className: 'price-line' }, [el('b', { text: `R$ ${product.preco_normal}` })]);
  }

  function filteredProducts() {
    const query = state.productQuery.trim().toLowerCase();
    return (state.catalog.produtos || []).filter((product) => {
      if (state.productFilter === 'ativos' && !product.ativo) return false;
      if (state.productFilter === 'inativos' && product.ativo) return false;
      if (state.productFilter === 'destaques' && !product.destaque) return false;
      if (query && !productSearchText(product).includes(query)) return false;
      return true;
    });
  }

  function applyProductQuery(value) {
    state.productQuery = String(value ?? '');
    const host = document.getElementById('productResults');
    if (host) paintProductResults(host);
    else renderProducts();
  }

  function paintProductResults(host) {
    const rows = filteredProducts();
    host.replaceChildren(
      rows.length ? el('table', {}, [
        el('thead', {}, [el('tr', {}, ['Imagem', 'Produto', 'Categoria', 'Preço', 'Status', 'Ações'].map((h) => el('th', { text: h })))]),
        el('tbody', {}, rows.map((product) => el('tr', {}, [
          el('td', {}, [thumb(product.url_imagem_principal, product.nome_produto)]),
          el('td', { text: product.nome_produto }),
          el('td', { text: product.nome_categoria || '—' }),
          el('td', {}, [productPrice(product)]),
          el('td', {}, [badge(product.ativo)]),
          el('td', {}, [productActions(product)]),
        ]))),
      ]) : emptyState('Nenhum produto encontrado.'),
      rows.length ? el('div', { className: 'product-cards' }, rows.map((product) => el('article', { className: 'mobile-card mobile-card--product' }, [
        el('div', { className: 'mc-row' }, [
          thumb(product.url_imagem_principal, product.nome_produto),
          el('div', { className: 'mc-main' }, [
            el('strong', { text: product.nome_produto }),
            el('span', { className: 'muted', text: product.nome_categoria || '—' }),
            productPrice(product),
          ]),
          badge(product.ativo),
        ]),
        productActions(product),
      ]))) : null,
    );
  }

  function renderProducts() {
    const results = el('div', { className: 'table-wrap', id: 'productResults' });
    const search = el('input', {
      id: 'productSearch',
      className: 'search-input',
      type: 'search',
      placeholder: 'Buscar por nome ou descrição',
      value: state.productQuery,
      autocomplete: 'off',
      onInput: (event) => applyProductQuery(event.target.value),
      onSearch: (event) => applyProductQuery(event.target.value),
    });
    views.products.replaceChildren(
      pageHeading('products', [
        createBtn('+ Novo produto', () => openProductForm()),
      ]),
      el('div', { className: 'toolbar' }, [
        search,
        el('div', { className: 'filters' }, ['todos', 'ativos', 'inativos', 'destaques'].map((filter) => (
          el('button', { className: `chip${state.productFilter === filter ? ' is-active' : ''}`, type: 'button', text: filter[0].toUpperCase() + filter.slice(1), onClick: () => { state.productFilter = filter; renderProducts(); } })
        ))),
      ]),
      results,
    );
    paintProductResults(results);
  }

  function productSearchText(product) {
    return [
      product?.nome_produto,
      product?.descricao_produto,
      product?.slug_produto,
      product?.nome_categoria,
      product?.preco_normal,
      product?.preco_promocional,
    ].join(' ').toLowerCase();
  }

  function productActions(product) {
    return el('div', { className: 'actions product-actions' }, [
      editBtn(() => openProductForm(product)),
      el('button', { className: 'btn btn-ghost btn-small', type: 'button', text: 'Histórico', onClick: () => openProductHistory(product) }),
      el('button', { className: 'btn btn-ghost btn-small', type: 'button', text: product.ativo ? 'Desativar' : 'Ativar', onClick: () => mutate('produto', product.ativo ? 'desativar' : 'ativar', product.id_produto) }),
    ]);
  }

  function configValue(chave) {
    return (state.conteudo.configuracoes || []).find((item) => item.chave_configuracao === chave)?.valor_texto || '';
  }

  function configJson(chave) {
    return (state.conteudo.configuracoes || []).find((item) => item.chave_configuracao === chave)?.valor_json || null;
  }

  function contentsFor(secao, tipo) {
    return (state.conteudo.conteudos || []).filter((item) => item.secao === secao && (!tipo || item.tipo_conteudo === tipo));
  }

  function contentCard(item) {
    const principal = item.imagem_principal || (item.imagens || []).find((image) => image.principal === true) || null;
    const excerpt = String(item.descricao || item.subtitulo || '').slice(0, 140);
    return el('article', { className: 'card content-admin-card' }, [
      el('div', { className: 'content-preview' }, [
        principal
          ? el('img', { src: principal.url_imagem, alt: principal.texto_alternativo || item.titulo || '' })
          : el('span', { className: 'muted', text: 'Sem imagem' }),
      ]),
      el('div', { className: 'card-copy' }, [
        el('span', { className: 'eyebrow', text: item.tipo_conteudo }),
        el('strong', { text: item.titulo || item.tipo_conteudo }),
        excerpt ? el('p', { text: excerpt }) : null,
        badge(item.ativo !== false),
      ]),
      el('div', { className: 'actions' }, [
        editBtn(() => openContentForm(item)),
      ]),
    ]);
  }

  function renderContentView() {
    const view = state.view;
    const target = views[view];
    if (!target) return;
    if (view === 'branding') {
      const tema = state.empresa?.tema || {};
      const empresa = state.empresa?.empresa || {};
      const empresas = state.empresa?.empresas || [];
      const isSuper = canAccessGestao(state.sessao);
      const switcher = isSuper && empresas.length
        ? el('article', { className: 'card content-admin-card' }, [
          el('strong', { text: 'Estabelecimento ativo' }),
          el('p', { className: 'muted', text: 'SUPER_ADMIN pode alternar entre empresas sem alterar dados.' }),
          field('empresa_switch', 'Empresa', el('select', {
            id: 'empresa_switch',
            onChange: async (event) => {
              try {
                await request('/api/admin/empresa', {
                  method: 'POST',
                  body: JSON.stringify({ acao: 'selecionar_empresa', id_empresa: event.target.value }),
                });
                // Limpa payloads da empresa anterior — só a selecionada permanece.
                state.catalog = null;
                state.sales = null;
                state.reports = null;
                state.dashboard = null;
                state.users = null;
                state.solicitacoes = null;
                state.conteudo = null;
                state.empresa = null;
                viewCache.invalidateAll();
                toast('Empresa selecionada.');
                await refreshView();
              } catch (error) {
                toast(error.message || 'Não foi possível trocar de empresa.', false);
              }
            },
          }, empresas.map((item) => el('option', {
            value: item.id_empresa,
            selected: String(item.id_empresa) === String(empresa.id_empresa),
            text: item.nome_fantasia || item.slug,
          })))),
        ])
        : el('article', { className: 'card content-admin-card' }, [
          el('strong', { text: 'Estabelecimento' }),
          el('p', { className: 'muted', text: empresa.nome_fantasia || 'Amanteigados Lívia' }),
          el('p', { className: 'muted', text: `Slug: ${empresa.slug || 'amanteigados-livia'}` }),
        ]);

      target.replaceChildren(
        pageHeading('branding'),
        switcher,
        empresaTemaEditor(tema),
        el('details', { className: 'est-advanced' }, [
          el('summary', { text: 'Avançado: logo do rodapé do site (conteúdo legado)' }),
          el('div', { className: 'content-admin-grid' }, [
            brandingEditor('logo_rodape_url', 'Logo do rodapé (conteúdo legado)', configValue('logo_rodape_url'), true, 'wide'),
          ]),
        ]),
      );
      return;
    }
    const secao = view === 'homeContent' ? 'HOME' : view === 'encomendasContent' ? 'ENCOMENDAS' : view === 'festasContent' ? 'FESTAS' : 'PERSONALIZADOS';
    const items = contentsFor(secao);
    if (view === 'encomendasContent') {
      const chamada = items.find((item) => item.tipo_conteudo === 'CHAMADA') || items[0];
      const galeria = items.find((item) => item.tipo_conteudo === 'GALERIA');
      target.replaceChildren(
        pageHeading(view, [createBtn('+ Novo conteúdo', () => openContentForm({ secao, tipo_conteudo: 'CHAMADA' }))]),
        el('div', { className: 'content-admin-grid' }, [
          chamada ? contentCard(chamada) : emptyState('Nenhum conteúdo nesta seção.'),
          chamada ? imageSlotCard('Imagem principal', chamada) : null,
          galeria ? gallerySlotCard(galeria) : null,
          minimaCard(),
        ].filter(Boolean)),
      );
      return;
    }
    const homeImages = view === 'homeContent'
      ? [
        brandingEditor('hero_imagem_url', 'Imagem do hero', configValue('hero_imagem_url'), true, 'wide'),
        brandingEditor('descubra_imagem_url', 'Imagem de “Descubra nossos amanteigados”', configValue('descubra_imagem_url'), true, 'wide'),
      ]
      : [];
    target.replaceChildren(
      pageHeading(view, [
        createBtn('+ Novo conteúdo', () => openContentForm({ secao, tipo_conteudo: secao === 'FESTAS' ? 'CARD' : 'CHAMADA' })),
      ]),
      el('div', { className: 'content-admin-grid' }, homeImages.concat(items.length ? items.map(contentCard) : [emptyState('Nenhum conteúdo nesta seção.')])),
    );
  }

  function imageSlotCard(title, item) {
    const principal = item.imagem_principal || (item.imagens || []).find((image) => image.principal === true) || null;
    return el('article', { className: 'card content-admin-card' }, [
      el('strong', { text: title }),
      el('div', { className: 'content-preview' }, [
        principal ? el('img', { src: principal.url_imagem, alt: principal.texto_alternativo || title }) : el('span', { className: 'muted', text: 'Sem imagem no slot' }),
      ]),
      el('div', { className: 'actions' }, [
        editBtn(() => openPrincipalImageForm(item, principal), 'Editar imagem'),
      ]),
    ]);
  }

  function gallerySlotCard(item) {
    const galeria = item.galeria || (item.imagens || []).filter((image) => image.principal !== true);
    return el('article', { className: 'card content-admin-card' }, [
      el('strong', { text: 'Galeria' }),
      el('span', { className: 'muted', text: item.titulo || 'Galeria da seção' }),
      galeria.length
        ? el('div', { className: 'thumbs' }, galeria.slice(0, 6).map((image) => thumb(image.url_imagem, image.texto_alternativo)))
        : el('span', { className: 'muted', text: 'Nenhuma imagem extra' }),
      el('div', { className: 'actions' }, [
        editBtn(() => openContentForm(item)),
        el('button', { className: 'btn btn-ghost btn-small', type: 'button', text: '+ Adicionar à galeria', onClick: () => openGalleryAddForm(item) }),
      ]),
    ]);
  }

  function minimaCard() {
    const current = normalizeQuantidadeMinimaMap(configJson(QUANTIDADE_MINIMA_KEY) || QUANTIDADE_MINIMA_DEFAULT);
    const fields = Object.entries(ENCOMENDA_TIPO_LABELS).map(([tipo, label]) => field(`minima_${tipo}`, label, el('input', {
      id: `minima_${tipo}`,
      type: 'number',
      min: '1',
      max: '10000',
      step: '1',
      value: String(current[tipo] || 1),
    })));
    return el('article', { className: 'card' }, [
      el('strong', { text: 'Quantidades mínimas' }),
      el('p', { className: 'muted', text: 'Defina o mínimo por tipo de solicitação.' }),
      el('div', { className: 'minima-grid' }, fields),
      el('button', { className: 'btn btn-primary', type: 'button', text: 'Salvar quantidades mínimas', onClick: saveMinima }),
    ]);
  }

  async function saveMinima() {
    const valor_json = {};
    for (const tipo of Object.keys(ENCOMENDA_TIPO_LABELS)) {
      const parsed = Number.parseInt(document.getElementById(`minima_${tipo}`)?.value || '1', 10);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 10000) {
        toast('Informe um inteiro entre 1 e 10000.', false);
        return;
      }
      valor_json[tipo] = parsed;
    }
    await request('/api/admin/conteudo', {
      method: 'POST',
      body: JSON.stringify({
        acao: 'salvar_configuracao',
        dados: { chave_configuracao: QUANTIDADE_MINIMA_KEY, valor_json },
      }),
    });
    toast('Quantidades mínimas salvas.');
    await refreshView();
  }

  function brandingEditor(chave, label, value, isImage = true, shape = 'wide') {
    return el('article', { className: 'card content-admin-card' }, [
      el('strong', { text: label }),
      isImage ? el('div', { className: `brand-preview-shell ${shape === 'round' ? 'is-round' : 'is-wide'}` }, [
        value ? el('img', { src: value, alt: label }) : el('span', { className: 'muted', text: 'Sem imagem' }),
      ]) : null,
      field(chave, isImage ? 'URL da imagem' : 'Telefone com DDI', el('input', { id: chave, name: chave, value: value || '', type: 'text' })),
      isImage ? el('input', { type: 'file', accept: IMAGE_FILE_ACCEPT, onChange: async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        try {
          const optimized = await optimizeImageFile(file);
          state.pendingFile = optimized.file;
          const url = await uploadSelectedImage(chave === 'logo_topo_url' || chave === 'logo_rodape_url' ? 'site/branding' : 'site');
          state.pendingFile = null;
          await saveConfig(chave, url);
          if (optimized.optimized) toast('Imagem redimensionada automaticamente (máx. 2 MB).');
        } catch (error) {
          state.pendingFile = null;
          toast(error.message || 'Falha no upload.', false);
        }
      } }) : null,
      el('button', { className: 'btn btn-primary', type: 'button', text: 'Salvar', onClick: async () => {
        await saveConfig(chave, document.getElementById(chave).value);
      } }),
    ]);
  }

  const TEMA_DIAS = [
    ['seg', 'Segunda'], ['ter', 'Terça'], ['qua', 'Quarta'], ['qui', 'Quinta'],
    ['sex', 'Sexta'], ['sab', 'Sábado'], ['dom', 'Domingo'],
  ];

  /** Segmentos vêm do registro de layouts da loja (storefront-layouts.js). */
  function temaSegmentoOptions() {
    const list = window.AmanteigadosLayouts?.list?.() || [{ id: 'padrao', label: 'Padrão (sem segmento)' }];
    return list.map((item) => [item.id === 'padrao' ? '' : item.id, item.label]);
  }

  function temaHorarioEditor(horario) {
    const data = horario && typeof horario === 'object' ? horario : {};
    const rows = TEMA_DIAS.map(([dia, label]) => {
      const first = Array.isArray(data[dia]) ? data[dia][0] : null;
      return el('div', { className: 'tema-horario__row' }, [
        el('label', { className: 'status-toggle' }, [
          el('input', { type: 'checkbox', id: `tema_h_${dia}_on`, checked: Boolean(first) }),
          el('span', { text: label }),
        ]),
        el('input', { type: 'time', id: `tema_h_${dia}_abre`, value: first?.abre || '09:00', 'aria-label': `${label}: abre` }),
        el('span', { className: 'muted', text: 'às' }),
        el('input', { type: 'time', id: `tema_h_${dia}_fecha`, value: first?.fecha || '18:00', 'aria-label': `${label}: fecha` }),
      ]);
    });
    return el('div', { className: 'tema-horario' }, rows);
  }

  function readTemaHorario() {
    const out = {};
    TEMA_DIAS.forEach(([dia]) => {
      const on = document.getElementById(`tema_h_${dia}_on`)?.checked;
      const abre = document.getElementById(`tema_h_${dia}_abre`)?.value || '';
      const fecha = document.getElementById(`tema_h_${dia}_fecha`)?.value || '';
      out[dia] = on && abre && fecha ? [{ abre, fecha }] : [];
    });
    return out;
  }

  /* =========================================================
     Meu estabelecimento: tudo que o cliente pode preencher e alterar (identidade, aparência,
     contato, endereço, atendimento, entrega, pagamento e dados internos), em seções navegáveis.
     ========================================================= */
  const EST_SECTIONS = [
    ['est-identidade', 'Identidade'],
    ['est-aparencia', 'Aparência'],
    ['est-contato', 'Contato e redes'],
    ['est-endereco', 'Endereço'],
    ['est-atendimento', 'Atendimento'],
    ['est-entrega', 'Entrega e pagamento'],
    ['est-interno', 'Dados internos'],
  ];
  const EST_FORMAS_PAGAMENTO = [
    ['pix', 'Pix'], ['dinheiro', 'Dinheiro'], ['credito', 'Cartão de crédito'], ['debito', 'Cartão de débito'],
    ['vale_refeicao', 'Vale-refeição'], ['vale_alimentacao', 'Vale-alimentação'],
  ];
  const EST_UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

  function estHexToRgb(hex) {
    const m = String(hex || '').trim().match(/^#?([0-9a-f]{6})$/i);
    if (!m) return null;
    return [0, 2, 4].map((i) => Number.parseInt(m[1].slice(i, i + 2), 16));
  }

  function estLuminance(hex) {
    const rgb = estHexToRgb(hex);
    if (!rgb) return null;
    const [r, g, b] = rgb.map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function estContrast(a, b) {
    const la = estLuminance(a);
    const lb = estLuminance(b);
    if (la == null || lb == null) return null;
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  function estCard(id, title, sub, children) {
    return el('section', { className: 'card est-card', id }, [
      el('div', { className: 'est-card__head' }, [
        el('h3', { text: title }),
        sub ? el('p', { className: 'est-card__sub', text: sub }) : null,
      ]),
      el('div', { className: 'form-grid' }, children),
    ]);
  }

  function estText(id, label, value, { full = false, maxlength, placeholder, type = 'text', inputMode, autocomplete, hint } = {}) {
    const control = el('input', {
      id,
      name: id,
      type,
      value: value || '',
      maxlength,
      placeholder,
      inputmode: inputMode,
      autocomplete: autocomplete || 'off',
    });
    const wrap = field(id, label, control, full);
    if (hint) wrap.appendChild(el('span', { className: 'hint', text: hint }));
    return wrap;
  }

  function estToggle(id, label, checked, hint) {
    return el('div', { className: 'est-toggle full' }, [
      el('label', { className: 'status-toggle' }, [el('input', { type: 'checkbox', id, checked: Boolean(checked) }), el('span', { text: label })]),
      hint ? el('span', { className: 'hint', text: hint }) : null,
    ]);
  }

  function estMoney(value) {
    return value != null && value !== '' ? String(value).replace('.', ',') : '';
  }

  function estMask(input, fn) {
    input.addEventListener('input', () => {
      const start = input.selectionStart;
      const before = input.value;
      input.value = fn(before);
      if (document.activeElement === input && input.value.length === before.length) {
        try { input.setSelectionRange(start, start); } catch { /* ignore */ }
      }
    });
  }

  const estMaskCep = (v) => { const d = String(v).replace(/\D/g, '').slice(0, 8); return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d; };
  const estMaskCnpj = (v) => {
    const d = String(v).replace(/\D/g, '').slice(0, 14);
    return d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2');
  };
  const estMaskPhone = (v) => {
    const d = String(v).replace(/\D/g, '').slice(0, 11);
    if (d.length <= 2) return d ? `(${d}` : '';
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    return d.length <= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  };

  /** Itens que ajudam o cliente da loja a completar o cadastro (mostrados no topo da tela). */
  function estCompleteness(tema, empresa) {
    const perfil = tema.perfil || {};
    const end = perfil.endereco || {};
    const ate = perfil.atendimento || {};
    const horarios = Object.values(tema.horario_funcionamento || {}).some((lista) => Array.isArray(lista) && lista.length);
    return [
      ['est-identidade', 'Logo da loja', Boolean(tema.logo_topo_url)],
      ['est-identidade', 'Descrição da loja', Boolean(perfil.descricao)],
      ['est-contato', 'WhatsApp', Boolean(tema.whatsapp_telefone)],
      ['est-contato', 'Telefone ou e-mail', Boolean(perfil.telefone || perfil.email)],
      ['est-contato', 'Instagram', Boolean(perfil.instagram)],
      ['est-endereco', 'Endereço', Boolean(end.logradouro && end.cidade)],
      ['est-atendimento', 'Horário de funcionamento', horarios],
      ['est-entrega', 'Taxa e tempo de entrega', ate.taxa_entrega != null || Boolean(ate.tempo_entrega)],
      ['est-entrega', 'Formas de pagamento', (perfil.pagamento?.formas || []).length > 0],
      ['est-atendimento', 'Nome da loja', Boolean(tema.nome_exibicao || empresa?.nome_fantasia)],
    ];
  }

  function empresaTemaEditor(tema = {}) {
    const empresa = state.empresa?.empresa || {};
    const perfil = tema.perfil || {};
    const end = perfil.endereco || {};
    const ate = perfil.atendimento || {};
    const pag = perfil.pagamento || {};
    const interno = perfil.interno || {};

    const root = el('div', { className: 'est' });
    const dirtyNote = el('span', { className: 'est-savebar__note', id: 'estDirtyNote', text: 'Tudo salvo' });
    const saveBtn = el('button', { className: 'btn btn-primary', type: 'button', id: 'estSaveBtn', text: 'Salvar alterações' });

    /* ---- Resumo de preenchimento ---- */
    const checks = estCompleteness(tema, empresa);
    const done = checks.filter((item) => item[2]).length;
    const missing = checks.filter((item) => !item[2]);
    const percent = Math.round((done / checks.length) * 100);
    const summary = el('section', { className: 'card est-summary' }, [
      el('div', { className: 'est-summary__top' }, [
        el('div', {}, [
          el('h3', { text: 'Meu estabelecimento' }),
          el('p', { className: 'est-card__sub', text: 'Mantenha os dados da sua loja completos e atualizados. O cliente vê estas informações no cardápio.' }),
        ]),
        el('strong', { className: 'est-summary__pct', text: `${percent}%` }),
      ]),
      el('div', { className: 'est-progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(percent), 'aria-label': 'Cadastro preenchido' }, [
        el('span', { style: `width:${percent}%` }),
      ]),
      missing.length
        ? el('div', { className: 'est-missing' }, [
          el('span', { className: 'est-missing__label', text: 'Falta preencher:' }),
          ...missing.map(([section, label]) => el('button', { type: 'button', className: 'est-chip', text: label, onClick: () => estGo(section) })),
        ])
        : el('p', { className: 'est-ok', text: 'Cadastro completo. Bom trabalho!' }),
      el('div', { className: 'est-link' }, [
        el('span', { className: 'hint', text: 'Endereço da sua loja' }),
        el('div', { className: 'est-link__row' }, [
          el('code', { text: (() => { const href = empresaOpenHref(empresa); return /^https?:/i.test(href) ? href : `${window.location.origin}${href}`; })() }),
          el('button', {
            className: 'btn btn-ghost btn-small',
            type: 'button',
            text: 'Copiar',
            onClick: async () => {
              const href = empresaOpenHref(empresa);
              const full = /^https?:/i.test(href) ? href : `${window.location.origin}${href}`;
              try { await navigator.clipboard.writeText(full); toast('Link da loja copiado.'); } catch { toast('Não foi possível copiar. Selecione o link e copie.', false); }
            },
          }),
          el('a', { className: 'btn btn-ghost btn-small', href: empresaOpenHref(empresa), target: '_blank', rel: 'noopener', text: 'Abrir loja' }),
        ]),
      ]),
    ]);

    /* ---- Navegação por seções ---- */
    const nav = el('nav', { className: 'est-nav', 'aria-label': 'Seções do cadastro' }, EST_SECTIONS.map(([id, label]) => el('button', {
      type: 'button',
      className: 'est-nav__btn',
      'data-est': id,
      text: label,
      onClick: () => estGo(id),
    })));

    /* ---- 1. Identidade ---- */
    const logoPreview = el('div', { className: 'brand-preview-shell is-round', id: 'tema_logo_preview' }, [
      tema.logo_topo_url ? el('img', { src: tema.logo_topo_url, alt: tema.nome_exibicao || 'Logo' }) : el('span', { className: 'muted', text: 'Sem logo' }),
    ]);
    const logoFile = el('input', {
      type: 'file',
      accept: IMAGE_FILE_ACCEPT,
      'aria-label': 'Enviar logo',
      onChange: async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        try {
          const optimized = await optimizeImageFile(file);
          state.pendingFile = optimized.file;
          const url = await uploadSelectedImage('site/branding');
          state.pendingFile = null;
          const input = document.getElementById('tema_logo_topo_url');
          if (input) input.value = url;
          if (optimized.optimized) toast('Imagem redimensionada automaticamente (máx. 2 MB).');
          // Salva a logo na hora: não depende de lembrar de clicar em "Salvar alterações".
          await request('/api/admin/empresa', {
            method: 'POST',
            body: JSON.stringify({ acao: 'salvar_tema', dados: { logo_topo_url: url, logo_favicon_url: url } }),
          });
          viewCache.invalidateAll();
          const preview = document.getElementById('tema_logo_preview');
          if (preview) preview.replaceChildren(el('img', { src: url, alt: 'Logo' }));
          toast('Logo salva. A loja já usa a nova imagem.');
        } catch (error) {
          state.pendingFile = null;
          toast(error.message || 'Falha no upload.', false);
        }
      },
    });
    const identidade = estCard('est-identidade', 'Identidade', 'Nome, logo e a apresentação da sua loja.', [
      el('div', { className: 'est-logo full' }, [
        logoPreview,
        el('div', { className: 'est-logo__side' }, [
          el('strong', { text: 'Logo da loja' }),
          el('span', { className: 'hint', text: 'JPEG, PNG ou WebP, até 2 MB. É enviada e salva na hora. Prefira imagem quadrada.' }),
          logoFile,
        ]),
      ]),
      estText('tema_logo_topo_url', 'Endereço da imagem da logo', tema.logo_topo_url, { full: true, hint: 'Preenchido automaticamente ao enviar a imagem.' }),
      estText('tema_nome_exibicao', 'Nome da loja', tema.nome_exibicao, { full: true, maxlength: '120' }),
      estText('perfil_slogan', 'Slogan (opcional)', perfil.slogan, { full: true, maxlength: '80', placeholder: 'Ex.: Hambúrguer artesanal na brasa' }),
      field('perfil_descricao', 'Sobre a loja', el('textarea', {
        id: 'perfil_descricao',
        name: 'perfil_descricao',
        rows: '4',
        maxlength: '400',
        placeholder: 'Conte em poucas palavras a história e o diferencial da sua loja.',
        text: perfil.descricao || '',
      }), true),
    ]);

    /* ---- 2. Aparência ---- */
    const colorRow = (id, label, value) => {
      const text = el('input', { id, name: id, type: 'text', value: value || '', placeholder: '#800020', maxlength: '7', autocomplete: 'off', 'aria-label': `${label} (código)` });
      const picker = el('input', { type: 'color', className: 'est-color__picker', value: /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#800020', 'aria-label': `${label} (seletor)` });
      picker.addEventListener('input', () => { text.value = picker.value; text.dispatchEvent(new Event('input', { bubbles: true })); });
      text.addEventListener('input', () => { if (/^#[0-9a-f]{6}$/i.test(text.value)) picker.value = text.value; });
      return field(id, label, el('div', { className: 'est-color' }, [picker, text]));
    };
    const preview = el('div', { className: 'est-preview full', 'aria-label': 'Pré-visualização das cores' }, [
      el('div', { className: 'est-preview__bar' }, [el('span', { className: 'est-preview__name', text: tema.nome_exibicao || 'Sua loja' })]),
      el('div', { className: 'est-preview__body' }, [
        el('strong', { className: 'est-preview__title', text: 'Produto de exemplo' }),
        el('span', { className: 'est-preview__price', text: 'R$ 29,90' }),
        el('button', { type: 'button', className: 'est-preview__btn', tabindex: '-1', text: 'Adicionar' }),
      ]),
      el('p', { className: 'est-preview__contrast', id: 'est_contrast', role: 'status' }),
    ]);
    const refreshPreview = () => {
      const get = (id) => document.getElementById(id)?.value || '';
      const bar = preview.querySelector('.est-preview__bar');
      const body = preview.querySelector('.est-preview__body');
      bar.style.background = get('tema_cor_primaria');
      body.style.background = get('tema_cor_fundo');
      body.style.color = get('tema_cor_texto');
      const btn = preview.querySelector('.est-preview__btn');
      btn.style.background = get('tema_cor_primaria');
      btn.style.borderColor = get('tema_cor_destaque');
      const name = get('tema_nome_exibicao');
      preview.querySelector('.est-preview__name').textContent = name || 'Sua loja';
      const buttonRatio = estContrast(get('tema_cor_primaria'), '#ffffff');
      const textRatio = estContrast(get('tema_cor_texto'), get('tema_cor_fundo'));
      const note = preview.querySelector('#est_contrast');
      if (buttonRatio == null || textRatio == null) { note.textContent = 'Use cores no formato #RRGGBB.'; note.className = 'est-preview__contrast is-warn'; return; }
      const problems = [];
      if (buttonRatio < 4.5) problems.push(`texto branco sobre a cor primária (${buttonRatio.toFixed(1)}:1)`);
      if (textRatio < 4.5) problems.push(`texto sobre o fundo (${textRatio.toFixed(1)}:1)`);
      note.textContent = problems.length
        ? `Contraste baixo: ${problems.join(' e ')}. A loja escurece a cor automaticamente para manter a leitura, mas prefira cores mais fortes.`
        : `Leitura clara: contraste ${Math.min(buttonRatio, textRatio).toFixed(1)}:1 ou melhor.`;
      note.className = problems.length ? 'est-preview__contrast is-warn' : 'est-preview__contrast is-ok';
    };
    const aparencia = estCard('est-aparencia', 'Aparência do cardápio', 'Cores, segmento e como os produtos aparecem para o cliente.', [
      colorRow('tema_cor_primaria', 'Cor primária', tema.cor_primaria),
      colorRow('tema_cor_primaria_escura', 'Cor primária escura', tema.cor_primaria_escura),
      colorRow('tema_cor_fundo', 'Cor de fundo', tema.cor_fundo),
      colorRow('tema_cor_texto', 'Cor do texto', tema.cor_texto),
      colorRow('tema_cor_destaque', 'Cor de destaque', tema.cor_destaque),
      preview,
      field('tema_segmento', 'Segmento (define o layout)', el('select', { id: 'tema_segmento' }, temaSegmentoOptions().map(([value, text]) => el('option', { value, text, selected: (tema.segmento || '') === value })))),
      field('tema_layout_cardapio', 'Formato dos produtos', el('select', { id: 'tema_layout_cardapio' }, [
        ['', 'Automático (padrão do segmento)'],
        ['lista', 'Lista (foto, descrição e preço)'],
        ['galeria', 'Galeria (2 colunas, foto grande)'],
        ['grade', 'Carrossel de cards'],
      ].map(([value, text]) => el('option', { value, text, selected: (tema.layout_cardapio || '') === value })))),
      estToggle('tema_mostrar_descricao', 'Mostrar descrição do produto', tema.mostrar_descricao !== false),
      estToggle('tema_mostrar_selo', 'Mostrar selo de desconto e destaque', tema.mostrar_selo !== false),
      estText('tema_banner_texto', 'Faixa de ofertas (opcional)', tema.banner_texto, { full: true, maxlength: '80', placeholder: 'Vazio = "Até X% off" automático' }),
    ]);

    /* ---- 3. Contato e redes ---- */
    const wa = estText('tema_whatsapp_telefone', 'WhatsApp com DDI', tema.whatsapp_telefone, { inputMode: 'numeric', placeholder: '5511999998888', hint: 'Número que recebe os pedidos. Ex.: 55 + DDD + número.' });
    const tel = estText('perfil_telefone', 'Telefone fixo ou outro contato', perfil.telefone ? estMaskPhone(perfil.telefone) : '', { inputMode: 'tel', placeholder: '(11) 3333-4444' });
    estMask(tel.querySelector('input'), estMaskPhone);
    const contato = estCard('est-contato', 'Contato e redes sociais', 'Como o cliente fala com você e acompanha sua loja.', [
      wa,
      tel,
      estText('perfil_email', 'E-mail de contato', perfil.email, { type: 'email', inputMode: 'email', placeholder: 'contato@sualoja.com.br', autocomplete: 'email' }),
      estText('perfil_instagram', 'Instagram', perfil.instagram, { placeholder: 'sualoja (sem @)', hint: 'Só o nome de usuário. Se colar o link, ajustamos.' }),
      estText('perfil_facebook', 'Facebook (link)', perfil.facebook, { placeholder: 'https://facebook.com/sualoja' }),
      estText('perfil_site', 'Site (link)', perfil.site, { placeholder: 'https://sualoja.com.br' }),
    ]);

    /* ---- 4. Endereço ---- */
    const cep = estText('perfil_cep', 'CEP', end.cep, { inputMode: 'numeric', placeholder: '00000-000', autocomplete: 'postal-code' });
    estMask(cep.querySelector('input'), estMaskCep);
    const uf = field('perfil_uf', 'UF', el('select', { id: 'perfil_uf', name: 'perfil_uf', autocomplete: 'address-level1' }, [
      el('option', { value: '', text: 'Selecione' }),
      ...EST_UFS.map((value) => el('option', { value, text: value, selected: end.uf === value })),
    ]));
    const endereco = estCard('est-endereco', 'Endereço da loja', 'Aparece para o cliente que escolhe retirar o pedido. Deixe vazio se atende só por entrega.', [
      cep,
      estText('perfil_logradouro', 'Rua / Avenida', end.logradouro, { maxlength: '120', autocomplete: 'address-line1' }),
      estText('perfil_numero', 'Número', end.numero, { maxlength: '12', placeholder: '123 ou S/N' }),
      estText('perfil_complemento', 'Complemento', end.complemento, { maxlength: '60', placeholder: 'Loja 2, sala 5...' }),
      estText('perfil_bairro', 'Bairro', end.bairro, { maxlength: '60' }),
      estText('perfil_cidade', 'Cidade', end.cidade, { maxlength: '60', autocomplete: 'address-level2' }),
      uf,
      estText('perfil_referencia', 'Ponto de referência', end.referencia, { full: true, maxlength: '120', placeholder: 'Em frente à praça, ao lado da farmácia...' }),
      estText('perfil_mapa_url', 'Link do mapa (Google Maps)', end.mapa_url, { full: true, placeholder: 'https://maps.google.com/...', hint: 'Abre o mapa quando o cliente toca em "Como chegar".' }),
    ]);

    /* ---- 5. Atendimento ---- */
    const atendimento = estCard('est-atendimento', 'Atendimento', 'Horários, status e regras do pedido.', [
      field('tema_status_loja_modo', 'Status da loja', el('select', { id: 'tema_status_loja_modo' }, [
        ['auto', 'Automático (segue o horário)'],
        ['aberto', 'Forçar aberto'],
        ['fechado', 'Forçar fechado (pausar pedidos)'],
      ].map(([value, text]) => el('option', { value, text, selected: (tema.status_loja_modo || 'auto') === value }))), true),
      el('div', { className: 'full' }, [
        el('strong', { className: 'est-sub', text: 'Horário de funcionamento' }),
        el('p', { className: 'hint', text: 'A loja mostra "Aberto" ou "Fechado" automaticamente, no horário de Brasília. Desmarque os dias em que não abre.' }),
        temaHorarioEditor(tema.horario_funcionamento),
      ]),
      estText('tema_pedido_minimo', 'Pedido mínimo (R$)', tema.pedido_minimo != null ? String(tema.pedido_minimo).replace('.', ',') : '', { inputMode: 'decimal', placeholder: '30,00' }),
      estText('perfil_tempo_preparo', 'Tempo de preparo', ate.tempo_preparo, { maxlength: '40', placeholder: '20 a 30 min' }),
      estText('tema_prazo_texto', 'Aviso de prazo (texto na loja)', tema.prazo_texto, { full: true, maxlength: '80', placeholder: 'Encomenda com 48h' }),
    ]);

    /* ---- 6. Entrega e pagamento ---- */
    const formas = el('div', { className: 'est-pay full' }, EST_FORMAS_PAGAMENTO.map(([id, label]) => el('label', { className: 'status-toggle' }, [
      el('input', { type: 'checkbox', id: `perfil_pag_${id}`, checked: (pag.formas || []).includes(id) }),
      el('span', { text: label }),
    ])));
    const entrega = estCard('est-entrega', 'Entrega e pagamento', 'Como o cliente recebe e como paga. O pagamento é combinado direto com a loja.', [
      estToggle('perfil_aceita_retirada', 'Aceito retirada no balcão', ate.aceita_retirada !== false),
      estToggle('perfil_aceita_entrega', 'Aceito entrega', ate.aceita_entrega !== false),
      estText('perfil_taxa_entrega', 'Taxa de entrega (R$)', estMoney(ate.taxa_entrega), { inputMode: 'decimal', placeholder: '6,00', hint: 'Vazio = "a combinar". Zero = entrega grátis.' }),
      estText('perfil_gratis_acima', 'Entrega grátis acima de (R$)', estMoney(ate.entrega_gratis_acima), { inputMode: 'decimal', placeholder: '80,00' }),
      estText('perfil_tempo_entrega', 'Tempo de entrega', ate.tempo_entrega, { maxlength: '40', placeholder: '30 a 45 min' }),
      estText('perfil_area_entrega', 'Bairros e regiões atendidos', ate.area_entrega, { full: true, maxlength: '240', placeholder: 'Centro, Jardim América, Vila Nova' }),
      el('div', { className: 'full' }, [el('strong', { className: 'est-sub', text: 'Formas de pagamento aceitas' }), formas]),
      estText('perfil_pag_obs', 'Observação sobre pagamento', pag.observacao, { full: true, maxlength: '120', placeholder: 'Ex.: troco para até R$ 100' }),
    ]);

    /* ---- 7. Dados internos ---- */
    const cnpj = estText('perfil_cnpj', 'CNPJ', interno.cnpj ? estMaskCnpj(interno.cnpj) : '', { inputMode: 'numeric', placeholder: '00.000.000/0000-00' });
    estMask(cnpj.querySelector('input'), estMaskCnpj);
    const internos = estCard('est-interno', 'Dados internos', 'Só você e a equipe veem. Nunca aparecem na loja.', [
      estText('perfil_razao_social', 'Razão social', interno.razao_social, { full: true, maxlength: '120' }),
      cnpj,
      estText('perfil_responsavel', 'Responsável', interno.responsavel, { maxlength: '80', autocomplete: 'name' }),
      estText('perfil_email_contato', 'E-mail para avisos do sistema', interno.email_contato, { full: true, type: 'email', inputMode: 'email', autocomplete: 'email' }),
    ]);

    /* ---- Barra de salvar (fixa) ---- */
    const bar = el('div', { className: 'est-savebar' }, [dirtyNote, saveBtn]);

    root.append(summary, nav, el('div', { className: 'est-sections' }, [identidade, aparencia, contato, endereco, atendimento, entrega, internos]), bar);

    const setDirty = (dirty) => {
      root.classList.toggle('is-dirty', dirty);
      dirtyNote.textContent = dirty ? 'Há alterações não salvas' : 'Tudo salvo';
    };
    root.addEventListener('input', () => { setDirty(true); refreshPreview(); });
    root.addEventListener('change', () => { setDirty(true); refreshPreview(); });
    window.setTimeout(refreshPreview, 0);

    // Destaca a seção visível na navegação.
    if ('IntersectionObserver' in window) {
      window.setTimeout(() => {
        const buttons = new Map(Array.from(nav.querySelectorAll('[data-est]')).map((btn) => [btn.dataset.est, btn]));
        const observer = new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            buttons.forEach((btn) => btn.classList.remove('is-active'));
            buttons.get(entry.target.id)?.classList.add('is-active');
          });
        }, { rootMargin: '-20% 0px -65% 0px' });
        EST_SECTIONS.forEach(([id]) => { const node = document.getElementById(id); if (node) observer.observe(node); });
      }, 0);
    }

    saveBtn.addEventListener('click', async () => {
      const val = (id) => document.getElementById(id)?.value ?? '';
      const checked = (id) => document.getElementById(id)?.checked === true;
      saveBtn.disabled = true;
      saveBtn.textContent = 'Salvando…';
      try {
        await request('/api/admin/empresa', {
          method: 'POST',
          body: JSON.stringify({
            acao: 'salvar_tema',
            dados: {
              nome_exibicao: val('tema_nome_exibicao'),
              nome_fantasia: val('tema_nome_exibicao'),
              cor_primaria: val('tema_cor_primaria'),
              cor_primaria_escura: val('tema_cor_primaria_escura'),
              cor_fundo: val('tema_cor_fundo'),
              cor_texto: val('tema_cor_texto'),
              cor_destaque: val('tema_cor_destaque'),
              logo_topo_url: val('tema_logo_topo_url'),
              logo_favicon_url: val('tema_logo_topo_url'),
              whatsapp_telefone: val('tema_whatsapp_telefone'),
              segmento: val('tema_segmento'),
              layout_cardapio: val('tema_layout_cardapio') || 'lista',
              mostrar_descricao: document.getElementById('tema_mostrar_descricao')?.checked !== false,
              mostrar_selo: document.getElementById('tema_mostrar_selo')?.checked !== false,
              prazo_texto: val('tema_prazo_texto'),
              banner_texto: val('tema_banner_texto'),
              pedido_minimo: val('tema_pedido_minimo'),
              status_loja_modo: val('tema_status_loja_modo') || 'auto',
              horario_funcionamento: readTemaHorario(),
              perfil: {
                slogan: val('perfil_slogan'),
                descricao: val('perfil_descricao'),
                telefone: val('perfil_telefone'),
                email: val('perfil_email'),
                instagram: val('perfil_instagram'),
                facebook: val('perfil_facebook'),
                site: val('perfil_site'),
                endereco: {
                  cep: val('perfil_cep'),
                  logradouro: val('perfil_logradouro'),
                  numero: val('perfil_numero'),
                  complemento: val('perfil_complemento'),
                  bairro: val('perfil_bairro'),
                  cidade: val('perfil_cidade'),
                  uf: val('perfil_uf'),
                  referencia: val('perfil_referencia'),
                  mapa_url: val('perfil_mapa_url'),
                },
                atendimento: {
                  aceita_retirada: checked('perfil_aceita_retirada'),
                  aceita_entrega: checked('perfil_aceita_entrega'),
                  taxa_entrega: val('perfil_taxa_entrega'),
                  entrega_gratis_acima: val('perfil_gratis_acima'),
                  tempo_entrega: val('perfil_tempo_entrega'),
                  tempo_preparo: val('perfil_tempo_preparo'),
                  area_entrega: val('perfil_area_entrega'),
                },
                pagamento: {
                  formas: EST_FORMAS_PAGAMENTO.filter(([id]) => checked(`perfil_pag_${id}`)).map(([id]) => id),
                  observacao: val('perfil_pag_obs'),
                },
                interno: {
                  razao_social: val('perfil_razao_social'),
                  cnpj: val('perfil_cnpj'),
                  responsavel: val('perfil_responsavel'),
                  email_contato: val('perfil_email_contato'),
                },
              },
            },
          }),
        });
        viewCache.invalidateAll();
        toast('Dados do estabelecimento salvos.');
        await refreshView();
      } catch (error) {
        toast(error.message || 'Não foi possível salvar.', false);
        saveBtn.disabled = false;
        saveBtn.textContent = 'Salvar alterações';
      }
    });

    return root;
  }

  function estGo(id) {
    const node = document.getElementById(id);
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const focusable = node.querySelector('input:not([type="checkbox"]):not([type="file"]):not([type="color"]), select, textarea');
    window.setTimeout(() => { try { focusable?.focus({ preventScroll: true }); } catch { /* ignore */ } }, 350);
  }

  function empresaPreviewPath(item) {
    const slug = item?.slug || 'amanteigados-livia';
    return `/loja/${slug}/produtos`;
  }

  function empresaOpenHref(item) {
    const acesso = String(item?.url_acesso || '').trim();
    const slug = String(item?.slug || '').trim();
    // Preview sempre com slug no path na plataforma — evita flash do catálogo padrão.
    // Domínio próprio: abre a URL oficial (Host resolve a empresa).
    if (/^https?:\/\//i.test(acesso)) {
      const host = (() => {
        try { return new URL(acesso).hostname.toLowerCase(); } catch { return ''; }
      })();
      if (host && !host.endsWith('.vercel.app') && host !== 'localhost') {
        return acesso.replace(/\/$/, '');
      }
    }
    return empresaPreviewPath(item || { slug });
  }

  function renderEmpresas() {
    const target = views.empresas;
    if (!target) return;
    const empresas = state.empresa?.empresas || [];
    target.replaceChildren(
      pageHeading('empresas', [
        createBtn('+ Nova empresa', () => openEmpresaForm()),
      ]),
      empresas.length
        ? el('div', { className: 'content-admin-grid' }, empresas.map((item) => el('article', { className: 'card content-admin-card' }, [
          el('strong', { text: item.nome_fantasia || item.slug }),
          el('p', { className: 'muted', text: `Slug: ${item.slug}` }),
          el('p', { className: 'muted', text: item.dominio ? `Domínio: ${item.dominio}` : 'Domínio: (não definido)' }),
          el('p', { className: 'muted', text: `URL oficial: ${item.url_acesso || '(defina o domínio)'}` }),
          el('p', { className: 'muted', text: `Preview plataforma: ${empresaPreviewPath(item)}` }),
          el('p', { className: 'muted', text: item.ativo === false ? 'Inativa' : 'Ativa' }),
          el('div', { className: 'actions' }, [
            el('a', {
              className: 'btn btn-primary btn-small',
              href: empresaOpenHref(item),
              target: '_blank',
              rel: 'noopener',
              text: 'Preview',
            }),
            el('button', {
              className: 'btn btn-ghost btn-small',
              type: 'button',
              text: 'Editar',
              onClick: () => openEmpresaForm(item),
            }),
            el('button', {
              className: 'btn btn-primary btn-small',
              type: 'button',
              text: 'Usar no painel',
              onClick: async () => {
                try {
                  await request('/api/admin/empresa', {
                    method: 'POST',
                    body: JSON.stringify({ acao: 'selecionar_empresa', id_empresa: item.id_empresa }),
                  });
                  state.catalog = null;
                  state.sales = null;
                  state.reports = null;
                  state.dashboard = null;
                  state.users = null;
                  state.solicitacoes = null;
                  state.conteudo = null;
                  state.empresa = null;
                  viewCache.invalidateAll();
                  toast(`Painel em ${item.nome_fantasia}`);
                  await refreshView();
                } catch (error) {
                  toast(error.message || 'Falha ao selecionar empresa.', false);
                }
              },
            }),
            item.id_empresa === 'a0000000-0000-4000-8000-000000000001'
              ? null
              : el('button', {
                className: 'btn btn-ghost btn-small',
                type: 'button',
                text: item.ativo === false ? 'Ativar' : 'Desativar',
                onClick: async () => {
                  try {
                    await request('/api/admin/empresa', {
                      method: 'POST',
                      body: JSON.stringify({
                        acao: item.ativo === false ? 'ativar_empresa' : 'desativar_empresa',
                        id_empresa: item.id_empresa,
                      }),
                    });
                    viewCache.invalidateAll();
                    await refreshView();
                  } catch (error) {
                    toast(error.message || 'Falha ao atualizar empresa.', false);
                  }
                },
              }),
          ].filter(Boolean)),
        ])))
        : emptyState('Nenhuma empresa cadastrada.'),
    );
  }

  function openEmpresaForm(item = null) {
    const editing = Boolean(item?.id_empresa);
    resourceForm.replaceChildren(dialogFrame({
      eyebrow: 'Empresas',
      title: editing ? 'Editar empresa' : 'Nova empresa',
      description: editing
        ? 'Atualize nome, domínio e identidade da loja.'
        : 'Cria um estabelecimento com domínio próprio e identidade visual.',
      children: [
        editing ? el('input', { type: 'hidden', name: 'id_empresa', value: item.id_empresa }) : null,
        field('emp_nome', 'Nome fantasia *', el('input', {
          id: 'emp_nome',
          name: 'nome_fantasia',
          required: true,
          value: item?.nome_fantasia || '',
        })),
        field('emp_slug', 'Slug interno *', el('input', {
          id: 'emp_slug',
          name: 'slug',
          required: true,
          placeholder: 'minha-loja',
          pattern: '[a-z0-9]+(?:-[a-z0-9]+)*',
          value: item?.slug || '',
          disabled: item?.id_empresa === 'a0000000-0000-4000-8000-000000000001',
        })),
        field('emp_dominio', 'Domínio próprio', el('input', {
          id: 'emp_dominio',
          name: 'dominio',
          placeholder: 'www.minhaloja.com.br',
          value: item?.dominio || '',
        })),
        field('emp_whatsapp', 'WhatsApp com DDI', el('input', {
          id: 'emp_whatsapp',
          name: 'whatsapp_telefone',
          placeholder: '5511999999999',
          value: '',
        })),
        field('emp_cor', 'Cor primária', el('input', {
          id: 'emp_cor',
          name: 'cor_primaria',
          value: '#800020',
        })),
      ].filter(Boolean),
      submitLabel: editing ? 'Salvar alterações' : 'Criar empresa',
      onClose: () => formDialog.close(),
    }));
    resourceForm.dataset.kind = 'empresa';
    resourceForm.dataset.empresaEdit = editing ? '1' : '0';
    bindFormDirty(resourceForm);
    formDialog.showModal();
  }

  async function saveConfig(chave, valor) {
    await request('/api/admin/conteudo', {
      method: 'POST',
      body: JSON.stringify({
        acao: chave.includes('logo') ? 'alterar_branding' : chave.endsWith('_url') ? 'alterar_branding' : 'salvar_configuracao',
        dados: { chave_configuracao: chave, valor_texto: valor },
      }),
    });
    toast('Configuração salva.');
    await refreshView();
  }

  function openContentForm(item = {}) {
    resourceForm.replaceChildren(dialogFrame({
      eyebrow: 'Conteúdo',
      title: item.id_conteudo_site ? 'Editar conteúdo' : 'Novo conteúdo',
      description: 'Atualize textos, ordem e destino do bloco.',
      submitLabel: item.id_conteudo_site ? 'Atualizar conteúdo' : 'Salvar conteúdo',
      size: 'medium',
      children: [
        field('secao', 'Seção', el('select', { id: 'secao' }, ['HOME', 'ENCOMENDAS', 'FESTAS', 'PERSONALIZADOS'].map((value) => el('option', { value, text: value, selected: (item.secao || '') === value })))),
        field('tipo_conteudo', 'Tipo', el('select', { id: 'tipo_conteudo' }, ['CHAMADA', 'DESTAQUE', 'GALERIA', 'CARD'].map((value) => el('option', { value, text: value, selected: (item.tipo_conteudo || '') === value })))),
        field('titulo', 'Título', input('titulo', { value: item.titulo || '' })),
        field('subtitulo', 'Subtítulo', input('subtitulo', { value: item.subtitulo || '' })),
        field('descricao', 'Descrição', el('textarea', { id: 'descricao', name: 'descricao', text: item.descricao || '' })),
        field('texto_botao', 'Texto do botão', input('texto_botao', { value: item.texto_botao || '' })),
        field('url_destino', 'Destino / chave', input('url_destino', { value: item.url_destino || '' })),
        field('ordem_exibicao', 'Ordem', input('ordem_exibicao', { type: 'number', value: String(item.ordem_exibicao ?? 0) })),
      ],
    }));
    resourceForm.dataset.kind = 'conteudo';
    resourceForm.dataset.id = item.id_conteudo_site || '';
    bindFormDirty(resourceForm);
    formDialog.showModal();
  }

  function openPrincipalImageForm(item, principal) {
    openImageForm({
      title: 'Imagem principal',
      kind: 'imagem-principal',
      item,
      url: principal?.url_imagem || '',
      alt: principal?.texto_alternativo || '',
      submitLabel: 'Substituir imagem',
    });
  }

  function openGalleryAddForm(item) {
    openImageForm({
      title: 'Adicionar à galeria',
      kind: 'galeria-add',
      item,
      url: '',
      alt: '',
      submitLabel: '+ Adicionar à galeria',
    });
  }

  function openImageForm({ title, kind, item, url, alt, submitLabel }) {
    resourceForm.replaceChildren(dialogFrame({
      eyebrow: 'Conteúdo',
      title,
      description: 'Envie um arquivo local ou informe uma URL segura.',
      submitLabel,
      size: 'medium',
      children: [
        field('url_imagem', 'URL da imagem', input('url_imagem', { value: url || '' })),
        field('arquivo_imagem', 'Upload local', el('input', { id: 'arquivo_imagem', type: 'file', accept: IMAGE_FILE_ACCEPT })),
        field('texto_alternativo', 'Texto alternativo', input('texto_alternativo', { value: alt || '' })),
        el('img', { id: 'imagePreview', className: 'preview hidden', alt: '' }),
        el('input', { type: 'hidden', id: 'origem_imagem', value: 'url' }),
      ],
    }));
    resourceForm.dataset.kind = kind;
    resourceForm.dataset.id = item.id_conteudo_site;
    state.pendingFile = null;
    bindImagePreview();
    bindFormDirty(resourceForm);
    formDialog.showModal();
  }

  function openGalleryForm(item) {
    openPrincipalImageForm(item, item.imagem_principal || item.imagens?.[0]);
  }

  function requestActions(item, statuses) {
    return el('div', { className: 'actions' }, statuses.map((status) => el('button', {
      className: 'btn btn-ghost btn-small',
      type: 'button',
      text: requestStatusLabel(status),
      onClick: async () => {
        await request('/api/admin/solicitacoes', { method: 'POST', body: JSON.stringify({ id_solicitacao_encomenda: item.id_solicitacao_encomenda, status_solicitacao: status }) });
        toast('Status atualizado.');
        refreshView();
      },
    })));
  }

  function renderRequests() {
    const statuses = ['NOVA', 'EM_ATENDIMENTO', 'CONCLUIDA', 'CANCELADA'];
    const rows = filteredRequests();
    const counts = Object.fromEntries(statuses.map((status) => [
      status,
      state.solicitacoes.filter((item) => item.status_solicitacao === status).length,
    ]));
    views.requests.replaceChildren(
      pageHeading('requests'),
      el('div', { className: 'request-kpis' }, statuses.map((status) => el('article', {
        className: `card${state.requestStatus === status ? ' is-active' : ''}`,
        onClick: () => { state.requestStatus = status; renderRequests(); },
      }, [
        el('span', { text: requestStatusLabel(status) }),
        el('strong', { text: String(counts[status] || 0) }),
      ]))),
      el('div', { className: 'filters' }, statuses.map((status) => el('button', {
        className: `chip${state.requestStatus === status ? ' is-active' : ''}`,
        type: 'button',
        text: requestStatusLabel(status),
        onClick: () => { state.requestStatus = status; renderRequests(); },
      }))),
      el('div', { className: 'table-wrap' }, [
        rows.length
          ? el('table', {}, [
            el('thead', {}, [el('tr', {}, ['Cliente', 'Tipo', 'Data', 'Quantidade', 'Status', 'Ação'].map((h) => el('th', { text: h })))]),
            el('tbody', {}, rows.map((item) => el('tr', {}, [
              el('td', { text: item.nome_cliente }),
              el('td', { text: ENCOMENDA_TIPO_LABELS[item.tipo_solicitacao] || item.tipo_solicitacao }),
              el('td', { text: formatDateOnly(item.data_evento || item.data_criacao) }),
              el('td', { text: String(item.quantidade_estimada || '—') }),
              el('td', {}, [el('span', { className: `badge ${requestStatusBadgeClass(item.status_solicitacao)}`, text: requestStatusLabel(item.status_solicitacao) })]),
              el('td', {}, [
                el('div', { className: 'actions' }, [
                  editBtn(() => openRequestDetail(item), 'Abrir'),
                ]),
              ]),
            ]))),
          ])
          : emptyState('Nenhuma solicitação neste filtro.'),
        rows.length ? el('div', { className: 'request-cards' }, rows.map((item) => el('article', { className: 'mobile-card' }, [
          el('strong', { text: item.nome_cliente }),
          el('span', { className: 'muted', text: `${ENCOMENDA_TIPO_LABELS[item.tipo_solicitacao] || item.tipo_solicitacao} · ${formatDateOnly(item.data_evento || item.data_criacao)}` }),
          el('span', { text: `Qtd: ${item.quantidade_estimada || '—'}` }),
          el('span', { className: `badge ${requestStatusBadgeClass(item.status_solicitacao)}`, text: requestStatusLabel(item.status_solicitacao) }),
          editBtn(() => openRequestDetail(item), 'Abrir'),
        ]))) : null,
      ]),
    );
  }

  function openRequestDetail(item) {
    const statuses = ['NOVA', 'EM_ATENDIMENTO', 'CONCLUIDA', 'CANCELADA'];
    resourceForm.replaceChildren(dialogFrame({
      eyebrow: 'Operação',
      title: 'Detalhe da solicitação',
      description: ENCOMENDA_TIPO_LABELS[item.tipo_solicitacao] || item.tipo_solicitacao,
      submitLabel: 'Atualizar status',
      size: 'medium',
      children: [
        el('input', { type: 'hidden', id: 'id_solicitacao_encomenda', value: item.id_solicitacao_encomenda }),
        field('detalhe_nome', 'Nome', el('input', { id: 'detalhe_nome', value: item.nome_cliente || '', disabled: true })),
        field('detalhe_whatsapp', 'WhatsApp', el('input', { id: 'detalhe_whatsapp', value: formatWhatsAppMaskDisplay(item.telefone_cliente) || item.telefone_cliente || '', disabled: true })),
        field('detalhe_email', 'E-mail', el('input', { id: 'detalhe_email', value: item.email_cliente || '—', disabled: true })),
        field('detalhe_tipo', 'Tipo', el('input', { id: 'detalhe_tipo', value: ENCOMENDA_TIPO_LABELS[item.tipo_solicitacao] || item.tipo_solicitacao, disabled: true })),
        field('detalhe_data', 'Data', el('input', { id: 'detalhe_data', value: formatDateOnly(item.data_evento), disabled: true })),
        field('detalhe_qtd', 'Quantidade', el('input', { id: 'detalhe_qtd', value: String(item.quantidade_estimada || '—'), disabled: true })),
        field('detalhe_desc', 'Descrição', el('textarea', { id: 'detalhe_desc', disabled: true, text: item.descricao_pedido || '' })),
        field('status_solicitacao', 'Status', el('select', { id: 'status_solicitacao' }, statuses.map((status) => el('option', {
          value: status,
          text: requestStatusLabel(status),
          selected: item.status_solicitacao === status,
        })))),
        field('detalhe_criada', 'Criada em', el('input', { id: 'detalhe_criada', value: formatDate(item.data_criacao), disabled: true })),
      ],
    }));
    resourceForm.dataset.kind = 'solicitacao';
    resourceForm.dataset.id = item.id_solicitacao_encomenda;
    bindFormDirty(resourceForm);
    formDialog.showModal();
  }

  function renderSales() {
    views.sales.replaceChildren(
      pageHeading('sales'),
      el('div', { className: 'toolbar' }, [
        el('div', { className: 'filters' }, ['hoje', '7d', '30d'].map((period) => el('button', {
          className: `chip${state.salesPeriod === period ? ' is-active' : ''}`,
          type: 'button',
          text: period === 'hoje' ? 'Hoje' : period === '7d' ? '7 dias' : '30 dias',
          onClick: () => { state.salesPeriod = period; refreshView(); },
        }))),
        el('div', { className: 'filters' }, ['todos', 'PENDENTE', 'CONFIRMADA', 'CANCELADA'].map((status) => el('button', {
          className: `chip${state.salesStatus === status ? ' is-active' : ''}`,
          type: 'button',
          text: status === 'todos' ? 'Todos' : saleStatusLabel(status),
          onClick: () => { state.salesStatus = status; refreshView(); },
        }))),
      ]),
      el('div', { className: 'table-wrap' }, [
        state.vendas.length ? el('table', {}, [
          el('thead', {}, [el('tr', {}, ['Pedido', 'Data', 'Cliente', 'Itens', 'Total', 'Status', 'Ações'].map((h) => el('th', { text: h })))]),
          el('tbody', {}, state.vendas.map((venda) => el('tr', {}, [
            el('td', { text: venda.numero_pedido != null ? String(venda.numero_pedido) : String(venda.id_venda).slice(0, 8) }),
            el('td', { text: formatDate(venda.data_venda) }),
            el('td', { text: venda.nome_cliente || '—' }),
            el('td', { text: String(venda.quantidade_itens || 0) }),
            el('td', { text: money(venda.valor_total_centavos) }),
            el('td', {}, [el('span', { className: `badge ${saleStatusBadgeClass(venda.status_venda)}`, text: saleStatusLabel(venda.status_venda) })]),
            el('td', {}, venda.status_venda === 'PENDENTE' ? [
              el('button', { className: 'btn btn-primary btn-small', type: 'button', text: 'Finalizar', onClick: () => changeSale(venda.id_venda, 'CONFIRMADA') }),
              el('button', { className: 'btn btn-danger btn-small', type: 'button', text: 'Cancelar', onClick: () => changeSale(venda.id_venda, 'CANCELADA') }),
            ] : [el('span', { className: 'muted', text: '—' })]),
          ]))),
        ]) : emptyState('Nenhuma venda encontrada para este período.'),
        state.vendas.length ? el('div', { className: 'sales-cards' }, state.vendas.map((venda) => el('article', { className: 'mobile-card' }, [
          el('strong', { text: `Pedido ${venda.numero_pedido != null ? venda.numero_pedido : String(venda.id_venda).slice(0, 8)}` }),
          el('span', { text: venda.nome_cliente || '—' }),
          el('span', { text: formatDate(venda.data_venda) }),
          el('span', { text: money(venda.valor_total_centavos) }),
          el('span', { className: `badge ${saleStatusBadgeClass(venda.status_venda)}`, text: saleStatusLabel(venda.status_venda) }),
          venda.status_venda === 'PENDENTE' ? el('div', { className: 'actions' }, [
            el('button', { className: 'btn btn-primary btn-small', type: 'button', text: 'Finalizar', onClick: () => changeSale(venda.id_venda, 'CONFIRMADA') }),
            el('button', { className: 'btn btn-danger btn-small', type: 'button', text: 'Cancelar', onClick: () => changeSale(venda.id_venda, 'CANCELADA') }),
          ]) : null,
        ]))) : null,
      ]),
    );
  }

  async function changeSale(id, status) {
    const confirmed = await askConfirm({
      title: status === 'CONFIRMADA' ? 'Confirmar esta venda?' : 'Cancelar esta venda?',
      description: status === 'CONFIRMADA' ? 'O pedido passará para Confirmada.' : 'O pedido será marcado como Cancelada.',
      confirmLabel: status === 'CONFIRMADA' ? 'Confirmar venda' : 'Cancelar venda',
      danger: status !== 'CONFIRMADA',
    });
    if (!confirmed) return;
    await request('/api/admin/vendas', { method: 'POST', body: JSON.stringify({ id_venda: id, status_venda: status }) });
    toast('Venda atualizada.');
    refreshView();
  }

  // Auditoria (e qualquer sub-aba restrita) nunca é selecionada sem acesso, nem por estado persistido.
  function setReportTab(id) {
    state.reportTab = resolveAllowedReportTab(id, currentSession());
    renderReports();
  }

  function renderReports() {
    const reports = state.reports || {};
    const session = currentSession();
    state.reportTab = resolveAllowedReportTab(state.reportTab, session);
    const tabs = [
      ['visao', 'Resumo'],
      ['vendas', 'Vendas'],
      ['produtos', 'Produtos'],
      ['auditoria', 'Auditoria'],
    ].filter(([id]) => canAccessReportTab(id, session));
    views.reports.replaceChildren(
      pageHeading('reports'),
      periodFilters(() => refreshView()),
      el('div', { className: 'toolbar' }, [
        el('div', { className: 'tabs', role: 'tablist', 'aria-label': 'Seções de relatórios' }, tabs.map(([id, label]) => el('button', {
          className: `chip${state.reportTab === id ? ' is-active' : ''}`,
          type: 'button',
          role: 'tab',
          'aria-selected': state.reportTab === id ? 'true' : 'false',
          text: label,
          onClick: () => setReportTab(id),
        }))),
        el('button', { className: 'btn btn-ghost', type: 'button', text: 'Exportar CSV', onClick: () => {
          window.location.href = `/api/admin/relatorios?formato=csv&secao=${state.reportTab === 'produtos' ? 'produtos' : state.reportTab === 'auditoria' ? 'auditoria' : 'vendas'}&${periodQuery()}`;
        } }),
      ]),
      el('div', { className: 'report-panel' }, [reportBody(reports)]),
    );
  }

  function reportBody(reports) {
    if (state.reportTab === 'visao') {
      return el('div', { className: 'cards' }, [
        metric('Pedidos', reports.visao_geral?.pedidos),
        metric('Vendas confirmadas', reports.visao_geral?.vendas_confirmadas),
        metric('Faturamento', money(reports.visao_geral?.faturamento_centavos)),
        metric('Ticket médio', money(reports.visao_geral?.ticket_medio_centavos)),
        metric('Produtos ativos', reports.catalogo?.produtos_ativos),
        metric('Promoções ativas', reports.catalogo?.promocoes_ativas),
      ]);
    }
    if (state.reportTab === 'vendas') {
      return el('article', { className: 'card' }, [chart(reports.vendas?.por_dia || [], 'faturamento_centavos')]);
    }
    if (state.reportTab === 'produtos') {
      return (reports.produtos || []).length
        ? el('div', { className: 'table-wrap' }, [simpleTable(['Produto', 'Quantidade', 'Receita'], reports.produtos.map((item) => [item.nome_produto, item.quantidade, money(item.receita_centavos)]))])
        : emptyState('Nenhuma venda encontrada para este período.');
    }
    if (state.reportTab === 'catalogo') {
      const c = reports.catalogo || {};
      return el('div', { className: 'cards' }, [
        metric('Ativos', c.produtos_ativos),
        metric('Inativos', c.produtos_inativos),
        metric('Destaques', c.destaques),
        metric('Promoções ativas', c.promocoes_ativas),
        metric('Sem imagem', c.sem_imagem),
        metric('Sem preço vigente', c.sem_preco_vigente),
      ]);
    }
    if (state.reportTab === 'alteracoes') {
      const a = reports.alteracoes || {};
      return el('div', { className: 'cards' }, [
        metric('Agendadas', a.agendadas),
        metric('Aplicadas', a.aplicadas),
        metric('Canceladas', a.canceladas),
        metric('Com erro', a.erro),
      ]);
    }
    return el('div', { className: 'table-wrap' }, [
      (reports.auditoria || []).length
        ? simpleTable(['Data', 'Ação', 'Entidade', 'Sucesso'], reports.auditoria.map((item) => [formatDate(item.data_evento), item.acao, item.entidade || '—', item.sucesso ? 'Sim' : 'Não']))
        : emptyState('Nenhum evento de auditoria no período.'),
    ]);
  }

  function publicationResumo(item) {
    const raw = item?.resumo_json;
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw === 'string' && raw) {
      try { return JSON.parse(raw); } catch { return {}; }
    }
    return {};
  }

  function shaCopyRow(sha, label = 'SHA') {
    const value = String(sha || '').trim();
    if (!value) return el('p', { text: `${label}: —` });
    return el('div', { className: 'release-sha-row' }, [
      el('p', {}, [
        el('span', { text: `${label}: ` }),
        el('code', { className: 'release-sha', text: value }),
      ]),
      el('button', {
        className: 'btn btn-ghost btn-small',
        type: 'button',
        text: 'Copiar',
        onClick: async () => {
          try {
            await navigator.clipboard.writeText(value);
            toast('SHA copiado.');
          } catch {
            toast('Não foi possível copiar o SHA.', false);
          }
        },
      }),
    ]);
  }

  function renderReleaseChecks(checks) {
    if (!Array.isArray(checks) || !checks.length) return null;
    return el('ul', { className: 'release-checks' }, checks.map((item) => el('li', {
      className: `release-check is-${releaseCheckTone(item.status)}`,
    }, [
      el('span', { className: `badge badge-${releaseCheckTone(item.status) === 'pass' ? 'ok' : releaseCheckTone(item.status) === 'warn' ? 'warn' : 'off'}`, text: item.status }),
      el('strong', { text: item.id }),
      el('span', { text: item.mensagem }),
    ])));
  }

  const RELEASE_ORIGEM_LABEL = Object.freeze({
    git: 'Integração Git',
    cli: 'CLI (vercel deploy), sem versão do Git',
    local: 'Execução local',
  });

  function shortSha(sha) {
    const value = String(sha || '').trim();
    return value ? value.slice(0, 7) : '';
  }

  function infoRow(label, value, { muted = false } = {}) {
    return el('p', { className: muted ? 'release-info muted' : 'release-info' }, [
      el('span', { className: 'release-info__label', text: `${label}: ` }),
      el('span', { text: value == null || value === '' ? '—' : String(value) }),
    ]);
  }

  function syncNotice(producao, homolog) {
    if (producao.sincronia === 'em_dia') {
      return el('p', { className: 'release-sync is-ok', text: 'Produção já está na versão homologada. Nada a publicar.' });
    }
    if (producao.sincronia === 'pendente') {
      return el('p', { className: 'release-sync is-pending', text: `Há uma versão homologada (${shortSha(homolog.git_sha)}) diferente da que está em produção.` });
    }
    return el('p', { className: 'release-sync is-unknown', text: 'Não dá para comparar as versões: a homologação atual não tem versão do Git.' });
  }

  function renderPublications() {
    const data = state.publicacoes || {};
    const homolog = data.homolog || {};
    const producao = data.producao || {};
    const homologOnline = homolog.database_status === 'conectado';
    const prodReady = producao.pronta === true;
    const emDia = producao.sincronia === 'em_dia';
    const canUpdate = !emDia && canEnableProductionUpdateButton({
      session: currentSession(),
      producao,
      dryRunStatus: state.promotionDryRun?.status,
    });
    let blockedTitle = 'Valide a promoção antes de atualizar a produção.';
    if (emDia) blockedTitle = 'Produção já está na versão homologada.';
    else if (!prodReady) blockedTitle = producao.mensagem || 'Produção ainda não está habilitada para promoção.';
    const publicada = producao.ultima_publicacao || null;
    const migrations = Array.isArray(homolog.migrations)
      ? (homolog.migrations.join(', ') || 'nenhuma registrada')
      : 'sem permissão de leitura (protegido no banco)';
    const bloqueiosExtras = (producao.bloqueios || []).filter((item) => item !== producao.mensagem);
    // replaceChildren escreve "null" na tela para partes ausentes: só entram os nós existentes.
    const partes = [
      pageHeading('publications'),
      el('div', { className: 'release-flow' }, [
        el('article', { className: 'card release-card' }, [
          el('div', { className: 'env-status' }, [
            el('span', { className: `status-dot ${homologOnline ? 'is-online' : 'is-offline'}`, 'aria-hidden': 'true' }),
            el('strong', { text: 'HOMOLOGAÇÃO' }),
            el('span', { className: homologOnline ? 'badge badge-ok' : 'badge badge-off', text: homologOnline ? 'Online' : 'Indisponível' }),
          ]),
          homolog.git_sha
            ? shaCopyRow(homolog.git_sha, 'Versão homologada')
            : el('div', { className: 'release-warning', role: 'note' }, [
              el('strong', { text: 'Versão homologada: sem versão do Git' }),
              el('p', { text: 'Esta homologação foi publicada pela CLI (vercel deploy). A produção é montada a partir do GitHub, então só versões publicadas pela integração Git podem ser promovidas.' }),
            ]),
          infoRow('Origem', RELEASE_ORIGEM_LABEL[homolog.origem] || homolog.origem),
          homolog.git_ref ? infoRow('Branch', homolog.git_ref) : null,
          homolog.commit_mensagem ? infoRow('Commit', homolog.commit_mensagem) : null,
          homolog.deployment_url ? infoRow('Deployment', homolog.deployment_url) : null,
          infoRow('Banco', homolog.database_status),
          infoRow('Migrations', migrations, { muted: !Array.isArray(homolog.migrations) }),
          infoRow('Categorias ativas', homolog.categorias_ativas ?? 0),
          infoRow('Produtos ativos', homolog.produtos_ativos ?? 0),
          infoRow('Última alteração do catálogo', formatDate(homolog.ultima_alteracao_catalogo)),
        ]),
        el('div', { className: 'release-arrow', 'aria-hidden': 'true', text: '→' }),
        el('article', { className: 'card release-card' }, [
          el('div', { className: 'env-status' }, [
            el('span', { className: `status-dot ${prodReady ? 'is-online' : 'is-offline'}`, 'aria-hidden': 'true' }),
            el('strong', { text: 'PRODUÇÃO' }),
            el('span', { className: prodReady ? 'badge badge-ok' : 'badge badge-off', text: producao.badge || 'BLOQUEADA' }),
          ]),
          infoRow('Promoção', producao.status || 'Produção não habilitada'),
          publicada?.git_sha
            ? shaCopyRow(publicada.git_sha, 'Versão em produção')
            : infoRow('Versão em produção', 'nenhuma publicação registrada'),
          publicada ? infoRow('Publicada em', `${formatDate(publicada.data)}${publicada.usuario ? ` por ${publicada.usuario}` : ''}`) : null,
          publicada?.deployment_id ? infoRow('Deployment', publicada.deployment_id, { muted: true }) : null,
          syncNotice(producao, homolog),
          el('p', { className: 'muted', text: producao.mensagem || 'Prepare o ambiente de produção antes de liberar a promoção.' }),
          // A mensagem acima já mostra o primeiro bloqueio: a lista traz só os demais (sem repetir).
          bloqueiosExtras.length
            ? el('ul', { className: 'release-blocks' }, bloqueiosExtras.map((item) => el('li', { text: item })))
            : null,
        ]),
      ]),
      el('p', { className: 'muted release-scope', text: 'A promoção publica o código do sistema. Produtos, preços, pedidos e usuários de cada ambiente ficam no próprio banco e não são copiados.' }),
      el('div', { className: 'toolbar release-actions' }, [
        el('button', { className: 'btn btn-ghost', type: 'button', text: 'Validar promoção', onClick: validatePromo }),
        el('button', {
          className: 'btn btn-primary',
          type: 'button',
          text: 'Atualizar produção',
          disabled: !canUpdate,
          title: canUpdate ? 'Atualizar produção com a versão homologada' : blockedTitle,
          onClick: updateProduction,
        }),
      ]),
      el('p', { className: 'muted', text: producao.habilitada
        ? 'Agendamento automático ainda não disponível: a atualização de produção é feita manualmente, acima.'
        : 'Agendamento disponível após habilitar produção.' }),
      state.promotionDryRun
        ? el('article', { className: 'card' }, [
          el('span', { text: 'Validação da promoção' }),
          el('p', {}, [
            el('span', { className: `badge ${state.promotionDryRun.status === 'VALIDADA' ? 'badge-ok' : 'badge-off'}`, text: state.promotionDryRun.status }),
          ]),
          renderReleaseChecks(state.promotionDryRun.checks),
        ])
        : null,
      el('article', { className: 'card' }, [
        el('span', { text: 'Histórico' }),
        el('p', { className: 'muted', text: 'Validada → Agendada → Em execução → Publicada / Bloqueada / Erro' }),
        (data.publicacoes || []).length
          ? el('div', { className: 'pub-timeline' }, data.publicacoes.map((item) => {
            const resumo = publicationResumo(item);
            const release = resumo.release || {};
            const titulo = { publicar: 'Atualização de produção', validar: 'Validação', agendar: 'Agendamento' }[resumo.acao]
              || item.tipo_publicacao || 'Publicação';
            return el('article', { className: 'pub-timeline-item' }, [
              el('div', { className: 'pub-timeline-head' }, [
                el('span', { className: `badge ${publicationBadgeClass(item.status_publicacao)}`, text: publicationStatusLabel(item.status_publicacao) }),
                el('strong', { text: titulo }),
              ]),
              el('p', { text: formatDate(item.data_fim || item.data_criacao || item.data_agendada) }),
              el('p', { text: `Usuário: ${resumo.nome_usuario || item.id_usuario_admin || '—'}` }),
              el('p', { title: item.git_sha || '', text: `Versão: ${shortSha(item.git_sha) || '—'}` }),
              release.deployment_id ? el('p', { className: 'muted', text: `Deployment: ${release.deployment_id}${release.post_verify ? ` · verificação ${release.post_verify === 'PASS' ? 'aprovada' : 'falhou'}` : ''}` }) : null,
              release.rollback ? el('p', { className: 'release-sync is-pending', text: 'Requer verificação/reversão manual (ver runbook de release).' }) : null,
              release.post_sent === false && (release.detail || release.reason)
                ? el('p', { className: 'muted', text: `Motivo técnico: ${release.detail || release.reason} (nada foi enviado à produção).` })
                : null,
              el('p', { className: 'muted', text: item.mensagem_erro || 'Sem mensagem adicional.' }),
            ]);
          }))
          : emptyState('Nenhuma publicação registrada.'),
      ]),
    ];
    views.publications.replaceChildren(...partes.filter(Boolean));
  }

  async function validatePromo() {
    const homologSha = state.publicacoes?.homolog?.git_sha || null;
    const result = await request('/api/admin/publicacoes', {
      method: 'POST',
      body: JSON.stringify({ acao: 'validar', git_sha: homologSha }),
    });
    state.promotionDryRun = result;
    toast(result.motivo || result.status, result.status === 'VALIDADA');
    renderPublications();
  }

  async function updateProduction() {
    const producao = state.publicacoes?.producao || {};
    if (!canEnableProductionUpdateButton({
      session: currentSession(),
      producao,
      dryRunStatus: state.promotionDryRun?.status,
    })) {
      toast('Produção ainda não está habilitada para promoção.', false);
      return;
    }
    const sha = state.publicacoes?.homolog?.git_sha;
    const confirmed = await askTypedConfirm({
      title: 'Atualizar produção?',
      description: `Origem: HOMOLOGAÇÃO\nDestino: PRODUÇÃO\nSHA: ${sha || '—'}`,
      confirmPhrase: PROD_PUBLISH_CONFIRMATION,
      confirmLabel: 'Atualizar produção',
    });
    if (!confirmed) return;
    try {
      await request('/api/admin/publicacoes', {
        method: 'POST',
        body: JSON.stringify({
          acao: 'publicar',
          tipo_publicacao: 'CATALOGO',
          git_sha: sha,
          confirmacao: PROD_PUBLISH_CONFIRMATION,
        }),
      });
      toast('Promoção registrada.');
      await refreshView();
    } catch (error) {
      toast(error.payload?.message || error.payload?.error || 'Produção ainda não habilitada.', false);
      if (error.payload?.checks) {
        state.promotionDryRun = error.payload;
        renderPublications();
      }
    }
  }

  function auditQuery(extra = {}) {
    const params = new URLSearchParams();
    if (state.auditPeriod) params.set('periodo', state.auditPeriod);
    if (state.auditUser) params.set('usuario', state.auditUser);
    if (state.auditAction) params.set('acao', state.auditAction);
    if (state.auditEntity) params.set('entidade', state.auditEntity);
    if (state.auditResult) params.set('sucesso', state.auditResult);
    Object.entries(extra).forEach(([key, value]) => {
      if (value != null && value !== '') params.set(key, String(value));
    });
    return params;
  }

  function renderAudit() {
    const page = state.auditPagination || { pagina: 1, limite: 10, total: 0, total_paginas: 1 };
    const setFilter = (mutate) => {
      mutate();
      state.auditPage = 1;
      refreshView();
    };
    views.audit.replaceChildren(
      pageHeading('audit'),
      el('div', { className: 'audit-filters' }, [
        field('auditPeriod', 'Período', el('select', {
          id: 'auditPeriod', value: state.auditPeriod,
          onChange: (event) => setFilter(() => { state.auditPeriod = event.target.value; }),
        }, [
          el('option', { value: '', text: 'Todos' }),
          el('option', { value: 'hoje', text: 'Hoje', selected: state.auditPeriod === 'hoje' }),
          el('option', { value: '7d', text: '7 dias', selected: state.auditPeriod === '7d' }),
          el('option', { value: '30d', text: '30 dias', selected: state.auditPeriod === '30d' }),
          el('option', { value: 'mes', text: 'Este mês', selected: state.auditPeriod === 'mes' }),
        ])),
        field('auditUser', 'Usuário', el('input', {
          id: 'auditUser', type: 'search', placeholder: 'Nome ou e-mail', value: state.auditUser,
          onChange: (event) => setFilter(() => { state.auditUser = event.target.value; }),
        })),
        field('auditAction', 'Ação', el('input', {
          id: 'auditAction', type: 'search', placeholder: 'LOGIN_SUCESSO', value: state.auditAction,
          onChange: (event) => setFilter(() => { state.auditAction = event.target.value; }),
        })),
        field('auditEntity', 'Entidade', el('input', {
          id: 'auditEntity', type: 'search', placeholder: 'produto', value: state.auditEntity,
          onChange: (event) => setFilter(() => { state.auditEntity = event.target.value; }),
        })),
        field('auditResult', 'Resultado', el('select', {
          id: 'auditResult',
          onChange: (event) => setFilter(() => { state.auditResult = event.target.value; }),
        }, [
          el('option', { value: '', text: 'Todos' }),
          el('option', { value: 'true', text: 'Sucesso', selected: state.auditResult === 'true' }),
          el('option', { value: 'false', text: 'Falha', selected: state.auditResult === 'false' }),
        ])),
      ]),
      el('div', { className: 'toolbar' }, [
        el('button', { className: 'btn btn-ghost', type: 'button', text: 'Exportar CSV', onClick: () => { window.location.href = `/api/admin/auditoria?${auditQuery({ formato: 'csv' })}`; } }),
      ]),
      el('div', { className: 'table-wrap' }, [
        state.auditoria.length
          ? simpleTable(['Data', 'Usuário', 'Ação', 'Entidade', 'Registro', 'Resultado', 'Descrição'], state.auditoria.map((item) => [
            formatDate(item.data_evento),
            item.email_usuario || '—',
            item.acao,
            item.entidade || '—',
            item.id_registro ? String(item.id_registro).slice(0, 8) : '—',
            item.sucesso ? 'Sucesso' : 'Falha',
            item.descricao_evento || '—',
          ]))
          : emptyState('Nenhum evento de auditoria encontrado para estes filtros.'),
        state.auditoria.length ? el('div', { className: 'audit-cards' }, state.auditoria.map((item) => el('article', { className: 'mobile-card' }, [
          el('strong', { text: item.acao }),
          el('span', { text: item.email_usuario || '—' }),
          el('span', { className: 'muted', text: formatDate(item.data_evento) }),
          el('span', { text: item.sucesso ? 'Sucesso' : 'Falha' }),
          el('p', { text: item.descricao_evento || '—' }),
        ]))) : null,
        el('div', { className: 'pagination' }, [
          el('button', {
            className: 'btn btn-ghost btn-small',
            type: 'button',
            text: '← Anterior',
            disabled: page.pagina <= 1,
            onClick: () => { if (page.pagina > 1) { state.auditPage = page.pagina - 1; refreshView(); } },
          }),
          el('span', { text: `Página ${page.pagina} de ${page.total_paginas}` }),
          el('button', {
            className: 'btn btn-ghost btn-small',
            type: 'button',
            text: 'Próxima →',
            disabled: page.pagina >= page.total_paginas,
            onClick: () => { if (page.pagina < page.total_paginas) { state.auditPage = page.pagina + 1; refreshView(); } },
          }),
        ]),
      ]),
    );
  }

  function renderUsers() {
    const canCreate = creatablePerfisFor(currentSession()).length > 0;
    views.users.replaceChildren(
      pageHeading('users', [
        canCreate
          ? el('button', { className: 'btn btn-primary btn-create', type: 'button', onClick: () => openUserForm() }, [
            svgIcon('M12 5v14M5 12h14'),
            el('span', { text: '+ Novo usuário' }),
          ])
          : null,
      ]),
      el('div', { className: 'table-wrap' }, [
        state.usuarios.length ? el('table', {}, [
          el('thead', {}, [el('tr', {}, ['Nome', 'Usuário', 'E-mail', 'Perfil', 'Status', 'Protegido', 'Último login', 'Ações'].map((h) => el('th', { text: h })))]),
          el('tbody', {}, state.usuarios.map((user) => el('tr', {}, [
            el('td', {}, [
              el('span', { text: user.nome_usuario }),
              isSelfUser(user) ? el('span', { className: 'badge badge-you', text: 'Você' }) : null,
            ]),
            el('td', { text: user.login_usuario || '—' }),
            el('td', { text: user.email_usuario }),
            el('td', {}, [userBadges(user)]),
            el('td', {}, [badge(user.ativo)]),
            el('td', { text: user.protegido ? 'Sim' : 'Não' }),
            el('td', { text: formatDate(user.data_ultimo_login) }),
            el('td', {}, [userActions(user)]),
          ]))),
        ]) : emptyState('Nenhum usuário cadastrado.'),
        state.usuarios.length ? el('div', { className: 'user-cards' }, state.usuarios.map((user) => el('article', { className: 'mobile-card' }, [
          el('strong', { text: user.nome_usuario }),
          isSelfUser(user) ? el('span', { className: 'badge badge-you', text: 'Você' }) : null,
          el('span', { text: `Usuário: ${user.login_usuario || '—'}` }),
          el('span', { text: user.email_usuario }),
          userBadges(user),
          badge(user.ativo),
          el('span', { text: user.protegido ? 'Protegido: sim' : 'Protegido: não' }),
          el('span', { text: `Último login: ${formatDate(user.data_ultimo_login)}` }),
          userActions(user),
        ]))) : null,
      ]),
    );
  }

  function userActions(user) {
    const nodes = [];
    if (canEditUser(user)) {
      nodes.push(editBtn(() => openUserForm(user)));
    }
    if (canResetUserPassword(user)) {
      nodes.push(el('button', { className: 'btn btn-ghost btn-small', type: 'button', text: 'Redefinir senha', onClick: () => openPasswordResetForm(user) }));
    }
    return el('div', { className: 'actions' }, nodes);
  }

  function canEditUser(user) {
    const session = currentSession();
    if (user?.protegido) return isSelfUser(user) && session.perfil === 'SUPER_ADMIN';
    if (isRootSuperAdminSession(session)) return true;
    if (session.perfil === 'SUPER_ADMIN') return user?.perfil_usuario !== 'SUPER_ADMIN';
    if (session.perfil === 'ADMIN') return user?.perfil_usuario === 'GESTOR';
    return false;
  }

  function canResetUserPassword(user) {
    if (user?.protegido) return canResetProtectedPassword(user);
    return canEditUser(user);
  }

  function userBadges(user) {
    const nodes = [
      el('span', {
        className: `badge ${user.perfil_usuario === 'SUPER_ADMIN' ? 'badge-root' : user.perfil_usuario === 'ADMIN' ? 'badge-ok' : 'badge-warn'}`,
        text: perfilBadgeLabel(user.perfil_usuario),
      }),
    ];
    if (user.protegido) nodes.push(el('span', { className: 'badge badge-ok', text: 'PROTEGIDO' }));
    return el('div', { className: 'user-flags' }, nodes);
  }

  function field(id, label, control, full = false) {
    return el('div', { className: full ? 'field full' : 'field' }, [el('label', { htmlFor: id, text: label }), control]);
  }
  function input(id, attrs = {}) { return el('input', { id, name: id, ...attrs }); }
  function checkbox(name, label, checked) {
    return el('label', {}, [el('input', { type: 'checkbox', name, checked }), document.createTextNode(label)]);
  }

  // Controle compacto para "Status ativo": checkbox pequeno alinhado ao texto (ver .status-toggle em admin.css).
  function statusToggle(name, label, checked) {
    return el('label', { className: 'status-toggle' }, [el('input', { type: 'checkbox', name, checked }), el('span', { text: label })]);
  }

  // Mesma regra do backend (backend/src/admin-users.js): 3 a 32 caracteres, a-z, 0-9, ponto, hífen e underline.
  function usuarioValidationMessage(value) {
    if (!value) return 'Usuário é obrigatório.';
    if (value.length < 3 || value.length > 32) return 'Usuário deve ter entre 3 e 32 caracteres.';
    if (!/^[a-z0-9._-]+$/.test(value)) return 'Use somente letras sem acento, números, ponto, hífen ou underline no usuário.';
    return null;
  }

  // Mensagem de agendamento inválido próxima aos campos, com aria-invalid nos
  // inputs e foco no primeiro campo com erro ao tentar salvar (ver validateAgendamento).
  function scheduleFields(initial) {
    const hoje = saoPauloDateTimeParts().data;
    const aplicarSelect = el('select', { id: 'aplicar', name: 'aplicar' }, [
      el('option', { value: 'agora', text: 'Agora' }),
      el('option', { value: 'agendar', text: 'Agendar' }),
    ]);
    const dataInput = input('data_agendada', { type: 'date', min: hoje });
    const horaInput = input('hora_agendada', { type: 'time' });
    if (initial?.data) dataInput.value = initial.data;
    if (initial?.hora) horaInput.value = String(initial.hora).slice(0, 5);
    if (initial?.aplicar === 'agendar') aplicarSelect.value = 'agendar';
    const dataField = field('data_agendada', 'Data *', dataInput);
    const horaField = field('hora_agendada', 'Hora *', horaInput);
    const erro = el('p', { className: 'form-error', role: 'alert', hidden: true });

    function limparErro() {
      erro.hidden = true;
      erro.textContent = '';
      dataInput.removeAttribute('aria-invalid');
      horaInput.removeAttribute('aria-invalid');
    }

    function syncVisibility() {
      const agendar = aplicarSelect.value === 'agendar';
      dataField.classList.toggle('hidden', !agendar);
      horaField.classList.toggle('hidden', !agendar);
      erro.classList.toggle('hidden', !agendar);
      if (!agendar) limparErro();
    }

    aplicarSelect.addEventListener('change', syncVisibility);
    dataInput.addEventListener('input', limparErro);
    horaInput.addEventListener('input', limparErro);
    syncVisibility();

    const group = el('div', { className: 'form-grid' }, [
      field('aplicar', 'Aplicar alteração', aplicarSelect),
      dataField,
      horaField,
      erro,
    ]);
    group.dataset.aplicarSelect = '';
    return group;
  }

  // Valida o agendamento no cliente (UX): obrigatoriedade e instante estritamente
  // futuro em America/Sao_Paulo. O backend revalida tudo de novo (parseSaoPauloDateTime);
  // esta checagem nunca é a autoridade final.
  function validateAgendamento(form) {
    if (!form.aplicar || form.aplicar.value !== 'agendar') return null;
    const erro = form.querySelector('.form-error');
    const dataValor = String(form.data_agendada?.value || '');
    const horaValor = agendaClock(form.hora_agendada?.value);
    let mensagem = null;
    let campoFoco = null;
    if (!dataValor) {
      mensagem = 'Informe a data do agendamento.';
      campoFoco = form.data_agendada;
    } else if (!horaValor) {
      mensagem = 'Informe a hora do agendamento.';
      campoFoco = form.hora_agendada;
    } else if (!isAgendamentoFuturo(dataValor, horaValor)) {
      mensagem = 'A data e hora do agendamento devem ser estritamente futuras.';
      campoFoco = form.data_agendada;
    }
    if (mensagem) {
      if (erro) {
        erro.hidden = false;
        erro.textContent = mensagem;
      }
      if (form.data_agendada) form.data_agendada.setAttribute('aria-invalid', !dataValor || !isAgendamentoFuturo(dataValor, horaValor) ? 'true' : 'false');
      if (form.hora_agendada) form.hora_agendada.setAttribute('aria-invalid', !horaValor || !isAgendamentoFuturo(dataValor, horaValor) ? 'true' : 'false');
      campoFoco?.focus();
      return mensagem;
    }
    if (erro) {
      erro.hidden = true;
      erro.textContent = '';
    }
    form.data_agendada?.removeAttribute('aria-invalid');
    form.hora_agendada?.removeAttribute('aria-invalid');
    return null;
  }

  function openCategoryForm(category) {
    state.slugManual = Boolean(category?.slug_categoria);
    resourceForm.replaceChildren(dialogFrame({
      eyebrow: 'Catálogo',
      title: category ? 'Editar categoria' : 'Nova categoria',
      description: category ? 'Atualize os dados da categoria do cardápio.' : 'Crie uma categoria para organizar o cardápio.',
      submitLabel: category ? 'Atualizar categoria' : 'Salvar categoria',
      size: 'medium',
      children: [
        el('input', { type: 'hidden', name: 'id_categoria', value: category?.id_categoria || '' }),
        field('nome', 'Nome *', input('nome', { required: true, value: category?.nome_categoria || '' })),
        field('slug', 'Slug *', input('slug', { required: true, value: category?.slug_categoria || '' })),
        field('descricao', 'Descrição', el('textarea', { id: 'descricao', name: 'descricao', rows: '3' })),
        field('ordem', 'Ordem', input('ordem', { type: 'number', min: '0', value: String(category?.ordem_exibicao ?? 0) })),
        checkbox('ativo', 'Ativo', category ? category.ativo : true),
        category ? scheduleFields() : null,
      ],
    }));
    resourceForm.descricao.value = category?.descricao_categoria || '';
    bindSlugSync(resourceForm.nome, resourceForm.slug);
    bindFormDirty(resourceForm);
    resourceForm.dataset.kind = 'categoria';
    formDialog.showModal();
  }

  function parseBrNumber(value) {
    const raw = String(value || '').replace(/[^\d,.-]/g, '').trim();
    if (!raw) return null;
    const negative = raw.startsWith('-');
    const unsigned = raw.replace(/-/g, '');
    const normalized = unsigned.includes(',')
      ? unsigned.replace(/\./g, '').replace(',', '.')
      : unsigned;
    const number = Number(normalized);
    if (!Number.isFinite(number)) return null;
    return negative ? -number : number;
  }

  function formatMoneyBr(value) {
    return Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function moneyLabel(raw) {
    const number = parseBrNumber(raw);
    return number == null ? 'R$ 0,00' : formatMoneyBr(number);
  }

  function peSwitch(name, label, checked) {
    const box = el('input', { type: 'checkbox', className: 'pe-switch', id: name ? `pe_${name}` : undefined });
    box.checked = Boolean(checked);
    if (name) box.name = name;
    return el('div', { className: 'pe-switch-row' }, [
      el('label', { htmlFor: name ? `pe_${name}` : undefined, text: label }),
      box,
    ]);
  }

  function peCheck(name, label, checked, id) {
    const boxId = id || (name ? `pe_${name}` : undefined);
    const box = el('input', { type: 'checkbox', id: boxId });
    box.checked = Boolean(checked);
    if (name) box.name = name;
    return el('div', { className: 'pe-check' }, [
      box,
      el('label', { htmlFor: boxId, text: label }),
    ]);
  }

  function salePack({ index, persisted, priceValue, promoValue, promoOn }) {
    const nomeId = `emb_nome_${index}`;
    const pesoId = `emb_peso_${index}`;
    const precoId = persisted ? 'preco_normal' : `emb_preco_${index}`;
    const promoId = persisted ? 'preco_promocional' : `emb_promo_${index}`;
    const ativa = el('input', { type: 'checkbox', className: 'pe-switch', id: `emb_ativa_${index}` });
    ativa.checked = true;
    const preco = persisted
      ? input(precoId, { required: true, inputmode: 'decimal', placeholder: '0,00', value: priceValue || '' })
      : el('input', { id: precoId, inputmode: 'decimal', placeholder: '0,00', autocomplete: 'off' });
    const promo = persisted
      ? input(promoId, { inputmode: 'decimal', placeholder: '0,00', value: promoValue || '' })
      : el('input', { id: promoId, inputmode: 'decimal', placeholder: '0,00', autocomplete: 'off' });
    return el('article', { className: 'pe-pack' }, [
      el('div', { className: 'pe-pack-head' }, [
        el('strong', { text: `Embalagem ${index}` }),
        el('div', { className: 'pe-check' }, [
          ativa,
          el('label', { htmlFor: `emb_ativa_${index}`, text: 'Ativa' }),
        ]),
      ]),
      el('div', { className: 'pe-pack-grid' }, [
        el('div', { className: 'field pe-span' }, [
          el('label', { htmlFor: nomeId, text: 'Nome da embalagem' }),
          el('input', { id: nomeId, placeholder: index === 1 ? 'Ex.: Pote' : 'Ex.: Pacote', autocomplete: 'off' }),
        ]),
        el('div', { className: 'field pe-kg-only' }, [
          el('label', { htmlFor: pesoId, text: 'Peso (kg)' }),
          el('input', { id: pesoId, inputmode: 'decimal', placeholder: '0,000', autocomplete: 'off' }),
        ]),
        el('div', { className: 'field' }, [
          el('label', { id: `${precoId}_label`, htmlFor: precoId, text: persisted ? 'Preço por kg *' : 'Preço por kg' }),
          preco,
        ]),
        el('div', { className: 'field' }, [
          el('label', { id: `${promoId}_label`, htmlFor: promoId, text: 'Promo por kg' }),
          promo,
        ]),
      ]),
      el('div', { className: 'pe-pack-foot' }, [
        persisted
          ? peCheck('promocao_ativa', 'Promoção ativa', promoOn)
          : peCheck('', 'Promoção ativa', false, 'emb_promo_ativa_2'),
        el('span', { className: 'pe-total' }, [
          document.createTextNode('Valor da embalagem '),
          el('b', { id: `emb_total_${index}`, text: 'R$ 0,00' }),
        ]),
      ]),
    ]);
  }

  function refreshProductSalePreview() {
    const kg = document.getElementById('vendaKg')?.getAttribute('aria-pressed') === 'true';
    const escolhe = Boolean(document.getElementById('cliente_escolhe')?.checked);
    const nome = resourceForm.nome?.value?.trim() || 'Nome do produto';
    const packs = [1, 2].flatMap((index) => {
      const persisted = index === 1;
      if (document.getElementById(`emb_ativa_${index}`)?.checked === false) return [];
      const nomePack = document.getElementById(`emb_nome_${index}`)?.value?.trim() || `Embalagem ${index}`;
      const peso = document.getElementById(`emb_peso_${index}`)?.value || '';
      const preco = (persisted ? resourceForm.preco_normal?.value : document.getElementById(`emb_preco_${index}`)?.value) || '';
      const promo = (persisted ? resourceForm.preco_promocional?.value : document.getElementById(`emb_promo_${index}`)?.value) || '';
      const promoOn = persisted
        ? Boolean(resourceForm.promocao_ativa?.checked)
        : Boolean(document.getElementById('emb_promo_ativa_2')?.checked);
      const shown = promoOn && parseBrNumber(promo) != null ? promo : preco;
      const totalNode = document.getElementById(`emb_total_${index}`);
      if (totalNode) {
        const price = parseBrNumber(shown);
        const weight = parseBrNumber(peso);
        totalNode.textContent = price == null
          ? 'R$ 0,00'
          : formatMoneyBr(kg && weight != null ? weight * price : price);
      }
      return [{ nome: nomePack, shown }];
    });
    const nameNode = document.getElementById('waPreviewName');
    const textNode = document.getElementById('waPreviewText');
    const reply = document.getElementById('waPreviewReply');
    const ask = document.getElementById('waPreviewAsk');
    if (nameNode) nameNode.textContent = nome;
    const suffix = kg ? '/kg' : '';
    const lines = packs.map((pack, index) => `${index + 1} – ${pack.nome}: ${moneyLabel(pack.shown)}${suffix}`);
    if (textNode) {
      textNode.textContent = escolhe && lines.length
        ? `Qual embalagem você prefere?\n${lines.join('\n')}`
        : `Valor: ${lines[0] ? moneyLabel(packs[0].shown) + suffix : 'R$ 0,00'}`;
    }
    if (reply) reply.hidden = !(escolhe && lines.length > 1);
    if (ask) ask.hidden = !kg;
  }

  function bindProductSalePreview() {
    const unidade = document.getElementById('vendaUnidade');
    const quilo = document.getElementById('vendaKg');
    const setModo = (kg) => {
      unidade?.setAttribute('aria-pressed', kg ? 'false' : 'true');
      quilo?.setAttribute('aria-pressed', kg ? 'true' : 'false');
      resourceForm.querySelectorAll('.pe-kg-only').forEach((node) => node.classList.toggle('hidden', !kg));
      const label = (id, text) => {
        const node = document.getElementById(id);
        if (node) node.textContent = text;
      };
      label('preco_normal_label', kg ? 'Preço por kg *' : 'Preço *');
      label('preco_promocional_label', kg ? 'Promo por kg' : 'Preço promocional');
      label('emb_preco_2_label', kg ? 'Preço por kg' : 'Preço');
      label('emb_promo_2_label', kg ? 'Promo por kg' : 'Preço promocional');
      refreshProductSalePreview();
    };
    unidade?.addEventListener('click', () => setModo(false));
    quilo?.addEventListener('click', () => setModo(true));
    resourceForm.addEventListener('input', refreshProductSalePreview);
    resourceForm.addEventListener('change', refreshProductSalePreview);
    setModo(true);
  }

  function bindImageDrop() {
    const zone = document.getElementById('imageDrop');
    const fileInput = resourceForm.arquivo_imagem;
    if (!zone || !fileInput) return;
    zone.addEventListener('dragover', (event) => {
      event.preventDefault();
      zone.classList.add('is-over');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('is-over'));
    zone.addEventListener('drop', (event) => {
      event.preventDefault();
      zone.classList.remove('is-over');
      const file = event.dataTransfer?.files?.[0];
      if (!file || typeof DataTransfer === 'undefined') return;
      const transfer = new DataTransfer();
      transfer.items.add(file);
      fileInput.files = transfer.files;
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  function agendaClock(value) {
    const match = String(value || '').match(/^(\d{2}):(\d{2})/);
    return match ? `${match[1]}:${match[2]}` : '';
  }

  function pendingProductSchedule(rows, productId) {
    const matches = (rows || []).filter((row) => (
      String(row?.status_alteracao || '').toUpperCase() === 'AGENDADA'
      && String(row?.tipo_entidade || '').toUpperCase() === 'PRODUTO'
      && String(row?.id_registro || '') === String(productId)
    ));
    matches.sort((a, b) => String(b.data_criacao || '').localeCompare(String(a.data_criacao || '')));
    return matches[0] || null;
  }

  function scheduledProductView(product, schedule) {
    if (!product || !schedule) return product;
    const dados = typeof schedule.dados_alteracao === 'string'
      ? JSON.parse(schedule.dados_alteracao)
      : (schedule.dados_alteracao || {});
    const clock = dados.data_agendada && dados.hora_agendada
      ? { data: String(dados.data_agendada), hora: agendaClock(dados.hora_agendada) }
      : (schedule.data_vigencia ? saoPauloDateTimeParts(new Date(schedule.data_vigencia)) : { data: '', hora: '' });
    return {
      ...product,
      nome_produto: dados.nome ?? product.nome_produto,
      slug_produto: dados.slug ?? product.slug_produto,
      descricao_produto: dados.descricao ?? product.descricao_produto,
      id_categoria: dados.id_categoria ?? product.id_categoria,
      ordem_exibicao: dados.ordem ?? product.ordem_exibicao,
      destaque: dados.destaque === undefined ? product.destaque : dados.destaque,
      ativo: dados.ativo === undefined ? product.ativo : dados.ativo,
      url_imagem_principal: dados.url_imagem_principal ?? product.url_imagem_principal,
      preco_normal: dados.preco_normal || product.preco_normal,
      preco_promocional: dados.promocao_ativa === false ? '' : (dados.preco_promocional || product.preco_promocional),
      promocao_ativa: dados.promocao_ativa === undefined ? product.promocao_ativa : Boolean(dados.promocao_ativa),
      agendamento: clock.data && clock.hora ? { aplicar: 'agendar', data: clock.data, hora: clock.hora } : null,
    };
  }

  async function openProductForm(product) {
    // Novo produto e edição usam o mesmo layout em qualquer link de empresa.
    let view = product;
    if (product?.id_produto) {
      try {
        const payload = await request(`/api/admin/alteracoes-agendadas?status=AGENDADA&id_registro=${encodeURIComponent(product.id_produto)}`);
        view = scheduledProductView(product, pendingProductSchedule(payload?.alteracoes, product.id_produto));
      } catch {
        view = product;
      }
    }
    openProductFormEmbalagens(view);
  }

  const PRODUCT_ALERGENOS = ['Glúten', 'Leite', 'Ovos', 'Amendoim', 'Soja', 'Castanhas', 'Nozes', 'Peixe', 'Crustáceos', 'Gergelim', 'Mostarda', 'Sulfitos'];
  const PRODUCT_EXTRA_PHOTOS = 3;

  /** Envia uma foto adicional e preenche o campo de link, sem mexer na imagem principal pendente. */
  async function uploadExtraPhoto(file, urlInput) {
    const previous = state.pendingFile;
    try {
      const optimized = await optimizeImageFile(file);
      state.pendingFile = optimized.file;
      const url = await uploadSelectedImage();
      if (urlInput) urlInput.value = url;
    } catch (error) {
      toast(error.message || 'Falha no envio da foto.', false);
    } finally {
      state.pendingFile = previous;
    }
  }

  /** Cartão "Detalhes do produto": o que o cliente vê na tela cheia do produto (tudo opcional). */
  function productDetailsSection(product) {
    const detalhes = product?.detalhes || {};
    const extras = Array.isArray(product?.imagens_extra) ? product.imagens_extra : [];
    const areaField = (id, label, value, rows = 2) => field(
      id,
      label,
      el('textarea', { id, name: id, rows: String(rows), text: value || '' }),
      true,
    );
    const photos = Array.from({ length: PRODUCT_EXTRA_PHOTOS }, (_, index) => {
      const number = index + 1;
      const urlInput = input(`foto_extra_${number}`, { placeholder: 'https://... ou envie o arquivo', value: extras[index] || '' });
      const fileInput = el('input', {
        type: 'file',
        accept: IMAGE_FILE_ACCEPT,
        'aria-label': `Enviar foto adicional ${number}`,
        onChange: async (event) => {
          const file = event.target.files?.[0];
          if (file) await uploadExtraPhoto(file, urlInput);
        },
      });
      return field(`foto_extra_${number}`, `Foto adicional ${number}`, el('div', { className: 'pe-extra-photo' }, [urlInput, fileInput]), true);
    });
    return el('section', { className: 'pe-card pe-details' }, [
      el('h3', { text: 'Detalhes do produto' }),
      el('p', { className: 'pe-sub', text: 'Aparecem na tela cheia do produto na loja. Tudo é opcional.' }),
      el('div', { className: 'form-grid' }, [
        areaField('det_ingredientes', 'Ingredientes', detalhes.ingredientes, 2),
        field('det_rendimento', 'Rendimento', input('det_rendimento', { maxlength: '60', placeholder: 'Rende ~12 unid.', value: detalhes.rendimento || '' })),
        field('det_validade', 'Validade', input('det_validade', { maxlength: '60', placeholder: 'Validade 15 dias', value: detalhes.validade || '' })),
        field('det_alergenos', 'Contém (alérgenos)', el('div', { className: 'pe-allergens' }, PRODUCT_ALERGENOS.map((name) => {
          const label = checkbox('det_alergeno', name, (detalhes.alergenos || []).includes(name));
          label.querySelector('input').value = name;
          return label;
        })), true),
        field('det_tracos', 'Pode conter traços de (separe por vírgula)', input('det_tracos', { maxlength: '200', placeholder: 'Amendoim, Castanhas', value: (detalhes.contem_tracos || []).join(', ') }), true),
        areaField('det_conservacao', 'Conservação', detalhes.conservacao, 2),
        areaField('det_nutricional', 'Informação nutricional', detalhes.nutricional, 2),
        areaField('det_ideias', 'Ideias para presentear', detalhes.ideias_presente, 2),
        ...photos,
      ]),
    ]);
  }

  /* ---------- Opções do produto (ponto da carne, adicionais, tamanho...) ---------- */
  const OPTION_PRESETS = [
    { id: 'ponto-carne', label: 'Hamburgueria · Ponto da carne (obrigatório)', titulo: 'Ponto da carne', obrigatorio: true, max: 1,
      itens: [['Mal passado', 0], ['Ao ponto', 0], ['Bem passado', 0]] },
    { id: 'adicionais-burger', label: 'Hamburgueria · Adicionais (grátis ou pagos)', titulo: 'Adicionais', obrigatorio: false, max: 6,
      itens: [['Bacon crocante', 400], ['Cheddar extra', 300], ['Ovo', 250], ['Cebola caramelizada', 200], ['Molho da casa', 0]] },
    { id: 'tamanho', label: 'Qualquer segmento · Tamanho (obrigatório)', titulo: 'Tamanho', obrigatorio: true, max: 1,
      itens: [['Pequeno', 0], ['Médio', 500], ['Grande', 1000]] },
    { id: 'borda', label: 'Pizzaria · Borda recheada', titulo: 'Borda', obrigatorio: false, max: 1,
      itens: [['Catupiry', 800], ['Cheddar', 800], ['Chocolate', 900]] },
    { id: 'acai-acomp', label: 'Açaí · Acompanhamentos (até 3 grátis)', titulo: 'Acompanhamentos', obrigatorio: false, max: 3,
      itens: [['Granola', 0], ['Banana', 0], ['Leite em pó', 0], ['Leite condensado', 0]] },
    { id: 'acai-cobertura', label: 'Açaí · Coberturas pagas', titulo: 'Coberturas', obrigatorio: false, max: 3,
      itens: [['Nutella', 600], ['Paçoca', 300], ['Morango', 400]] },
    { id: 'proteina', label: 'Marmitaria · Proteína (obrigatório)', titulo: 'Proteína', obrigatorio: true, max: 1,
      itens: [['Frango grelhado', 0], ['Bife acebolado', 300], ['Filé de peixe', 500]] },
    { id: 'acompanhamento', label: 'Marmitaria · Acompanhamentos', titulo: 'Acompanhamentos', obrigatorio: false, max: 3,
      itens: [['Farofa', 0], ['Vinagrete', 0], ['Ovo frito', 200]] },
    { id: 'embalagem-presente', label: 'Confeitaria · Embalagem para presente', titulo: 'Embalagem', obrigatorio: false, max: 1,
      itens: [['Caixa para presente', 800], ['Cartão com mensagem', 0]] },
  ];

  function centavosToInput(cents) {
    const value = Number.isInteger(cents) ? cents : 0;
    return value > 0 ? (value / 100).toFixed(2).replace('.', ',') : '';
  }

  function inputToCentavos(text) {
    const clean = String(text || '').replace(/[^0-9,.-]/g, '').replace(/\./g, '').replace(',', '.');
    const number = Number.parseFloat(clean);
    return Number.isFinite(number) && number > 0 ? Math.round(number * 100) : 0;
  }

  function optionItemRow(item = {}) {
    return el('div', { className: 'oe-item', 'data-opt-item': '' }, [
      el('input', { type: 'text', className: 'oe-item__nome', maxlength: '60', placeholder: 'Nome da opção (ex.: Ao ponto)', 'aria-label': 'Nome da opção', value: item.nome || '' }),
      el('input', { type: 'text', className: 'oe-item__preco', inputmode: 'decimal', placeholder: 'Grátis', 'aria-label': 'Valor adicional em reais (vazio = grátis)', value: centavosToInput(item.preco_centavos) }),
      el('button', { type: 'button', className: 'oe-remove', 'aria-label': 'Remover opção', text: '×', onClick: (event) => event.currentTarget.closest('[data-opt-item]').remove() }),
    ]);
  }

  function optionGroupCard(group = {}) {
    const itensBox = el('div', { className: 'oe-items' }, (group.itens?.length ? group.itens : [{}]).map(optionItemRow));
    return el('div', { className: 'oe-group', 'data-opt-group': '', 'data-group-id': group.id || '' }, [
      el('div', { className: 'oe-group__head' }, [
        el('input', { type: 'text', className: 'oe-group__titulo', maxlength: '60', placeholder: 'Título do grupo (ex.: Ponto da carne)', 'aria-label': 'Título do grupo de opções', value: group.titulo || '' }),
        el('button', { type: 'button', className: 'oe-remove', 'aria-label': 'Remover grupo', text: '×', onClick: (event) => event.currentTarget.closest('[data-opt-group]').remove() }),
      ]),
      el('div', { className: 'oe-group__rules' }, [
        el('label', { className: 'oe-check' }, [el('input', { type: 'checkbox', className: 'oe-group__obrig', checked: group.obrigatorio === true }), document.createTextNode('Cliente precisa escolher (obrigatório)')]),
        el('label', { className: 'oe-max' }, [document.createTextNode('Máx. de escolhas '), el('input', { type: 'number', className: 'oe-group__max', min: '1', max: '14', value: String(group.max || 1), 'aria-label': 'Máximo de escolhas do grupo' })]),
      ]),
      itensBox,
      el('button', { type: 'button', className: 'oe-add', text: '+ Adicionar opção', onClick: () => itensBox.appendChild(optionItemRow()) }),
    ]);
  }

  /** Cartão "Opções do produto": ponto da carne, adicionais grátis ou pagos, tamanho etc. */
  function productOptionsSection(product) {
    const detalhes = product?.detalhes || {};
    const grupos = Array.isArray(detalhes.opcoes) ? detalhes.opcoes : [];
    const lista = el('div', { className: 'oe-groups', id: 'opcoesEditor' }, grupos.map(optionGroupCard));
    const presetSelect = el('select', { id: 'opcoesModelo', 'aria-label': 'Adicionar modelo de opções' }, [
      el('option', { value: '', text: 'Adicionar modelo pronto…' }),
      ...OPTION_PRESETS.map((preset) => el('option', { value: preset.id, text: preset.label })),
    ]);
    presetSelect.addEventListener('change', () => {
      const preset = OPTION_PRESETS.find((item) => item.id === presetSelect.value);
      presetSelect.value = '';
      if (!preset) return;
      lista.appendChild(optionGroupCard({
        titulo: preset.titulo,
        obrigatorio: preset.obrigatorio,
        max: preset.max,
        itens: preset.itens.map(([nome, preco]) => ({ nome, preco_centavos: preco })),
      }));
    });
    return el('section', { className: 'pe-card pe-options' }, [
      el('h3', { text: 'Opções do produto' }),
      el('p', { className: 'pe-sub', text: 'Ex.: ponto da carne (obrigatório) e adicionais grátis ou pagos. O valor das opções entra no total do pedido.' }),
      lista,
      el('div', { className: 'oe-actions' }, [
        presetSelect,
        el('button', { type: 'button', className: 'oe-add', text: '+ Novo grupo', onClick: () => lista.appendChild(optionGroupCard({})) }),
      ]),
      el('label', { className: 'oe-check oe-note' }, [
        el('input', { type: 'checkbox', name: 'det_permite_observacao', checked: detalhes.permite_observacao === true }),
        document.createTextNode('Permitir observação do cliente (ex.: sem cebola)'),
      ]),
    ]);
  }

  function collectProductOptions() {
    const groups = Array.from(resourceForm.querySelectorAll('[data-opt-group]')).map((group) => ({
      id: group.dataset.groupId || '',
      titulo: group.querySelector('.oe-group__titulo')?.value || '',
      obrigatorio: Boolean(group.querySelector('.oe-group__obrig')?.checked),
      max: Number.parseInt(group.querySelector('.oe-group__max')?.value || '1', 10) || 1,
      itens: Array.from(group.querySelectorAll('[data-opt-item]')).map((row) => ({
        nome: row.querySelector('.oe-item__nome')?.value || '',
        preco_centavos: inputToCentavos(row.querySelector('.oe-item__preco')?.value),
      })),
    }));
    return { opcoes: groups, permite_observacao: Boolean(resourceForm.querySelector('[name="det_permite_observacao"]')?.checked) };
  }

  /** Lê o cartão de detalhes; undefined quando o formulário não o tem (não apaga nada). */
  function collectProductDetails() {
    if (!resourceForm.det_ingredientes) return {};
    const alergenos = Array.from(resourceForm.querySelectorAll('input[name="det_alergeno"]:checked')).map((node) => node.value);
    const imagensExtra = Array.from({ length: PRODUCT_EXTRA_PHOTOS }, (_, index) => String(resourceForm[`foto_extra_${index + 1}`]?.value || '').trim()).filter(Boolean);
    return {
      detalhes: {
        ingredientes: resourceForm.det_ingredientes.value,
        rendimento: resourceForm.det_rendimento?.value || '',
        validade: resourceForm.det_validade?.value || '',
        alergenos,
        contem_tracos: resourceForm.det_tracos?.value || '',
        conservacao: resourceForm.det_conservacao?.value || '',
        nutricional: resourceForm.det_nutricional?.value || '',
        ideias_presente: resourceForm.det_ideias?.value || '',
        ...collectProductOptions(),
      },
      imagens_extra: imagensExtra,
    };
  }

  function openProductFormEmbalagens(product) {
    state.slugManual = Boolean(product?.slug_produto);
    state.pendingFile = null;
    const ativoInicial = product ? Boolean(product.ativo) : true;
    const statusChip = el('span', {
      id: 'productStatusChip',
      className: ativoInicial ? 'pe-status' : 'pe-status is-off',
      text: ativoInicial ? 'Ativo' : 'Inativo',
    });
    const options = (state.catalog.categorias || []).map((category) => el('option', {
      value: category.id_categoria,
      text: category.nome_categoria,
      selected: product?.id_categoria === category.id_categoria,
    }));
    const fileInput = input('arquivo_imagem', { type: 'file', accept: IMAGE_FILE_ACCEPT, className: 'pe-file-input' });
    const escolhe = el('input', { type: 'checkbox', className: 'pe-switch', id: 'cliente_escolhe' });
    escolhe.checked = true;
    resourceForm.replaceChildren(dialogFrame({
      title: product ? 'Editar produto' : 'Novo produto',
      submitLabel: product ? 'Salvar alterações' : 'Salvar produto',
      size: 'product',
      badge: statusChip,
      children: [
        el('input', { type: 'hidden', name: 'id_produto', value: product?.id_produto || '' }),
        el('div', { className: 'pe' }, [
          el('div', { className: 'pe-col' }, [
            el('section', { className: 'pe-card pe-o1' }, [
              el('h3', { text: 'Informações' }),
              el('p', { className: 'pe-sub', text: 'Como o produto aparece no cardápio.' }),
              el('div', { className: 'form-grid' }, [
                field('nome', 'Nome *', input('nome', { required: true, value: product?.nome_produto || '' })),
                field('slug', 'Slug *', input('slug', { required: true, value: product?.slug_produto || '' })),
                field('id_categoria', 'Categoria *', el('select', { id: 'id_categoria', name: 'id_categoria', required: true }, [el('option', { value: '', text: 'Selecione' }), ...options])),
                field('ordem', 'Ordem de exibição', input('ordem', { type: 'number', min: '0', value: String(product?.ordem_exibicao ?? 0) })),
                field('descricao', 'Descrição', el('textarea', { id: 'descricao', name: 'descricao', rows: '3' }), true),
              ]),
            ]),
            el('section', { className: 'pe-card pe-o3' }, [
              el('h3', { text: 'Venda e preço' }),
              el('p', { className: 'pe-sub', text: 'Escolha como vender e quais embalagens o cliente pode escolher no WhatsApp.' }),
              el('div', { className: 'pe-label', text: 'Vender por' }),
              el('div', { className: 'pe-seg', role: 'group', 'aria-label': 'Tipo de venda' }, [
                el('button', { type: 'button', id: 'vendaUnidade', text: 'Unidade', 'aria-pressed': 'false' }),
                el('button', { type: 'button', id: 'vendaKg', text: 'Quilo (kg)', 'aria-pressed': 'true' }),
              ]),
              el('div', { className: 'pe-switch-row pe-escolhe' }, [
                el('label', { htmlFor: 'cliente_escolhe' }, [
                  el('span', { className: 'pe-switch-title', text: 'Cliente escolhe a embalagem' }),
                  el('span', { className: 'pe-switch-hint', text: 'Pergunta antes da quantidade' }),
                ]),
                escolhe,
              ]),
              el('div', { className: 'pe-packs' }, [
                salePack({
                  index: 1,
                  persisted: true,
                  priceValue: product?.preco_normal || '',
                  promoValue: product?.preco_promocional || '',
                  promoOn: Boolean(product?.promocao_ativa),
                }),
                salePack({ index: 2, persisted: false }),
              ]),
            ]),
            productDetailsSection(product),
            productOptionsSection(product),
          ]),
          el('div', { className: 'pe-col pe-side' }, [
            el('section', { className: 'pe-card pe-o2' }, [
              el('h3', { text: 'Imagem' }),
              el('p', { className: 'pe-sub', text: 'Ela aparece no cardápio.' }),
              el('div', { className: 'pe-drop', id: 'imageDrop' }, [
                el('img', { id: 'imagePreview', className: 'preview hidden', alt: 'Pré-visualização da imagem' }),
                el('p', { text: 'Arraste uma imagem aqui' }),
                el('p', { text: 'JPEG, PNG, WebP, GIF, BMP ou AVIF' }),
                el('button', { className: 'btn pe-file-btn', type: 'button', text: 'Escolher arquivo', onClick: () => fileInput.click() }),
                el('p', { className: 'muted', id: 'imageOptimizeHint', text: 'As imagens grandes são redimensionadas automaticamente.' }),
                fileInput,
              ]),
              field('url_imagem', 'Ou use um link (URL)', input('url_imagem', { placeholder: 'https://...', value: product?.url_imagem_principal || '' })),
            ]),
            el('section', { className: 'pe-card pe-o4' }, [
              el('h3', { text: 'Disponibilidade' }),
              el('p', { className: 'pe-sub', text: 'Quando e onde o produto aparece.' }),
              peSwitch('destaque', 'Destaque', Boolean(product?.destaque)),
              peSwitch('ativo', 'Ativo', ativoInicial),
              product ? scheduleFields(product.agendamento) : null,
            ]),
            el('section', { className: 'pe-card pe-o5' }, [
              el('h3', { text: 'Como o cliente vê no WhatsApp' }),
              el('p', { className: 'pe-sub', text: 'Prévia da conversa.' }),
              el('div', { className: 'pe-wa' }, [
                el('div', { className: 'pe-bubble' }, [
                  el('b', { id: 'waPreviewName', text: product?.nome_produto || 'Nome do produto' }),
                  el('p', { id: 'waPreviewText' }),
                ]),
                el('div', { className: 'pe-bubble pe-bubble-me', id: 'waPreviewReply', text: '2' }),
                el('div', { className: 'pe-bubble', id: 'waPreviewAsk', text: 'Quantos kg você quer?' }),
              ]),
            ]),
          ]),
        ]),
      ],
    }));
    resourceForm.descricao.value = product?.descricao_produto || '';
    bindSlugSync(resourceForm.nome, resourceForm.slug);
    bindImagePreview();
    bindImageDrop();
    bindProductSalePreview();
    resourceForm.ativo?.addEventListener('change', () => {
      const on = Boolean(resourceForm.ativo.checked);
      statusChip.textContent = on ? 'Ativo' : 'Inativo';
      statusChip.classList.toggle('is-off', !on);
    });
    bindFormDirty(resourceForm);
    resourceForm.dataset.kind = 'produto';
    formDialog.showModal();
  }

  function productHistoryFacts(product) {
    const oferta = product?.promocao_ativa
      ? `Ativa ${product.preco_promocional || ''}`.trim()
      : 'Sem oferta';
    return [
      ['Nome', product?.nome_produto || '—'],
      ['Slug', product?.slug_produto || '—'],
      ['Categoria', product?.nome_categoria || '—'],
      ['Descrição', product?.descricao_produto || '—'],
      ['Ordem', product?.ordem_exibicao == null ? '—' : String(product.ordem_exibicao)],
      ['Ativo', product?.ativo === false ? 'Não' : 'Sim'],
      ['Destaque', product?.destaque ? 'Sim' : 'Não'],
      ['Imagem', product?.url_imagem_principal || '—'],
      ['Valor de venda', product?.preco_normal ? `R$ ${product.preco_normal}` : '—'],
      ['Oferta', oferta],
      ['Cadastrado em', formatDate(product?.data_criacao)],
      ['Alterado em', formatDate(product?.data_atualizacao)],
    ];
  }

  function historyLineMatches(query, parts) {
    if (!query) return true;
    return parts.join(' ').toLowerCase().includes(query);
  }

  async function openProductHistory(product) {
    const historyDialog = document.getElementById('historyDialog');
    if (!historyDialog || !product) return;
    let eventos = [];
    try {
      const payload = await request(`/api/admin/catalogo?historico=${encodeURIComponent(product.id_produto)}`);
      eventos = payload?.eventos || [];
    } catch {
      eventos = [];
    }
    const facts = productHistoryFacts(product);
    const results = el('div', { id: 'productHistoryResults', className: 'ph-layout' });
    const search = el('input', {
      className: 'search-input',
      type: 'search',
      id: 'productHistorySearch',
      placeholder: 'Buscar na descrição e nos demais campos',
      autocomplete: 'off',
      onInput: (event) => paintHistory(event.target.value),
      onSearch: (event) => paintHistory(event.target.value),
    });
    const paintHistory = (raw) => {
      const query = String(raw || '').trim().toLowerCase();
      const visibleFacts = facts.filter(([label, value]) => historyLineMatches(query, [label, value]));
      const visibleEvents = eventos.filter((item) => historyLineMatches(query, [
        item.usuario,
        item.resumo,
        item.acao,
        ...(item.alteracoes || []).flatMap((change) => [change.campo, change.antes, change.depois]),
      ]));
      results.replaceChildren(
        el('section', { className: 'pe-card' }, [
          el('h3', { text: 'Cadastro atual' }),
          el('p', { className: 'pe-sub', text: 'Valor de venda, oferta, descrição e os demais dados do produto.' }),
          visibleFacts.length
            ? el('dl', { className: 'ph-facts' }, visibleFacts.flatMap(([label, value]) => [
              el('dt', { text: label }),
              el('dd', { text: value }),
            ]))
            : el('p', { className: 'muted', text: 'Nenhum campo do cadastro corresponde à busca.' }),
        ]),
        el('section', { className: 'pe-card' }, [
          el('h3', { text: 'Histórico cadastral' }),
          el('p', { className: 'pe-sub', text: 'Quem alterou, quando, e o antes e depois de cada campo.' }),
          visibleEvents.length
            ? el('ul', { className: 'pe-history' }, visibleEvents.map((item) => el('li', {}, [
              el('strong', { text: `${formatDate(item.quando)} · ${item.usuario || 'Usuário'}` }),
              ...(item.alteracoes || []).map((change) => el('p', { text: `${change.campo}: ${change.antes} → ${change.depois}` })),
              !(item.alteracoes || []).length && item.resumo ? el('p', { text: item.resumo }) : null,
            ])))
            : el('p', { className: 'muted', text: query ? 'Nenhuma alteração corresponde à busca.' : 'As próximas alterações ficam registradas aqui, com data e usuário.' }),
        ]),
      );
    };
    historyDialog.className = 'admin-dialog is-product';
    historyDialog.replaceChildren(el('div', { className: 'dialog-body' }, [
      el('header', { className: 'dialog-header' }, [
        el('div', { className: 'dialog-heading' }, [
          el('p', { className: 'eyebrow', text: 'Catálogo' }),
          el('h2', { text: product.nome_produto || 'Histórico do produto' }),
          el('p', { className: 'dialog-description', text: 'Histórico cadastral com todas as informações do produto.' }),
        ]),
        closeIconBtn(() => historyDialog.close()),
      ]),
      el('div', { className: 'dialog-fields ph-screen' }, [
        search,
        results,
      ]),
      el('footer', { className: 'dialog-actions' }, [
        el('button', { className: 'btn btn-primary', type: 'button', text: 'Fechar', onClick: () => historyDialog.close() }),
      ]),
    ]));
    paintHistory('');
    historyDialog.showModal();
    search.focus();
  }

  function openProductFormLegacy(product) {
    state.slugManual = Boolean(product?.slug_produto);
    state.pendingFile = null;
    const options = (state.catalog.categorias || []).map((category) => el('option', {
      value: category.id_categoria,
      text: category.nome_categoria,
      selected: product?.id_categoria === category.id_categoria,
    }));
    resourceForm.replaceChildren(dialogFrame({
      eyebrow: 'Catálogo',
      title: product ? 'Editar produto' : 'Novo produto',
      description: product ? 'Atualize informações, imagem, preço e disponibilidade.' : 'Cadastre um produto do cardápio.',
      submitLabel: product ? 'Atualizar produto' : 'Salvar produto',
      size: 'large',
      children: [
        el('input', { type: 'hidden', name: 'id_produto', value: product?.id_produto || '' }),
        el('section', { className: 'form-section' }, [
          el('h3', { text: 'Informações' }),
          el('div', { className: 'form-grid' }, [
            field('nome', 'Nome *', input('nome', { required: true, value: product?.nome_produto || '' }), true),
            field('slug', 'Slug *', input('slug', { required: true, value: product?.slug_produto || '' })),
            field('descricao', 'Descrição', el('textarea', { id: 'descricao', name: 'descricao', rows: '3' }), true),
          ]),
        ]),
        el('section', { className: 'form-section' }, [
          el('h3', { text: 'Comercial' }),
          el('div', { className: 'form-grid' }, [
            field('id_categoria', 'Categoria *', el('select', { id: 'id_categoria', name: 'id_categoria', required: true }, [el('option', { value: '', text: 'Selecione' }), ...options])),
            field('ordem', 'Ordem de exibição', input('ordem', { type: 'number', min: '0', value: String(product?.ordem_exibicao ?? 0) })),
          ]),
        ]),
        el('section', { className: 'form-section' }, [
          el('h3', { text: 'Imagem' }),
          field('origem_imagem', 'Origem', el('select', { id: 'origem_imagem', name: 'origem_imagem' }, [
            el('option', { value: 'url', text: 'Informar URL' }),
            el('option', { value: 'arquivo', text: 'Enviar arquivo' }),
          ])),
          field('url_imagem', 'URL da imagem', input('url_imagem', { placeholder: 'https://... ou assets/...', value: product?.url_imagem_principal || '' })),
          field('arquivo_imagem', 'Selecionar imagem (JPEG, PNG, WebP, GIF, BMP, AVIF)', input('arquivo_imagem', { type: 'file', accept: IMAGE_FILE_ACCEPT })),
          el('p', { className: 'muted', id: 'imageOptimizeHint', text: 'Imagens grandes são redimensionadas automaticamente para no máximo 2 MB.' }),
          el('img', { id: 'imagePreview', className: 'preview hidden', alt: 'Pré-visualização da imagem' }),
        ]),
        el('section', { className: 'form-section' }, [
          el('h3', { text: 'Preço' }),
          el('div', { className: 'form-grid' }, [
            field('preco_normal', 'Preço normal *', input('preco_normal', { required: true, inputmode: 'decimal', placeholder: '24,90', value: product?.preco_normal || '' })),
          ]),
        ]),
        el('section', { className: 'form-section' }, [
          el('h3', { text: 'Promoção' }),
          el('div', { className: 'form-grid' }, [
            field('preco_promocional', 'Preço promocional', input('preco_promocional', { inputmode: 'decimal', placeholder: '21,90', value: product?.preco_promocional || '' })),
          ]),
          el('div', { className: 'checkboxes' }, [
            checkbox('promocao_ativa', 'Promoção ativa', Boolean(product?.promocao_ativa)),
          ]),
        ]),
        el('section', { className: 'form-section' }, [
          el('h3', { text: 'Disponibilidade' }),
          el('div', { className: 'checkboxes' }, [
            checkbox('destaque', 'Destaque', Boolean(product?.destaque)),
            checkbox('ativo', 'Ativo', product ? product.ativo : true),
          ]),
        ]),
        product ? scheduleFields(product.agendamento) : null,
      ],
    }));
    resourceForm.descricao.value = product?.descricao_produto || '';
    bindSlugSync(resourceForm.nome, resourceForm.slug);
    bindImagePreview();
    bindFormDirty(resourceForm);
    resourceForm.dataset.kind = 'produto';
    formDialog.showModal();
  }

  // Campos de senha/PIN. ADMIN e GESTOR usam PIN numérico (>= 4 dígitos);
  // SUPER_ADMIN mantém a política completa. Validação real fica no backend.
  function credentialFields(perfilInicial) {
    const hint = el('p', { className: 'muted', id: 'senhaHint' });
    const senha = input('senha', { type: 'password', required: true, autocomplete: 'new-password' });
    const confirmacao = input('senha_confirmacao', { type: 'password', required: true, autocomplete: 'new-password' });
    const apply = (perfil) => {
      const pin = isPerfilComPin(perfil);
      for (const campo of [senha, confirmacao]) {
        if (pin) {
          campo.setAttribute('inputmode', 'numeric');
          campo.removeAttribute('minlength');
        } else {
          campo.removeAttribute('inputmode');
          campo.setAttribute('minlength', '10');
        }
      }
      hint.textContent = pin ? PIN_HINT : SENHA_HINT;
    };
    apply(perfilInicial);
    return {
      nodes: [field('senha', 'Senha *', senha), hint, field('senha_confirmacao', 'Confirmar senha *', confirmacao)],
      apply,
    };
  }

  function openUserForm(user) {
    const protectedUser = user?.protegido === true;
    const session = currentSession();
    const createPerfis = user ? [] : creatablePerfisFor(session);
    const editPerfis = protectedUser
      ? ['SUPER_ADMIN']
      : (isRootSuperAdminSession(session) ? ['SUPER_ADMIN', 'ADMIN', 'GESTOR'] : creatablePerfisFor(session));
    const perfis = user ? editPerfis : createPerfis;
    // Novo usuário nasce com o menor acesso (a lista vai do maior para o menor: SUPER_ADMIN → ADMIN → GESTOR).
    // Dar mais permissão exige escolher o perfil de propósito.
    const perfilPadrao = user?.perfil_usuario || perfis[perfis.length - 1];
    const perfilSelect = el('select', { id: 'perfil', name: 'perfil', required: true }, perfis.map((perfil) => el('option', {
      value: perfil,
      text: perfilFormLabel(perfil),
      selected: perfilPadrao === perfil,
    })));
    const cred = user ? null : credentialFields(perfilPadrao);
    if (cred) perfilSelect.addEventListener('change', () => cred.apply(perfilSelect.value));
    resourceForm.replaceChildren(dialogFrame({
      eyebrow: 'Gestão',
      title: user ? 'Editar usuário' : 'Novo usuário',
      description: user ? 'Atualize os dados de acesso.' : 'Crie um acesso para o painel.',
      submitLabel: user ? 'Atualizar usuário' : 'Salvar usuário',
      size: 'small',
      children: [
        el('input', { type: 'hidden', name: 'id_usuario_admin', value: user?.id_usuario_admin || '' }),
        field('nome', 'Nome *', input('nome', { required: true, value: user?.nome_usuario || '' })),
        field('usuario', 'Usuário *', input('usuario', { required: true, value: user?.login_usuario || '', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, maxLength: 32 })),
        field('email', 'E-mail *', input('email', { type: 'email', required: true, value: user?.email_usuario || '' })),
        protectedUser
          ? el('p', { className: 'muted', text: 'SUPER ADMIN protegido. Perfil, proteção e status não podem ser alterados.' })
          : field('perfil', 'Perfil *', perfilSelect),
        ...(cred ? cred.nodes : []),
        protectedUser ? null : statusToggle('ativo', 'Status ativo', user ? user.ativo : true),
      ],
    }));
    resourceForm.dataset.kind = 'usuario';
    bindFormDirty(resourceForm);
    formDialog.showModal();
  }

  function isRootSuperAdminSession(session) {
    return session?.perfil === 'SUPER_ADMIN' && session?.protegido === true;
  }

  function openPasswordResetForm(user) {
    resourceForm.replaceChildren(dialogFrame({
      eyebrow: 'Gestão',
      title: 'Redefinir senha',
      description: user?.email_usuario || '',
      submitLabel: 'Salvar senha',
      size: 'small',
      children: [
        el('input', { type: 'hidden', name: 'id_usuario_admin', value: user?.id_usuario_admin || '' }),
        ...credentialFields(user?.perfil_usuario).nodes,
      ],
    }));
    resourceForm.dataset.kind = 'reset-senha';
    bindFormDirty(resourceForm);
    formDialog.showModal();
  }

  function bindSlugSync(nameInput, slugInput) {
    nameInput.addEventListener('input', () => { if (!state.slugManual) slugInput.value = slugFromName(nameInput.value); });
    slugInput.addEventListener('input', () => { state.slugManual = true; });
  }

  function bindImagePreview() {
    const urlInput = resourceForm.url_imagem;
    const fileInput = resourceForm.arquivo_imagem;
    const preview = document.getElementById('imagePreview');
    const hint = document.getElementById('imageOptimizeHint');
    const updateUrl = () => {
      const url = urlInput?.value?.trim?.() || '';
      if (isSafeImageUrl(url)) {
        preview.src = url;
        preview.classList.remove('hidden');
      } else if (!state.pendingFile) {
        preview.removeAttribute('src');
        preview.classList.add('hidden');
      }
    };
    urlInput?.addEventListener('input', updateUrl);
    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      formError('');
      if (!isAcceptedImageFile(file)) {
        formError('Tipo de arquivo não permitido. Use JPEG, PNG, WebP, GIF, BMP ou AVIF.');
        fileInput.value = '';
        return;
      }
      try {
        if (hint) hint.textContent = 'Otimizando imagem…';
        const result = await optimizeImageFile(file);
        state.pendingFile = result.file;
        if (preview._objectUrl) URL.revokeObjectURL(preview._objectUrl);
        preview._objectUrl = URL.createObjectURL(result.file);
        preview.src = preview._objectUrl;
        preview.classList.remove('hidden');
        if (resourceForm.origem_imagem) resourceForm.origem_imagem.value = 'arquivo';
        if (hint) {
          hint.textContent = result.optimized
            ? `Imagem redimensionada automaticamente (${Math.ceil(result.originalBytes / 1024)} KB → ${Math.ceil(result.bytes / 1024)} KB, máx. 2 MB).`
            : 'Imagem pronta para envio (máx. 2 MB).';
        }
        if (result.optimized) toast('Imagem redimensionada automaticamente.');
      } catch (error) {
        state.pendingFile = null;
        fileInput.value = '';
        formError(error.message || 'Não foi possível preparar a imagem.');
        if (hint) hint.textContent = 'Imagens grandes são redimensionadas automaticamente para no máximo 2 MB.';
      }
    });
    updateUrl();
  }

  function formError(message) {
    const node = document.getElementById('formError');
    if (!node) return;
    node.hidden = !message;
    node.textContent = message || '';
  }

  async function mutate(recurso, acao, id, dados) {
    try {
      const result = await request('/api/admin/catalogo', { method: 'POST', body: JSON.stringify({ recurso, acao, id, dados }) });
      if (result.agendada) toast('Alteração agendada.');
      else if (recurso === 'produto') toast('Produto salvo.');
      else toast('Alteração salva com sucesso.');
      await refreshView();
    } catch (error) {
      toast(error.message || 'Não foi possível salvar.', false);
      const action = decideSessionErrorAction(error.status);
      if (action === 'login') showLogin();
      throw error;
    }
  }

  async function uploadSelectedImage(pasta) {
    const file = state.pendingFile;
    if (!file) return resourceForm.url_imagem?.value?.trim() || '';
    const signed = await request('/api/admin/imagens/upload-url', {
      method: 'POST',
      body: JSON.stringify({ nome_arquivo: file.name, tipo_mime: file.type, tamanho_bytes: file.size, pasta }),
    });
    const put = await fetch(signed.signed_upload_url, {
      method: 'PUT',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        'Content-Type': file.type || 'image/jpeg',
        'x-upsert': 'true',
        ...(signed.pasta ? { 'x-image-pasta': signed.pasta } : {}),
        ...(signed.nome_arquivo || file.name ? { 'x-image-nome': signed.nome_arquivo || file.name } : {}),
      },
      body: file,
    });
    if (!put.ok) {
      let message = 'Falha no envio da imagem.';
      try {
        const errBody = await put.json();
        if (errBody?.message) message = errBody.message;
      } catch { /* ignore */ }
      throw new Error(message);
    }
    toast('Imagem enviada.');
    return signed.public_url;
  }

  resourceForm.addEventListener('input', () => { state.formDirty = true; });
  resourceForm.addEventListener('change', () => { state.formDirty = true; });
  resourceForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    formError('');
    const kind = resourceForm.dataset.kind;
    if ((kind === 'categoria' || kind === 'produto') && validateAgendamento(resourceForm)) {
      return;
    }
    const data = new FormData(resourceForm);
    const submitBtn = resourceForm.querySelector('[type="submit"]');
    const originalLabel = submitBtn?.textContent;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Salvando...';
    }
    try {
      if (kind === 'categoria') {
        await mutate('categoria', data.get('id_categoria') ? 'editar' : 'criar', data.get('id_categoria') || undefined, {
          nome: String(data.get('nome') || ''),
          slug: String(data.get('slug') || ''),
          descricao: String(data.get('descricao') || ''),
          ordem: data.get('ordem'),
          ativo: resourceForm.ativo.checked,
          aplicar: resourceForm.aplicar?.value || data.get('aplicar') || 'agora',
          data_agendada: resourceForm.data_agendada?.value || data.get('data_agendada') || '',
          hora_agendada: agendaClock(resourceForm.hora_agendada?.value || data.get('hora_agendada')),
        });
      } else if (kind === 'produto') {
        const url = await uploadSelectedImage();
        await mutate('produto', data.get('id_produto') ? 'editar' : 'criar', data.get('id_produto') || undefined, {
          id_categoria: String(resourceForm.id_categoria?.value || data.get('id_categoria') || ''),
          nome: String(resourceForm.nome?.value || data.get('nome') || ''),
          slug: String(resourceForm.slug?.value || data.get('slug') || ''),
          descricao: String(resourceForm.descricao?.value || data.get('descricao') || ''),
          preco_normal: String(resourceForm.preco_normal?.value || data.get('preco_normal') || ''),
          preco_promocional: String(resourceForm.preco_promocional?.value || data.get('preco_promocional') || ''),
          promocao_ativa: Boolean(resourceForm.promocao_ativa?.checked),
          url_imagem_principal: url,
          destaque: Boolean(resourceForm.destaque?.checked),
          ativo: resourceForm.ativo ? Boolean(resourceForm.ativo.checked) : true,
          ordem: resourceForm.ordem?.value || data.get('ordem'),
          aplicar: resourceForm.aplicar?.value || data.get('aplicar') || 'agora',
          data_agendada: resourceForm.data_agendada?.value || data.get('data_agendada') || '',
          hora_agendada: agendaClock(resourceForm.hora_agendada?.value || data.get('hora_agendada')),
          ...collectProductDetails(),
        });
      } else if (kind === 'usuario') {
        const id = data.get('id_usuario_admin');
        const senha = String(data.get('senha') || '');
        const senhaConfirmacao = String(data.get('senha_confirmacao') || '');
        if (!id) {
          const erroPin = isPerfilComPin(data.get('perfil')) ? pinValidationMessage(senha) : null;
          if (erroPin) {
            formError(erroPin);
            return;
          }
          if (senha !== senhaConfirmacao) {
            formError('As senhas não coincidem.');
            return;
          }
        }
        const usuarioLogin = String(data.get('usuario') || '').trim().toLowerCase();
        const erroUsuario = usuarioValidationMessage(usuarioLogin);
        if (erroUsuario) {
          formError(erroUsuario);
          return;
        }
        const payload = {
          nome: String(data.get('nome') || ''),
          usuario: usuarioLogin,
          email: String(data.get('email') || ''),
        };
        const current = state.usuarios.find((item) => String(item.id_usuario_admin) === String(id));
        if (current?.protegido) {
          payload.perfil = 'SUPER_ADMIN';
          payload.ativo = true;
        } else {
          payload.perfil = String(data.get('perfil') || 'ADMIN');
          payload.ativo = resourceForm.ativo ? resourceForm.ativo.checked : true;
        }
        if (id) {
          await request('/api/admin/usuarios', { method: 'POST', body: JSON.stringify({ acao: 'editar', id, dados: payload }) });
          toast('Usuário atualizado.');
        } else {
          payload.senha = senha;
          const created = await request('/api/admin/usuarios', { method: 'POST', body: JSON.stringify({ acao: 'criar', dados: payload }) });
          if (created?.usuario?.senha || created?.senha) {
            throw new Error('Resposta inválida do servidor.');
          }
          toast('Usuário criado.');
        }
        await refreshView();
      } else if (kind === 'empresa') {
        const slug = String(data.get('slug') || '').trim().toLowerCase();
        const nome = String(data.get('nome_fantasia') || '').trim();
        const dominio = String(data.get('dominio') || '').trim().toLowerCase();
        const idEmpresa = String(data.get('id_empresa') || '').trim();
        const editing = resourceForm.dataset.empresaEdit === '1' && idEmpresa;
        if (!nome || !slug) {
          formError('Informe nome e slug.');
          return;
        }
        const dados = {
          nome_fantasia: nome,
          slug,
          dominio: dominio || null,
          whatsapp_telefone: String(data.get('whatsapp_telefone') || ''),
          cor_primaria: String(data.get('cor_primaria') || '#800020'),
        };
        const result = await request('/api/admin/empresa', {
          method: 'POST',
          body: JSON.stringify(editing
            ? { acao: 'editar_empresa', id_empresa: idEmpresa, dados }
            : { acao: 'criar_empresa', dados }),
        });
        const urlOficial = result?.empresa?.url_acesso || result?.empresa?.url_path || `/loja/${slug}`;
        toast(editing ? `Empresa atualizada. URL: ${urlOficial}` : `Empresa criada. URL: ${urlOficial}`);
        viewCache.invalidateAll();
        await refreshView();
      } else if (kind === 'reset-senha') {
        const id = data.get('id_usuario_admin');
        const senha = String(data.get('senha') || '');
        const senhaConfirmacao = String(data.get('senha_confirmacao') || '');
        const alvo = state.usuarios.find((item) => String(item.id_usuario_admin) === String(id));
        const erroPin = isPerfilComPin(alvo?.perfil_usuario) ? pinValidationMessage(senha) : null;
        if (erroPin) {
          formError(erroPin);
          return;
        }
        if (senha !== senhaConfirmacao) {
          formError('As senhas não coincidem.');
          return;
        }
        const result = await request('/api/admin/usuarios', { method: 'POST', body: JSON.stringify({ acao: 'redefinir_senha', id, senha }) });
        if (result?.senha || result?.usuario?.senha) {
          throw new Error('Resposta inválida do servidor.');
        }
        toast('Senha atualizada.');
        await refreshView();
      } else if (kind === 'publicacao') {
        const dataAgendada = String(data.get('data_agendada') || '');
        const horaAgendada = String(data.get('hora_agendada') || '');
        await request('/api/admin/publicacoes', {
          method: 'POST',
          body: JSON.stringify({
            acao: 'agendar',
            tipo_publicacao: 'CATALOGO',
            data_agendada: `${dataAgendada}T${horaAgendada}:00-03:00`,
            observacao: 'Agendamento HML',
          }),
        });
        toast('Publicação agendada.');
        await refreshView();
      } else if (kind === 'conteudo') {
        await request('/api/admin/conteudo', {
          method: 'POST',
          body: JSON.stringify({
            acao: 'salvar_conteudo',
            dados: {
              id_conteudo_site: resourceForm.dataset.id || undefined,
              secao: document.getElementById('secao').value,
              tipo_conteudo: document.getElementById('tipo_conteudo').value,
              titulo: document.getElementById('titulo').value,
              subtitulo: document.getElementById('subtitulo').value,
              descricao: document.getElementById('descricao').value,
              texto_botao: document.getElementById('texto_botao').value,
              url_destino: document.getElementById('url_destino').value,
              ordem_exibicao: Number(document.getElementById('ordem_exibicao').value || 0),
              ativo: true,
            },
          }),
        });
        toast('Conteúdo salvo.');
        await refreshView();
      } else if (kind === 'solicitacao') {
        const id = resourceForm.dataset.id;
        const status = document.getElementById('status_solicitacao')?.value;
        await request('/api/admin/solicitacoes', {
          method: 'POST',
          body: JSON.stringify({ id_solicitacao_encomenda: id, status_solicitacao: status }),
        });
        toast('Status atualizado.');
        await refreshView();
      } else if (kind === 'imagem-principal' || kind === 'galeria' || kind === 'galeria-add') {
        const url = await uploadSelectedImage('site');
        await request('/api/admin/conteudo', {
          method: 'POST',
          body: JSON.stringify({
            acao: kind === 'galeria-add' ? 'adicionar_galeria' : 'substituir_imagem_principal',
            dados: {
              id_conteudo_site: resourceForm.dataset.id,
              url_imagem: url,
              texto_alternativo: document.getElementById('texto_alternativo').value,
              ativo: true,
            },
          }),
        });
        toast(kind === 'galeria-add' ? 'Imagem adicionada à galeria.' : 'Imagem principal substituída.');
        await refreshView();
      }
      formDialog.close();
      markFormPristine();
    } catch (error) {
      formError(error.message || 'Não foi possível salvar.');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = originalLabel || 'Salvar';
      }
    }
  });

  function adminEmpresaSlugFromUrl() {
    try {
      const pathMatch = String(window.location.pathname || '').match(/^\/loja\/([a-z0-9-]+)(?:\/|$)/i);
      if (pathMatch) return pathMatch[1].toLowerCase();
      const fromQuery = new URLSearchParams(window.location.search).get('empresa')
        || new URLSearchParams(window.location.search).get('slug');
      return fromQuery ? String(fromQuery).toLowerCase() : '';
    } catch {
      return '';
    }
  }

  function absoluteAssetUrl(url) {
    const value = String(url || '').trim();
    if (!value) return '';
    if (/^https?:\/\//i.test(value) || value.startsWith('/')) return value;
    return `/${value.replace(/^\.\//, '')}`;
  }

  function applyLoginEmpresaContext(payload) {
    const empresa = payload?.empresa || null;
    const tema = payload?.tema || null;
    state.loginEmpresa = empresa;
    state.loginTema = tema;
    if (empresa?.slug) state.loginEmpresaSlug = empresa.slug;
    // Host da URL define o estabelecimento exibido no topo (login + sidebar).
    if (empresa || tema) {
      state.empresa = {
        empresa: empresa || state.empresa?.empresa || null,
        tema: tema || state.empresa?.tema || null,
        empresas: state.empresa?.empresas || [],
      };
    }
    const nome = tema?.nome_exibicao || empresa?.nome_fantasia || 'Painel Administrativo';
    const logo = absoluteAssetUrl(tema?.logo_topo_url || tema?.logo_favicon_url);
    const brandEl = document.getElementById('loginBrand');
    const logoEl = document.getElementById('loginLogo');
    const hintEl = document.getElementById('loginEmpresaHint');
    const backEl = document.getElementById('loginBack');
    if (brandEl) brandEl.textContent = nome;
    if (logoEl) {
      bindAdminLogo(logoEl);
      if (logo) {
        if (logoEl.getAttribute('src') !== logo) logoEl.src = logo;
      } else {
        logoEl.removeAttribute('src');
        logoEl.hidden = true;
      }
      logoEl.alt = nome;
    }
    if (hintEl) {
      if (empresa?.slug && empresa.slug !== 'amanteigados-livia') {
        hintEl.hidden = false;
        hintEl.textContent = `Acesso do estabelecimento: ${nome}`;
      } else {
        hintEl.hidden = true;
        hintEl.textContent = '';
      }
    }
    if (backEl) {
      const acesso = String(empresa?.url_acesso || '').trim();
      backEl.href = /^https?:\/\//i.test(acesso) ? acesso.replace(/\/$/, '') : (empresa?.url_path || '/');
    }
    if (tema?.cor_primaria) {
      document.documentElement.style.setProperty('--bordo', tema.cor_primaria);
      if (tema.cor_primaria_escura) {
        document.documentElement.style.setProperty('--bordo-escuro', tema.cor_primaria_escura);
      }
    }
    document.title = `${nome} | Painel Administrativo`;
    renderSidebarBrand();
  }

  async function loadLoginEmpresaContext() {
    const slug = adminEmpresaSlugFromUrl();
    state.loginEmpresaSlug = slug;
    try {
      const url = slug ? `/api/empresa?empresa=${encodeURIComponent(slug)}` : '/api/empresa';
      const payload = await request(url);
      applyLoginEmpresaContext(payload);
    } catch {
      // Mantém branding padrão do HTML se a API falhar.
    }
  }

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    loginError.hidden = true;
    loginButton.disabled = true;
    loginButton.textContent = 'Entrando...';
    try {
      const payload = await request('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({
          usuario: document.getElementById('adminLogin').value,
          senha: document.getElementById('adminPassword').value,
          empresa: state.loginEmpresaSlug || adminEmpresaSlugFromUrl() || undefined,
        }),
      });
      loginForm.reset();
      if (payload?.usuario) {
        state.sessao = {
          id_usuario_admin: payload.usuario.id_usuario_admin,
          email: payload.usuario.email_usuario,
          perfil: payload.usuario.perfil_usuario,
          protegido: payload.usuario.protegido === true,
          nome_usuario: payload.usuario.nome_usuario,
          id_empresa: payload.usuario.id_empresa || null,
        };
      }
      if (payload?.empresa || payload?.tema) {
        state.empresa = {
          empresa: payload.empresa || state.empresa?.empresa || null,
          tema: payload.tema || state.empresa?.tema || null,
          empresas: state.empresa?.empresas || [],
        };
      }
      rememberProductFormLayout(window.localStorage);
      writeAdminLoggedHint(window.localStorage, true);
      await showApp();
    } catch (error) {
      loginError.hidden = false;
      loginError.textContent = error.status === 401
        ? 'Usuário ou senha inválidos para este estabelecimento.'
        : 'Não foi possível entrar. Tente novamente.';
    } finally {
      loginButton.disabled = false;
      loginButton.textContent = 'Entrar';
    }
  });

  logoutButton?.addEventListener('click', logout);

  document.querySelectorAll('.nav-btn[data-view]').forEach((button) => {
    button.addEventListener('click', () => setView(button.dataset.view));
  });
  // Edição de formulário marca a view como "dirty" (busca e filtros não contam). Ver admin-view-cache.js.
  Object.entries(views).forEach(([name, node]) => {
    if (name === 'overview') return;
    const markDirty = (event) => { if (isFormField(event.target)) viewDirty.mark(name); };
    node.addEventListener('input', markDirty);
    node.addEventListener('change', markDirty);
  });
  document.querySelectorAll('.nav-group').forEach((group) => {
    group.querySelector('.nav-group-toggle')?.addEventListener('click', () => {
      updateNavGroups(group.classList.contains('is-open') ? null : group);
    });
  });
  menuToggle?.addEventListener('click', () => {
    if (adminSidebar.classList.contains('is-open')) closeDrawer();
    else openDrawer();
  });
  document.getElementById('sidebarClose')?.addEventListener('click', closeDrawer);
  sidebarBackdrop?.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && adminSidebar.classList.contains('is-open')) closeDrawer();
    if (event.key === 'Escape') closeUserSheet({ restoreFocus: true });
  });
  document.addEventListener('click', (event) => {
    const trigger = document.getElementById('adminUserTrigger');
    const menu = document.getElementById('adminUserMenu');
    const insideTrigger = Boolean(trigger && trigger.contains(event.target));
    const insideMenu = Boolean(menu && menu.contains(event.target));
    if (!insideTrigger && !insideMenu) closeUserSheet();
  });
  formDialog.addEventListener('click', (event) => {
    if (event.target !== formDialog) return;
    if (!shouldCloseDialogOnBackdrop(state.formDirty)) return;
    formDialog.close();
  });
  document.getElementById('historyDialog')?.addEventListener('click', (event) => {
    if (event.target === document.getElementById('historyDialog')) event.currentTarget.close();
  });
  document.getElementById('sidebarCollapse')?.addEventListener('click', () => {
    const collapsed = !document.getElementById('appView').classList.contains('is-collapsed');
    applySidebarCollapsed(collapsed);
    writeSidebarCollapsed(window.localStorage, collapsed);
  });

  // Dica de interface (não é autenticação): marca que este navegador já entrou no painel.
  // A loja (produtos.js) usa só para mostrar o atalho "Painel administrativo" no menu lateral.
  // A sessão real continua no cookie HttpOnly validado pelo servidor.
  function writeAdminLoggedHint(storage, logged) {
    try {
      if (logged) storage.setItem('admin_logged_hint', '1');
      else storage.removeItem('admin_logged_hint');
    } catch { /* armazenamento indisponível: o atalho apenas não aparece */ }
  }

  function showLogin() {
    writeAdminLoggedHint(window.localStorage, false);
    stopLiveOpsWatch();
    appView.classList.add('hidden');
    loginView.classList.remove('hidden');
    hideDataError();
    clearAdminData();
    loadLoginEmpresaContext().catch(() => {});
  }

  async function showApp() {
    loginView.classList.add('hidden');
    appView.classList.remove('hidden');
    applySidebarCollapsed(readSidebarCollapsed(window.localStorage));
    applySessionChrome();
    setView(state.view);
    syncLiveOpsWatch();
    prefetchViewsWhenIdle();
  }

  // Pré-carrega em segundo plano, uma de cada vez e com o navegador ocioso, os dados das telas que o
  // usuário pode abrir. Assim o primeiro clique em Vendas, Usuários etc. já mostra a tela pronta.
  // Relatórios (consulta mais pesada) só carregam quando a tela é aberta.
  const PREFETCH_VIEWS = ['products', 'sales', 'requests', 'branding', 'publications', 'users', 'audit', 'empresas'];
  let prefetchToken = 0;

  function prefetchViewsWhenIdle() {
    const token = ++prefetchToken;
    const session = currentSession();
    const names = [...new Set(
      PREFETCH_VIEWS
        .filter((view) => canAccessView(view, session))
        .flatMap((view) => VIEW_RESOURCES[view] || []),
    )];
    const idle = (fn) => (typeof window.requestIdleCallback === 'function'
      ? window.requestIdleCallback(fn, { timeout: 2000 })
      : window.setTimeout(fn, 250));
    const wait = (ms) => new Promise((resolve) => { window.setTimeout(resolve, ms); });
    (async () => {
      await wait(1500); // a tela aberta tem prioridade
      for (const name of names) {
        if (token !== prefetchToken || !state.sessao || document.hidden) return;
        if (viewCache.has(name, cacheKeyOf(name))) continue;
        await new Promise((resolve) => { idle(resolve); });
        try {
          await loadResource(name, () => token === prefetchToken);
        } catch {
          // Pré-carga é só um adianto: erro aqui não aparece para o usuário (a tela tenta de novo ao abrir).
        }
      }
    })();
  }

  function applySessaoPayload(payload) {
    const usuario = payload?.usuario || payload;
    if (!usuario) return;
    state.sessao = {
      id_usuario_admin: usuario.id_usuario_admin,
      email: usuario.email || usuario.email_usuario,
      perfil: usuario.perfil || usuario.perfil_usuario,
      protegido: usuario.protegido === true,
      nome_usuario: usuario.nome_usuario || state.sessao?.nome_usuario || null,
      id_empresa: usuario.id_empresa || payload?.empresa?.id_empresa || null,
    };
    if (payload?.empresa || payload?.tema) {
      state.empresa = {
        empresa: payload.empresa || state.empresa?.empresa || null,
        tema: payload.tema || state.empresa?.tema || null,
        empresas: state.empresa?.empresas || [],
      };
    }
    renderSidebarBrand();
    renderAdminUser();
  }

  // Altura do cabeçalho fixo: barras fixas de cada tela (ex.: navegação de seções) ficam logo abaixo dele.
  function syncAdminHeaderHeight() {
    const header = document.querySelector('.admin-header');
    if (!header) return;
    const apply = () => document.documentElement.style.setProperty('--admin-header-h', `${Math.round(header.getBoundingClientRect().height)}px`);
    apply();
    if ('ResizeObserver' in window) new ResizeObserver(apply).observe(header);
    window.addEventListener('resize', apply);
  }
  syncAdminHeaderHeight();

  async function boot() {
    // Marca do estabelecimento e sessão em paralelo (antes uma esperava a outra: ~1 s a mais na abertura).
    const empresaPronta = loadLoginEmpresaContext().catch(() => {});
    try {
      const sessao = await request('/api/admin/sessao');
      await empresaPronta;
      applySessaoPayload(sessao);
      await showApp();
      writeAdminLoggedHint(window.localStorage, true);
    } catch (error) {
      if (decideSessionErrorAction(error.status) === 'login') {
        showLogin();
        return;
      }
      await showApp();
      showDataError();
      toast(DATA_LOAD_ERROR_MESSAGE, false);
    }
  }

  document.getElementById('dataErrorRetry')?.addEventListener('click', () => {
    refreshView();
  });

  boot();
