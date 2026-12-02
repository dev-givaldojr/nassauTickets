// Painel de chamadas: 5 últimas senhas chamadas (nunca a próxima) + áudio da chamada nova.
import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';
import usePolling from '../components/usePolling.js';
import { falarChamada } from '../services/audio.js';
import EtiquetaTipo from '../components/EtiquetaTipo.jsx';

export default function Painel() {
  const { dados, offline, carregando } = usePolling(api.painel, 2500);
  const [som, setSom] = useState(false); // navegadores só falam depois de um clique do usuário
  const ultimaFalada = useRef(null);
  const lista = dados || [];

  // Quando a senha do topo muda (ou vira 2ª chamada), anuncia em áudio.
  useEffect(() => {
    const topo = lista[0];
    if (!topo) return;
    const chave = `${topo.numero}:${topo.chamadas}`;
    if (ultimaFalada.current === null) { ultimaFalada.current = chave; return; } // não fala o histórico ao abrir
    if (chave !== ultimaFalada.current) {
      ultimaFalada.current = chave;
      if (som) falarChamada(topo);
    }
  }, [lista, som]);

  return (
    <div className="cartao">
      <div className="linha" style={{ justifyContent: 'space-between' }}>
        <h1>Painel de chamadas</h1>
        <button className={som ? 'secundario' : 'contorno'} onClick={() => setSom(!som)}>
          {som ? 'Áudio ligado' : 'Ligar áudio'}
        </button>
      </div>

      {offline && (
        <div className="aviso atencao" role="alert">
          Sistema temporariamente indisponível. As senhas abaixo podem estar desatualizadas — procure o atendimento.
        </div>
      )}

      {carregando && <p className="vazio">Carregando...</p>}
      {!carregando && lista.length === 0 && <p className="vazio">Nenhuma senha chamada até o momento.</p>}

      <ol style={{ listStyle: 'none', padding: 0, margin: 0 }} aria-live="polite">
        {lista.map((s, i) => (
          <li key={s.numero} style={{
            display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between',
            padding: i === 0 ? 18 : 12, marginBottom: 8, borderRadius: 10,
            border: i === 0 ? '3px solid var(--primaria)' : '1px solid var(--borda)',
            background: i === 0 ? '#f0f7ff' : '#fff',
          }}>
            <div>
              <div className="numero-grande" style={{ fontSize: i === 0 ? '2.1rem' : '1.3rem' }}>{s.numero}</div>
              <EtiquetaTipo tipo={s.tipo} />
              {s.chamadas >= 2 && <strong style={{ marginLeft: 8, color: 'var(--sp)' }}>Última chamada</strong>}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="vazio" style={{ fontStyle: 'normal' }}>Guichê</div>
              <div className="numero-grande" style={{ fontSize: i === 0 ? '2.1rem' : '1.3rem' }}>{s.guiche}</div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
