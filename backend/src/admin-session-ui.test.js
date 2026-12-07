import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  DATA_LOAD_ERROR_MESSAGE,
  DIALOG_CLOSE_LABEL,
  canAccessUsuarios,
  canAccessGestao,
  canAccessNavGroup,
  canAccessReportTab,
  canAccessView,
  GESTAO_VIEWS,
  SUPER_ONLY_NAV_GROUPS,
  SUPER_ONLY_VIEWS,
  resolveAllowedReportTab,
  resolveAllowedView,
  creatablePerfisFor,
  isPerfilComPin,
  pinValidationMessage,
  decideBootAction,
  decideCatalogLoadAction,
  decideSessionErrorAction,
  perfilBadgeLabel,
  perfilFormLabel,
  requestStatusLabel,
  saleStatusLabel,
  sessionDisplayName,
  sessionFirstName,
  sessionInitials,
  shouldCloseDialogOnBackdrop,
  truncateEmail,
  canRequestProductionPromotion,
  canEnableProductionUpdateButton,
  collapsedUserMenuExposes,
  vendasLiveSignature,
  solicitacoesLiveSignature,
  shouldRunLiveOpsPoll,
  newVendaIds,
  LIVE_OPS_VIEWS,
  PRODUCT_FORM_LAYOUT_ID,
  PRODUCT_FORM_LAYOUT_KEY,
  productFormUsesEmbalagens,
  rememberProductFormLayout,
  clearProductFormLayout,
  createUserMenuController,
  isProdPublishConfirmation,
  publicationBadgeClass,
  publicationStatusLabel,
  shortGitSha,
} from '../../admin-session-ui.js';

test('sessao 200 abre o painel e 401 vai para login', () => {
  assert.equal(decideBootAction(200), 'app');
  assert.equal(decideBootAction(401), 'login');
  assert.equal(decideBootAction(500), 'retry');
});

test('catalogo 500 com sessao valida nao desloga', () => {
  assert.equal(decideCatalogLoadAction(500), 'retry');
  assert.equal(decideCatalogLoadAction(502), 'retry');
  assert.equal(decideCatalogLoadAction(503), 'retry');
  assert.equal(decideSessionErrorAction(500), 'retry');
  assert.notEqual(decideCatalogLoadAction(500), 'login');
  assert.equal(DATA_LOAD_ERROR_MESSAGE, 'Não foi possível carregar os dados agora.');
});

test('catalogo 401 desloga', () => {
  assert.equal(decideCatalogLoadAction(401), 'login');
  assert.equal(decideSessionErrorAction(401), 'login');
});

test('403 e 429 nao deslogam', () => {
  assert.equal(decideSessionErrorAction(403), 'forbidden');
  assert.equal(decideSessionErrorAction(429), 'rate_limit');
});

test('ROOT cria Super Admin, ADMIN e Gerente; ADMIN e GESTOR nao criam usuarios', () => {
  assert.deepEqual(creatablePerfisFor({ perfil: 'SUPER_ADMIN', protegido: true }), ['SUPER_ADMIN', 'ADMIN', 'GESTOR']);
  assert.deepEqual(creatablePerfisFor({ perfil: 'SUPER_ADMIN', protegido: false }), ['ADMIN', 'GESTOR']);
  assert.deepEqual(creatablePerfisFor({ perfil: 'ADMIN' }), []);
  assert.deepEqual(creatablePerfisFor({ perfil: 'GESTOR' }), []);
  assert.equal(canAccessUsuarios({ perfil: 'GESTOR' }), false);
  assert.equal(canAccessUsuarios({ perfil: 'ADMIN' }), false);
  assert.equal(canAccessUsuarios({ perfil: 'SUPER_ADMIN', protegido: false }), true);
});

test('Gestão: só SUPER_ADMIN da sessão real libera o grupo (fail closed)', () => {
  assert.equal(canAccessGestao({ perfil: 'SUPER_ADMIN', protegido: true }), true);
  assert.equal(canAccessGestao({ perfil: 'SUPER_ADMIN', protegido: false }), true);
  assert.equal(canAccessGestao({ perfil: 'ADMIN' }), false);
  assert.equal(canAccessGestao({ perfil: 'GESTOR' }), false);
  assert.equal(canAccessGestao({ perfil: 'ROOT' }), false);
  assert.equal(canAccessGestao({ perfil: null }), false);
  assert.equal(canAccessGestao({}), false);
  assert.equal(canAccessGestao(null), false);
  assert.equal(canAccessGestao(undefined), false);
  assert.equal(canAccessGestao(), false);
});

test('Gestão: perfil vem da sessão, nunca do login ou do nome exibido', () => {
  const session = { email: 'super.admin@amanteigados.test', nome_usuario: 'Super Admin', login_usuario: 'superadmin', perfil: 'GESTOR' };
  assert.equal(canAccessGestao(session), false);
});

test('Gestão: view privilegiada sem acesso cai no Dashboard; demais views não mudam', () => {
  const admin = { perfil: 'ADMIN' };
  const gestor = { perfil: 'GESTOR' };
  const superAdmin = { perfil: 'SUPER_ADMIN', protegido: true };
  assert.deepEqual([...GESTAO_VIEWS], ['publications', 'audit', 'users', 'empresas']);
  GESTAO_VIEWS.forEach((view) => {
    assert.equal(resolveAllowedView(view, admin), 'overview');
    assert.equal(resolveAllowedView(view, {}), 'overview');
    assert.equal(resolveAllowedView(view, null), 'overview');
    assert.equal(resolveAllowedView(view, superAdmin), view);
  });
  assert.equal(resolveAllowedView('reports', admin), 'overview');
  assert.equal(resolveAllowedView('requests', gestor), 'overview');
  assert.equal(resolveAllowedView('sales', admin), 'sales');
  assert.equal(resolveAllowedView('sales', null), 'overview');
  assert.equal(resolveAllowedView('overview', admin), 'overview');
  assert.equal(resolveAllowedView('products', gestor), 'products');
});

test('Menu lateral: Gerente/Administrador só Dashboard, Catálogo e Operação(Vendas)', () => {
  const admin = { perfil: 'ADMIN' };
  const gestor = { perfil: 'GESTOR' };
  const superAdmin = { perfil: 'SUPER_ADMIN' };

  for (const session of [admin, gestor]) {
    assert.equal(canAccessNavGroup('catalogo', session), true);
    assert.equal(canAccessNavGroup('operacao', session), true);
    assert.equal(canAccessNavGroup('conteudo', session), false);
    assert.equal(canAccessNavGroup('analise', session), false);
    assert.equal(canAccessNavGroup('gestao', session), false);
    assert.equal(canAccessView('overview', session), true);
    assert.equal(canAccessView('categories', session), true);
    assert.equal(canAccessView('products', session), true);
    assert.equal(canAccessView('sales', session), true);
    assert.equal(canAccessView('requests', session), false);
    assert.equal(canAccessView('reports', session), false);
    assert.equal(canAccessView('branding', session), false);
  }

  assert.deepEqual([...SUPER_ONLY_NAV_GROUPS].sort(), ['analise', 'conteudo', 'gestao']);
  SUPER_ONLY_VIEWS.forEach((view) => {
    assert.equal(canAccessView(view, superAdmin), true, view);
    assert.equal(canAccessView(view, admin), false, view);
  });
  ['catalogo', 'operacao', 'conteudo', 'analise', 'gestao'].forEach((group) => {
    assert.equal(canAccessNavGroup(group, superAdmin), true, group);
  });
});

test('badges visuais de perfil', () => {
  assert.equal(perfilBadgeLabel('SUPER_ADMIN'), 'SUPER ADMIN');
  assert.equal(perfilBadgeLabel('ADMIN'), 'ADMINISTRADOR');
  assert.equal(perfilBadgeLabel('GESTOR'), 'GERENTE');
  assert.equal(perfilFormLabel('SUPER_ADMIN'), 'Super Admin');
  assert.equal(perfilFormLabel('ADMIN'), 'Administrador');
  assert.equal(perfilFormLabel('GESTOR'), 'Gerente');
});

test('usuario logado usa nome, iniciais e fallback de email', () => {
  assert.equal(sessionDisplayName({ nome_usuario: 'Marco Antônio', email: 'marco@example.com' }), 'Marco Antônio');
  assert.equal(sessionDisplayName({ email: 'marcoantunes171989@gmail.com' }), 'marcoantunes171989@gmail.com');
  assert.equal(sessionInitials('Marco Antônio'), 'MA');
  assert.equal(sessionInitials('Amanteigados Lívia'), 'AL');
  assert.equal(sessionFirstName('Marco Antônio'), 'Marco');
  assert.equal(truncateEmail('marcoantunes171989@gmail.com', 22).includes('…@gmail.com'), true);
  assert.equal(truncateEmail('marcoantunes171989@gmail.com', 22).length <= 24, true);
});

test('status amigaveis e fechamento de dialog', () => {
  assert.equal(requestStatusLabel('NOVA'), 'Nova');
  assert.equal(requestStatusLabel('EM_ATENDIMENTO'), 'Em atendimento');
  assert.equal(requestStatusLabel('CONCLUIDA'), 'Concluída');
  assert.equal(requestStatusLabel('CANCELADA'), 'Cancelada');
  assert.equal(saleStatusLabel('PENDENTE'), 'Em preparação');
  assert.equal(shouldCloseDialogOnBackdrop(false), true);
  assert.equal(shouldCloseDialogOnBackdrop(true), false);
  assert.equal(DIALOG_CLOSE_LABEL, 'Fechar');
});

test('menu do usuario inicia fechado, mostra so o nome e faz toggle', () => {
  const menu = createUserMenuController();
  const collapsed = collapsedUserMenuExposes();
  assert.equal(menu.isOpen(), false);
  assert.equal(collapsed.name, true);
  assert.equal(collapsed.email, false);
  assert.equal(collapsed.role, false);
  assert.equal(collapsed.avatar, false);
  assert.equal(collapsed.sair, false);
  assert.equal(collapsed.protegido, false);
  assert.equal(sessionDisplayName({ nome_usuario: 'Marco Antônio' }), 'Marco Antônio');

  assert.equal(menu.handleTriggerClick(), true);
  assert.equal(menu.isOpen(), true);
  assert.equal(menu.handleTriggerClick(), false);
  assert.equal(menu.isOpen(), false);

  menu.handleTriggerClick();
  menu.handleDocumentClick({ insideTrigger: false, insideMenu: false });
  assert.equal(menu.isOpen(), false);

  menu.handleTriggerClick();
  menu.handleDocumentClick({ insideTrigger: true, insideMenu: false });
  assert.equal(menu.isOpen(), true);
  menu.handleDocumentClick({ insideTrigger: false, insideMenu: true });
  assert.equal(menu.isOpen(), true);

  const escape = menu.handleEscape();
  assert.equal(menu.isOpen(), false);
  assert.equal(escape.closed, true);
  assert.equal(escape.restoreFocus, true);

  menu.handleTriggerClick();
  let loggedOut = false;
  menu.handleLogout(() => { loggedOut = true; });
  assert.equal(menu.isOpen(), false);
  assert.equal(loggedOut, true);

  menu.handleTriggerClick();
  menu.handleNavigate();
  assert.equal(menu.isOpen(), false);
  menu.handleTriggerClick();
  menu.handleDrawerOpen();
  assert.equal(menu.isOpen(), false);
});

test('somente ROOT SUPER_ADMIN protegido habilita o gate de producao', () => {
  assert.equal(canRequestProductionPromotion({ perfil: 'ADMIN' }), false);
  assert.equal(canRequestProductionPromotion({ perfil: 'GESTOR' }), false);
  assert.equal(canRequestProductionPromotion({ perfil: 'SUPER_ADMIN', protegido: false }), false);
  assert.equal(canRequestProductionPromotion({ perfil: 'SUPER_ADMIN', protegido: true }), true);
  assert.equal(canEnableProductionUpdateButton({
    session: { perfil: 'SUPER_ADMIN', protegido: true },
    producao: { habilitada: false, release_configurada: false, pronta: false },
    dryRunStatus: 'BLOQUEADA',
  }), false);
  assert.equal(isProdPublishConfirmation('PUBLICAR PRODUCAO'), true);
  assert.equal(isProdPublishConfirmation('publicar producao'), false);
  assert.equal(isProdPublishConfirmation(''), false);
  assert.equal(publicationStatusLabel('EM_EXECUCAO'), 'EM EXECUÇÃO');
  assert.equal(publicationBadgeClass('BLOQUEADA'), 'badge-off');
  assert.equal(shortGitSha('89d0a9152a2604d71e5898040fb95b5783e5e3d0'), '89d0a9152a26');
});

test('Relatórios: Análise inteira só para SUPER_ADMIN (fail closed)', () => {
  assert.equal(canAccessReportTab('auditoria', { perfil: 'SUPER_ADMIN', protegido: true }), true);
  assert.equal(canAccessReportTab('visao', { perfil: 'SUPER_ADMIN', protegido: false }), true);
  assert.equal(canAccessReportTab('auditoria', { perfil: 'ADMIN' }), false);
  assert.equal(canAccessReportTab('visao', { perfil: 'ADMIN' }), false);
  assert.equal(canAccessReportTab('vendas', { perfil: 'GESTOR' }), false);
  assert.equal(canAccessReportTab('produtos', { perfil: 'GESTOR' }), false);
  assert.equal(canAccessReportTab('catalogo', { perfil: null }), false);
  assert.equal(canAccessReportTab('auditoria', {}), false);
  assert.equal(canAccessReportTab('auditoria', null), false);
});

test('Relatórios: aba persistida sem acesso cai em Resumo (visao)', () => {
  assert.equal(resolveAllowedReportTab('auditoria', { perfil: 'ADMIN' }), 'visao');
  assert.equal(resolveAllowedReportTab('vendas', { perfil: 'GESTOR' }), 'visao');
  assert.equal(resolveAllowedReportTab('visao', { perfil: 'ADMIN' }), 'visao');
  assert.equal(resolveAllowedReportTab('auditoria', {}), 'visao');
  assert.equal(resolveAllowedReportTab('auditoria', { perfil: 'SUPER_ADMIN', protegido: true }), 'auditoria');
  assert.equal(resolveAllowedReportTab('visao', { perfil: 'SUPER_ADMIN' }), 'visao');
});

test('Relatórios: UI filtra a sub-aba pelo helper, sem chip estático nem flash', () => {
  const html = readFileSync(new URL('../../admin.html', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../../admin.js', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /role="tab"[^>]*>\s*Auditoria/);
  assert.doesNotMatch(html, /data-report[^>]*auditoria/i);
  assert.match(js, /\.filter\(\(\[id\]\) => canAccessReportTab\(id, session\)\)/);
  assert.match(js, /state\.reportTab = resolveAllowedReportTab\(state\.reportTab, session\);/);
  assert.match(js, /function setReportTab\(id\)\s*\{\s*state\.reportTab = resolveAllowedReportTab\(id, currentSession\(\)\);/);
  assert.match(js, /onClick: \(\) => setReportTab\(id\)/);
  assert.doesNotMatch(js, /state\.reportTab = id;/);
});

test('PIN na UI: perfis ADMIN e GESTOR usam PIN, SUPER_ADMIN nao', () => {
  assert.equal(isPerfilComPin('GESTOR'), true);
  assert.equal(isPerfilComPin('ADMIN'), true);
  assert.equal(isPerfilComPin('SUPER_ADMIN'), false);
  assert.equal(isPerfilComPin(undefined), false);
});

test('validacao de PIN na UI aceita e rejeita os casos do contrato', () => {
  for (const pin of ['1234', '0123', '12345', '0000', '987654']) {
    assert.equal(pinValidationMessage(pin), null, pin);
  }
  for (const pin of ['', '1', '123', '12a4', 'abcd', '12 34', '12-34']) {
    assert.notEqual(pinValidationMessage(pin), null, JSON.stringify(pin));
  }
  assert.equal(pinValidationMessage('12a4'), 'Use somente números.');
  assert.equal(pinValidationMessage('123'), 'Informe no mínimo 4 dígitos.');
  assert.equal(pinValidationMessage(1234), 'Informe no mínimo 4 dígitos.');
});

test('mensagens de PIN da UI batem com o backend', async () => {
  const backend = await import('./password.js');
  for (const pin of ['', '1', '123', '12a4', 'abcd', '12 34', '12-34', '1234', '0123']) {
    assert.equal(pinValidationMessage(pin), backend.pinPolicyError(pin), JSON.stringify(pin));
  }
});

test('sidebar: cabeçalho mostra só o nome do estabelecimento, sem ambiente', () => {
  const html = readFileSync(new URL('../../admin.html', import.meta.url), 'utf8');
  const brand = html.match(/<div class="sidebar-brand">[\s\S]*?<\/div>\s*<button/);
  assert.ok(brand, 'bloco sidebar-brand existe');
  assert.match(brand[0], /<strong id="sidebarEmpresaNome">/);
  assert.match(brand[0], /<img id="sidebarLogo"/);
  assert.doesNotMatch(brand[0], /sidebarAmbiente/);
  assert.doesNotMatch(brand[0], /Ambiente não identificado/);
  assert.doesNotMatch(brand[0], /Homologação/);
});

test('sidebar: nome do estabelecimento é renderizado a partir da empresa da sessão', () => {
  const js = readFileSync(new URL('../../admin.js', import.meta.url), 'utf8');
  assert.equal(js.split('function renderSidebarBrand(').length - 1, 1);
  assert.equal(js.split('function establishmentDisplayName(').length - 1, 1);
  assert.match(js, /getElementById\('sidebarEmpresaNome'\)/);
  assert.match(js, /nome_fantasia/);
  assert.doesNotMatch(js, /sidebarAmbiente/);
  assert.doesNotMatch(js, /function renderAmbiente\(/);
  assert.doesNotMatch(js, /renderAmbiente\(/);
});

test('live ops: assinatura e poll só em vendas/solicitações com aba visível', () => {
  assert.deepEqual([...LIVE_OPS_VIEWS], ['sales', 'requests']);
  assert.equal(shouldRunLiveOpsPoll({ view: 'sales', documentHidden: false }), true);
  assert.equal(shouldRunLiveOpsPoll({ view: 'sales', documentHidden: true }), false);
  assert.equal(shouldRunLiveOpsPoll({ view: 'overview', documentHidden: false }), false);
  const a = [{ id_venda: '1', status_venda: 'PENDENTE', valor_total_centavos: 100, numero_pedido: 9 }];
  const b = [{ id_venda: '1', status_venda: 'CONFIRMADA', valor_total_centavos: 100, numero_pedido: 9 }];
  assert.notEqual(vendasLiveSignature(a), vendasLiveSignature(b));
  assert.deepEqual(newVendaIds(a, [...a, { id_venda: '2', status_venda: 'PENDENTE' }]), ['2']);
  assert.equal(solicitacoesLiveSignature([{ id_solicitacao_encomenda: 's1', status_solicitacao: 'NOVA' }]).includes('s1'), true);
});

test('cadastro de produto: novo e edição usam o layout de embalagens', () => {
  const storage = new Map();
  const memory = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  };
  assert.equal(productFormUsesEmbalagens(memory), false);
  assert.equal(productFormUsesEmbalagens(null), false);
  rememberProductFormLayout(memory);
  assert.equal(memory.getItem(PRODUCT_FORM_LAYOUT_KEY), PRODUCT_FORM_LAYOUT_ID);
  assert.equal(productFormUsesEmbalagens(memory), true);
  clearProductFormLayout(memory);
  assert.equal(productFormUsesEmbalagens(memory), false);

  const html = readFileSync(new URL('../../admin.html', import.meta.url), 'utf8');
  assert.match(html, /<base href="\/"\s*\/?>/);
  const js = readFileSync(new URL('../../admin.js', import.meta.url), 'utf8');
  const opener = js.slice(js.indexOf('function openProductForm(product)'), js.indexOf('function openProductFormEmbalagens'));
  assert.match(opener, /openProductFormEmbalagens\(view\)/);
  assert.doesNotMatch(opener, /openProductFormLegacy/);
  assert.match(js, /title: product \? 'Editar produto' : 'Novo produto'/);
  assert.match(js, /Venda e preço/);
  assert.match(js, /Preço por kg/);
  assert.match(js, /preco_normal: String\(resourceForm\.preco_normal\?\.value \|\| data\.get\('preco_normal'\) \|\| ''\)/);
  assert.match(js, /alteracoes-agendadas\?status=AGENDADA/);
  assert.match(js, /catalogo\?historico=/);
  assert.match(js, /Histórico cadastral/);
  assert.match(js, /Cadastrado em/);
  assert.match(js, /text: 'Histórico'/);
  assert.match(js, /openProductHistory\(product\)/);
  assert.match(js, /id: 'productSearch'/);
  assert.match(js, /applyProductQuery\(event\.target\.value\)/);
  assert.match(js, /onSearch: \(event\) => paintHistory\(event\.target\.value\)/);
  assert.match(js, /Buscar na descrição e nos demais campos/);
  assert.match(js, /function productSearchText\(product\)/);
  assert.match(js, /product\?\.descricao_produto/);
  assert.match(js, /scheduleFields\(product\.agendamento\)/);
  assert.match(js, /hora_agendada: agendaClock\(/);
});

test('admin.js: vendas/solicitações têm refresh silencioso com a tela aberta', () => {
  const js = readFileSync(new URL('../../admin.js', import.meta.url), 'utf8');
  assert.match(js, /function softRefreshLiveOps\(/);
  assert.match(js, /function syncLiveOpsWatch\(/);
  assert.match(js, /LIVE_OPS_POLL_MS/);
  assert.match(js, /visibilitychange/);
});
