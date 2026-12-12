// --- [PainelPage.jsx] Tabela com ITEM (nome), CODIGO, DATA e QUANTIDADE ---
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import './PainelPage.css';

const API_ITENS = 'http://localhost:3000/api/itens';
const API_CATEGORIAS = 'http://localhost:3000/api/categorias';
const API_MOVIMENTACOES = 'http://localhost:3000/api/movimentacoes';
const TAMANHO_MAX_FOTO_BYTES = 2 * 1024 * 1024;

const UNIDADES_MEDIDA = [
  { valor: 'UN', label: 'UN (Unidade)' },
  { valor: 'CX', label: 'CX (Caixa)' },
  { valor: 'KG', label: 'KG (Quilograma)' },
  { valor: 'M', label: 'M (Metro)' },
  { valor: 'M²', label: 'M² (Metros Quadrados)' },
  { valor: 'M³', label: 'M³ (Metros Cúbicos)' },
  { valor: 'L', label: 'L (Litro)' },
  { valor: 'PCT', label: 'PCT (Pacote)' },
  { valor: 'SC', label: 'SC (Saco)' },
];

const FORM_INICIAL = {
  id_categoria: '',
  codigo: '',
  nome: '',
  descricao: '',
  imagem_url: '',
  unidade_medida: 'UN',
  estoque_minimo: '0',
  estoque_maximo: '0',
};

const MOVIMENTACAO_INICIAL = {
  tipo_movimentacao: 'ENTRADA',
  motivo: 'COMPRA',
  quantidade: '',
  observacao: '',
  tipo_cliente: '',
  cliente_nome_razao: '',
  cliente_documento: '',
  cliente_email: '',
  cliente_telefone: '',
};

// Avalia status de estoque para destaque visual e aviso na tabela/movimentacao
function avaliarStatusEstoque(saldoAtual, estoqueMinimo, estoqueMaximo) {
  const saldo = Number(saldoAtual ?? 0);
  const minimo = Number(estoqueMinimo ?? 0);
  const maximo = Number(estoqueMaximo ?? 0);

  if (maximo > 0 && saldo > maximo) {
    return {
      codigo: 'EXCEDENTE',
      simbolo: '↑',
      tooltip: 'Item com estoque excedente',
      rowClass: 'wire-row-excedente',
      badgeClass: 'wire-estoque-excedente',
    };
  }

  if (minimo > 0 && saldo < minimo) {
    return {
      codigo: 'ABAIXO_MINIMO',
      simbolo: '↓',
      tooltip: 'Item abaixo do estoque mínimo cadastrado',
      rowClass: 'wire-row-abaixo-minimo',
      badgeClass: 'wire-estoque-minimo-critico',
    };
  }

  if (minimo > 0) {
    const margemPercentual = minimo * 0.15;
    const limiteProximo = minimo + Math.max(margemPercentual, 2);
    if (saldo <= limiteProximo) {
      return {
        codigo: 'PROXIMO_MINIMO',
        simbolo: '!',
        tooltip: 'Produto próximo de estoque mínimo',
        rowClass: 'wire-row-proximo-minimo',
        badgeClass: 'wire-estoque-proximo-minimo',
      };
    }
  }

  return {
    codigo: 'NORMAL',
    simbolo: '',
    tooltip: '',
    rowClass: '',
    badgeClass: '',
  };
}

// Aplica máscara e limite de dígitos para CPF (11) ou CNPJ (14)
function formatarDocumentoCliente(valor, tipoCliente) {
  const digitos = String(valor || '').replace(/\D/g, '');

  if (tipoCliente === 'PJ') {
    const cnpj = digitos.slice(0, 14);
    return cnpj
      .replace(/^(\d{2})(\d)/, '$1.$2')
      .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1/$2')
      .replace(/(\d{4})(\d)/, '$1-$2');
  }

  const cpf = digitos.slice(0, 11);
  return cpf
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2');
}

// Aplica máscara e limite de dígitos para telefone ((XX) XXXXX-XXXX ou (XX) XXXX-XXXX)
function formatarTelefone(valor) {
  const tel = String(valor || '').replace(/\D/g, '').slice(0, 11);
  if (!tel) return '';
  if (tel.length <= 2) return `(${tel}`;
  if (tel.length <= 6) return `(${tel.slice(0, 2)}) ${tel.slice(2)}`;
  if (tel.length <= 10) {
    return `(${tel.slice(0, 2)}) ${tel.slice(2, 6)}-${tel.slice(6)}`;
  }
  return `(${tel.slice(0, 2)}) ${tel.slice(2, 7)}-${tel.slice(7)}`;
}

function normalizarUnidadeValor(valor) {
  const limpa = String(valor || 'UN').trim().toUpperCase();
  if (limpa === 'M3') return 'M³';
  if (limpa === 'M2') return 'M²';
  return limpa;
}

function formatarUnidadeExibicao(valor) {
  const normalizada = normalizarUnidadeValor(valor);
  const encontrada = UNIDADES_MEDIDA.find((un) => un.valor === normalizada);
  return encontrada ? encontrada.label : normalizada;
}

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
  const [categorias, setCategorias] = useState([]);
  const [itemSelecionadoId, setItemSelecionadoId] = useState(null);
  const [busca, setBusca] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const [menuAberto, setMenuAberto] = useState(false);
  const [secaoAtiva, setSecaoAtiva] = useState('ESTOQUE');

  const [modalAberto, setModalAberto] = useState(false);
  const [idEditando, setIdEditando] = useState(null);
  const [form, setForm] = useState(FORM_INICIAL);

  const [itemMovimentando, setItemMovimentando] = useState(null);
  const [formMov, setFormMov] = useState(MOVIMENTACAO_INICIAL);
  const [avisoMovimentacao, setAvisoMovimentacao] = useState(null);
  const [salvandoMov, setSalvandoMov] = useState(false);

  const [itemParaApagar, setItemParaApagar] = useState(null);
  const [apagando, setApagando] = useState(false);

  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!usuario) {
      navigate('/login', { replace: true });
    }
  }, [usuario, navigate]);

  const carregarCategorias = useCallback(async () => {
    try {
      const resposta = await fetch(API_CATEGORIAS);
      const dados = await resposta.json();
      if (resposta.ok && Array.isArray(dados)) {
        setCategorias(dados);
      }
    } catch {
      // Falha silenciosa para não bloquear a tela principal de itens
    }
  }, []);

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
      carregarCategorias();
      carregarItens(busca);
    }
  }, [usuario, busca, carregarCategorias, carregarItens]);

  function handleLogout() {
    sessionStorage.removeItem('usuarioLogado');
    navigate('/login', { replace: true });
  }

  function abrirNovoItem() {
    setErro('');
    setMensagem('');
    setIdEditando(null);
    setForm({
      ...FORM_INICIAL,
      id_categoria: categorias[0] ? String(categorias[0].id_categoria) : '',
    });
    setModalAberto(true);
  }

  function abrirEditarItem(item) {
    setErro('');
    setMensagem('');
    setIdEditando(item.id_item);
    setForm({
      id_categoria: item.id_categoria ? String(item.id_categoria) : '',
      codigo: item.codigo ?? '',
      nome: item.nome ?? '',
      descricao: item.descricao ?? '',
      imagem_url: item.imagem_url ?? '',
      unidade_medida: normalizarUnidadeValor(item.unidade_medida),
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

  // Lê foto opcional selecionada (JPG, PNG ou WebP até 2 MB)
  function handleSelecionarFoto(e) {
    const arquivo = e.target.files?.[0];
    if (!arquivo) return;

    if (!arquivo.type.startsWith('image/')) {
      setErro('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
      e.target.value = '';
      return;
    }

    if (arquivo.size > TAMANHO_MAX_FOTO_BYTES) {
      setErro('A foto deve ter no máximo 2 MB (tamanho ideal: 800x800 px).');
      e.target.value = '';
      return;
    }

    setErro('');
    const leitor = new FileReader();
    leitor.onload = () => {
      if (typeof leitor.result === 'string') {
        setForm((prev) => ({ ...prev, imagem_url: leitor.result }));
      }
    };
    leitor.readAsDataURL(arquivo);
  }

  function handleRemoverFoto() {
    setForm((prev) => ({ ...prev, imagem_url: '' }));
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
      imagem_url: form.imagem_url.trim() || null,
      unidade_medida: normalizarUnidadeValor(form.unidade_medida),
      estoque_minimo: Number(form.estoque_minimo),
      estoque_maximo: Number(form.estoque_maximo),
      id_usuario: usuario?.id_usuario ?? null,
    };

    try {
      const url = idEditando ? `${API_ITENS}/${idEditando}` : API_ITENS;
      const method = idEditando ? 'PUT' : 'POST';

      const resposta = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': String(usuario?.id_usuario ?? ''),
        },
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

  function abrirModalMovimentacao(item) {
    if (!item) return;
    setErro('');
    setMensagem('');
    setAvisoMovimentacao(null);
    setItemMovimentando(item);
    setFormMov(MOVIMENTACAO_INICIAL);
  }

  function fecharModalMovimentacao() {
    if (salvandoMov) return;
    setAvisoMovimentacao(null);
    setItemMovimentando(null);
    setFormMov(MOVIMENTACAO_INICIAL);
  }

  // Atualiza campos da movimentação aplicando formatação e limite em CPF/CNPJ e telefone
  function handleChangeMov(e) {
    const { name, value } = e.target;
    setAvisoMovimentacao(null);
    setFormMov((prev) => {
      const atualizado = { ...prev, [name]: value };

      if (name === 'tipo_movimentacao' && value === 'ENTRADA') {
        atualizado.tipo_cliente = '';
        atualizado.cliente_nome_razao = '';
        atualizado.cliente_documento = '';
        atualizado.cliente_email = '';
        atualizado.cliente_telefone = '';
      }

      if (name === 'tipo_cliente') {
        atualizado.cliente_documento = value
          ? formatarDocumentoCliente(prev.cliente_documento, value)
          : '';
      }

      if (name === 'cliente_documento') {
        atualizado.cliente_documento = formatarDocumentoCliente(value, prev.tipo_cliente);
      }

      if (name === 'cliente_telefone') {
        atualizado.cliente_telefone = formatarTelefone(value);
      }

      return atualizado;
    });
  }

  // Envia o payload de movimentação já validado/confirmado para o back-end
  async function executarMovimentacaoApi(payload, saldoProjetado) {
    setErro('');
    setMensagem('');
    setSalvandoMov(true);

    try {
      const resposta = await fetch(API_MOVIMENTACOES, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': String(usuario?.id_usuario ?? ''),
        },
        body: JSON.stringify(payload),
      });

      const dados = await resposta.json();

      if (!resposta.ok) {
        setErro(dados.erro || dados.error || 'Não foi possível registrar a movimentação.');
        return;
      }

      const saldoFinal =
        dados.saldo_atual !== undefined ? Number(dados.saldo_atual) : saldoProjetado;

      const statusPosMov = avaliarStatusEstoque(
        saldoFinal,
        itemMovimentando?.estoque_minimo,
        itemMovimentando?.estoque_maximo
      );

      const resumoSaldo = ` Saldo atual: ${saldoFinal}.`;
      const alertaEstoque = statusPosMov.tooltip
        ? ` — Alerta: ${statusPosMov.tooltip}.`
        : dados.alerta
          ? ` (${dados.alerta})`
          : '';

      setMensagem(
        `${dados.message || dados.mensagem || 'Movimentação registrada com sucesso.'}${resumoSaldo}${alertaEstoque}`
      );
      setAvisoMovimentacao(null);
      setItemMovimentando(null);
      setFormMov(MOVIMENTACAO_INICIAL);
      await carregarItens(busca);
    } catch {
      setErro('Erro de conexão ao registrar a movimentação.');
    } finally {
      setSalvandoMov(false);
    }
  }

  // Verifica limites de estoque máximo/mínimo antes de registrar a movimentação
  async function handleSalvarMovimentacao(e) {
    e.preventDefault();
    if (!itemMovimentando) return;

    const exigirCliente =
      formMov.tipo_movimentacao === 'SAIDA' && Boolean(formMov.tipo_cliente);

    const qtd = Number(formMov.quantidade);
    const payload = {
      id_item: itemMovimentando.id_item,
      tipo_movimentacao: formMov.tipo_movimentacao,
      motivo: formMov.motivo,
      quantidade: qtd,
      observacao: formMov.observacao.trim() || null,
      ...(exigirCliente
        ? {
            tipo_cliente: formMov.tipo_cliente,
            cliente_nome_razao: formMov.cliente_nome_razao.trim(),
            cliente_documento: formMov.cliente_documento.trim(),
            cliente_email: formMov.cliente_email.trim(),
            cliente_telefone: formMov.cliente_telefone.trim(),
          }
        : {}),
    };

    const saldoAtual = Number(itemMovimentando.saldo_atual ?? 0);
    const estoqueMax = Number(itemMovimentando.estoque_maximo ?? 0);
    const estoqueMin = Number(itemMovimentando.estoque_minimo ?? 0);
    const unidade = normalizarUnidadeValor(itemMovimentando.unidade_medida);

    const saldoProjetado =
      formMov.tipo_movimentacao === 'ENTRADA'
        ? saldoAtual + qtd
        : saldoAtual - qtd;

    if (
      formMov.tipo_movimentacao === 'ENTRADA' &&
      estoqueMax > 0 &&
      saldoProjetado > estoqueMax
    ) {
      setAvisoMovimentacao({
        titulo: 'Atenção: Estoque máximo excedido',
        mensagem: `Com essa entrada, o saldo irá de ${saldoAtual} ${unidade} para ${saldoProjetado} ${unidade}, ultrapassando o estoque máximo de ${estoqueMax} ${unidade}. Deseja continuar com essa movimentação mesmo assim?`,
        payload,
        saldoProjetado,
      });
      return;
    }

    if (
      formMov.tipo_movimentacao === 'SAIDA' &&
      estoqueMin > 0 &&
      saldoProjetado < estoqueMin
    ) {
      setAvisoMovimentacao({
        titulo: 'Atenção: Abaixo do estoque mínimo',
        mensagem: `Com essa saída, o saldo irá de ${saldoAtual} ${unidade} para ${saldoProjetado} ${unidade}, ficando abaixo do estoque mínimo de ${estoqueMin} ${unidade}. Deseja continuar com essa movimentação mesmo assim?`,
        payload,
        saldoProjetado,
      });
      return;
    }

    await executarMovimentacaoApi(payload, saldoProjetado);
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
    'DASHBOARD',
    'NOVO USUÁRIO',
    'ALERTAS',
    'MENSAGENS',
    'AJUDA',
  ];

  const valorUnidadeAtual = normalizarUnidadeValor(form.unidade_medida);
  const unidadeCustomizada =
    valorUnidadeAtual && !UNIDADES_MEDIDA.some((un) => un.valor === valorUnidadeAtual);

  return (
    <div className="wire-page">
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
                    const statusEstoque = avaliarStatusEstoque(
                      qtd,
                      item.estoque_minimo,
                      item.estoque_maximo
                    );

                    const classesLinha = [
                      statusEstoque.rowClass,
                      selecionado ? 'wire-row-ativa' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');

                    return (
                      <tr
                        key={item.id_item}
                        className={classesLinha}
                        onClick={() => setItemSelecionadoId(item.id_item)}
                      >
                        <td className="wire-td-item">{item.nome}</td>
                        <td className="wire-td-codigo">{item.codigo}</td>
                        <td>{formatarDataHora(item.data_cadastro)}</td>
                        <td>
                          <span className="wire-qtd-cell">
                            <span>
                              {qtd} {normalizarUnidadeValor(item.unidade_medida)}
                            </span>
                            {statusEstoque.simbolo && (
                              <span
                                className={`wire-estoque-badge ${statusEstoque.badgeClass}`}
                                title={statusEstoque.tooltip}
                                aria-label={statusEstoque.tooltip}
                              >
                                {statusEstoque.simbolo}
                              </span>
                            )}
                          </span>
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
              {/* Quadro quadrado (800x800 px ideal) ou estado padrao sem foto */}
              <div className="wire-item-thumb">
                {itemSelecionado.imagem_url ? (
                  <img
                    src={itemSelecionado.imagem_url}
                    alt={`Foto de ${itemSelecionado.nome}`}
                  />
                ) : (
                  <>
                    <svg
                      width="48"
                      height="48"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#6b7280"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                      <circle cx="8.5" cy="8.5" r="1.5" />
                      <polyline points="21 15 16 10 5 21" />
                    </svg>
                    <strong className="wire-item-thumb-sem-foto">Item sem foto</strong>
                    <span className="wire-item-thumb-dica">Ideal: 800×800 px</span>
                  </>
                )}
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
                  <dt>Categoria:</dt>
                  <dd>{itemSelecionado.categoria_nome || `#${itemSelecionado.id_categoria}`}</dd>
                </div>
                <div className="wire-spec-row">
                  <dt>Quantidade em estoque:</dt>
                  <dd>
                    {Number(itemSelecionado.saldo_atual ?? 0)}{' '}
                    {formatarUnidadeExibicao(itemSelecionado.unidade_medida)}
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
                  onClick={() => abrirModalMovimentacao(itemSelecionado)}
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
                  Categoria *
                  <select
                    name="id_categoria"
                    value={form.id_categoria}
                    onChange={handleChangeForm}
                    required
                  >
                    <option value="">Selecione uma categoria</option>
                    {categorias.map((cat) => (
                      <option key={cat.id_categoria} value={cat.id_categoria}>
                        {cat.nome}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Unidade de Medida *
                  <select
                    name="unidade_medida"
                    value={valorUnidadeAtual}
                    onChange={handleChangeForm}
                    required
                  >
                    {UNIDADES_MEDIDA.map((un) => (
                      <option key={un.valor} value={un.valor}>
                        {un.label}
                      </option>
                    ))}
                    {unidadeCustomizada && (
                      <option value={valorUnidadeAtual}>{valorUnidadeAtual}</option>
                    )}
                  </select>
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

              {/* Campo opcional de foto com recomendacao de dimensao 800x800 px */}
              <label>
                Foto do Item (Opcional)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleSelecionarFoto}
                />
                <span className="wire-campo-dica">
                  Tamanho ideal: 800 × 800 px (proporção quadrada 1:1, JPG/PNG/WebP até 2 MB).
                </span>
                {form.imagem_url && (
                  <div className="wire-modal-foto-preview">
                    <img src={form.imagem_url} alt="Pré-visualização do item" />
                    <button
                      type="button"
                      className="wire-btn-remover-foto"
                      onClick={handleRemoverFoto}
                    >
                      Remover foto
                    </button>
                  </div>
                )}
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

      {itemMovimentando && (
        <div className="wire-modal-backdrop" onClick={fecharModalMovimentacao}>
          <div className="wire-modal" onClick={(e) => e.stopPropagation()}>
            <h3>
              Movimentar Estoque — {itemMovimentando.codigo} ({itemMovimentando.nome})
            </h3>

            <p className="wire-confirm-aviso">
              Saldo atual:{' '}
              <strong>
                {Number(itemMovimentando.saldo_atual ?? 0)}{' '}
                {normalizarUnidadeValor(itemMovimentando.unidade_medida)}
              </strong>
              {' · '}
              Mín.: <strong>{Number(itemMovimentando.estoque_minimo ?? 0)}</strong>
              {' · '}
              Máx.: <strong>{Number(itemMovimentando.estoque_maximo ?? 0)}</strong>
            </p>

            <form onSubmit={handleSalvarMovimentacao} className="wire-modal-form">
              <div className="wire-form-grid">
                <label>
                  Tipo de Movimentação *
                  <select
                    name="tipo_movimentacao"
                    value={formMov.tipo_movimentacao}
                    onChange={handleChangeMov}
                    required
                  >
                    <option value="ENTRADA">ENTRADA</option>
                    <option value="SAIDA">SAIDA</option>
                  </select>
                </label>

                <label>
                  Motivo *
                  <select
                    name="motivo"
                    value={formMov.motivo}
                    onChange={handleChangeMov}
                    required
                  >
                    <option value="COMPRA">COMPRA</option>
                    <option value="TRANSFERENCIA">TRANSFERENCIA</option>
                    <option value="TROCA">TROCA</option>
                  </select>
                </label>

                <label>
                  Quantidade *
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    name="quantidade"
                    placeholder="Ex.: 10"
                    value={formMov.quantidade}
                    onChange={handleChangeMov}
                    required
                  />
                </label>

                {formMov.tipo_movimentacao === 'SAIDA' && (
                  <label>
                    Tipo de Cliente (PF / PJ)
                    <select
                      name="tipo_cliente"
                      value={formMov.tipo_cliente}
                      onChange={handleChangeMov}
                    >
                      <option value="">Sem vínculo de cliente</option>
                      <option value="PF">Pessoa Física (PF)</option>
                      <option value="PJ">Pessoa Jurídica (PJ)</option>
                    </select>
                  </label>
                )}
              </div>

              {formMov.tipo_movimentacao === 'SAIDA' && formMov.tipo_cliente && (
                <div className="wire-form-grid">
                  <label>
                    {formMov.tipo_cliente === 'PJ' ? 'Razão Social *' : 'Nome Completo *'}
                    <input
                      type="text"
                      name="cliente_nome_razao"
                      value={formMov.cliente_nome_razao}
                      onChange={handleChangeMov}
                      required
                    />
                  </label>

                  {/* Campo de documento com máscara e limite de CPF (11) ou CNPJ (14) */}
                  <label>
                    {formMov.tipo_cliente === 'PJ' ? 'CNPJ *' : 'CPF *'}
                    <input
                      type="text"
                      inputMode="numeric"
                      name="cliente_documento"
                      maxLength={formMov.tipo_cliente === 'PJ' ? 18 : 14}
                      placeholder={
                        formMov.tipo_cliente === 'PJ'
                          ? '00.000.000/0000-00'
                          : '000.000.000-00'
                      }
                      value={formMov.cliente_documento}
                      onChange={handleChangeMov}
                      required
                    />
                  </label>

                  <label>
                    E-mail *
                    <input
                      type="email"
                      name="cliente_email"
                      value={formMov.cliente_email}
                      onChange={handleChangeMov}
                      required
                    />
                  </label>

                  {/* Campo de telefone com máscara e limite de 11 dígitos */}
                  <label>
                    Telefone *
                    <input
                      type="text"
                      inputMode="tel"
                      name="cliente_telefone"
                      maxLength={15}
                      placeholder="(00) 00000-0000"
                      value={formMov.cliente_telefone}
                      onChange={handleChangeMov}
                      required
                    />
                  </label>
                </div>
              )}

              <label className="wire-campo-desc">
                Observação
                <input
                  type="text"
                  name="observacao"
                  placeholder="Opcional: nota, obra, referência..."
                  value={formMov.observacao}
                  onChange={handleChangeMov}
                />
              </label>

              {/* Aviso de limite de estoque máximo ou mínimo antes de confirmar a movimentação */}
              {avisoMovimentacao && (
                <div className="wire-confirm-resumo">
                  <strong>{avisoMovimentacao.titulo}</strong>
                  <p className="wire-confirm-aviso">{avisoMovimentacao.mensagem}</p>
                  <div className="wire-modal-actions">
                    <button
                      type="button"
                      className="wire-btn-cancelar"
                      onClick={() => setAvisoMovimentacao(null)}
                      disabled={salvandoMov}
                    >
                      Revisar quantidade
                    </button>
                    <button
                      type="button"
                      className="wire-btn-salvar"
                      onClick={() =>
                        executarMovimentacaoApi(
                          avisoMovimentacao.payload,
                          avisoMovimentacao.saldoProjetado
                        )
                      }
                      disabled={salvandoMov}
                    >
                      {salvandoMov ? 'Registrando...' : 'Continuar mesmo assim'}
                    </button>
                  </div>
                </div>
              )}

              {!avisoMovimentacao && (
                <div className="wire-modal-actions">
                  <button
                    type="button"
                    className="wire-btn-cancelar"
                    onClick={fecharModalMovimentacao}
                    disabled={salvandoMov}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="wire-btn-salvar"
                    disabled={salvandoMov}
                  >
                    {salvandoMov ? 'Registrando...' : 'Confirmar Movimentação'}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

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
                {normalizarUnidadeValor(itemParaApagar.unidade_medida)}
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