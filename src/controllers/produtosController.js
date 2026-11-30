const db = require('../database/connection');

const CAMPOS = ['id', 'nome', 'categoria', 'preco', 'estoque', 'ativo'];

// SQLite guarda boolean como 0/1; a API devolve true/false.
const formatar = (produto) => ({ ...produto, ativo: Boolean(produto.ativo) });

const idValido = (valor) => {
  const id = Number(valor);
  return Number.isInteger(id) && id >= 1 ? id : null;
};

const violacaoUnica = (erro) =>
  erro && erro.code === 'SQLITE_CONSTRAINT' && /UNIQUE/i.test(erro.message || '');

const violacaoFk = (erro) =>
  erro && erro.code === 'SQLITE_CONSTRAINT' && /FOREIGN KEY/i.test(erro.message || '');

// parcial = true (PUT): valida só os campos enviados. parcial = false (POST): exige os obrigatórios.
function validar(body, parcial) {
  const erros = [];
  const dados = {};
  const informado = (campo) => body[campo] !== undefined;

  if (!parcial || informado('nome')) {
    if (typeof body.nome !== 'string' || body.nome.trim() === '') {
      erros.push('nome é obrigatório e deve ser um texto.');
    } else if (body.nome.trim().length > 80) {
      erros.push('nome deve ter no máximo 80 caracteres.');
    } else {
      dados.nome = body.nome.trim();
    }
  }

  if (!parcial || informado('categoria')) {
    if (typeof body.categoria !== 'string' || body.categoria.trim() === '') {
      erros.push('categoria é obrigatória e deve ser um texto.');
    } else if (body.categoria.trim().length > 30) {
      erros.push('categoria deve ter no máximo 30 caracteres.');
    } else {
      dados.categoria = body.categoria.trim();
    }
  }

  if (!parcial || informado('preco')) {
    if (typeof body.preco !== 'number' || !Number.isFinite(body.preco) || body.preco <= 0) {
      erros.push('preco é obrigatório e deve ser um número maior que zero.');
    } else if (body.preco > 999999.99) {
      erros.push('preco deve ser no máximo 999999.99.');
    } else {
      dados.preco = Math.round(body.preco * 100) / 100;
    }
  }

  if (!parcial || informado('estoque')) {
    if (!Number.isInteger(body.estoque) || body.estoque < 0) {
      erros.push('estoque é obrigatório e deve ser um inteiro maior ou igual a zero.');
    } else {
      dados.estoque = body.estoque;
    }
  }

  if (informado('ativo')) {
    if (typeof body.ativo !== 'boolean') {
      erros.push('ativo deve ser true ou false.');
    } else {
      dados.ativo = body.ativo;
    }
  }

  return { erros, dados };
}

async function listar(req, res) {
  try {
    const { categoria, ativo } = req.query;
    const consulta = db('produtos').select(CAMPOS).orderBy('id');

    if (typeof categoria === 'string' && categoria.trim() !== '') {
      consulta.whereRaw('LOWER(categoria) = LOWER(?)', [categoria.trim()]);
    }

    if (ativo !== undefined) {
      const valor = String(ativo).toLowerCase();
      if (!['true', 'false', '1', '0'].includes(valor)) {
        return res.status(400).json({ erro: 'O filtro ativo deve ser true ou false.' });
      }
      consulta.where('ativo', valor === 'true' || valor === '1' ? 1 : 0);
    }

    const produtos = await consulta;
    return res.status(200).json(produtos.map(formatar));
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({ erro: 'Erro interno do servidor.' });
  }
}

async function buscarPorId(req, res) {
  try {
    const id = idValido(req.params.id);
    if (!id) return res.status(400).json({ erro: 'id inválido.' });

    const produto = await db('produtos').select(CAMPOS).where({ id }).first();
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });

    return res.status(200).json(formatar(produto));
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({ erro: 'Erro interno do servidor.' });
  }
}

async function criar(req, res) {
  try {
    const { erros, dados } = validar(req.body || {}, false);
    if (erros.length > 0) return res.status(400).json({ erro: 'Dados inválidos.', detalhes: erros });

    const duplicado = await db('produtos').where('nome', dados.nome).first('id');
    if (duplicado) {
      return res.status(409).json({ erro: `Já existe um produto com o nome "${dados.nome}".` });
    }

    const [id] = await db('produtos').insert(dados);
    const criado = await db('produtos').select(CAMPOS).where({ id }).first();

    return res.status(201).json(formatar(criado));
  } catch (erro) {
    if (violacaoUnica(erro)) {
      return res.status(409).json({ erro: 'Já existe um produto com esse nome.' });
    }
    console.error(erro);
    return res.status(500).json({ erro: 'Erro interno do servidor.' });
  }
}

async function atualizar(req, res) {
  try {
    const id = idValido(req.params.id);
    if (!id) return res.status(400).json({ erro: 'id inválido.' });

    const existente = await db('produtos').select(CAMPOS).where({ id }).first();
    if (!existente) return res.status(404).json({ erro: 'Produto não encontrado.' });

    const { erros, dados } = validar(req.body || {}, true);
    if (erros.length > 0) return res.status(400).json({ erro: 'Dados inválidos.', detalhes: erros });
    if (Object.keys(dados).length === 0) {
      return res.status(400).json({ erro: 'Informe ao menos um campo para atualizar.' });
    }

    if (dados.nome && dados.nome !== existente.nome) {
      const duplicado = await db('produtos').where('nome', dados.nome).whereNot('id', id).first('id');
      if (duplicado) {
        return res.status(409).json({ erro: `Já existe um produto com o nome "${dados.nome}".` });
      }
    }

    await db('produtos').where({ id }).update(dados);
    const atualizado = await db('produtos').select(CAMPOS).where({ id }).first();

    return res.status(200).json(formatar(atualizado));
  } catch (erro) {
    if (violacaoUnica(erro)) {
      return res.status(409).json({ erro: 'Já existe um produto com esse nome.' });
    }
    console.error(erro);
    return res.status(500).json({ erro: 'Erro interno do servidor.' });
  }
}

// R5 - não deletar produto com histórico de pedidos.
async function remover(req, res) {
  try {
    const id = idValido(req.params.id);
    if (!id) return res.status(400).json({ erro: 'id inválido.' });

    const produto = await db('produtos').where({ id }).first('id');
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });

    const { total } = await db('pedidos').where({ produto_id: id }).count({ total: 'id' }).first();
    if (Number(total) > 0) {
      return res.status(409).json({
        erro: `Não é possível excluir: existem ${total} pedido(s) vinculado(s) a este produto. Desative-o (ativo = false) em vez de excluir.`,
      });
    }

    await db('produtos').where({ id }).del();
    return res.status(204).send();
  } catch (erro) {
    // A FK RESTRICT do banco é a segunda barreira da R5.
    if (violacaoFk(erro)) {
      return res.status(409).json({ erro: 'Não é possível excluir: há pedidos vinculados a este produto.' });
    }
    console.error(erro);
    return res.status(500).json({ erro: 'Erro interno do servidor.' });
  }
}

module.exports = { listar, buscarPorId, criar, atualizar, remover };
