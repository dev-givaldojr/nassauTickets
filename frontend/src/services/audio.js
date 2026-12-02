// Áudio das chamadas, com a voz do próprio navegador (Web Speech API).
// Fala a prioridade, o sequencial e o guichê. Na segunda chamada começa com "Última chamada".
const NOMES = { SP: 'senha prioritária', SG: 'senha geral', SE: 'senha de retirada de exames' };

export function falarChamada({ tipo, sequencia, guiche, chamadas }) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  const texto = `${chamadas >= 2 ? 'Última chamada. ' : ''}${NOMES[tipo] || 'senha'}, número ${sequencia}, guichê ${guiche}.`;
  const fala = new SpeechSynthesisUtterance(texto);
  fala.lang = 'pt-BR';
  fala.rate = 0.95;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(fala);
}
