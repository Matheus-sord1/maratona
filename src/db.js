// Conexão com o PostgreSQL (driver "pg", com pool de conexões).
import pg from 'pg';

// numeric e bigint (avg, round, count) chegam como texto por padrão; aqui viram número.
pg.types.setTypeParser(1700, parseFloat); // numeric
pg.types.setTypeParser(20, Number); // bigint

export const BANCO = {
  host: process.env.BANCO_HOST || '127.0.0.1',
  port: Number(process.env.BANCO_PORTA || 5434),
  user: process.env.BANCO_USUARIO || 'maratona',
  password: process.env.BANCO_SENHA || 'maratona',
  database: process.env.BANCO_NOME || 'maratona',
};

let pool;

export function conectar() {
  pool ??= new pg.Pool({ ...BANCO, max: 10 });
  return pool;
}

export async function desconectar() {
  await pool?.end();
  pool = undefined;
}

/** Executa fn dentro de uma transação: BEGIN … COMMIT, ou ROLLBACK se der erro. */
export async function transacao(db, fn) {
  const cliente = await db.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await fn(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (e) {
    await cliente.query('ROLLBACK');
    throw e;
  } finally {
    cliente.release();
  }
}
