// ============================================================
//  nassauTickets - API (Node 22 + Express + SQLite)
//  Leia de cima para baixo. Banco em banco.js, relatórios em relatorios.js.
// ============================================================
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const { db, criarHash, confereHash } = require('./banco');
const relatorios = require('./relatorios');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '20kb' }));
app.use((req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' }); next(); });

// ---------- 1. REGRAS ----------
// Máquina de estados: de cada estado, para quais se pode ir.
const TRANSICOES = {
  EMITIDA: ['AGUARDANDO'],
  AGUARDANDO: ['CHAMADA'],
  CHAMADA: ['CHAMADA_NOVAMENTE', 'EM_ATENDIMENTO'],
  CHAMADA_NOVAMENTE: ['EM_ATENDIMENTO', 'NAO_COMPARECEU'], // não comparecer só vale após 2 chamadas
  EM_ATENDIMENTO: ['ATENDIDA'],
  ATENDIDA: [],
  NAO_COMPARECEU: [],
};
const ATIVOS = ['CHAMADA', 'CHAMADA_NOVAMENTE', 'EM_ATENDIMENTO'];

class Erro extends Error { constructor(status, msg) { super(msg); this.status = status; } }

const agora = () => new Date().toISOString();
function partes() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Recife', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) };
}
const hoje = () => partes().dia;

// Expediente 07h-17h. Para demonstrar fora do horário: HORARIO_LIVRE=true
const horarioLivre = () => process.env.HORARIO_LIVRE === 'true';
function exigirExpediente() {
  if (horarioLivre()) return;
  const { hora } = partes();
  if (hora < 7 || hora >= 17) throw new Erro(403, 'Fora do expediente (07h às 17h).');
}

// Simulação do tempo de atendimento (TM) e dos ~5% de clientes que não comparecem.
function sortearDuracao(tipo) {
  const entre = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  if (tipo === 'SP') return entre(10 * 60, 20 * 60); // 15 min ± 5
  if (tipo === 'SG') return entre(2 * 60, 8 * 60); // 5 min ± 3
  return Math.random() < 0.95 ? 60 : 300; // SE: 1 min (95%) ou 5 min (5%)
}

const buscar = (id) => db.prepare('SELECT * FROM senhas WHERE id = ?').get(id);

// Muda o estado de uma senha, recusando caminhos inválidos, e anota no histórico.
function mudarEstado(senha, para, campos = {}) {
  if (!TRANSICOES[senha.estado].includes(para)) throw new Erro(409, `Não é possível ir de ${senha.estado} para ${para}.`);
  const colunas = Object.keys(campos); // sempre definido no nosso código, nunca pelo cliente
  db.prepare(`UPDATE senhas SET estado = ?${colunas.map((c) => `, ${c} = ?`).join('')} WHERE id = ?`).run(para, ...colunas.map((c) => campos[c]), senha.id);
  db.prepare('INSERT INTO historico (senha_id, de, para, em) VALUES (?,?,?,?)').run(senha.id, senha.estado, para, agora());
}

// "Tudo ou nada". BEGIN IMMEDIATE trava o banco para escrita: se dois atendentes chamam juntos,
// o segundo espera o primeiro terminar e então recebe a PRÓXIMA senha (nunca a mesma).
function transacao(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

const publica = (s) => ({ id: s.id, numero: s.numero, tipo: s.tipo, estado: s.estado, emitida_em: s.emitida_em });
const paraAtendente = (s) => ({
  id: s.id, numero: s.numero, tipo: s.tipo, seq: s.seq, estado: s.estado, guiche: s.guiche,
  chamada1_em: s.chamada1_em, chamada2_em: s.chamada2_em, inicio_em: s.inicio_em, fim_em: s.fim_em,
  simulacao: { comparece: Boolean(s.sim_comparece), duracao_segundos: s.sim_duracao },
});

// ---------- 2. LOGIN ----------
const sessoes = new Map(); // token -> { id, nome, perfil, exp }
const falhas = new Map(); // ip -> { n, desde }  (limite de tentativas)
const ATENDENTES = ['ATENDENTE', 'GESTOR']; // o gestor também é atendente (perfil adicional)

function exigir(perfis) {
  return (req, res, next) => {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    const u = sessoes.get(token);
    if (!u || u.exp < Date.now()) { sessoes.delete(token); throw new Erro(401, 'Faça login primeiro.'); }
    if (perfis && !perfis.includes(u.perfil)) throw new Erro(403, 'Seu perfil não tem permissão para isto.');
    req.usuario = u;
    next();
  };
}

const api = express.Router();

api.post('/login', (req, res) => {
  const f = falhas.get(req.ip);
  if (f && Date.now() - f.desde < 60_000 && f.n >= 10) throw new Erro(429, 'Muitas tentativas. Aguarde um minuto.');
  const { email, senha } = req.body || {};
  const u = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(String(email || '').toLowerCase());
  if (!u || !u.ativo || !confereHash(String(senha || ''), u.senha_hash)) {
    const recente = f && Date.now() - f.desde < 60_000;
    falhas.set(req.ip, { n: recente ? f.n + 1 : 1, desde: recente ? f.desde : Date.now() });
    throw new Erro(401, 'E-mail ou senha inválidos.');
  }
  falhas.delete(req.ip);
  const token = crypto.randomBytes(24).toString('hex');
  sessoes.set(token, { id: u.id, nome: u.nome, perfil: u.perfil, exp: Date.now() + 8 * 3600_000 });
  res.json({ token, nome: u.nome, perfil: u.perfil });
});

api.post('/logout', exigir(), (req, res) => {
  sessoes.delete((req.headers.authorization || '').replace('Bearer ', ''));
  res.json({ ok: true });
});

// ---------- 3. TÓTEM E PAINEL (cliente anônimo - nenhum dado pessoal é coletado) ----------
api.post('/senhas', (req, res) => {
  const tipo = req.body && req.body.tipo;
  if (!['SP', 'SG', 'SE'].includes(tipo)) throw new Erro(400, 'tipo deve ser SP, SG ou SE.');
  exigirExpediente();
  const dia = hoje();
  const senha = transacao(() => {
    const { prox } = db.prepare('SELECT COALESCE(MAX(seq), 0) + 1 AS prox FROM senhas WHERE dia = ? AND tipo = ?').get(dia, tipo);
    const numero = `${dia.slice(2, 4)}${dia.slice(5, 7)}${dia.slice(8, 10)}-${tipo}${String(prox).padStart(3, '0')}`; // YYMMDD-PPSQ
    const r = db.prepare('INSERT INTO senhas (numero, tipo, seq, dia, estado, emitida_em, sim_comparece, sim_duracao) VALUES (?,?,?,?,?,?,?,?)')
      .run(numero, tipo, prox, dia, 'EMITIDA', agora(), Math.random() < 0.95 ? 1 : 0, sortearDuracao(tipo));
    db.prepare('INSERT INTO historico (senha_id, de, para, em) VALUES (?,?,?,?)').run(r.lastInsertRowid, null, 'EMITIDA', agora());
    mudarEstado(buscar(r.lastInsertRowid), 'AGUARDANDO');
    return buscar(r.lastInsertRowid);
  });
  res.status(201).json(publica(senha));
});

// Painel: as 5 últimas senhas chamadas. Nunca mostra a próxima.
api.get('/painel', (req, res) => {
  const lista = db.prepare(`
    SELECT numero, tipo, seq, guiche, chamada1_em, chamada2_em FROM senhas
    WHERE dia = ? AND chamada1_em IS NOT NULL
    ORDER BY COALESCE(chamada2_em, chamada1_em) DESC, id DESC LIMIT 5`).all(hoje());
  res.json(lista.map((s, i) => ({
    numero: s.numero, tipo: s.tipo, sequencia: s.seq, guiche: s.guiche,
    chamadas: s.chamada2_em ? 2 : 1, chamada_em: s.chamada2_em || s.chamada1_em, ultima: i === 0,
  })));
});

// ---------- 4. ATENDENTE ----------
api.get('/fila', exigir(ATENDENTES), (req, res) => {
  const linhas = db.prepare("SELECT tipo, COUNT(*) AS n FROM senhas WHERE dia = ? AND estado = 'AGUARDANDO' AND descartada = 0 GROUP BY tipo").all(hoje());
  const aguardando = { SP: 0, SE: 0, SG: 0 };
  linhas.forEach((l) => { aguardando[l.tipo] = l.n; });
  res.json({ aguardando });
});

// Senha em andamento deste atendente (para recuperar a tela após recarregar a página).
api.get('/atendimento/atual', exigir(ATENDENTES), (req, res) => {
  const s = db.prepare(`SELECT * FROM senhas WHERE dia = ? AND atendente_id = ? AND estado IN ('CHAMADA','CHAMADA_NOVAMENTE','EM_ATENDIMENTO') ORDER BY id DESC LIMIT 1`).get(hoje(), req.usuario.id);
  res.json(s ? paraAtendente(s) : null);
});

// CHAMAR PRÓXIMO: SP → (SE ou SG) → SP → ..., SE antes de SG, e pula filas vazias.
api.post('/chamar', exigir(ATENDENTES), (req, res) => {
  exigirExpediente();
  const guiche = Number(req.body && req.body.guiche);
  if (!Number.isInteger(guiche) || guiche < 1 || guiche > 99) throw new Erro(400, 'guiche deve ser um número de 1 a 99.');
  const dia = hoje();

  const senha = transacao(() => {
    const ocupado = db.prepare(`SELECT numero FROM senhas WHERE dia = ? AND guiche = ? AND estado IN (${ATIVOS.map(() => '?').join(',')})`).get(dia, guiche, ...ATIVOS);
    if (ocupado) throw new Erro(409, `O guichê ${guiche} ainda está com a senha ${ocupado.numero}.`);
    const atendimentoAtivo = db.prepare(`SELECT numero FROM senhas WHERE dia = ? AND atendente_id = ? AND estado IN (${ATIVOS.map(() => '?').join(',')})`).get(dia, req.usuario.id, ...ATIVOS);
    if (atendimentoAtivo) throw new Erro(409, `Você ainda está com a senha ${atendimentoAtivo.numero}.`);

    const { proximo } = db.prepare('SELECT proximo FROM fila WHERE id = 1').get();
    const ordem = proximo === 'SP' ? ['SP', 'SE', 'SG'] : ['SE', 'SG', 'SP'];
    let escolhida = null;
    for (const tipo of ordem) {
      escolhida = db.prepare("SELECT * FROM senhas WHERE dia = ? AND tipo = ? AND estado = 'AGUARDANDO' AND descartada = 0 ORDER BY id LIMIT 1").get(dia, tipo);
      if (escolhida) break;
    }
    if (!escolhida) throw new Erro(404, 'Não há senhas aguardando.');

    mudarEstado(escolhida, 'CHAMADA', { guiche, atendente_id: req.usuario.id, chamada1_em: agora() });
    db.prepare('UPDATE fila SET proximo = ? WHERE id = 1').run(escolhida.tipo === 'SP' ? 'OUTROS' : 'SP');
    return buscar(escolhida.id);
  });
  res.json(paraAtendente(senha));
});

const ACOES = {
  'chamar-novamente': { para: 'CHAMADA_NOVAMENTE', campo: 'chamada2_em', precisaExpediente: true },
  iniciar: { para: 'EM_ATENDIMENTO', campo: 'inicio_em' },
  encerrar: { para: 'ATENDIDA', campo: 'fim_em' }, // atendimento em curso pode terminar depois das 17h
  'nao-compareceu': { para: 'NAO_COMPARECEU', campo: 'fim_em' },
};
for (const [nome, acao] of Object.entries(ACOES)) {
  api.post(`/senhas/:id/${nome}`, exigir(ATENDENTES), (req, res) => {
    if (acao.precisaExpediente) exigirExpediente();
    const s = transacao(() => {
      const senha = buscar(Number(req.params.id));
      if (!senha) throw new Erro(404, 'Senha não encontrada.');
      if (senha.atendente_id !== req.usuario.id) throw new Erro(403, 'Esta senha está com outro atendente.');
      mudarEstado(senha, acao.para, { [acao.campo]: agora() });
      return buscar(senha.id);
    });
    res.json(paraAtendente(s));
  });
}

// ---------- 5. GESTOR: RELATÓRIOS E CADASTROS ----------
const GESTOR = ['GESTOR'];
function periodoDaRequisicao(req) {
  try { return relatorios.periodo(req.query.periodo, req.query.data && String(req.query.data), hoje()); } catch (e) {
    if (e instanceof relatorios.ErroPeriodo) throw new Erro(400, e.message);
    throw e;
  }
}
api.get('/relatorio', exigir(GESTOR), (req, res) => res.json(relatorios.resumo(periodoDaRequisicao(req))));
api.get('/relatorio/detalhado', exigir(GESTOR), (req, res) => res.json(relatorios.detalhado(periodoDaRequisicao(req))));
api.get('/relatorio/auditoria', exigir(GESTOR), (req, res) => res.json(relatorios.auditoria(periodoDaRequisicao(req))));

api.get('/usuarios', exigir(GESTOR), (req, res) => {
  res.json(db.prepare('SELECT id, nome, email, perfil, ativo FROM usuarios ORDER BY id').all().map((u) => ({ ...u, ativo: Boolean(u.ativo) })));
});
api.post('/usuarios', exigir(GESTOR), (req, res) => {
  const { nome, email, senha } = req.body || {};
  if (!nome || String(nome).trim().length < 2) throw new Erro(400, 'Informe o nome.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ''))) throw new Erro(400, 'E-mail inválido.');
  if (typeof senha !== 'string' || senha.length < 8 || !/\d/.test(senha) || !/[A-Za-z]/.test(senha)) {
    throw new Erro(400, 'A senha precisa ter 8+ caracteres, com letra e número.');
  }
  try {
    const r = db.prepare("INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES (?,?,?, 'ATENDENTE')").run(String(nome).trim(), String(email).toLowerCase(), criarHash(senha));
    res.status(201).json({ id: Number(r.lastInsertRowid), nome: String(nome).trim(), email: String(email).toLowerCase(), perfil: 'ATENDENTE', ativo: true });
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) throw new Erro(409, 'Já existe um usuário com este e-mail.');
    throw e;
  }
});
api.patch('/usuarios/:id', exigir(GESTOR), (req, res) => {
  const id = Number(req.params.id);
  if (typeof (req.body || {}).ativo !== 'boolean') throw new Erro(400, 'Informe ativo: true ou false.');
  if (id === req.usuario.id) throw new Erro(409, 'Você não pode desativar a si mesmo.');
  const r = db.prepare('UPDATE usuarios SET ativo = ? WHERE id = ?').run(req.body.ativo ? 1 : 0, id);
  if (!r.changes) throw new Erro(404, 'Usuário não encontrado.');
  res.json({ id, ativo: req.body.ativo });
});

api.use((req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));
app.use('/api', api);

// ---------- 6. FRONTEND PRONTO (opcional) ----------
// Se existir frontend/dist (npm run build), a própria API serve a aplicação: um único comando para demonstrar.
const dist = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, req, res, _next) => {
  if (err instanceof Erro) return res.status(err.status).json({ erro: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ erro: 'JSON inválido.' });
  console.error(err);
  res.status(500).json({ erro: 'Erro interno.' });
});

// ---------- 7. FIM DO EXPEDIENTE: descarta quem não foi chamado ----------
function descartar() {
  const { dia, hora } = partes();
  db.prepare("UPDATE senhas SET descartada = 1 WHERE estado = 'AGUARDANDO' AND descartada = 0 AND (dia < ? OR (dia = ? AND ? >= 17))")
    .run(dia, dia, horarioLivre() ? 0 : hora);
}

if (require.main === module) {
  descartar();
  setInterval(descartar, 60_000);
  const porta = process.env.PORT || 3000;
  app.listen(porta, () => console.log(`nassauTickets API em http://localhost:${porta}`));
}
module.exports = { app, db, descartar };
