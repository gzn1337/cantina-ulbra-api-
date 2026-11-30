const knex = require('knex');
const config = require('../../knexfile');

const ambiente = process.env.NODE_ENV || 'development';

module.exports = knex(config[ambiente] || config.development);
