// Banco de dados (SQLite, já embutido no Node 22) + utilitários de senha.
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const db = new DatabaseSync(process.env.DB_FILE || path.join(__dirname, 'nassautickets.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
    senha_hash TEXT NOT NULL, perfil TEXT NOT NULL CHECK (perfil IN ('ATENDENTE','GESTOR')),
    ativo INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS senhas (
    id INTEGER PRIMARY KEY,
    numero TEXT NOT NULL UNIQUE,          -- YYMMDD-PPSQ  ex.: 261202-SP001
    tipo TEXT NOT NULL CHECK (tipo IN ('SP','SG','SE')),
    seq INTEGER NOT NULL,                 -- sequência por tipo, reinicia por dia
    dia TEXT NOT NULL,                    -- AAAA-MM-DD
    estado TEXT NOT NULL,
    guiche INTEGER, atendente_id INTEGER REFERENCES usuarios(id),
    emitida_em TEXT NOT NULL, chamada1_em TEXT, chamada2_em TEXT, inicio_em TEXT, fim_em TEXT,
    descartada INTEGER NOT NULL DEFAULT 0,
    sim_comparece INTEGER NOT NULL DEFAULT 1,   -- simulação: ~5% dos clientes não aparecem
    sim_duracao INTEGER NOT NULL DEFAULT 0,     -- simulação: tempo de atendimento (segundos)
    UNIQUE (dia, tipo, seq)
  );
  CREATE INDEX IF NOT EXISTS ix_senhas_fila ON senhas (dia, estado, tipo, id);
  CREATE TABLE IF NOT EXISTS historico (
    id INTEGER PRIMARY KEY, senha_id INTEGER NOT NULL REFERENCES senhas(id), de TEXT, para TEXT NOT NULL, em TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS fila (id INTEGER PRIMARY KEY CHECK (id = 1), proximo TEXT NOT NULL);  -- 'SP' ou 'OUTROS'
  INSERT OR IGNORE INTO fila (id, proximo) VALUES (1, 'SP');
`);

// Senhas de usuário nunca ficam em texto: guardamos sal + hash (scrypt).
function criarHash(senha) {
  const sal = crypto.randomBytes(16).toString('hex');
  return `${sal}:${crypto.scryptSync(senha, sal, 32).toString('hex')}`;
}
function confereHash(senha, hash) {
  const [sal, chave] = hash.split(':');
  return crypto.timingSafeEqual(Buffer.from(chave, 'hex'), crypto.scryptSync(senha, sal, 32));
}

// Usuários de teste (só na primeira execução). O gestor também é atendente (perfil adicional).
if (!db.prepare('SELECT 1 FROM usuarios').get()) {
  const senha = process.env.SEED_SENHA || 'senha123';
  const novo = db.prepare('INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES (?,?,?,?)');
  novo.run('Gestor', 'gestor@lab.local', criarHash(senha), 'GESTOR');
  novo.run('Atendente 1', 'atendente1@lab.local', criarHash(senha), 'ATENDENTE');
  novo.run('Atendente 2', 'atendente2@lab.local', criarHash(senha), 'ATENDENTE');
}

module.exports = { db, criarHash, confereHash };
