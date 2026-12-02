// Tela do gestor: relatórios (diário e mensal), auditoria e cadastro de atendentes.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api.js';
import Aviso from '../components/Aviso.jsx';
import EtiquetaTipo from '../components/EtiquetaTipo.jsx';

const seg = (v) => (v === null || v === undefined ? '—' : `${Math.round(v / 60)} min`);
const hora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR') : '—');
const pct = (v) => `${Math.round((v || 0) * 100)}%`;

export default function Gestor() {
  const [periodo, setPeriodo] = useState('diario');
  const [data, setData] = useState('');
  const [aba, setAba] = useState('resumo');
  const [resumo, setResumo] = useState(null);
  const [detalhado, setDetalhado] = useState([]);
  const [auditoria, setAuditoria] = useState([]);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const [r, d, a] = await Promise.all([
        api.relatorio(periodo, data || undefined),
        api.relatorioDetalhado(periodo, data || undefined),
        api.relatorioAuditoria(periodo, data || undefined),
      ]);
      setResumo(r); setDetalhado(d); setAuditoria(a);
    } catch (e) {
      setErro(e.message);
    }
  }, [periodo, data]);

  useEffect(() => { carregar(); }, [carregar]);

  return (
    <>
      <div className="cartao">
        <h1>Relatórios</h1>
        <div className="linha">
          <div className="campo" style={{ maxWidth: 170 }}>
            <label htmlFor="periodo">Período</label>
            <select id="periodo" value={periodo} onChange={(e) => { setPeriodo(e.target.value); setData(''); }}>
              <option value="diario">Diário</option>
              <option value="mensal">Mensal</option>
            </select>
          </div>
          <div className="campo" style={{ maxWidth: 200 }}>
            <label htmlFor="data">{periodo === 'diario' ? 'Dia' : 'Mês'}</label>
            <input id="data" type={periodo === 'diario' ? 'date' : 'month'} value={data} onChange={(e) => setData(e.target.value)} />
          </div>
          <div className="campo"><button onClick={carregar}>Atualizar</button></div>
        </div>
        <Aviso>{erro}</Aviso>
        <div className="linha">
          {[['resumo', 'Resumo e tempos'], ['detalhado', 'Detalhado'], ['auditoria', 'Auditoria'], ['usuarios', 'Atendentes']].map(([id, titulo]) => (
            <button key={id} className={aba === id ? '' : 'contorno'} onClick={() => setAba(id)}>{titulo}</button>
          ))}
        </div>
      </div>

      {aba === 'resumo' && resumo && <Resumo r={resumo} />}
      {aba === 'detalhado' && <Detalhado itens={detalhado} />}
      {aba === 'auditoria' && <Auditoria itens={auditoria} />}
      {aba === 'usuarios' && <Usuarios />}
    </>
  );
}

function Resumo({ r }) {
  return (
    <>
      <div className="cartao">
        <h2>Quantitativo ({r.de}{r.de !== r.ate ? ` a ${r.ate}` : ''})</h2>
        <table>
          <thead><tr><th>Tipo</th><th>Emitidas</th><th>Atendidas</th><th>Não compareceu</th><th>Descartadas</th></tr></thead>
          <tbody>
            {r.por_tipo.map((t) => (
              <tr key={t.tipo}>
                <td><EtiquetaTipo tipo={t.tipo} /></td>
                <td>{t.emitidas}</td><td>{t.atendidas}</td><td>{t.nao_compareceu}</td><td>{t.descartadas}</td>
              </tr>
            ))}
            <tr><th>Geral</th><th>{r.geral.emitidas}</th><th>{r.geral.atendidas}</th><th>{r.geral.nao_compareceu}</th><th>{r.geral.descartadas}</th></tr>
          </tbody>
        </table>
      </div>

      <div className="colunas">
        <div className="cartao">
          <h2>Tempo médio (TM)</h2>
          <table>
            <thead><tr><th>Tipo</th><th>Atendimento</th><th>Espera</th></tr></thead>
            <tbody>
              {r.tempo_medio.por_tipo.map((t) => (
                <tr key={t.tipo}><td><EtiquetaTipo tipo={t.tipo} /></td><td>{seg(t.atendimento_segundos)}</td><td>{seg(t.espera_segundos)}</td></tr>
              ))}
              <tr><th>Geral</th><th>{seg(r.tempo_medio.geral.atendimento_segundos)}</th><th>{seg(r.tempo_medio.geral.espera_segundos)}</th></tr>
            </tbody>
          </table>
        </div>

        <div className="cartao">
          <h2>Desempenho</h2>
          <p>Espera média: <strong>{seg(r.desempenho.espera_media_segundos)}</strong> · máxima: <strong>{seg(r.desempenho.espera_maxima_segundos)}</strong></p>
          <p>Taxa de atendimento: <strong>{pct(r.desempenho.taxa_atendimento)}</strong></p>
          <p>Não comparecimento: <strong>{pct(r.desempenho.taxa_nao_comparecimento)}</strong> · descarte: <strong>{pct(r.desempenho.taxa_descarte)}</strong></p>
          <h3 style={{ fontSize: '.95rem', marginTop: 12 }}>Por guichê</h3>
          <table>
            <thead><tr><th>Guichê</th><th>Atendente</th><th>Atendidas</th><th>TM</th></tr></thead>
            <tbody>
              {r.desempenho.por_guiche.map((g) => (
                <tr key={g.guiche}><td>{g.guiche}</td><td>{g.atendente || '—'}</td><td>{g.atendidas}</td><td>{seg(g.atendimento_segundos)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function Detalhado({ itens }) {
  return (
    <div className="cartao">
      <h2>Relatório detalhado das senhas</h2>
      {itens.length === 0 ? <p className="vazio">Nenhuma senha no período.</p> : (
        <div className="rolagem">
          <table>
            <thead><tr><th>Senha</th><th>Tipo</th><th>Estado</th><th>Emissão</th><th>Atendimento</th><th>Guichê</th></tr></thead>
            <tbody>
              {itens.map((s) => (
                <tr key={s.numero}>
                  <td>{s.numero}</td><td>{s.tipo}</td><td>{s.estado}</td>
                  <td>{hora(s.emitida_em)}</td><td>{hora(s.atendimento_em)}</td><td>{s.guiche ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="vazio" style={{ fontSize: '.85rem' }}>Senhas não atendidas ficam com atendimento e guichê em branco.</p>
    </div>
  );
}

function Auditoria({ itens }) {
  return (
    <div className="cartao">
      <h2>Auditoria</h2>
      {itens.length === 0 ? <p className="vazio">Nenhuma chamada no período.</p> : (
        <div className="rolagem">
          <table>
            <thead><tr><th>Atendente</th><th>Guichê</th><th>Senha</th><th>1ª chamada</th><th>2ª chamada</th><th>Início</th><th>Fim</th></tr></thead>
            <tbody>
              {itens.map((a) => (
                <tr key={a.senha}>
                  <td>{a.atendente || '—'}</td><td>{a.guiche}</td><td>{a.senha}</td>
                  <td>{hora(a.chamada1_em)}</td><td>{hora(a.chamada2_em)}</td><td>{hora(a.inicio_em)}</td><td>{hora(a.fim_em)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Usuarios() {
  const [lista, setLista] = useState([]);
  const [form, setForm] = useState({ nome: '', email: '', senha: '' });
  const [erro, setErro] = useState('');
  const [recado, setRecado] = useState('');

  const carregar = useCallback(() => { api.usuarios().then(setLista).catch((e) => setErro(e.message)); }, []);
  useEffect(carregar, [carregar]);

  async function criar(evento) {
    evento.preventDefault();
    setErro(''); setRecado('');
    try {
      await api.criarUsuario(form);
      setForm({ nome: '', email: '', senha: '' });
      setRecado('Atendente cadastrado.');
      carregar();
    } catch (e) { setErro(e.message); }
  }

  async function alternar(u) {
    setErro(''); setRecado('');
    try { await api.alterarUsuario(u.id, !u.ativo); carregar(); } catch (e) { setErro(e.message); }
  }

  return (
    <div className="colunas">
      <div className="cartao">
        <h2>Atendentes</h2>
        <table>
          <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Situação</th><th /></tr></thead>
          <tbody>
            {lista.map((u) => (
              <tr key={u.id}>
                <td>{u.nome}</td><td>{u.email}</td><td>{u.perfil}</td>
                <td>{u.ativo ? 'Ativo' : 'Inativo'}</td>
                <td><button className="contorno" onClick={() => alternar(u)}>{u.ativo ? 'Desativar' : 'Ativar'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cartao">
        <h2>Cadastrar atendente</h2>
        <form onSubmit={criar}>
          <div className="campo">
            <label htmlFor="nome">Nome</label>
            <input id="nome" required value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
          </div>
          <div className="campo">
            <label htmlFor="novoEmail">E-mail</label>
            <input id="novoEmail" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="campo">
            <label htmlFor="novaSenha">Senha (8+ caracteres, com letra e número)</label>
            <input id="novaSenha" type="password" required value={form.senha} onChange={(e) => setForm({ ...form, senha: e.target.value })} />
          </div>
          <Aviso>{erro}</Aviso>
          <Aviso tipo="ok">{recado}</Aviso>
          <button type="submit">Cadastrar</button>
        </form>
      </div>
    </div>
  );
}
