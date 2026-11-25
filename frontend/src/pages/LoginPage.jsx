// --- [LoginPage.jsx] Exibe mensagem de sucesso por 2s e redireciona para /painel ---
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import './LoginPage.css';

// --- 5 Imagens distintas de galpoes, materiais de construcao e trabalhadores ---
const CAROUSEL_IMAGES = [
  {
    url: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1400&q=80',
    alt: 'Galpão logístico de armazenamento industrial',
  },
  {
    url: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=1400&q=80',
    alt: 'Trabalhadores em obra e movimentação de materiais',
  },
  {
    url: 'https://images.unsplash.com/photo-1553413077-190dd305871c?auto=format&fit=crop&w=1400&q=80',
    alt: 'Prateleiras industriais e pallets no estoque',
  },
  {
    url: 'https://images.unsplash.com/photo-1587293852726-70cdb56c2866?auto=format&fit=crop&w=1400&q=80',
    alt: 'Depósito de madeiras e insumos de construção',
  },
  {
    url: 'https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&w=1400&q=80',
    alt: 'Equipe técnica inspecionando estoque e operações',
  },
];

export default function LoginPage() {
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState(null); // { titulo, detalhe }
  const [usuarioLogado, setUsuarioLogado] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const [slideAtual, setSlideAtual] = useState(0);

  const navigate = useNavigate();
  const redirectTimerRef = useRef(null);

  // --- Limpa timer pendente se o componente desmontar ---
  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  // --- Transicao automatica do carrossel (5 imagens, sem bolinhas) ---
  useEffect(() => {
    const intervalo = setInterval(() => {
      setSlideAtual((prev) => (prev + 1) % CAROUSEL_IMAGES.length);
    }, 4500);

    return () => clearInterval(intervalo);
  }, []);

  // --- Autenticacao via API Node/Express ---
  async function handleSubmit(event) {
    event.preventDefault();
    setErro(null);
    setUsuarioLogado(null);
    setCarregando(true);

    if (redirectTimerRef.current) {
      clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }

    try {
      const resposta = await fetch('http://localhost:3000/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, senha }),
      });

      const dados = await resposta.json();

      if (!resposta.ok) {
        setErro({
          titulo: 'Erro de login',
          detalhe:
            dados.erro ||
            'Usuário ou senha inválidos. Procure a gerência para verificar seu acesso.',
        });
        setCarregando(false);
        return;
      }

      sessionStorage.setItem('usuarioLogado', JSON.stringify(dados.usuario));
      setUsuarioLogado(dados.usuario);

      // Mantém a mensagem de sucesso visível por 2 segundos antes de navegar para o painel
      redirectTimerRef.current = setTimeout(() => {
        navigate('/painel', { replace: true });
      }, 2000);
    } catch {
      setErro({
        titulo: 'Falha de conexão',
        detalhe:
          'Não foi possível conectar ao servidor. Verifique se o back-end está em execução.',
      });
      setCarregando(false);
    }
  }

  return (
    <div className="login-page">
      {/* Lado esquerdo: Carrossel em formato de seta com borda diagonal preta */}
      <section className="carousel-borda-preta" aria-label="Galeria do galpão e equipe">
        <div className="carousel-container">
          {CAROUSEL_IMAGES.map((imagem, indice) => (
            <div
              key={imagem.url}
              className={`carousel-slide ${indice === slideAtual ? 'ativo' : ''}`}
              style={{ backgroundImage: `url(${imagem.url})` }}
              role="img"
              aria-label={imagem.alt}
            />
          ))}
          <div className="carousel-pelicula" />
        </div>
      </section>

      {/* Lado direito: Fundo laranja com card branco centralizado */}
      <main className="painel-direito">
        <div className="login-card">
          <h1 className="marca-titulo">Company Storage</h1>

          <form onSubmit={handleSubmit} className="login-form">
            <div className="campo">
              <label htmlFor="login" className="sr-only">
                Usuário (Login)
              </label>
              <input
                id="login"
                type="text"
                placeholder="Usuário"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                autoComplete="username"
                required
                disabled={carregando || Boolean(usuarioLogado)}
              />
            </div>

            <div className="campo">
              <label htmlFor="senha" className="sr-only">
                Senha
              </label>
              <input
                id="senha"
                type="password"
                placeholder="Senha"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                autoComplete="current-password"
                required
                disabled={carregando || Boolean(usuarioLogado)}
              />
            </div>

            <button
              type="submit"
              className="btn-entrar"
              disabled={carregando || Boolean(usuarioLogado)}
            >
              {usuarioLogado ? 'Redirecionando...' : carregando ? 'Entrando...' : 'Entrar'}
            </button>
          </form>

          {erro && (
            <div className="alerta alerta-erro" role="alert">
              <strong>{erro.titulo}</strong>
              <div>{erro.detalhe}</div>
            </div>
          )}

          {usuarioLogado && (
            <div className="alerta alerta-sucesso">
              <strong>Bem-vindo(a), {usuarioLogado.nome}!</strong>
              <div>Perfil: <strong>{usuarioLogado.perfil}</strong></div>
            </div>
          )}

          <footer className="card-rodape">
            © 2026 Pietro Rodrigues. Todos os direitos reservados.
          </footer>
        </div>
      </main>
    </div>
  );
}
// --- Fim [LoginPage.jsx] ---