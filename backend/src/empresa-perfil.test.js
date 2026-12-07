import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { sanitizePerfil, perfilPublico, enderecoEmLinha, PERFIL_VAZIO } from './empresa-perfil.js';
import { mapTema, semDadosInternos, updateEmpresaTema, DEFAULT_TEMA, EMPRESA_PADRAO_ID } from './empresa.js';
import { AdminError } from './admin-errors.js';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('perfil vazio por padrão e entrada inválida vira perfil vazio', () => {
  assert.deepEqual(sanitizePerfil(null), sanitizePerfil({}));
  assert.deepEqual(sanitizePerfil('lixo').pagamento.formas, []);
  assert.equal(sanitizePerfil(undefined).atendimento.aceita_entrega, true);
  assert.equal(DEFAULT_TEMA.perfil, PERFIL_VAZIO);
});

test('contato: telefone só dígitos, e-mail válido, Instagram aceita @ e link', () => {
  const p = sanitizePerfil({
    telefone: '(11) 3333-4444',
    email: 'Contato@Loja.com.br',
    instagram: 'https://www.instagram.com/minha.loja/?hl=pt',
    facebook: 'facebook.com/minhaloja',
    site: 'javascript:alert(1)',
  });
  assert.equal(p.telefone, '1133334444');
  assert.equal(p.email, 'contato@loja.com.br');
  assert.equal(p.instagram, 'minha.loja');
  assert.equal(p.facebook, 'https://facebook.com/minhaloja');
  assert.equal(p.site, '', 'link perigoso é descartado');
  assert.equal(sanitizePerfil({ email: 'sem-arroba' }).email, '');
  assert.equal(sanitizePerfil({ instagram: '@' }).instagram, '');
});

test('endereço: CEP formatado, UF válida e link do mapa só http(s)', () => {
  const p = sanitizePerfil({ endereco: { cep: '01310100', logradouro: ' Av. Paulista ', numero: '1000', uf: 'sp', mapa_url: 'ftp://x.com' } });
  assert.equal(p.endereco.cep, '01310-100');
  assert.equal(p.endereco.logradouro, 'Av. Paulista');
  assert.equal(p.endereco.uf, 'SP');
  assert.equal(p.endereco.mapa_url, '');
  assert.equal(sanitizePerfil({ endereco: { uf: 'XX', cep: '123' } }).endereco.uf, '');
  assert.equal(sanitizePerfil({ endereco: { cep: '123' } }).endereco.cep, '');
  assert.match(enderecoEmLinha(p), /Av\. Paulista, 1000/);
});

test('entrega: taxa vazia é "a combinar", zero é grátis e aceita vírgula ou ponto', () => {
  assert.equal(sanitizePerfil({ atendimento: { taxa_entrega: '' } }).atendimento.taxa_entrega, null);
  assert.equal(sanitizePerfil({ atendimento: { taxa_entrega: '0' } }).atendimento.taxa_entrega, 0);
  assert.equal(sanitizePerfil({ atendimento: { taxa_entrega: '6,50' } }).atendimento.taxa_entrega, 6.5);
  assert.equal(sanitizePerfil({ atendimento: { taxa_entrega: '6.5' } }).atendimento.taxa_entrega, 6.5);
  assert.equal(sanitizePerfil({ atendimento: { taxa_entrega: '1.234,50' } }).atendimento.taxa_entrega, 1234.5);
  assert.equal(sanitizePerfil({ atendimento: { taxa_entrega: '-3' } }).atendimento.taxa_entrega, null);
  const sem = sanitizePerfil({ atendimento: { aceita_retirada: false } });
  assert.equal(sem.atendimento.aceita_retirada, false);
  assert.equal(sem.atendimento.aceita_entrega, true);
});

test('pagamento: só formas conhecidas, sem repetir', () => {
  const p = sanitizePerfil({ pagamento: { formas: ['pix', 'pix', 'bitcoin', 'credito'], observacao: ' troco até 100 ' } });
  assert.deepEqual(p.pagamento.formas, ['pix', 'credito']);
  assert.equal(p.pagamento.observacao, 'troco até 100');
});

test('salvar uma seção não apaga as outras (completa com o perfil atual)', () => {
  const atual = sanitizePerfil({ telefone: '1133334444', endereco: { cidade: 'Santos' }, pagamento: { formas: ['pix'] } });
  const depois = sanitizePerfil({ atendimento: { tempo_entrega: '30 min' } }, atual);
  assert.equal(depois.telefone, '1133334444');
  assert.equal(depois.endereco.cidade, 'Santos');
  assert.deepEqual(depois.pagamento.formas, ['pix']);
  assert.equal(depois.atendimento.tempo_entrega, '30 min');
});

test('dados internos (CNPJ, razão social) nunca vão para a loja pública', () => {
  const perfil = sanitizePerfil({ descricao: 'Oi', interno: { cnpj: '12.345.678/0001-99', razao_social: 'ACME LTDA', responsavel: 'Ana', email_contato: 'a@b.com' } });
  assert.equal(perfil.interno.cnpj, '12345678000199');
  const publico = perfilPublico(perfil);
  assert.equal(publico.interno, undefined);
  assert.equal(publico.descricao, 'Oi');
  const payload = semDadosInternos({ empresa: {}, tema: { nome_exibicao: 'X', perfil } });
  assert.doesNotMatch(JSON.stringify(payload), /12345678000199|ACME|Ana|a@b\.com/);
  // o admin (mapTema) continua enxergando tudo
  assert.equal(mapTema({ id_empresa: EMPRESA_PADRAO_ID, perfil }).perfil.interno.cnpj, '12345678000199');
});

function fakeDb({ perfilColumn = true } = {}) {
  const writes = [];
  return {
    writes,
    async query(sql, params = []) {
      const text = String(sql);
      if (text.includes('information_schema.tables')) return { rows: [{ '?column?': 1 }] };
      if (text.includes('op:get_empresa_tema_by_id')) {
        return { rows: [{ id_empresa: EMPRESA_PADRAO_ID, slug: 'amanteigados-livia', nome_fantasia: 'Loja', ativo: true, nome_exibicao: 'Loja' }] };
      }
      if (text.includes('op:update_empresa_tema_perfil')) {
        if (!perfilColumn) { const error = new Error('column "perfil" does not exist'); error.code = '42703'; throw error; }
        writes.push(JSON.parse(params[1]));
        return { rows: [] };
      }
      return { rows: [] };
    },
  };
}

test('updateEmpresaTema grava o perfil sanitizado em UPDATE próprio', async () => {
  const db = fakeDb();
  await updateEmpresaTema(db, EMPRESA_PADRAO_ID, { perfil: { telefone: '(11) 99999-0000', endereco: { uf: 'rj' }, interno: { cnpj: '123' } } });
  assert.equal(db.writes.length, 1);
  assert.equal(db.writes[0].telefone, '11999990000');
  assert.equal(db.writes[0].endereco.uf, 'RJ');
  assert.equal(db.writes[0].interno.cnpj, '', 'CNPJ incompleto é descartado');
});

test('sem a migration 0018 o aviso é claro e o restante do tema continua salvando', async () => {
  const db = fakeDb({ perfilColumn: false });
  await assert.rejects(
    () => updateEmpresaTema(db, EMPRESA_PADRAO_ID, { perfil: { telefone: '11999990000' } }),
    (error) => error instanceof AdminError && error.status === 503 && /0018/.test(error.message),
  );
  // sem perfil no payload não toca na coluna
  await updateEmpresaTema(db, EMPRESA_PADRAO_ID, { nome_exibicao: 'Outro nome' });
});

test('painel tem as seções de cadastro e a loja mostra "Sobre a loja" sem o link da plataforma', () => {
  const admin = read('admin.js');
  for (const id of ['est-identidade', 'est-aparencia', 'est-contato', 'est-endereco', 'est-atendimento', 'est-entrega', 'est-interno']) {
    assert.match(admin, new RegExp(`'${id}'`), `seção ${id}`);
  }
  for (const campo of ['perfil_telefone', 'perfil_email', 'perfil_instagram', 'perfil_logradouro', 'perfil_taxa_entrega', 'perfil_cnpj', 'perfil_pag_obs']) {
    assert.match(admin, new RegExp(campo), campo);
  }
  const produtos = read('produtos.html');
  assert.match(produtos, /data-store-about/);
  assert.match(produtos, /store-about\.js/);
  assert.doesNotMatch(produtos, /href="https:\/\/cardapio\.pedidoprime\.com\.br"/, 'não aponta para a plataforma');
  const about = read('store-about.js');
  assert.doesNotMatch(about.replace(/\/\*[\s\S]*?\*\//g, ''), /cnpj|razao_social|interno/i, 'a loja não lê dados internos');
  assert.match(about, /replace\(\/\\D\/g/, 'telefone: remove tudo que não é dígito');
});
