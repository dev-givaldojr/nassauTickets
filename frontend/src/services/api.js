// Comunicação com a API (fetch + JSON). O token fica no localStorage.
const BASE = import.meta.env.VITE_API_URL || '/api';

export const sessao = {
  ler: () => { try { return JSON.parse(localStorage.getItem('nt_sessao')) || null; } catch { return null; } },
  salvar: (s) => localStorage.setItem('nt_sessao', JSON.stringify(s)),
  limpar: () => localStorage.removeItem('nt_sessao'),
};

/** Erro com a mensagem vinda da API; `offline: true` quando o backend/banco não respondeu. */
export class ErroApi extends Error {
  constructor(mensagem, { status = 0, offline = false } = {}) {
    super(mensagem);
    this.status = status;
    this.offline = offline;
  }
}

async function pedir(metodo, caminho, corpo) {
  const s = sessao.ler();
  let resposta;
  try {
    resposta = await fetch(BASE + caminho, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(s?.token ? { Authorization: `Bearer ${s.token}` } : {}) },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    // Backend fora do ar: as telas mostram aviso e continuam tentando.
    throw new ErroApi('Sistema temporariamente indisponível. Tentando reconectar...', { offline: true });
  }
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    if (resposta.status === 401) sessao.limpar();
    throw new ErroApi(dados?.erro || 'Falha na comunicação com o servidor.', {
      status: resposta.status,
      offline: resposta.status >= 500,
    });
  }
  return dados;
}

export const api = {
  login: (email, senha) => pedir('POST', '/login', { email, senha }),
  logout: () => pedir('POST', '/logout'),
  emitirSenha: (tipo) => pedir('POST', '/senhas', { tipo }),
  painel: () => pedir('GET', '/painel'),
  fila: () => pedir('GET', '/fila'),
  atendimentoAtual: () => pedir('GET', '/atendimento/atual'),
  chamar: (guiche) => pedir('POST', '/chamar', { guiche }),
  acao: (id, acao) => pedir('POST', `/senhas/${id}/${acao}`),
  relatorio: (periodo, data) => pedir('GET', `/relatorio?periodo=${periodo}${data ? `&data=${data}` : ''}`),
  relatorioDetalhado: (periodo, data) => pedir('GET', `/relatorio/detalhado?periodo=${periodo}${data ? `&data=${data}` : ''}`),
  relatorioAuditoria: (periodo, data) => pedir('GET', `/relatorio/auditoria?periodo=${periodo}${data ? `&data=${data}` : ''}`),
  usuarios: () => pedir('GET', '/usuarios'),
  criarUsuario: (dados) => pedir('POST', '/usuarios', dados),
  alterarUsuario: (id, ativo) => pedir('PATCH', `/usuarios/${id}`, { ativo }),
};
