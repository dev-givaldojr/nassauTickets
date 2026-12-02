// Formulário de login (atendente ou gestor). Controlado por estado (useState).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, sessao } from '../services/api.js';
import Aviso from '../components/Aviso.jsx';

export default function Login({ aoEntrar }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const navegar = useNavigate();

  async function enviar(evento) {
    evento.preventDefault();
    setEnviando(true);
    setErro('');
    try {
      const s = await api.login(email.trim().toLowerCase(), senha);
      sessao.salvar(s);
      aoEntrar(s);
      navegar(s.perfil === 'GESTOR' ? '/gestor' : '/atendente');
    } catch (e) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="cartao" style={{ maxWidth: 420, margin: '0 auto' }}>
      <h1>Entrar</h1>
      <form onSubmit={enviar}>
        <div className="campo">
          <label htmlFor="email">E-mail</label>
          <input id="email" type="email" autoComplete="username" required
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="senha">Senha</label>
          <input id="senha" type="password" autoComplete="current-password" required
            value={senha} onChange={(e) => setSenha(e.target.value)} />
        </div>
        <Aviso>{erro}</Aviso>
        <button type="submit" disabled={enviando} style={{ width: '100%' }}>
          {enviando ? 'Entrando...' : 'Entrar'}
        </button>
      </form>
      <p className="vazio" style={{ marginTop: 12, fontSize: '.85rem' }}>
        Usuários de teste: gestor@lab.local e atendente1@lab.local (senha: senha123).
      </p>
    </div>
  );
}
