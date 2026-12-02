// Tela do atendente: chamar próximo, chamar novamente, iniciar e encerrar o atendimento.
import { useCallback, useEffect, useState } from 'react';
import { api, sessao } from '../services/api.js';
import Aviso from '../components/Aviso.jsx';
import EtiquetaTipo from '../components/EtiquetaTipo.jsx';
import usePolling from '../components/usePolling.js';

const minutos = (s) => `${Math.round(s / 60)} min`;

export default function Atendente() {
  const usuario = sessao.ler();
  const [guiche, setGuiche] = useState(() => Number(localStorage.getItem('nt_guiche')) || 1);
  const [senha, setSenha] = useState(null);
  const [erro, setErro] = useState('');
  const [recado, setRecado] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const { dados: fila, offline } = usePolling(api.fila, 4000);

  // Ao abrir a tela, recupera a senha que já estava em andamento com este atendente.
  useEffect(() => { api.atendimentoAtual().then(setSenha).catch(() => {}); }, []);
  useEffect(() => { localStorage.setItem('nt_guiche', String(guiche)); }, [guiche]);

  const executar = useCallback(async (fn, mensagem) => {
    setOcupado(true);
    setErro('');
    setRecado('');
    try {
      setSenha(await fn());
      setRecado(mensagem);
    } catch (e) {
      setErro(e.message);
    } finally {
      setOcupado(false);
    }
  }, []);

  const chamar = () => executar(() => api.chamar(Number(guiche)), 'Senha chamada. O áudio toca no painel.');
  const acao = (nome, mensagem) => executar(async () => {
    const atualizada = await api.acao(senha.id, nome);
    return ['ATENDIDA', 'NAO_COMPARECEU'].includes(atualizada.estado) ? null : atualizada;
  }, mensagem);

  const emChamada = senha && ['CHAMADA', 'CHAMADA_NOVAMENTE'].includes(senha.estado);
  const aguardando = fila?.aguardando;

  return (
    <div className="colunas">
      <div className="cartao">
        <h1>Atendimento</h1>
        <p className="vazio" style={{ fontStyle: 'normal' }}>{usuario?.nome}</p>

        <div className="linha">
          <div className="campo" style={{ maxWidth: 120 }}>
            <label htmlFor="guiche">Guichê</label>
            <input id="guiche" type="number" min="1" max="99" value={guiche}
              onChange={(e) => setGuiche(e.target.value)} disabled={Boolean(senha)} />
          </div>
          <div className="campo">
            <button onClick={chamar} disabled={ocupado || Boolean(senha)}>Chamar próximo</button>
          </div>
        </div>

        <Aviso>{erro}</Aviso>
        <Aviso tipo="ok">{recado}</Aviso>

        {senha ? (
          <div style={{ borderTop: '1px solid var(--borda)', paddingTop: 12 }}>
            <div className="numero-grande">{senha.numero}</div>
            <EtiquetaTipo tipo={senha.tipo} />
            <p><strong>Estado:</strong> {senha.estado}</p>
            <p className="vazio" style={{ fontStyle: 'normal', fontSize: '.86rem' }}>
              Simulação: cliente {senha.simulacao.comparece ? 'comparece' : 'NÃO comparece'} ·
              tempo previsto {minutos(senha.simulacao.duracao_segundos)}
            </p>
            <div className="linha">
              {emChamada && (
                <>
                  <button className="secundario" onClick={() => acao('chamar-novamente', 'Última chamada anunciada.')}
                    disabled={ocupado || senha.estado === 'CHAMADA_NOVAMENTE'}>Chamar novamente</button>
                  <button onClick={() => acao('iniciar', 'Atendimento iniciado.')} disabled={ocupado}>Iniciar atendimento</button>
                </>
              )}
              {senha.estado === 'CHAMADA_NOVAMENTE' && (
                <button className="secundario" onClick={() => acao('nao-compareceu', 'Senha marcada como não comparecimento.')}
                  disabled={ocupado}>Não compareceu</button>
              )}
              {senha.estado === 'EM_ATENDIMENTO' && (
                <button onClick={() => acao('encerrar', 'Atendimento encerrado.')} disabled={ocupado}>Encerrar atendimento</button>
              )}
            </div>
          </div>
        ) : (
          <p className="vazio">Nenhuma senha em andamento neste guichê.</p>
        )}
      </div>

      <div className="cartao">
        <h2>Senhas aguardando</h2>
        {offline && <div className="aviso atencao" role="alert">Sem conexão com o servidor. Tentando reconectar...</div>}
        {aguardando ? (
          <table>
            <thead><tr><th>Tipo</th><th>Na fila</th></tr></thead>
            <tbody>
              {['SP', 'SE', 'SG'].map((t) => (
                <tr key={t}><td><EtiquetaTipo tipo={t} /></td><td>{aguardando[t]}</td></tr>
              ))}
            </tbody>
          </table>
        ) : <p className="vazio">Carregando...</p>}
        <p className="vazio" style={{ fontSize: '.85rem' }}>
          A ordem segue SP → SE ou SG → SP. O sistema escolhe a senha; o guichê não escolhe o tipo.
        </p>
      </div>
    </div>
  );
}
