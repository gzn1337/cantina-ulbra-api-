exports.up = function (knex) {
  return knex.schema.createTable('pedidos', (table) => {
    table.increments('id').primary();
    table.string('aluno_nome', 100).notNullable();
    table
      .integer('produto_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('produtos')
      .onDelete('RESTRICT')
      .onUpdate('CASCADE');
    table.integer('quantidade').notNullable();
    table.decimal('valor_total', 8, 2).notNullable();
    table.timestamps(true, true); // created_at / updated_at com default CURRENT_TIMESTAMP

    table.check('?? >= 1', ['quantidade'], 'pedidos_quantidade_minima');
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('pedidos');
};
