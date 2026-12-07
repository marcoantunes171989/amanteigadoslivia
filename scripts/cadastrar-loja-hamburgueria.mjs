// Cadastra a loja de teste "Brasa Burger" (segmento hamburgueria) com categorias, produtos,
// preços, ofertas e detalhes, para validar o layout escuro e as informações do cardápio.
// Uso (via PowerShell): scripts\cadastrar-loja-hamburgueria.ps1
// - Lê a connection string de CADASTRO_DATABASE_URL (só no processo; nunca gravada ou exibida).
// - Mostra host/banco e exige confirmação digitada antes de gravar.
// - Tudo numa transação (tudo ou nada) e idempotente: pode rodar de novo sem duplicar.
// - Pré-requisito: migrations 0013 a 0016 aplicadas no banco de destino.
// - Use a connection string do role do app (o mesmo que o admin usa para gravar em app.*).
import readline from 'node:readline';
import { stdin as input, stdout as output } from 'node:process';
import pg from 'pg';

const EMPRESA_ID = 'b3000000-0000-4000-8000-000000000003';
const SLUG = 'brasa-burger';
const WHATSAPP = '5511999003003';

const TEMA = {
  nome_exibicao: 'Brasa Burger',
  cor_primaria: '#1f2937',
  cor_primaria_escura: '#111827',
  cor_fundo: '#100f0e',
  cor_texto: '#f4ede2',
  cor_destaque: '#d4a24a',
  segmento: 'hamburgueria',
  layout_cardapio: '',
  status_loja_modo: 'auto',
  prazo_texto: 'Entrega 30–45 min',
  pedido_minimo: 25,
  banner_texto: 'Combo casal com 20% off até domingo',
  horario: Object.fromEntries(['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'].map((d) => [d, [{ abre: '11:00', fecha: '23:00' }]])),
};

// ids fixos (uuid v4 válidos) para a carga ser idempotente
const uid = (n) => `b3000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const CATEGORIAS = [
  { id: uid(101), nome: 'Burgers', slug: 'brasa-burgers', ordem: 1 },
  { id: uid(102), nome: 'Combos', slug: 'brasa-combos', ordem: 2 },
  { id: uid(103), nome: 'Porções', slug: 'brasa-porcoes', ordem: 3 },
  { id: uid(104), nome: 'Bebidas', slug: 'brasa-bebidas', ordem: 4 },
];

// preco/promo em centavos
const PRODUTOS = [
  { n: 201, cat: 101, nome: 'Brasa Clássico 180g', slug: 'brasa-classico', desc: 'Blend bovino de 180 g na brasa, queijo prato maturado, maionese da casa e pão brioche selado na manteiga.', preco: 4200, promo: 3600, destaque: true,
    det: { ingredientes: 'Blend bovino, queijo prato, maionese da casa, alface, tomate, pão brioche, manteiga.', alergenos: ['Glúten', 'Leite', 'Ovos'], contem_tracos: ['Mostarda'], rendimento: '1 burger (aprox. 320 g)', conservacao: 'Consuma em até 30 minutos após receber, de preferência quente.', ideias_presente: 'Peça o combo casal com batata e bebidas para dividir.' } },
  { n: 202, cat: 101, nome: 'Duplo Cheddar', slug: 'brasa-duplo-cheddar', desc: 'Dois blends de 120 g, cheddar cremoso, bacon crocante e cebola caramelizada.', preco: 4900,
    det: { ingredientes: 'Dois blends bovinos, cheddar, bacon, cebola caramelizada, pão brioche.', alergenos: ['Glúten', 'Leite', 'Ovos'] } },
  { n: 203, cat: 101, nome: 'Burger Veggie', slug: 'brasa-veggie', desc: 'Hambúrguer de grão-de-bico e cogumelos, rúcula, tomate confit e maionese verde.', preco: 3800,
    det: { alergenos: ['Glúten', 'Soja'], contem_tracos: ['Amendoim'] } },
  { n: 204, cat: 102, nome: 'Combo Casal', slug: 'brasa-combo-casal', desc: '2 burgers clássicos, batata rústica grande e 2 refrigerantes lata.', preco: 9400, promo: 7900, destaque: true,
    det: { rendimento: 'Serve 2 pessoas', ideias_presente: 'Ótimo para dividir em casal ou presentear.' } },
  { n: 205, cat: 102, nome: 'Combo Solo', slug: 'brasa-combo-solo', desc: '1 burger clássico, batata média e refrigerante lata.', preco: 5900 },
  { n: 206, cat: 103, nome: 'Batata Rústica', slug: 'brasa-batata-rustica', desc: 'Batata com casca, alho e alecrim, acompanha maionese verde.', preco: 2200, promo: 1900 },
  { n: 207, cat: 103, nome: 'Onion Rings', slug: 'brasa-onion-rings', desc: 'Anéis de cebola empanados e crocantes, com molho barbecue.', preco: 2400 },
  { n: 208, cat: 104, nome: 'Cerveja Artesanal 355ml', slug: 'brasa-cerveja', desc: 'Pilsen artesanal gelada.', preco: 2600 },
  { n: 209, cat: 104, nome: 'Refrigerante Lata', slug: 'brasa-refri', desc: 'Lata 350 ml, vários sabores.', preco: 700 },
];

function ask(text) {
  const rl = readline.createInterface({ input, output });
  return new Promise((resolve) => rl.question(text, (a) => { rl.close(); resolve(a); }));
}

const url = process.env.CADASTRO_DATABASE_URL;
if (!url) {
  console.error('CADASTRO_DATABASE_URL nao definida. Rode pelo script .ps1.');
  process.exit(2);
}
let host = '';
let banco = '';
try {
  const parsed = new URL(url);
  host = parsed.hostname;
  banco = parsed.pathname.replace(/^\//, '') || '(padrao)';
} catch {
  console.error('Connection string invalida.');
  process.exit(2);
}

const client = new pg.Client({
  connectionString: url,
  ssl: ['localhost', '127.0.0.1', '::1'].includes(host) ? false : { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000,
});

try {
  console.log(`Destino: ${host} / banco ${banco}`);
  console.log(`Loja: ${TEMA.nome_exibicao} (${SLUG}) · ${CATEGORIAS.length} categorias · ${PRODUTOS.length} produtos`);
  const resposta = await ask('\nCadastrar a loja de teste neste destino? Digite CADASTRAR para continuar: ');
  if (resposta.trim() !== 'CADASTRAR') {
    console.log('Cancelado. Nada foi alterado.');
    process.exit(0);
  }

  await client.connect();
  await client.query('BEGIN');

  await client.query(
    `INSERT INTO public.tab_empresa (id_empresa, slug, nome_fantasia, ativo)
     VALUES ($1, $2, $3, true)
     ON CONFLICT (id_empresa) DO UPDATE SET slug = EXCLUDED.slug, nome_fantasia = EXCLUDED.nome_fantasia, ativo = true, data_atualizacao = now()`,
    [EMPRESA_ID, SLUG, TEMA.nome_exibicao],
  );

  await client.query(
    `INSERT INTO public.tab_empresa_tema (
       id_empresa, nome_exibicao, cor_primaria, cor_primaria_escura, cor_fundo, cor_texto, cor_destaque,
       logo_topo_url, logo_favicon_url, whatsapp_telefone
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,'','',$8)
     ON CONFLICT (id_empresa) DO UPDATE SET
       nome_exibicao = EXCLUDED.nome_exibicao, cor_primaria = EXCLUDED.cor_primaria,
       cor_primaria_escura = EXCLUDED.cor_primaria_escura, cor_fundo = EXCLUDED.cor_fundo,
       cor_texto = EXCLUDED.cor_texto, cor_destaque = EXCLUDED.cor_destaque,
       whatsapp_telefone = EXCLUDED.whatsapp_telefone, data_atualizacao = now()`,
    [EMPRESA_ID, TEMA.nome_exibicao, TEMA.cor_primaria, TEMA.cor_primaria_escura, TEMA.cor_fundo, TEMA.cor_texto, TEMA.cor_destaque, WHATSAPP],
  );

  // Opções de cardápio e horário (migrations 0013 a 0015). Sem elas, o script avisa e desfaz tudo.
  try {
    await client.query('SAVEPOINT opcoes');
    await client.query(
      `UPDATE public.tab_empresa_tema SET
         segmento = $2, layout_cardapio = $3, status_loja_modo = $4, prazo_texto = $5,
         pedido_minimo = $6, banner_texto = $7, horario_funcionamento = $8::jsonb,
         mostrar_descricao = true, mostrar_selo = true
       WHERE id_empresa = $1`,
      [EMPRESA_ID, TEMA.segmento, TEMA.layout_cardapio, TEMA.status_loja_modo, TEMA.prazo_texto, TEMA.pedido_minimo, TEMA.banner_texto, JSON.stringify(TEMA.horario)],
    );
  } catch (error) {
    if (error?.code === '42703') {
      throw new Error('Faltam colunas do tema: aplique antes as migrations 0013 a 0015 (scripts\\aplicar-migrations-tema.ps1).');
    }
    throw error;
  }

  for (const cat of CATEGORIAS) {
    await client.query(
      `INSERT INTO app.tab_categoria (id_categoria, nome_categoria, slug_categoria, ordem_exibicao, ativo)
       VALUES ($1,$2,$3,$4,true)
       ON CONFLICT (id_categoria) DO UPDATE SET nome_categoria = EXCLUDED.nome_categoria, ordem_exibicao = EXCLUDED.ordem_exibicao, ativo = true`,
      [cat.id, cat.nome, cat.slug, cat.ordem],
    );
    await client.query(
      `INSERT INTO public.tab_categoria_empresa (id_categoria, id_empresa) VALUES ($1,$2) ON CONFLICT (id_categoria) DO NOTHING`,
      [cat.id, EMPRESA_ID],
    );
  }

  let ordem = 1;
  for (const p of PRODUTOS) {
    const idProduto = uid(p.n);
    await client.query(
      `INSERT INTO app.tab_produto (id_produto, id_categoria, nome_produto, slug_produto, descricao_produto, ativo, destaque, ordem_exibicao)
       VALUES ($1,$2,$3,$4,$5,true,$6,$7)
       ON CONFLICT (id_produto) DO UPDATE SET nome_produto = EXCLUDED.nome_produto, descricao_produto = EXCLUDED.descricao_produto,
         destaque = EXCLUDED.destaque, ordem_exibicao = EXCLUDED.ordem_exibicao, ativo = true, data_atualizacao = now()`,
      [idProduto, uid(p.cat), p.nome, p.slug, p.desc, p.destaque === true, ordem],
    );
    ordem += 1;
    await client.query(`DELETE FROM app.tab_produto_preco WHERE id_produto = $1`, [idProduto]);
    await client.query(
      `INSERT INTO app.tab_produto_preco (id_preco, id_produto, valor_centavos, codigo_moeda, promocional, ativo)
       VALUES (gen_random_uuid(), $1, $2, 'BRL', false, true)`,
      [idProduto, p.preco],
    );
    if (p.promo) {
      await client.query(
        `INSERT INTO app.tab_produto_preco (id_preco, id_produto, valor_centavos, codigo_moeda, promocional, ativo)
         VALUES (gen_random_uuid(), $1, $2, 'BRL', true, true)`,
        [idProduto, p.promo],
      );
    }
    await client.query(
      `INSERT INTO public.tab_produto_empresa (id_produto, id_empresa) VALUES ($1,$2) ON CONFLICT (id_produto) DO NOTHING`,
      [idProduto, EMPRESA_ID],
    );
    if (p.det) {
      await client.query(
        `INSERT INTO public.tab_produto_detalhe (id_produto, detalhes) VALUES ($1, $2::jsonb)
         ON CONFLICT (id_produto) DO UPDATE SET detalhes = EXCLUDED.detalhes, data_atualizacao = now()`,
        [idProduto, JSON.stringify(p.det)],
      );
    }
  }

  await client.query('COMMIT');
  console.log('\nLoja cadastrada.');
  console.log(`Abra: /loja/${SLUG}/produtos  (ex.: https://cardapio.pedidoprime.com.br/loja/${SLUG}/produtos)`);
  console.log('Sem logo: o cabeçalho mostra as iniciais "BB". Envie a logo pelo admin da loja, se quiser.');
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  console.error(`\nFALHOU (${error?.code || 'erro'}): ${error?.message || error}`);
  console.error('Nada foi gravado (rollback).');
  process.exit(1);
} finally {
  await client.end().catch(() => {});
}
