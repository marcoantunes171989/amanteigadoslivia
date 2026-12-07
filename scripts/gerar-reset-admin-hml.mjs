import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import readline from 'node:readline';
import { stdin as input, stdout as output } from 'node:process';
import { hashPassword, passwordPolicyError } from '../backend/src/password.js';

const DEBUG_LOG = 'C:\\AmanteigadosLivia\\admin-recovery-hml.debug.log';

function debug(message) {
  appendFileSync(DEBUG_LOG, `${new Date().toISOString()} ${message}\n`, 'utf8');
}

const EXPECTED_REF = 'ywlzswyepcawcgkllwlu';
const EXPECTED_PROJECT = 'amanteigados-livia-homolog';
const SUPER_ADMIN_EMAIL = 'marcoantunes171989@gmail.com';
const ADMIN_EMAIL_EXISTENTE = 'amanteigadoslivia@gmail.com';
const ADMIN_EMAIL_ALTERNATIVO = 'amanteigadodoslivia@gmail.com';
const SQL_PATH = 'C:\\AmanteigadosLivia\\admin-recovery-hml.sql';
const STATUS_PATH = 'C:\\AmanteigadosLivia\\admin-recovery-hml.status.json';
const HML_ORIGIN = 'https://amanteigados-livia-homolog.vercel.app';

function sqlString(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function askVisible(rl, question) {
  return new Promise((resolve) => rl.question(question, resolve));
}

function askHidden(question) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
      const rl = readline.createInterface({ input, output });
      rl.question(question, (answer) => {
        rl.close();
        resolve(answer);
      });
      return;
    }
    output.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = (char) => {
      if (char === '\u0003') process.exit(1);
      if (char === '\n' || char === '\r') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        output.write('\n');
        resolve(value);
        return;
      }
      if (char === '\u0008' || char === '\u007f') {
        if (value.length) {
          value = value.slice(0, -1);
          output.write('\b \b');
        }
        return;
      }
      value += char;
      output.write('*');
    };
    stdin.on('data', onData);
  });
}

async function askNewPassword(label) {
  while (true) {
    const senha = await askHidden(`${label}: `);
    const policyError = passwordPolicyError(senha);
    if (policyError) {
      console.error(policyError);
      continue;
    }
    const senha2 = await askHidden('Confirmar: ');
    if (senha !== senha2) {
      console.error('Confirmacao divergente.');
      continue;
    }
    return senha;
  }
}

function cookieHeaderFromResponse(response) {
  const cookies = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [response.headers.get('set-cookie')].filter(Boolean);
  return cookies
    .map((item) => String(item).split(';')[0].trim())
    .filter(Boolean)
    .join('; ');
}

async function requestJson(url, { method = 'GET', cookie = '', body } = {}) {
  const headers = { Accept: 'application/json' };
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }
  return {
    status: response.status,
    payload,
    cookie: cookieHeaderFromResponse(response) || cookie,
  };
}

async function writeStatus(status) {
  const safe = {
    ambiente: 'HOMOLOG',
    projeto: EXPECTED_PROJECT,
    ref: EXPECTED_REF,
    sql_path: SQL_PATH,
    psql_utilizado: false,
    senha_postgresql_utilizada: false,
    ...status,
  };
  await writeFile(STATUS_PATH, `${JSON.stringify(safe, null, 2)}\n`, 'utf8');
}

function buildSql({
  resetSuperAdmin,
  superHash,
  superSalt,
  adminEmail,
  adminNome,
  adminId,
  adminHash,
  adminSalt,
}) {
  const superEmailSql = sqlString(SUPER_ADMIN_EMAIL);
  const adminEmailSql = sqlString(adminEmail);
  const adminNomeSql = sqlString(adminNome);
  const adminIdSql = sqlString(adminId);
  const superHashSql = resetSuperAdmin ? sqlString(superHash) : null;
  const superSaltSql = resetSuperAdmin ? sqlString(superSalt) : null;
  const adminHashSql = sqlString(adminHash);
  const adminSaltSql = sqlString(adminSalt);

  const superBlock = resetSuperAdmin
    ? `DO $super$
DECLARE
  v_id uuid;
  v_updated integer;
  v_protected integer;
BEGIN
  SELECT id_usuario_admin
    INTO v_id
    FROM app.tab_usuario_admin
   WHERE lower(email_usuario) = lower(${superEmailSql});

  IF v_id IS NOT NULL THEN
    UPDATE app.tab_usuario_admin
       SET senha_hash = ${superHashSql},
           senha_salt = ${superSaltSql},
           perfil_usuario = 'SUPER_ADMIN',
           ativo = true,
           protegido = true,
           data_atualizacao = now()
     WHERE id_usuario_admin = v_id
       AND lower(email_usuario) = lower(${superEmailSql});
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated <> 1 THEN
      RAISE EXCEPTION 'SUPER_ADMIN update row_count=% (esperado 1)', v_updated;
    END IF;
  ELSE
    SELECT count(*)
      INTO v_protected
      FROM app.tab_usuario_admin
     WHERE protegido = true
       AND perfil_usuario = 'SUPER_ADMIN';
    IF v_protected > 0 THEN
      RAISE EXCEPTION 'SUPER_ADMIN protegido ja existe; recusa criar segundo';
    END IF;
    INSERT INTO app.tab_usuario_admin (
      id_usuario_admin, nome_usuario, email_usuario, senha_hash, senha_salt,
      perfil_usuario, ativo, protegido
    ) VALUES (
      ${sqlString(randomUUID())},
      'Marco Antunes',
      ${superEmailSql},
      ${superHashSql},
      ${superSaltSql},
      'SUPER_ADMIN',
      true,
      true
    );
  END IF;
END;
$super$;`
    : `DO $super_keep$
DECLARE
  v_id uuid;
  v_updated integer;
BEGIN
  SELECT id_usuario_admin
    INTO v_id
    FROM app.tab_usuario_admin
   WHERE lower(email_usuario) = lower(${superEmailSql});
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'SUPER_ADMIN % nao encontrado e redefinicao de senha foi recusada', ${superEmailSql};
  END IF;
  UPDATE app.tab_usuario_admin
     SET perfil_usuario = 'SUPER_ADMIN',
         ativo = true,
         protegido = true,
         data_atualizacao = now()
   WHERE id_usuario_admin = v_id;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> 1 THEN
    RAISE EXCEPTION 'SUPER_ADMIN keep row_count=% (esperado 1)', v_updated;
  END IF;
END;
$super_keep$;`;

  return `-- AMANTEIGADOS LIVIA - RECUPERACAO ACESSOS ADMIN HML
-- Ambiente: HOMOLOGACAO somente
-- Projeto esperado: ${EXPECTED_PROJECT}
-- Ref esperado: ${EXPECTED_REF}
-- Este arquivo NAO contem senha em texto puro.
-- Execute UMA VEZ no SQL Editor deste projeto.
-- Nao alterar outras tabelas.

BEGIN;

DO $guards$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'app') THEN
    RAISE EXCEPTION 'schema app ausente';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = 'app'
       AND table_name = 'tab_usuario_admin'
       AND column_name = 'protegido'
  ) THEN
    RAISE EXCEPTION 'coluna protegido ausente; migration 0005 nao aplicada';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM app.schema_migrations
     WHERE migration_id = '0005_criar_super_admin_protegido'
  ) THEN
    RAISE EXCEPTION 'migration 0005 ausente no ledger';
  END IF;
END;
$guards$;

${superBlock}

DO $admin$
DECLARE
  v_id uuid;
  v_updated integer;
BEGIN
  SELECT id_usuario_admin
    INTO v_id
    FROM app.tab_usuario_admin
   WHERE lower(email_usuario) = lower(${adminEmailSql});

  IF v_id IS NOT NULL THEN
    UPDATE app.tab_usuario_admin
       SET senha_hash = ${adminHashSql},
           senha_salt = ${adminSaltSql},
           perfil_usuario = 'ADMIN',
           ativo = true,
           protegido = false,
           data_atualizacao = now()
     WHERE id_usuario_admin = v_id;
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated <> 1 THEN
      RAISE EXCEPTION 'ADMIN update row_count=% (esperado 1)', v_updated;
    END IF;
  ELSE
    INSERT INTO app.tab_usuario_admin (
      id_usuario_admin, nome_usuario, email_usuario, senha_hash, senha_salt,
      perfil_usuario, ativo, protegido
    ) VALUES (
      ${adminIdSql},
      ${adminNomeSql},
      ${adminEmailSql},
      ${adminHashSql},
      ${adminSaltSql},
      'ADMIN',
      true,
      false
    );
  END IF;
END;
$admin$;

SELECT
  nome_usuario,
  email_usuario,
  perfil_usuario,
  ativo,
  protegido
FROM app.tab_usuario_admin
WHERE lower(email_usuario) IN (lower(${superEmailSql}), lower(${adminEmailSql}))
ORDER BY perfil_usuario, email_usuario;

COMMIT;
`;
}

async function testAccount(label, email, senha) {
  const login = await requestJson(`${HML_ORIGIN}/api/admin/login`, {
    method: 'POST',
    body: { email, senha },
  });
  const cookie = login.cookie;
  let sessao = { status: null };
  let catalogo = { status: null };
  let logout = { status: null };
  if (login.status === 200 && cookie) {
    sessao = await requestJson(`${HML_ORIGIN}/api/admin/sessao`, { cookie });
    catalogo = await requestJson(`${HML_ORIGIN}/api/admin/catalogo`, { cookie });
    logout = await requestJson(`${HML_ORIGIN}/api/admin/logout`, { method: 'POST', cookie });
  }
  console.log(`${label} login HTTP ${login.status}`);
  console.log(`${label} sessao HTTP ${sessao.status ?? 'N/A'}`);
  console.log(`${label} catalogo HTTP ${catalogo.status ?? 'N/A'}`);
  return {
    login: login.status,
    sessao: sessao.status,
    catalogo: catalogo.status,
    logout: logout.status,
    perfil: login.payload?.usuario?.perfil_usuario || null,
    protegido: login.payload?.usuario?.protegido === true,
  };
}

async function main() {
  debug(`start tty=${Boolean(process.stdin.isTTY)} pid=${process.pid}`);
  if (process.platform === 'win32') {
    process.title = 'AMANTEIGADOS LIVIA - RECUPERAR ACESSOS HML';
  }

  console.log('AMANTEIGADOS LIVIA - RECUPERAR ACESSOS HML');
  console.log(`Projeto esperado: ${EXPECTED_PROJECT}`);
  console.log(`Ref esperado: ${EXPECTED_REF}`);
  console.log('Ambiente: HOMOLOG. PROD nao sera alterado.');
  console.log('Este script NAO conecta ao PostgreSQL e NAO pede senha do banco.');
  console.log('');

  const rl = readline.createInterface({ input, output });
  const confirm = (await askVisible(rl, 'CONFIRMACAO DO AMBIENTE: digite HOMOLOG: ')).trim();
  debug(`confirm_len=${confirm.length}`);
  if (confirm !== 'HOMOLOG') {
    rl.close();
    console.error('FAIL');
    console.error('Confirmacao invalida. Nenhuma alteracao foi feita.');
    process.exitCode = 1;
    return;
  }
  debug('confirm_ok');

  console.log('');
  console.log(`SUPER_ADMIN esperado: ${SUPER_ADMIN_EMAIL}`);
  let resetSuper = '';
  while (!['S', 'N', 'SIM', 'NAO', 'NÃO'].includes(resetSuper)) {
    resetSuper = (await askVisible(rl, 'Deseja redefinir a senha do SUPER_ADMIN? S/N: ')).trim().toUpperCase();
  }
  const resetSuperAdmin = resetSuper === 'S' || resetSuper === 'SIM';
  let superHashed = null;
  if (resetSuperAdmin) {
    const superSenha = await askNewPassword('Nova senha');
    superHashed = await hashPassword(superSenha);
  }

  console.log('');
  console.log('Qual email deve ser a conta ADMIN oficial?');
  console.log(`1 - ${ADMIN_EMAIL_EXISTENTE}`);
  console.log(`2 - ${ADMIN_EMAIL_ALTERNATIVO}`);
  console.log('3 - informar outro email');
  let choice = '';
  while (!['1', '2', '3'].includes(choice)) {
    choice = (await askVisible(rl, 'Escolha 1, 2 ou 3: ')).trim();
  }
  let adminEmail = ADMIN_EMAIL_EXISTENTE;
  if (choice === '2') adminEmail = ADMIN_EMAIL_ALTERNATIVO;
  if (choice === '3') {
    adminEmail = '';
    while (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
      adminEmail = (await askVisible(rl, 'Informe o e-mail administrativo: ')).trim().toLowerCase();
    }
  } else {
    adminEmail = adminEmail.toLowerCase();
  }
  if (adminEmail === SUPER_ADMIN_EMAIL.toLowerCase()) {
    rl.close();
    console.error('FAIL');
    console.error('O email ADMIN nao pode coincidir com o SUPER_ADMIN.');
    process.exitCode = 1;
    return;
  }

  let adminNome = (await askVisible(rl, 'Nome da conta ADMIN (usado so se a conta ainda nao existir): ')).trim();
  if (!adminNome) adminNome = 'Administrador Amanteigados';

  const adminSenha = await askNewPassword('Nova senha');
  const adminHashed = await hashPassword(adminSenha);
  const adminId = randomUUID();

  const sql = buildSql({
    resetSuperAdmin,
    superHash: superHashed?.senha_hash,
    superSalt: superHashed?.senha_salt,
    adminEmail,
    adminNome,
    adminId,
    adminHash: adminHashed.senha_hash,
    adminSalt: adminHashed.senha_salt,
  });

  await writeFile(SQL_PATH, sql, { encoding: 'utf8', flag: 'w' });
  await writeStatus({
    fase: 'sql_gerado',
    super_admin: {
      email: SUPER_ADMIN_EMAIL,
      perfil: 'SUPER_ADMIN',
      ativo: true,
      protegido: true,
      senha_redefinida: resetSuperAdmin ? 'SIM' : 'NAO',
    },
    admin: {
      email: adminEmail,
      perfil: 'ADMIN',
      ativo: true,
      protegido: false,
      senha_redefinida_ou_criada: 'SIM',
    },
  });

  console.log('');
  console.log('SQL temporario gerado (hash/salt apenas no arquivo local).');
  console.log('');
  console.log('Abra Supabase > amanteigados-livia-homolog > SQL Editor');
  console.log('Abra o arquivo:');
  console.log(SQL_PATH);
  console.log('Cole o conteudo no SQL Editor');
  console.log('Confirme visualmente que o projeto e:');
  console.log('amanteigados-livia-homolog');
  console.log(`ref ${EXPECTED_REF}`);
  console.log('Execute uma unica vez.');
  console.log('');
  await askVisible(rl, 'Quando o SQL Editor retornar sucesso, pressione Enter: ');

  console.log('');
  console.log('Testando SUPER_ADMIN em HML...');
  const superLoginSenha = await askHidden('Senha SUPER_ADMIN para teste de login: ');
  const superResult = await testAccount('SUPER_ADMIN', SUPER_ADMIN_EMAIL, superLoginSenha);

  console.log('');
  console.log('Testando ADMIN em HML...');
  const adminLoginSenha = await askHidden('Senha ADMIN para teste de login: ');
  const adminResult = await testAccount('ADMIN', adminEmail, adminLoginSenha);

  await writeStatus({
    fase: 'http_testado',
    super_admin: {
      email: SUPER_ADMIN_EMAIL,
      perfil: 'SUPER_ADMIN',
      ativo: true,
      protegido: true,
      senha_redefinida: resetSuperAdmin ? 'SIM' : 'NAO',
      login_http: superResult.login,
      sessao_http: superResult.sessao,
      catalogo_http: superResult.catalogo,
    },
    admin: {
      email: adminEmail,
      perfil: 'ADMIN',
      ativo: true,
      protegido: false,
      senha_redefinida_ou_criada: 'SIM',
      login_http: adminResult.login,
      sessao_http: adminResult.sessao,
      catalogo_http: adminResult.catalogo,
    },
  });

  rl.close();
  const ok = superResult.login === 200
    && superResult.sessao === 200
    && superResult.catalogo === 200
    && adminResult.login === 200
    && adminResult.sessao === 200
    && adminResult.catalogo === 200;
  console.log('');
  console.log(ok ? 'PASS - testes HTTP HML concluidos' : 'FAIL - algum teste HTTP HML nao retornou 200');
  console.log('Nenhuma senha, hash ou salt foi impresso.');
  process.exitCode = ok ? 0 : 1;
}

main().catch((error) => {
  debug(`fatal ${error?.message || 'erro'}`);
  console.error('FAIL');
  console.error(error?.message || 'erro');
  process.exitCode = 1;
});
