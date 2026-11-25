// --- [PainelPage.jsx] Tabela com ITEM (nome), CODIGO, DATA e QUANTIDADE ---
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import './PainelPage.css';

const API_ITENS = 'http://localhost:3000/api/itens';

const FORM_INICIAL = {
  id_categoria: '1',
  codigo: '',
  nome: '',
  descricao: '',
  unidade_medida: 'un',
  estoque_minimo: '0',
  estoque_maximo: '0',
};

function formatarDataHora(valor) {
  if (!valor) return '—';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return String(valor);
  return data
    .toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
    .replace(',', ' -');
}

function formatarDataSimples(valor) {
  if (!valor) return '—';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return String(valor);
  return data.toLocaleDateString('pt-BR');
}

export default function PainelPage() {
  const navigate = useNavigate();

  const [usuario] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('usuarioLogado') || 'null');
    } catch {
      return null;
    }
  });

  const [itens, setItens] = useState([]);
  const [itemSelecionadoId, setItemSelecionadoId] = useState(null);
  const [busca, setBusca] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const [menuAberto, setMenuAberto] = useState(false);
  const [secaoAtiva, setSecaoAtiva] = useState('ESTOQUE');

  const [modalAberto, setModalAberto] = useState(false);
  const [idEditando, setIdEditando] = useState(null);
  const [form, setForm] = useState(FORM_INICIAL);

  const [itemParaApagar, setItemParaApagar] = useState(null);
  const [apagando, setApagando] = useState(false);

  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!usuario) {
      navigate('/login', { replace: true });
    }
  }, [usuario, navigate]);

  const carregarItens = useCallback(async (termoBusca = '') => {
    setCarregando(true);
    setErro('');

    try {
      const url = termoBusca.trim()
        ? `${API_ITENS}?busca=${encodeURIComponent(termoBusca.trim())}`
        : API_ITENS;

      const resposta = await fetch(url);
      const dados = await resposta.json();

      if (!resposta.ok) {
        setErro(dados.erro || 'Não foi possível carregar os itens.');
        return;
      }

      const lista = Array.isArray(dados) ? dados : [];
      setItens(lista);

      setItemSelecionadoId((atual) => {
        if (lista.length === 0) return null;
        const aindaExiste = lista.some((item) => item.id_item === atual);
        return aindaExiste ? atual : lista[0].id_item;
      });
    } catch {
      setErro('Erro ao conectar com o servidor em http://localhost:3000.');
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (usuario) {
      carregarItens(busca);
    }
  }, [usuario, busca, carregarItens]);

  function handleLogout() {
    sessionStorage.removeItem('usuarioLogado');
    navigate('/login', { replace: true });
  }

  function abrirNovoItem() {
    setErro('');
    setMensagem('');
    setIdEditando(null);
    setForm(FORM_INICIAL);
    setModalAberto(true);
  }

  function abrirEditarItem(item) {
    setErro('');
    setMensagem('');
    setIdEditando(item.id_item);
    setForm({
      id_categoria: String(item.id_categoria ?? '1'),
      codigo: item.codigo ?? '',
      nome: item.nome ?? '',
      descricao: item.descricao ?? '',
      unidade_medida: item.unidade_medida ?? 'un',
      estoque_minimo: String(item.estoque_minimo ?? '0'),
      estoque_maximo: String(item.estoque_maximo ?? '0'),
    });
    setModalAberto(true);
  }

  function fecharModal() {
    setModalAberto(false);
    setIdEditando(null);
    setForm(FORM_INICIAL);
  }

  function handleChangeForm(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSalvarItem(e) {
    e.preventDefault();
    setErro('');
    setMensagem('');
    setSalvando(true);

    const payload = {
      id_categoria: Number(form.id_categoria),
      codigo: form.codigo.trim(),
      nome: form.nome.trim(),
      descricao: form.descricao.trim() || null,
      unidade_medida: form.unidade_medida.trim(),
      estoque_minimo: Number(form.estoque_minimo),
      estoque_maximo: Number(form.estoque_maximo),
      id_usuario: usuario?.id_usuario ?? null,
    };

    try {
      const url = idEditando ? `${API_ITENS}/${idEditando}` : API_ITENS;
      const method = idEditando ? 'PUT' : 'POST';

      const resposta = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const dados = await resposta.json();

      if (!resposta.ok) {
        setErro(dados.erro || 'Não foi possível salvar o item.');
        return;
      }

      setMensagem(
        dados.mensagem ||
          (idEditando ? 'Item atualizado com sucesso.' : 'Item cadastrado com sucesso.')
      );
      fecharModal();
      await carregarItens(busca);
    } catch {
      setErro('Erro de conexão ao salvar o item.');
    } finally {
      setSalvando(false);
    }
  }

  function solicitarConfirmacaoApagar(item) {
    if (!item) return;
    setErro('');
    setMensagem('');
    setItemParaApagar(item);
  }

  function fecharModalApagar() {
    if (apagando) return;
    setItemParaApagar(null);
  }

  async function confirmarApagarItem() {
    if (!itemParaApagar) return;

    setErro('');
    setMensagem('');
    setApagando(true);

    try {
      const resposta = await fetch(`${API_ITENS}/${itemParaApagar.id_item}`, {
        method: 'DELETE',
        headers: {
          'x-user-id': String(usuario?.id_usuario ?? ''),
        },
      });

      const dados = await resposta.json();

      if (!resposta.ok) {
        setErro(dados.erro || 'Não foi possível apagar o item.');
        return;
      }

      setMensagem(dados.mensagem || 'Item apagado com sucesso.');
      setItemParaApagar(null);
      await carregarItens(busca);
    } catch {
      setErro('Erro de conexão ao apagar o item.');
    } finally {
      setApagando(false);
    }
  }

  function handleMovimentarClick(item) {
    if (!item) return;
    setErro('');
    setMensagem(
      `Seleção atual: ${item.codigo} (${item.nome}). A rota de movimentação de estoque será implementada na próxima etapa.`
    );
  }

  function selecionarOpcaoMenu(opcao) {
    setSecaoAtiva(opcao);
    setMenuAberto(false);
    if (opcao !== 'ESTOQUE') {
      setMensagem(`Seção "${opcao}" em construção — foco atual no estoque e CRUD de itens.`);
    }
  }

  if (!usuario) return null;

  const itemSelecionado =
    itens.find((item) => item.id_item === itemSelecionadoId) || null;

  const opcoesMenu = [
    'CONFIGURAÇÕES',
    'DASHBOARD',
    'NOVO USUÁRIO',
    'ALERTAS',
    'MENSAGENS',
    'AJUDA',
  ];

  return (
    <div className="wire-page">
      {/* Barra superior laranja conforme wireframe */}
      <header className="wire-topbar">
        <div className="wire-search-box">
          <input
            type="search"
            className="wire-search-input"
            placeholder="Ex.: Chapa de Aço"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar item"
          />
        </div>

        <div className="wire-topbar-actions">
          <button
            type="button"
            className="wire-btn-novo"
            onClick={abrirNovoItem}
          >
            Cadastrar item novo +
          </button>

          <button
            type="button"
            className="wire-btn-menu"
            onClick={() => setMenuAberto((prev) => !prev)}
            aria-label="Abrir painel de controle"
            aria-expanded={menuAberto}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </header>

      {(erro || mensagem || secaoAtiva !== 'ESTOQUE') && (
        <div className="wire-feedback-bar">
          {erro && <div className="wire-alerta wire-erro">{erro}</div>}
          {mensagem && <div className="wire-alerta wire-info">{mensagem}</div>}
          {secaoAtiva !== 'ESTOQUE' && (
            <div className="wire-alerta wire-aviso">
              <span>Visualizando: <strong>{secaoAtiva}</strong></span>
              <button
                type="button"
                className="wire-link-voltar"
                onClick={() => {
                  setSecaoAtiva('ESTOQUE');
                  setMensagem('');
                }}
              >
                Voltar para itens
              </button>
            </div>
          )}
        </div>
      )}

      {/* Área principal dividida em Tabela (esquerda) e Detalhes (direita) */}
      <main className="wire-main">
        <section className="wire-table-panel" aria-label="Lista de itens">
          <div className="wire-table-scroll">
            <table className="wire-table">
              <thead>
                <tr>
                  <th>ITEM</th>
                  <th>CÓDIGO</th>
                  <th>DATA</th>
                  <th>QUANTIDADE</th>
                </tr>
              </thead>
              <tbody>
                {carregando ? (
                  <tr>
                    <td colSpan={4} className="wire-td-vazio">
                      Carregando itens...
                    </td>
                  </tr>
                ) : itens.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="wire-td-vazio">
                      Nenhum item encontrado.
                    </td>
                  </tr>
                ) : (
                  itens.map((item) => {
                    const selecionado = item.id_item === itemSelecionado?.id_item;
                    const qtd = Number(item.saldo_atual ?? 0);

                    return (
                      <tr
                        key={item.id_item}
                        className={selecionado ? 'wire-row-ativa' : ''}
                        onClick={() => setItemSelecionadoId(item.id_item)}
                      >
                        <td className="wire-td-item">{item.nome}</td>
                        <td className="wire-td-codigo">{item.codigo}</td>
                        <td>{formatarDataHora(item.data_cadastro)}</td>
                        <td>
                          {qtd} {String(item.unidade_medida || 'UN').toUpperCase()}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="wire-detail-panel" aria-label="Detalhes do item selecionado">
          {itemSelecionado ? (
            <div className="wire-detail-card">
              <div className="wire-item-thumb">
                <span>//</span>
                <strong>IMAGEM DO ITEM</strong>
              </div>

              <dl className="wire-specs">
                <div className="wire-spec-row">
                  <dt>Nome:</dt>
                  <dd>{itemSelecionado.nome}</dd>
                </div>
                <div className="wire-spec-row">
                  <dt>Código:</dt>
                  <dd>{itemSelecionado.codigo}</dd>
                </div>
                <div className="wire-spec-row">
                  <dt>Quantidade em estoque:</dt>
                  <dd>
                    {Number(itemSelecionado.saldo_atual ?? 0)}{' '}
                    {String(itemSelecionado.unidade_medida || 'UN').toUpperCase()}
                  </dd>
                </div>
                <div className="wire-spec-row">
                  <dt>Estoque mín. / máx.:</dt>
                  <dd>
                    {Number(itemSelecionado.estoque_minimo ?? 0)} /{' '}
                    {Number(itemSelecionado.estoque_maximo ?? 0)}
                  </dd>
                </div>
                <div className="wire-spec-row">
                  <dt>Data de cadastro:</dt>
                  <dd>{formatarDataSimples(itemSelecionado.data_cadastro)}</dd>
                </div>
                <div className="wire-spec-row">
                  <dt>Responsável:</dt>
                  <dd>{usuario.login}</dd>
                </div>
              </dl>

              <div className="wire-detail-actions">
                <button
                  type="button"
                  className="wire-btn-movimentar"
                  onClick={() => handleMovimentarClick(itemSelecionado)}
                >
                  Movimentar
                </button>
                <button
                  type="button"
                  className="wire-btn-editar"
                  onClick={() => abrirEditarItem(itemSelecionado)}
                >
                  Editar
                </button>
                <button
                  type="button"
                  className="wire-btn-apagar"
                  onClick={() => solicitarConfirmacaoApagar(itemSelecionado)}
                >
                  Apagar
                </button>
              </div>
            </div>
          ) : (
            <div className="wire-detail-vazio">
              Selecione um item na tabela para ver os detalhes.
            </div>
          )}
        </aside>
      </main>

      {/* Menu hambúrguer retrátil "PAINEL DE CONTROLE" */}
      {menuAberto && (
        <div
          className="wire-drawer-backdrop"
          onClick={() => setMenuAberto(false)}
        >
          <nav
            className="wire-drawer"
            aria-label="Painel de Controle"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="wire-drawer-top">
              <button
                type="button"
                className="wire-btn-menu wire-btn-menu-escuro"
                onClick={() => setMenuAberto(false)}
                aria-label="Fechar painel de controle"
              >
                <span />
                <span />
                <span />
              </button>
            </div>

            <h2 className="wire-drawer-titulo">PAINEL DE CONTROLE</h2>

            <ul className="wire-drawer-lista">
              {opcoesMenu.map((opcao) => (
                <li key={opcao}>
                  <button
                    type="button"
                    className={`wire-drawer-item ${
                      secaoAtiva === opcao ? 'ativo' : ''
                    }`}
                    onClick={() => selecionarOpcaoMenu(opcao)}
                  >
                    {opcao}
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  className="wire-drawer-item sair"
                  onClick={handleLogout}
                >
                  SAIR ({usuario.login})
                </button>
              </li>
            </ul>
          </nav>
        </div>
      )}

      {/* Modal para Cadastrar / Editar Item */}
      {modalAberto && (
        <div className="wire-modal-backdrop" onClick={fecharModal}>
          <div className="wire-modal" onClick={(e) => e.stopPropagation()}>
            <h3>{idEditando ? `Editar Item #${idEditando}` : 'Cadastrar Item Novo'}</h3>

            <form onSubmit={handleSalvarItem} className="wire-modal-form">
              <div className="wire-form-grid">
                <label>
                  Código *
                  <input
                    type="text"
                    name="codigo"
                    placeholder="Ex.: ITEM01"
                    value={form.codigo}
                    onChange={handleChangeForm}
                    required
                  />
                </label>

                <label>
                  Nome do Item *
                  <input
                    type="text"
                    name="nome"
                    placeholder="Ex.: Chapa de Aço"
                    value={form.nome}
                    onChange={handleChangeForm}
                    required
                  />
                </label>

                <label>
                  ID Categoria *
                  <input
                    type="number"
                    name="id_categoria"
                    min="1"
                    value={form.id_categoria}
                    onChange={handleChangeForm}
                    required
                  />
                </label>

                <label>
                  Unidade de Medida *
                  <input
                    type="text"
                    name="unidade_medida"
                    placeholder="Ex.: UN, KG, M3, SC"
                    value={form.unidade_medida}
                    onChange={handleChangeForm}
                    required
                  />
                </label>

                <label>
                  Estoque Mínimo
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    name="estoque_minimo"
                    value={form.estoque_minimo}
                    onChange={handleChangeForm}
                  />
                </label>

                <label>
                  Estoque Máximo
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    name="estoque_maximo"
                    value={form.estoque_maximo}
                    onChange={handleChangeForm}
                  />
                </label>
              </div>

              <label className="wire-campo-desc">
                Descrição
                <input
                  type="text"
                  name="descricao"
                  placeholder="Observações ou especificação do material"
                  value={form.descricao}
                  onChange={handleChangeForm}
                />
              </label>

              <div className="wire-modal-actions">
                <button
                  type="button"
                  className="wire-btn-cancelar"
                  onClick={fecharModal}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="wire-btn-salvar"
                  disabled={salvando}
                >
                  {salvando ? 'Salvando...' : idEditando ? 'Salvar Alterações' : 'Cadastrar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Confirmação para Apagar Item */}
      {itemParaApagar && (
        <div className="wire-modal-backdrop" onClick={fecharModalApagar}>
          <div
            className="wire-modal wire-modal-confirmar"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-confirmar-apagar"
          >
            <h3 id="titulo-confirmar-apagar">
              Confirmar Exclusão — Item #{itemParaApagar.id_item}
            </h3>

            <p className="wire-confirm-aviso">
              Tem certeza que deseja excluir? O item será removido do estoque ativo e
              seu saldo em estoque será zerado na operação.
            </p>

            <div className="wire-confirm-resumo">
              <div>
                <strong>Código:</strong> {itemParaApagar.codigo}
              </div>
              <div>
                <strong>Material:</strong> {itemParaApagar.nome}
              </div>
              <div>
                <strong>Saldo atual:</strong> {Number(itemParaApagar.saldo_atual ?? 0)}{' '}
                {String(itemParaApagar.unidade_medida || 'UN').toUpperCase()}
              </div>
            </div>

            <div className="wire-modal-actions">
              <button
                type="button"
                className="wire-btn-cancelar"
                onClick={fecharModalApagar}
                disabled={apagando}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="wire-btn-confirmar-apagar"
                onClick={confirmarApagarItem}
                disabled={apagando}
              >
                {apagando ? 'Apagando...' : 'Confirmar Exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
// --- Fim [PainelPage.jsx] ---