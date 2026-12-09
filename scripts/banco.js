// Sobe só o PostgreSQL embutido e fica rodando (Ctrl+C para desligar).
// Útil para rodar npm run reset / banca / validar em outro terminal.
import { iniciarBanco, pararAoSair, DIR_DADOS } from '../src/banco-local.js';
import { BANCO } from '../src/db.js';

console.log('Iniciando PostgreSQL embutido…');
const servidor = await iniciarBanco();
pararAoSair(servidor);
console.log(`PostgreSQL ${servidor.jaLigado ? 'já estava ligado' : 'rodando'} em ${BANCO.host}:${BANCO.port}`);
console.log(`  banco: ${BANCO.database}   usuário: ${BANCO.user}   senha: ${BANCO.password}`);
console.log(`Dados salvos em ${DIR_DADOS}`);
console.log('Deixe este terminal aberto. Ctrl+C para desligar.');
