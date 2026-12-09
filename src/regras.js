// Constantes de negócio usadas pela aplicação.
// A validação dos dados (RNF01) fica no próprio banco: veja os CHECK,
// NOT NULL, FOREIGN KEY e triggers em sql/schema.sql.

export const CLASSIFICACOES = [0, 10, 12, 14, 16, 18]; // 0 = Livre
export const IDADE_MAX_INFANTIL = 10; // perfil infantil vê só Livre (0) ou até 10 anos
export const TIPOS = ['filme', 'serie', 'documentario', 'ao_vivo'];
export const MAX_PERFIS = 5;
