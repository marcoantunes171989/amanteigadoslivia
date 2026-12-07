// Perfil do estabelecimento: tudo que o cliente (dono da loja) pode preencher e alterar no painel.
// Fica em public.tab_empresa_tema.perfil (jsonb, migration 0018). Os campos de "interno" nunca vão para a loja pública.

export const FORMAS_PAGAMENTO = Object.freeze([
  ['pix', 'Pix'],
  ['dinheiro', 'Dinheiro'],
  ['credito', 'Cartão de crédito'],
  ['debito', 'Cartão de débito'],
  ['vale_refeicao', 'Vale-refeição'],
  ['vale_alimentacao', 'Vale-alimentação'],
]);

export const UFS = Object.freeze([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]);

function text(value, max) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function digits(value, max) {
  return String(value ?? '').replace(/\D/g, '').slice(0, max);
}

function money(value) {
  if (value == null || String(value).trim() === '') return null;
  const raw = String(value).trim();
  // "1.234,50" (pt-BR) ou "6.5" (ponto decimal)
  const number = typeof value === 'number' ? value : Number(raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw);
  if (!Number.isFinite(number) || number < 0 || number > 99999) return null;
  return Math.round(number * 100) / 100;
}

function bool(value, fallback) {
  if (value === true || value === 'true' || value === 1 || value === '1' || value === 'on') return true;
  if (value === false || value === 'false' || value === 0 || value === '0' || value === 'off') return false;
  return fallback;
}

/** Link externo: só http(s). Sem esquema, assume https. Vazio se inválido. */
function link(value, max = 300) {
  const raw = text(value, max);
  if (!raw) return '';
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw.replace(/^\/+/, '')}`;
  try {
    const url = new URL(withScheme);
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) return '';
    return url.toString().slice(0, max);
  } catch {
    return '';
  }
}

/** @usuario ou link do Instagram → só o nome de usuário. */
function instagram(value) {
  let raw = text(value, 120);
  if (!raw) return '';
  raw = raw.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(raw) ? raw : '';
}

function email(value) {
  const raw = text(value, 120).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) ? raw : '';
}

function cep(value) {
  const d = digits(value, 8);
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : '';
}

function cnpj(value) {
  const d = digits(value, 14);
  return d.length === 14 ? d : '';
}

export const PERFIL_VAZIO = Object.freeze({
  slogan: '',
  descricao: '',
  telefone: '',
  email: '',
  instagram: '',
  facebook: '',
  site: '',
  endereco: Object.freeze({
    cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '', referencia: '', mapa_url: '',
  }),
  atendimento: Object.freeze({
    aceita_retirada: true,
    aceita_entrega: true,
    taxa_entrega: null,
    entrega_gratis_acima: null,
    tempo_entrega: '',
    tempo_preparo: '',
    area_entrega: '',
  }),
  pagamento: Object.freeze({ formas: Object.freeze([]), observacao: '' }),
  interno: Object.freeze({ razao_social: '', cnpj: '', responsavel: '', email_contato: '' }),
});

/**
 * Normaliza o perfil vindo do admin ou do banco. `atual` completa campos que não vieram
 * (assim, salvar só uma seção não apaga as outras).
 */
export function sanitizePerfil(input, atual = PERFIL_VAZIO) {
  let source = input;
  if (typeof source === 'string') {
    try { source = JSON.parse(source); } catch { source = null; }
  }
  if (!source || typeof source !== 'object' || Array.isArray(source)) source = {};
  const base = atual || PERFIL_VAZIO;
  const has = (obj, key) => obj && Object.prototype.hasOwnProperty.call(obj, key);
  const pick = (obj, key, fn, current) => (has(obj, key) ? fn(obj[key]) : current);

  const end = source.endereco && typeof source.endereco === 'object' ? source.endereco : {};
  const ate = source.atendimento && typeof source.atendimento === 'object' ? source.atendimento : {};
  const pag = source.pagamento && typeof source.pagamento === 'object' ? source.pagamento : {};
  const int = source.interno && typeof source.interno === 'object' ? source.interno : {};
  const baseEnd = base.endereco || PERFIL_VAZIO.endereco;
  const baseAte = base.atendimento || PERFIL_VAZIO.atendimento;
  const basePag = base.pagamento || PERFIL_VAZIO.pagamento;
  const baseInt = base.interno || PERFIL_VAZIO.interno;

  const formasValidas = new Set(FORMAS_PAGAMENTO.map(([id]) => id));
  const ufs = new Set(UFS);

  return {
    slogan: pick(source, 'slogan', (v) => text(v, 80), base.slogan || ''),
    descricao: pick(source, 'descricao', (v) => text(v, 400), base.descricao || ''),
    telefone: pick(source, 'telefone', (v) => digits(v, 13), base.telefone || ''),
    email: pick(source, 'email', email, base.email || ''),
    instagram: pick(source, 'instagram', instagram, base.instagram || ''),
    facebook: pick(source, 'facebook', link, base.facebook || ''),
    site: pick(source, 'site', link, base.site || ''),
    endereco: {
      cep: pick(end, 'cep', cep, baseEnd.cep || ''),
      logradouro: pick(end, 'logradouro', (v) => text(v, 120), baseEnd.logradouro || ''),
      numero: pick(end, 'numero', (v) => text(v, 12), baseEnd.numero || ''),
      complemento: pick(end, 'complemento', (v) => text(v, 60), baseEnd.complemento || ''),
      bairro: pick(end, 'bairro', (v) => text(v, 60), baseEnd.bairro || ''),
      cidade: pick(end, 'cidade', (v) => text(v, 60), baseEnd.cidade || ''),
      uf: pick(end, 'uf', (v) => (ufs.has(String(v).toUpperCase()) ? String(v).toUpperCase() : ''), baseEnd.uf || ''),
      referencia: pick(end, 'referencia', (v) => text(v, 120), baseEnd.referencia || ''),
      mapa_url: pick(end, 'mapa_url', link, baseEnd.mapa_url || ''),
    },
    atendimento: {
      aceita_retirada: pick(ate, 'aceita_retirada', (v) => bool(v, true), baseAte.aceita_retirada !== false),
      aceita_entrega: pick(ate, 'aceita_entrega', (v) => bool(v, true), baseAte.aceita_entrega !== false),
      taxa_entrega: pick(ate, 'taxa_entrega', money, baseAte.taxa_entrega ?? null),
      entrega_gratis_acima: pick(ate, 'entrega_gratis_acima', money, baseAte.entrega_gratis_acima ?? null),
      tempo_entrega: pick(ate, 'tempo_entrega', (v) => text(v, 40), baseAte.tempo_entrega || ''),
      tempo_preparo: pick(ate, 'tempo_preparo', (v) => text(v, 40), baseAte.tempo_preparo || ''),
      area_entrega: pick(ate, 'area_entrega', (v) => text(v, 240), baseAte.area_entrega || ''),
    },
    pagamento: {
      formas: pick(
        pag,
        'formas',
        (v) => [...new Set((Array.isArray(v) ? v : []).map((item) => String(item)).filter((item) => formasValidas.has(item)))],
        [...(basePag.formas || [])],
      ),
      observacao: pick(pag, 'observacao', (v) => text(v, 120), basePag.observacao || ''),
    },
    interno: {
      razao_social: pick(int, 'razao_social', (v) => text(v, 120), baseInt.razao_social || ''),
      cnpj: pick(int, 'cnpj', cnpj, baseInt.cnpj || ''),
      responsavel: pick(int, 'responsavel', (v) => text(v, 80), baseInt.responsavel || ''),
      email_contato: pick(int, 'email_contato', email, baseInt.email_contato || ''),
    },
  };
}

/** Perfil que a loja pública pode mostrar: sem os dados internos. */
export function perfilPublico(perfil) {
  const { interno, ...publico } = sanitizePerfil(perfil);
  void interno;
  return publico;
}

/** Linha única de endereço para exibir ao cliente. */
export function enderecoEmLinha(perfil) {
  const e = perfil?.endereco || {};
  const rua = [e.logradouro, e.numero].filter(Boolean).join(', ');
  const parte2 = [e.complemento, e.bairro].filter(Boolean).join(' · ');
  const cidade = [e.cidade, e.uf].filter(Boolean).join(' - ');
  return [rua, parte2, cidade, e.cep].filter(Boolean).join(' · ');
}
