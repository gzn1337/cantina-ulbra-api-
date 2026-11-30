const arredondar = (n) => Math.round(n * 100) / 100;

exports.seed = async function (knex) {
  // Limpa na ordem certa (pedidos depende de produtos) para evitar duplicidade.
  await knex('pedidos').del();
  await knex('produtos').del();
  await knex('sqlite_sequence').whereIn('name', ['pedidos', 'produtos']).del();

  await knex('produtos').insert([
    { nome: 'Coxinha', categoria: 'Lanches', preco: 6.5, estoque: 40, ativo: true },
    { nome: 'Pão de Queijo', categoria: 'Lanches', preco: 4.0, estoque: 60, ativo: true },
    { nome: 'Misto Quente', categoria: 'Lanches', preco: 8.0, estoque: 25, ativo: true },
    { nome: 'Suco de Laranja 300ml', categoria: 'Bebidas', preco: 6.0, estoque: 30, ativo: true },
    { nome: 'Refrigerante Lata', categoria: 'Bebidas', preco: 5.5, estoque: 50, ativo: true },
    { nome: 'Água Mineral 500ml', categoria: 'Bebidas', preco: 3.0, estoque: 80, ativo: true },
    { nome: 'Brownie', categoria: 'Doces', preco: 7.0, estoque: 20, ativo: true },
    // Produto inativo e sem pedidos: serve para testar R4 (400) e DELETE com sucesso (204).
    { nome: 'Empada de Frango', categoria: 'Lanches', preco: 6.0, estoque: 0, ativo: false },
  ]);

  const produtos = await knex('produtos').select('id', 'nome', 'preco');
  const porNome = Object.fromEntries(produtos.map((p) => [p.nome, p]));

  // Pedidos com datas diferentes. O estoque inicial acima é debitado em seguida.
  const vendas = [
    ['Ana Souza', 'Coxinha', 2, '2026-11-02 10:15:00'],
    ['Bruno Lima', 'Suco de Laranja 300ml', 1, '2026-11-05 12:40:00'],
    ['Carla Mendes', 'Brownie', 3, '2026-11-10 15:05:00'],
    ['Diego Alves', 'Misto Quente', 2, '2026-11-17 11:30:00'],
    ['Ana Souza', 'Refrigerante Lata', 2, '2026-11-24 13:10:00'],
    ['Eduardo Reis', 'Coxinha', 4, '2026-11-27 09:50:00'],
    ['Fernanda Costa', 'Pão de Queijo', 5, '2026-11-28 16:20:00'],
  ];

  await knex.transaction(async (trx) => {
    for (const [aluno, nomeProduto, quantidade, data] of vendas) {
      const produto = porNome[nomeProduto];
      await trx('pedidos').insert({
        aluno_nome: aluno,
        produto_id: produto.id,
        quantidade,
        valor_total: arredondar(produto.preco * quantidade),
        created_at: data,
        updated_at: data,
      });
      await trx('produtos').where({ id: produto.id }).decrement('estoque', quantidade);
    }
  });
};
