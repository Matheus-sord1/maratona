// Um comando só: sobe o PostgreSQL embutido, cria e popula o banco se estiver
// vazio e inicia o site em http://localhost:3000.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { iniciarBanco, pararAoSair } from '../src/banco-local.js';
import { BANCO, conectar, desconectar } from '../src/db.js';

const raiz = fileURLToPath(new URL('..', import.meta.url));

console.log('Iniciando PostgreSQL embutido…');
const servidor = await iniciarBanco();
pararAoSair(servidor);
console.log(`PostgreSQL ${servidor.jaLigado ? 'já estava ligado' : 'rodando'} em ${BANCO.host}:${BANCO.port} (banco "${BANCO.database}", usuário "${BANCO.user}")`);

const { rows: [{ existe }] } = await conectar().query(`SELECT to_regclass('public.contas') IS NOT NULL AS existe`);
await desconectar();

if (!existe) {
  console.log('Banco vazio: criando tabelas e gerando os dados…');
  for (const script of ['setup', 'seed']) {
    const r = spawnSync(process.execPath, [`scripts/${script}.js`], { cwd: raiz, stdio: 'inherit', env: process.env });
    if (r.status !== 0) {
      servidor.parar();
      process.exit(r.status ?? 1);
    }
  }
}

await import('../server.js');
