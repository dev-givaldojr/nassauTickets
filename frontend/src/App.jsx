// Rotas e cabeçalho. O menu muda conforme o perfil de quem está logado.
import { useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { api, sessao } from './services/api.js';
import Protegida from './components/Protegida.jsx';
import Totem from './pages/Totem.jsx';
import Painel from './pages/Painel.jsx';
import Login from './pages/Login.jsx';
import Atendente from './pages/Atendente.jsx';
import Gestor from './pages/Gestor.jsx';

export default function App() {
  const [usuario, setUsuario] = useState(() => sessao.ler());

  async function sair() {
    try { await api.logout(); } catch { /* o token expira de qualquer forma */ }
    sessao.limpar();
    setUsuario(null);
  }

  const item = ({ isActive }) => (isActive ? 'ativo' : undefined);

  return (
    <>
      <header className="cabecalho">
        <strong>nassauTickets</strong>
        <nav>
          <NavLink to="/totem" className={item}>Tótem</NavLink>
          <NavLink to="/painel" className={item}>Painel</NavLink>
          {usuario && <NavLink to="/atendente" className={item}>Atendente</NavLink>}
          {usuario?.perfil === 'GESTOR' && <NavLink to="/gestor" className={item}>Gestor</NavLink>}
          {usuario
            ? <button className="contorno" onClick={sair}>Sair ({usuario.nome})</button>
            : <NavLink to="/login" className={item}>Entrar</NavLink>}
        </nav>
      </header>

      <main className="conteudo">
        <Routes>
          <Route path="/" element={<Navigate to="/totem" replace />} />
          <Route path="/totem" element={<Totem />} />
          <Route path="/painel" element={<Painel />} />
          <Route path="/login" element={<Login aoEntrar={setUsuario} />} />
          <Route path="/atendente" element={<Protegida><Atendente /></Protegida>} />
          <Route path="/gestor" element={<Protegida perfis={['GESTOR']}><Gestor /></Protegida>} />
          <Route path="*" element={<div className="cartao">Página não encontrada.</div>} />
        </Routes>
      </main>
    </>
  );
}
