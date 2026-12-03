// Testes automáticos da API. Rode com: npm test
process.env.DB_FILE = ':memory:';
process.env.HORARIO_LIVRE = 'true';

const test = require('node:test');
const assert = require('node:assert/strict');
const { app, db, descartar } = require('./server');

let servidor, base;
const tokens = {};

async function pedir(metodo, url, { token, corpo } = {}) {
  const r = await fetch(`${base}/api${url}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  return { status: r.status, dados: await r.json() };
}
const login = async (email) => (await pedir('POST', '/login', { corpo: { email, senha: 'senha123' } })).dados.token;
const emitir = async (tipo) => (await pedir('POST', '/senhas', { corpo: { tipo } })).dados;
const chamar = (g, token = tokens.a1) => pedir('POST', '/chamar', { token, corpo: { guiche: g } });
const atender = async (token, id) => {
  await pedir('POST', `/senhas/${id}/iniciar`, { token });
  return pedir('POST', `/senhas/${id}/encerrar`, { token });
};

test.before(async () => {
  servidor = app.listen(0);
  base = `http://127.0.0.1:${servidor.address().port}`;
  tokens.a1 = await login('atendente1@lab.local');
  tokens.a2 = await login('atendente2@lab.local');
  tokens.gestor = await login('gestor@lab.local');
});
test.after(() => servidor.close());

test('numeração YYMMDD-PPSQ (SQ com 3 dígitos) e fluxo completo', async () => {
  const s = await emitir('SP');
  assert.match(s.numero, /^\d{6}-SP001$/);
  assert.equal(s.estado, 'AGUARDANDO');
  const c = await chamar(1);
  assert.equal(c.dados.estado, 'CHAMADA');
  assert.ok(c.dados.simulacao.duracao_segundos >= 600 && c.dados.simulacao.duracao_segundos <= 1200); // SP: 15 ± 5 min
  assert.equal((await pedir('POST', `/senhas/${s.id}/chamar-novamente`, { token: tokens.a1 })).dados.estado, 'CHAMADA_NOVAMENTE');
  assert.equal((await pedir('POST', `/senhas/${s.id}/iniciar`, { token: tokens.a1 })).dados.estado, 'EM_ATENDIMENTO');
  assert.equal((await pedir('POST', `/senhas/${s.id}/encerrar`, { token: tokens.a1 })).dados.estado, 'ATENDIDA');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM historico WHERE senha_id = ?').get(s.id).n, 6);
});

test('não deixa pular etapas', async () => {
  const s = await emitir('SG');
  assert.equal((await chamar(1)).dados.id, s.id);
  assert.equal((await pedir('POST', `/senhas/${s.id}/encerrar`, { token: tokens.a1 })).status, 409);
  assert.equal((await pedir('POST', `/senhas/${s.id}/nao-compareceu`, { token: tokens.a1 })).status, 409); // só após 2 chamadas
  await atender(tokens.a1, s.id);
});

test('alternância SP → SE|SG, com SE antes de SG', async () => {
  db.exec("UPDATE fila SET proximo = 'SP'");
  for (const t of ['SG', 'SG', 'SP', 'SP', 'SE']) await emitir(t);
  const ordem = [];
  for (let i = 0; i < 5; i += 1) {
    const c = await chamar(1);
    ordem.push(c.dados.numero.split('-')[1].slice(0, 2));
    await atender(tokens.a1, c.dados.id);
  }
  assert.deepEqual(ordem, ['SP', 'SE', 'SP', 'SG', 'SG']);
});

test('duas chamadas sem comparecer → NAO_COMPARECEU e segue a fila', async () => {
  const a = await emitir('SG'); const b = await emitir('SG');
  assert.equal((await chamar(1)).dados.id, a.id);
  await pedir('POST', `/senhas/${a.id}/chamar-novamente`, { token: tokens.a1 });
  assert.equal((await pedir('POST', `/senhas/${a.id}/nao-compareceu`, { token: tokens.a1 })).dados.estado, 'NAO_COMPARECEU');
  assert.equal((await chamar(1)).dados.id, b.id);
  await atender(tokens.a1, b.id);
});

test('CONCORRÊNCIA: guichês chamando juntos nunca recebem a mesma senha', async () => {
  for (let i = 0; i < 6; i += 1) await emitir('SG');
  const resp = await Promise.all([[1, tokens.a1], [2, tokens.a2], [3, tokens.gestor]].map(([g, token]) => chamar(g, token)));
  const numeros = resp.filter((r) => r.status === 200).map((r) => r.dados.numero);
  assert.equal(numeros.length, 3);
  assert.equal(new Set(numeros).size, 3);
  for (const [i, r] of resp.entries()) await atender([tokens.a1, tokens.a2, tokens.gestor][i], r.dados.id);
});

test('atendente não abre outra senha enquanto já tem atendimento ativo', async () => {
  await emitir('SG');
  await emitir('SG');
  const primeira = (await chamar(1, tokens.a1)).dados;
  assert.equal((await chamar(2, tokens.a1)).status, 409);
  assert.equal((await pedir('GET', '/atendimento/atual', { token: tokens.a1 })).dados.id, primeira.id);
  await atender(tokens.a1, primeira.id);
  const segunda = (await chamar(2, tokens.a1)).dados;
  assert.notEqual(segunda.id, primeira.id);
  await atender(tokens.a1, segunda.id);
});

test('emissões simultâneas geram sequência sem repetição', async () => {
  const todas = await Promise.all(Array.from({ length: 10 }, () => emitir('SE')));
  assert.equal(new Set(todas.map((t) => t.numero)).size, 10);
});

test('painel: no máximo 5, marca a última e traz dados para o áudio', async () => {
  const { dados } = await pedir('GET', '/painel');
  assert.ok(dados.length > 0 && dados.length <= 5);
  assert.equal(dados[0].ultima, true);
  assert.ok(Number.isInteger(dados[0].sequencia) && dados[0].guiche && dados[0].chamada_em);
});

test('"chamar novamente" aparece no painel como chamada 2', async () => {
  await emitir('SG');
  const c = await chamar(4);
  await pedir('POST', `/senhas/${c.dados.id}/chamar-novamente`, { token: tokens.a1 });
  const { dados } = await pedir('GET', '/painel');
  assert.equal(dados[0].numero, c.dados.numero);
  assert.equal(dados[0].chamadas, 2);
  await atender(tokens.a1, c.dados.id);
});

test('permissões: gestor também atende; atendente não vê relatório', async () => {
  assert.equal((await pedir('POST', '/chamar', { corpo: { guiche: 1 } })).status, 401);
  assert.equal((await pedir('GET', '/relatorio', { token: tokens.a1 })).status, 403);
  assert.equal((await pedir('GET', '/usuarios', { token: tokens.a1 })).status, 403);
  await emitir('SG');
  const c = await chamar(5, tokens.gestor);
  assert.equal(c.status, 200);
  await atender(tokens.gestor, c.dados.id);
});

test('entradas inválidas', async () => {
  assert.equal((await pedir('POST', '/senhas', { corpo: { tipo: 'XX' } })).status, 400);
  assert.equal((await pedir('POST', '/login', { corpo: { email: 'gestor@lab.local', senha: 'errada' } })).status, 401);
  assert.equal((await pedir('GET', '/relatorio?periodo=anual', { token: tokens.gestor })).status, 400);
  assert.equal((await pedir('POST', '/chamar', { token: tokens.a1, corpo: { guiche: 'x' } })).status, 400);
});

test('outro atendente não mexe na senha alheia', async () => {
  const s = await emitir('SG');
  await chamar(1);
  assert.equal((await pedir('POST', `/senhas/${s.id}/iniciar`, { token: tokens.a2 })).status, 403);
  await atender(tokens.a1, s.id);
});

test('relatórios diário e mensal, detalhado, TM, desempenho e auditoria', async () => {
  const g = tokens.gestor;
  const dia = (await pedir('GET', '/relatorio', { token: g })).dados;
  assert.ok(dia.geral.emitidas > 0 && dia.geral.atendidas > 0);
  assert.ok(dia.por_tipo.length >= 1);
  assert.ok('atendimento_segundos' in dia.tempo_medio.geral);
  assert.ok(dia.desempenho.por_guiche.length > 0);
  assert.equal((await pedir('GET', `/relatorio?periodo=mensal&data=${dia.de.slice(0, 7)}`, { token: g })).dados.geral.emitidas, dia.geral.emitidas);

  const det = (await pedir('GET', '/relatorio/detalhado', { token: g })).dados;
  const naoAtendida = det.find((s) => s.estado === 'NAO_COMPARECEU');
  assert.equal(naoAtendida.atendimento_em, null); // campos em branco quando não atendida
  assert.equal(naoAtendida.guiche, null);

  const aud = (await pedir('GET', '/relatorio/auditoria', { token: g })).dados;
  assert.ok(aud[0].atendente && aud[0].chamada1_em);
});

test('cadastro de atendentes pelo gestor', async () => {
  const g = tokens.gestor;
  const ok = await pedir('POST', '/usuarios', { token: g, corpo: { nome: 'Maria', email: 'maria@lab.local', senha: 'segura123' } });
  assert.equal(ok.status, 201);
  assert.equal((await pedir('POST', '/usuarios', { token: g, corpo: { nome: 'Maria', email: 'maria@lab.local', senha: 'segura123' } })).status, 409);
  assert.equal((await pedir('POST', '/usuarios', { token: g, corpo: { nome: 'X', email: 'x@lab.local', senha: 'fraca' } })).status, 400);
  assert.equal((await pedir('PATCH', `/usuarios/${ok.dados.id}`, { token: g, corpo: { ativo: false } })).status, 200);
  assert.equal((await pedir('POST', '/login', { corpo: { email: 'maria@lab.local', senha: 'segura123' } })).status, 401);
});

test('fim do expediente descarta senhas que não foram chamadas', async () => {
  const s = await emitir('SG');
  db.prepare('UPDATE senhas SET dia = ? WHERE id = ?').run('2020-01-01', s.id); // finge que é de outro dia
  descartar();
  assert.equal(db.prepare('SELECT descartada FROM senhas WHERE id = ?').get(s.id).descartada, 1);
});
