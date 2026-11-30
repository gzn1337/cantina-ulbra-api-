const db = require('../database/connection');

const dinheiro = (valor) => Math.round(Number(valor || 0) * 100) / 100;

// Valida uma data no formato YYYY-MM-DD (e se ela realmente existe no calendário).
function dataValida(texto) {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const data = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === texto;
}

async function vendasPorCategoria(req, res) {
  try {
    const linhas = await db('pedidos')
      .join('produtos', 'pedidos.produto_id', 'produtos.id')
      .select('produtos.categoria')
      .sum({ total_vendido: 'pedidos.valor_total' })
      .sum({ quantidade_itens: 'pedidos.quantidade' })
      .count({ total_pedidos: 'pedidos.id' })
      .groupBy('produtos.categoria')
      .orderBy('total_vendido', 'desc');

    return res.status(200).json(
      linhas.map((l) => ({
        categoria: l.categoria,
        total_vendido: dinheiro(l.total_vendido),
        quantidade_itens: Number(l.quantidade_itens),
        total_pedidos: Number(l.total_pedidos),
      }))
    );
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({ erro: 'Erro interno do servidor.' });
  }
}

async function topProdutos(req, res) {
  try {
    const linhas = await db('pedidos')
      .join('produtos', 'pedidos.produto_id', 'produtos.id')
      .select('produtos.id', 'produtos.nome')
      .sum({ quantidade_vendida: 'pedidos.quantidade' })
      .sum({ total_vendido: 'pedidos.valor_total' })
      .groupBy('produtos.id', 'produtos.nome')
      .orderBy([{ column: 'quantidade_vendida', order: 'desc' }, { column: 'produtos.nome', order: 'asc' }])
      .limit(5);

    return res.status(200).json(
      linhas.map((l) => ({
        id: l.id,
        nome: l.nome,
        quantidade_vendida: Number(l.quantidade_vendida),
        total_vendido: dinheiro(l.total_vendido),
      }))
    );
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({ erro: 'Erro interno do servidor.' });
  }
}

async function faturamento(req, res) {
  try {
    const { data_inicio, data_fim } = req.query;

    if (!dataValida(data_inicio) || !dataValida(data_fim)) {
      return res.status(400).json({ erro: 'Informe data_inicio e data_fim no formato YYYY-MM-DD (ex.: 2026-11-01).' });
    }
    if (data_inicio > data_fim) {
      return res.status(400).json({ erro: 'data_inicio não pode ser posterior a data_fim.' });
    }

    const resultado = await db('pedidos')
      .whereBetween('created_at', [`${data_inicio} 00:00:00`, `${data_fim} 23:59:59`])
      .sum({ faturamento: 'valor_total' })
      .count({ total_pedidos: 'id' })
      .first();

    return res.status(200).json({
      data_inicio,
      data_fim,
      faturamento: dinheiro(resultado.faturamento),
      total_pedidos: Number(resultado.total_pedidos),
    });
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({ erro: 'Erro interno do servidor.' });
  }
}

module.exports = { vendasPorCategoria, topProdutos, faturamento };
