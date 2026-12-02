// Consultas dos relatórios (diário e mensal).
const { db } = require('./banco');

class ErroPeriodo extends Error {}

/** diario → data=AAAA-MM-DD ; mensal → data=AAAA-MM */
function periodo(tipo = 'diario', data, hoje) {
  if (tipo === 'diario') {
    const d = data || hoje;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new ErroPeriodo('Para periodo=diario use data=AAAA-MM-DD.');
    return { periodo: tipo, de: d, ate: d };
  }
  if (tipo === 'mensal') {
    const m = data || hoje.slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new ErroPeriodo('Para periodo=mensal use data=AAAA-MM.');
    return { periodo: tipo, de: `${m}-01`, ate: `${m}-31` };
  }
  throw new ErroPeriodo('periodo deve ser diario ou mensal.');
}

const CONTAGENS = `COUNT(*) AS emitidas,
  COALESCE(SUM(estado = 'ATENDIDA'), 0) AS atendidas,
  COALESCE(SUM(estado = 'NAO_COMPARECEU'), 0) AS nao_compareceu,
  COALESCE(SUM(descartada), 0) AS descartadas`;
const ESPERA = '(julianday(chamada1_em) - julianday(emitida_em)) * 86400';
const SERVICO = '(julianday(fim_em) - julianday(inicio_em)) * 86400';
const taxa = (a, b) => (b ? Math.round((a / b) * 1000) / 1000 : 0);

function resumo(p) {
  const geral = db.prepare(`SELECT ${CONTAGENS} FROM senhas WHERE dia BETWEEN ? AND ?`).get(p.de, p.ate);
  const porTipo = db.prepare(`SELECT tipo, ${CONTAGENS} FROM senhas WHERE dia BETWEEN ? AND ? GROUP BY tipo ORDER BY CASE tipo WHEN 'SP' THEN 1 WHEN 'SE' THEN 2 ELSE 3 END`).all(p.de, p.ate);
  const tempo = db.prepare(`
    SELECT tipo, COUNT(*) AS atendidas, ROUND(AVG(${SERVICO})) AS atendimento_segundos, ROUND(AVG(${ESPERA})) AS espera_segundos
    FROM senhas WHERE dia BETWEEN ? AND ? AND estado = 'ATENDIDA' GROUP BY tipo`).all(p.de, p.ate);
  const tempoGeral = db.prepare(`
    SELECT ROUND(AVG(${SERVICO})) AS atendimento_segundos, ROUND(AVG(${ESPERA})) AS espera_segundos
    FROM senhas WHERE dia BETWEEN ? AND ? AND estado = 'ATENDIDA'`).get(p.de, p.ate);
  const d = db.prepare(`
    SELECT COALESCE(SUM(chamada1_em IS NOT NULL), 0) AS chamadas, ROUND(MAX(${ESPERA})) AS espera_maxima
    FROM senhas WHERE dia BETWEEN ? AND ?`).get(p.de, p.ate);
  const porGuiche = db.prepare(`
    SELECT s.guiche, u.nome AS atendente, COALESCE(SUM(s.estado = 'ATENDIDA'), 0) AS atendidas,
           COALESCE(SUM(s.estado = 'NAO_COMPARECEU'), 0) AS nao_compareceu,
           ROUND(AVG((julianday(s.fim_em) - julianday(s.inicio_em)) * 86400)) AS atendimento_segundos
    FROM senhas s LEFT JOIN usuarios u ON u.id = s.atendente_id
    WHERE s.dia BETWEEN ? AND ? AND s.guiche IS NOT NULL GROUP BY s.guiche, u.nome ORDER BY s.guiche`).all(p.de, p.ate);
  return {
    ...p, geral, por_tipo: porTipo,
    tempo_medio: { geral: tempoGeral, por_tipo: tempo },
    desempenho: {
      espera_media_segundos: tempoGeral.espera_segundos,
      espera_maxima_segundos: d.espera_maxima,
      taxa_atendimento: taxa(geral.atendidas, geral.emitidas),
      taxa_nao_comparecimento: taxa(geral.nao_compareceu, d.chamadas),
      taxa_descarte: taxa(geral.descartadas, geral.emitidas),
      por_guiche: porGuiche,
    },
  };
}

// Atendimento (data/hora e guichê) só aparece para senhas atendidas; nas demais fica em branco.
function detalhado(p) {
  return db.prepare(`
    SELECT numero, tipo, estado, emitida_em,
           CASE WHEN estado = 'ATENDIDA' THEN inicio_em END AS atendimento_em,
           CASE WHEN estado = 'ATENDIDA' THEN guiche END AS guiche
    FROM senhas WHERE dia BETWEEN ? AND ? ORDER BY id LIMIT 2000`).all(p.de, p.ate);
}

function auditoria(p) {
  return db.prepare(`
    SELECT u.nome AS atendente, s.guiche, s.numero AS senha, s.estado,
           s.chamada1_em, s.chamada2_em, s.inicio_em, s.fim_em
    FROM senhas s LEFT JOIN usuarios u ON u.id = s.atendente_id
    WHERE s.dia BETWEEN ? AND ? AND s.chamada1_em IS NOT NULL ORDER BY s.chamada1_em, s.id LIMIT 2000`).all(p.de, p.ate);
}

module.exports = { periodo, resumo, detalhado, auditoria, ErroPeriodo };
