// Mensagem de erro, sucesso ou atenção. Usa role="alert" para leitores de tela (acessibilidade).
export default function Aviso({ tipo = 'erro', children }) {
  if (!children) return null;
  return <div className={`aviso ${tipo}`} role="alert">{children}</div>;
}
