// Renderização condicional de rota: sem login vai para /login; sem o perfil certo, avisa.
import { Navigate } from 'react-router-dom';
import { sessao } from '../services/api.js';

export default function Protegida({ perfis, children }) {
  const s = sessao.ler();
  if (!s) return <Navigate to="/login" replace />;
  if (perfis && !perfis.includes(s.perfil)) {
    return <div className="cartao"><Aviso>Seu perfil ({s.perfil}) não tem acesso a esta tela.</Aviso></div>;
  }
  return children;
}

function Aviso({ children }) { return <div className="aviso erro" role="alert">{children}</div>; }
