// PostgreSQL embutido no projeto (sem Docker e sem instalar nada).
// O pacote embedded-postgres traz os executáveis oficiais do PostgreSQL 18;
// aqui usamos o initdb e o pg_ctl (as ferramentas oficiais) para criar,
// ligar e desligar o servidor. Os dados ficam em ./.dados/postgres.
import pg from 'pg';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BANCO } from './db.js';

export const DIR_DADOS = fileURLToPath(new URL('../.dados/postgres', import.meta.url));
const LOG = fileURLToPath(new URL('../.dados/postgres.log', import.meta.url));

async function executaveis() {
  const so = { win32: 'windows', darwin: 'darwin', linux: 'linux' }[process.platform];
  return import(`@embedded-postgres/${so}-${process.arch}`); // { initdb, pg_ctl, postgres }
}

const rodar = (exe, args) => spawnSync(exe, args, { stdio: 'ignore' }).status === 0;

async function aceitaConexao() {
  const c = new pg.Client({ ...BANCO, database: 'postgres', connectionTimeoutMillis: 5000 });
  try {
    await c.connect();
    await c.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    await c.end().catch(() => {});
  }
}

/** Liga o PostgreSQL (ou reaproveita um que já esteja ligado e funcionando). */
export async function iniciarBanco() {
  const { initdb, pg_ctl: pgCtl } = await executaveis();
  const primeiraVez = !existsSync(join(DIR_DADOS, 'PG_VERSION'));

  if (primeiraVez) {
    // cria a pasta de dados com o usuário e a senha do projeto
    const arquivoSenha = join(tmpdir(), `maratona-senha-${process.pid}`);
    writeFileSync(arquivoSenha, `${BANCO.password}\n`);
    const ok = rodar(initdb, [
      '-D', DIR_DADOS, '-U', BANCO.user, `--pwfile=${arquivoSenha}`, '--auth=scram-sha-256',
      '--encoding=UTF8', '--locale=C', '--locale-provider=icu', '--icu-locale=pt-BR',
    ]);
    unlinkSync(arquivoSenha);
    if (!ok) throw new Error('Falha ao criar a pasta de dados do PostgreSQL (initdb).');
  }

  let jaLigado = false;
  if (rodar(pgCtl, ['status', '-D', DIR_DADOS])) {
    if (await aceitaConexao()) jaLigado = true; // outro terminal (npm run banco) já ligou
    else {
      // sobrou de uma execução fechada à força e não atende mais: desliga para ligar de novo
      rodar(pgCtl, ['stop', '-D', DIR_DADOS, '-m', 'fast', '-w', '-t', '20']) ||
        rodar(pgCtl, ['stop', '-D', DIR_DADOS, '-m', 'immediate', '-w']);
    }
  }

  if (!jaLigado) {
    const ok = rodar(pgCtl, ['start', '-D', DIR_DADOS, '-w', '-t', '90', '-l', LOG, '-o', `-p ${BANCO.port}`]);
    if (!ok) {
      const fim = existsSync(LOG) ? readFileSync(LOG, 'utf8').trim().split('\n').slice(-3).join('\n') : '';
      throw new Error(
        `Não foi possível iniciar o PostgreSQL na porta ${BANCO.port}.\n${fim}\n` +
        `Se a porta estiver ocupada, use outra:  $env:BANCO_PORTA=5435; npm run dev`,
      );
    }
  }

  if (primeiraVez) {
    const cliente = new pg.Client({ ...BANCO, database: 'postgres' });
    await cliente.connect();
    await cliente.query(`CREATE DATABASE ${BANCO.database}`);
    await cliente.end();
  }

  return {
    jaLigado,
    // só desliga o servidor que este processo ligou
    parar: () => jaLigado || rodar(pgCtl, ['stop', '-D', DIR_DADOS, '-m', 'fast', '-w']),
  };
}

/** Desliga o banco com segurança ao apertar Ctrl+C ou fechar a janela (os dados são mantidos). */
export function pararAoSair(servidor) {
  let parando = false;
  const parar = () => {
    if (parando) return;
    parando = true;
    console.log('\nDesligando o PostgreSQL…');
    servidor.parar();
    process.exit(0);
  };
  for (const sinal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(sinal, parar);
}
