exports.up = function (knex) {
  return knex.schema.createTable('produtos', (table) => {
    table.increments('id').primary();
    table.string('nome', 80).notNullable().unique();
    table.string('categoria', 30).notNullable();
    table.decimal('preco', 8, 2).notNullable();
    table.integer('estoque').notNullable();
    table.boolean('ativo').notNullable().defaultTo(true);

    // O banco também impede estoque negativo (defesa além da validação da API).
    table.check('?? >= 0', ['estoque'], 'produtos_estoque_nao_negativo');
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('produtos');
};
