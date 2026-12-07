// Aplica as migrations de tema/cardápio (0013 e 0014) em tab_empresa_tema.
// Uso (via PowerShell): scripts\aplicar-migrations-tema.ps1
// - Lê a connection string de MIGRACAO_DATABASE_URL (definida só no processo, nunca gravada).
// - Mostra host/banco e exige confirmação antes de alterar.
// - Cada arquivo roda em transação (tudo ou nada). Os arquivos são idempotentes.
// - Nunca imprime a connection string nem a senha.
import { readFile } from 'node:fs/promises';
import readline from 'node:readline';
import { stdin as input, stdout as output } from 'node:process';
import pg from 'pg';

const ARQUIVOS = [
  'backend/database/migrations/0013_tema_cardapio_segmento.sql',
  'backend/database/migrations/0014_tema_horario_layout_segmento.sql',
  'backend/database/migrations/0015_tema_banner_texto.sql',
  'backend/database/migrations/0016_produto_detalhe.sql',
];

const COLUNAS_ESPERADAS = [
  'segmento', 'layout_cardapio', 'mostrar_descricao', 'mostrar_selo',
  'prazo_texto', 'pedido_minimo', 'horario_funcionamento', 'status_loja_modo', 'banner_texto',
];

const apenasVerificar = process.argv.includes('--verificar');
const semConfirmacao = process.argv.includes('--sim');

function perguntar(texto) {
  const rl = readline.createInterface({ input, output });
  return new Promise((resolve) => rl.question(texto, (r) => { rl.close(); resolve(r); }));
}

function isLocal(host) {
  return ['localhost', '127.0.0.1', '::1'].includes(String(host || '').toLowerCase());
}

async function statusColunas(client) {
  const { rows } = await client.query(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'tab_empresa_tema'`,
  );
  const existentes = new Set(rows.map((r) => r.column_name));
  return COLUNAS_ESPERADAS.map((nome) => ({ nome, existe: existentes.has(nome) }));
}

function mostrarColunas(lista) {
  lista.forEach(({ nome, existe }) => console.log(`  ${existe ? '[ok]   ' : '[falta]'} ${nome}`));
}

const url = process.env.MIGRACAO_DATABASE_URL;
if (!url) {
  console.error('MIGRACAO_DATABASE_URL nao definida. Rode pelo script .ps1.');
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
  ssl: isLocal(host) ? false : { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000,
});

try {
  console.log(`Destino: ${host} / banco ${banco}`);
  await client.connect();

  const antes = await statusColunas(client);
  console.log('\nColunas em public.tab_empresa_tema (antes):');
  mostrarColunas(antes);

  if (apenasVerificar) {
    console.log('\nModo --verificar: nada foi alterado.');
    process.exit(0);
  }

  if (antes.every((c) => c.existe)) {
    console.log('\nTodas as colunas ja existem. As migrations sao idempotentes; ainda assim serao reaplicadas para garantir as constraints.');
  }

  if (!semConfirmacao) {
    const resposta = await perguntar(`\nAplicar ${ARQUIVOS.length} migrations em ${host}? Digite APLICAR para continuar: `);
    if (resposta.trim() !== 'APLICAR') {
      console.log('Cancelado. Nada foi alterado.');
      process.exit(0);
    }
  }

  for (const arquivo of ARQUIVOS) {
    const sql = await readFile(new URL(`../${arquivo}`, import.meta.url), 'utf8');
    console.log(`\nAplicando ${arquivo} ...`);
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('COMMIT');
      console.log('  concluida.');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      console.error(`  FALHOU (${error?.code || 'erro'}): ${error?.message || error}`);
      console.error('  Nada deste arquivo foi gravado (rollback). Corrija e rode de novo.');
      process.exit(1);
    }
  }

  const depois = await statusColunas(client);
  const tabelaDetalhe = await client.query("SELECT to_regclass('public.tab_produto_detalhe') AS t");
  console.log(`
Tabela public.tab_produto_detalhe: ${tabelaDetalhe.rows[0]?.t ? '[ok]' : '[falta]'}`);
  console.log('\nColunas em public.tab_empresa_tema (depois):');
  mostrarColunas(depois);
  if (!depois.every((c) => c.existe) || !tabelaDetalhe.rows[0]?.t) {
    console.error('\nAlgumas colunas continuam faltando. Verifique as permissoes do usuario (precisa de ALTER TABLE).');
    process.exit(1);
  }
  console.log('\nPronto. Migrations 0013 a 0016 aplicadas.');
} catch (error) {
  console.error(`Erro de conexao ou execucao (${error?.code || 'erro'}): ${error?.message || error}`);
  process.exit(1);
} finally {
  await client.end().catch(() => {});
}
