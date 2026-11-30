const db = require('../database/connection');

const CAMPOS_PEDIDO = ['id', 'aluno_nome', 'produto_id', 'quantidade', 'valor_total', 'created_at', 'updated_at'];

const arredondar = (n) => Math.round(n * 100) / 100;

const idValido = (valor) => {
  const id = Number(valor);
  return Number.isInteger(id) && id >= 1 ? id : null;
};

// Erro de regra de negócio: aborta a transação (rollback) e carrega o status HTTP.
class ErroHttp extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
}

function responderErro(res, erro) {
  if (erro instanceof ErroHttp) {
    return res.status(erro.status).json({ erro: erro.message });
  }
  console.error(erro);
  return res.status(500).json({ erro: 'Erro interno do servidor.' });
}

// Lê um inteiro não negativo da query string. Retorna o padrão se ausente e NaN se inválido.
function inteiroQuery(valor, padrao) {
  if (valor === undefined) return padrao;
  return /^\d+$/.test(String(valor)) ? Number(valor) : NaN;
}

async function listar(req, res) {
  try {
    const limit = inteiroQuery(req.query.limit, 10);
    const offset = inteiroQuery(req.query.offset, 0);

    if (Number.isNaN(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ erro: 'limit deve ser um inteiro entre 1 e 100.' });
    }
    if (Number.isNaN(offset)) {
      return res.status(400).json({ erro: 'offset deve ser um inteiro maior ou igual a zero.' });
    }

    const { aluno } = req.query;
    const filtro = (qb) => {
      if (typeof aluno === 'string' && aluno.trim() !== '') {
        qb.where('aluno_nome', 'like', `%${aluno.trim()}%`); // valor enviado como binding, não concatenado no SQL
      }
    };

    const { total } = await db('pedidos').modify(filtro).count({ total: 'id' }).first();

    const dados = await db('pedidos')
      .select(CAMPOS_PEDIDO)
      .modify(filtro)
      .orderBy([{ column: 'created_at', order: 'desc' }, { column: 'id', order: 'desc' }])
      .limit(limit)
      .offset(offset);

    return res.status(200).json({ dados, paginacao: { limit, offset, total: Number(total) } });
  } catch (erro) {
    return responderErro(res, erro);
  }
}

async function buscarPorId(req, res) {
  try {
    const id = idValido(req.params.id);
    if (!id) return res.status(400).json({ erro: 'id inválido.' });

    const pedido = await db('pedidos')
      .join('produtos', 'pedidos.produto_id', 'produtos.id')
      .select(
        'pedidos.id',
        'pedidos.aluno_nome',
        'pedidos.produto_id',
        'produtos.nome as produto_nome',
        'pedidos.quantidade',
        'pedidos.valor_total',
        'pedidos.created_at',
        'pedidos.updated_at'
      )
      .where('pedidos.id', id)
      .first();

    if (!pedido) return res.status(404).json({ erro: 'Pedido não encontrado.' });

    return res.status(200).json(pedido);
  } catch (erro) {
    return responderErro(res, erro);
  }
}

// R1, R2, R3 (débito) e R4 dentro de uma transação.
async function criar(req, res) {
  try {
    // valor_total é desestruturado de propósito fora: se vier no corpo, é ignorado (R1).
    const { aluno_nome, produto_id, quantidade } = req.body || {};

    const erros = [];
    if (typeof aluno_nome !== 'string' || aluno_nome.trim() === '') {
      erros.push('aluno_nome é obrigatório e deve ser um texto.');
    } else if (aluno_nome.trim().length > 100) {
      erros.push('aluno_nome deve ter no máximo 100 caracteres.');
    }
    if (!Number.isInteger(produto_id) || produto_id < 1) {
      erros.push('produto_id é obrigatório e deve ser um inteiro positivo.');
    }
    if (!Number.isInteger(quantidade) || quantidade < 1) {
      erros.push('quantidade é obrigatória e deve ser um inteiro maior ou igual a 1.');
    }
    if (erros.length > 0) return res.status(400).json({ erro: 'Dados inválidos.', detalhes: erros });

    const pedidoId = await db.transaction(async (trx) => {
      const produto = await trx('produtos').select('id', 'nome', 'preco', 'estoque', 'ativo').where({ id: produto_id }).first();

      if (!produto) throw new ErroHttp(404, 'Produto não encontrado.');
      if (!produto.ativo) throw new ErroHttp(400, `O produto "${produto.nome}" está inativo e não pode ser vendido.`);
      if (produto.estoque < quantidade) {
        throw new ErroHttp(409, `Estoque insuficiente para "${produto.nome}": disponível ${produto.estoque}, solicitado ${quantidade}.`);
      }

      // R1: o preço vem do banco.
      const valor_total = arredondar(produto.preco * quantidade);

      // R3 (débito): UPDATE condicional — só debita se ainda houver estoque suficiente.
      const afetadas = await trx('produtos').where({ id: produto.id }).andWhere('estoque', '>=', quantidade).decrement('estoque', quantidade);
      if (afetadas === 0) {
        throw new ErroHttp(409, `Estoque insuficiente para "${produto.nome}".`);
      }

      const [novoId] = await trx('pedidos').insert({
        aluno_nome: aluno_nome.trim(),
        produto_id: produto.id,
        quantidade,
        valor_total,
      });

      return novoId;
    });

    const criado = await db('pedidos').select(CAMPOS_PEDIDO).where({ id: pedidoId }).first();
    return res.status(201).json(criado);
  } catch (erro) {
    return responderErro(res, erro);
  }
}

// R3 (devolução): apaga o pedido e devolve a quantidade ao estoque, tudo na mesma transação.
async function remover(req, res) {
  try {
    const id = idValido(req.params.id);
    if (!id) return res.status(400).json({ erro: 'id inválido.' });

    await db.transaction(async (trx) => {
      const pedido = await trx('pedidos').select('id', 'produto_id', 'quantidade').where({ id }).first();
      if (!pedido) throw new ErroHttp(404, 'Pedido não encontrado.');

      await trx('produtos').where({ id: pedido.produto_id }).increment('estoque', pedido.quantidade);
      await trx('pedidos').where({ id }).del();
    });

    return res.status(204).send();
  } catch (erro) {
    return responderErro(res, erro);
  }
}

module.exports = { listar, buscarPorId, criar, remover };
