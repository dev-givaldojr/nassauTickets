const NOMES = { SP: 'Prioritária', SG: 'Geral', SE: 'Exames' };

export default function EtiquetaTipo({ tipo }) {
  return <span className={`etiqueta ${tipo}`}>{tipo} · {NOMES[tipo] || tipo}</span>;
}
