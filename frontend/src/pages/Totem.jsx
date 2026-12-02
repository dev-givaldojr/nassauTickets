// Tótem do cliente: emite senha sem login (anônimo).
import { useState } from 'react';
import { api } from '../services/api.js';
import Aviso from '../components/Aviso.jsx';
import EtiquetaTipo from '../components/EtiquetaTipo.jsx';

const TIPOS = [
  { tipo: 'SP', titulo: 'Atendimento prioritário', ajuda: 'Idosos, gestantes, pessoas com deficiência' },
  { tipo: 'SG', titulo: 'Atendimento geral', ajuda: 'Coleta e demais atendimentos' },
  { tipo: 'SE', titulo: 'Retirada de exames', ajuda: 'Apenas retirada de resultados' },
];

export default function Totem() {
  const [senha, setSenha] = useState(null);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function emitir(tipo) {
    setEnviando(true);
    setErro('');
    try {
      setSenha(await api.emitirSenha(tipo));
    } catch (e) {
      setSenha(null);
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="cartao">
      <h1>Retire sua senha</h1>
      <p className="vazio">Escolha o tipo de atendimento. Não é necessário informar dados pessoais.</p>

      <div className="colunas" style={{ marginTop: 16 }}>
        {TIPOS.map(({ tipo, titulo, ajuda }) => (
          <button key={tipo} onClick={() => emitir(tipo)} disabled={enviando}
            style={{ padding: 20, textAlign: 'left' }} aria-label={`Emitir senha ${titulo}`}>
            <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{tipo}</div>
            <div>{titulo}</div>
            <div style={{ fontSize: '.85rem', opacity: .85 }}>{ajuda}</div>
          </button>
        ))}
      </div>

      <Aviso>{erro}</Aviso>

      {senha && (
        <div className="aviso ok" role="status" style={{ marginTop: 16 }}>
          <div>Sua senha é</div>
          <div className="numero-grande">{senha.numero}</div>
          <div><EtiquetaTipo tipo={senha.tipo} /> — acompanhe o painel e dirija-se ao guichê indicado.</div>
        </div>
      )}
    </div>
  );
}
