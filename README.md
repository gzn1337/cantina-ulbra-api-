# Cantina ULBRA API

Back-end da cantina do campus: controla produtos, pedidos e relatórios de vendas, com regras de negócio validadas na API e protegidas pelo banco.

**Disciplina:** Desenvolvimento Back-End — Aula 6 | **Professor:** Victor Costa Melo | ULBRA

## Integrantes

- Guilherme Hartmann

## Tecnologias utilizadas

- [Node.js](https://nodejs.org/) (v18 ou superior)
- [Express](https://expressjs.com/) 5 — rotas isoladas com `express.Router()`
- [Knex.js](https://knexjs.org/) — Query Builder, migrations, seeds e transações
- [SQLite3](https://www.npmjs.com/package/sqlite3) — banco de dados em arquivo

## Instalação e execução

```bash
# 1. Instalar as dependências
npm install

# 2. Criar o banco (migrations)
npx knex migrate:latest

# 3. Popular o banco (seed — limpa as tabelas antes de inserir)
npx knex seed:run

# 4. Iniciar o servidor (http://localhost:3000)
npm start
```

Para desenvolvimento com reinício automático: `npm run dev`. A porta pode ser alterada com a variável `PORT`.

O arquivo do banco (`src/database/cantina.sqlite`) é gerado localmente e não é versionado.

## Estrutura do projeto

```
projeto/
├── src/
│   ├── controllers/   (lógica das regras de negócio)
│   ├── routes/        (somente definição de endpoints)
│   ├── database/
│   │   ├── migrations/
│   │   ├── seeds/
│   │   └── connection.js
│   └── server.js
├── knexfile.js
├── .gitignore
├── package.json
└── README.md
```

## Regras de negócio

| Regra | Descrição | Resposta em caso de violação |
|-------|-----------|------------------------------|
| R1 | `valor_total` = preço do banco × quantidade. O campo enviado pelo cliente é ignorado | — |
| R2 | Pedido só é criado se `estoque >= quantidade` | `409 Conflict` |
| R3 | Criar pedido debita o estoque; deletar pedido devolve a quantidade | — |
| R4 | Produto com `ativo = false` não pode ser vendido | `400 Bad Request` |
| R5 | Produto com pedidos vinculados não pode ser deletado | `409 Conflict` |

## Endpoints

Base URL: `http://localhost:3000`

| Método | Rota | Descrição | Status |
|--------|------|-----------|--------|
| GET | `/api/produtos` | Lista produtos. Filtros opcionais: `categoria`, `ativo` | 200, 400, 500 |
| GET | `/api/produtos/:id` | Retorna um produto | 200, 400, 404, 500 |
| POST | `/api/produtos` | Cria produto | 201, 400, 409, 500 |
| PUT | `/api/produtos/:id` | Atualiza produto (inclusive `ativo`) | 200, 400, 404, 409, 500 |
| DELETE | `/api/produtos/:id` | Remove produto (R5) | 204, 400, 404, 409, 500 |
| GET | `/api/pedidos` | Lista pedidos com paginação (`limit`, `offset`) e filtro opcional `aluno` | 200, 400, 500 |
| GET | `/api/pedidos/:id` | Retorna pedido com o nome do produto (join) | 200, 400, 404, 500 |
| POST | `/api/pedidos` | Cria pedido, dentro de transação (R1, R2, R3, R4) | 201, 400, 404, 409, 500 |
| DELETE | `/api/pedidos/:id` | Cancela pedido e devolve o estoque (R3) | 204, 400, 404, 500 |
| GET | `/api/relatorios/vendas-por-categoria` | Total vendido e itens por categoria | 200, 500 |
| GET | `/api/relatorios/top-produtos` | 5 produtos mais vendidos | 200, 500 |
| GET | `/api/relatorios/faturamento` | Faturamento num período (`data_inicio`, `data_fim`) | 200, 400, 500 |

### Produtos

**GET `/api/produtos?categoria=bebidas&ativo=true`**

```json
[
  { "id": 4, "nome": "Suco de Laranja 300ml", "categoria": "Bebidas", "preco": 6, "estoque": 29, "ativo": true },
  { "id": 5, "nome": "Refrigerante Lata", "categoria": "Bebidas", "preco": 5.5, "estoque": 48, "ativo": true }
]
```

**GET `/api/produtos/1`** → `200`

```json
{ "id": 1, "nome": "Coxinha", "categoria": "Lanches", "preco": 6.5, "estoque": 34, "ativo": true }
```

Produto inexistente → `404` `{ "erro": "Produto não encontrado." }`

**POST `/api/produtos`**

```json
{ "nome": "Pizza Fatia", "categoria": "Lanches", "preco": 9.5, "estoque": 15 }
```

Resposta `201`:

```json
{ "id": 9, "nome": "Pizza Fatia", "categoria": "Lanches", "preco": 9.5, "estoque": 15, "ativo": true }
```

- Campos obrigatórios ausentes/inválidos → `400` com a lista em `detalhes`.
- Nome já existente → `409` `{ "erro": "Já existe um produto com o nome \"Pizza Fatia\"." }`

**PUT `/api/produtos/9`** — aceita qualquer subconjunto dos campos; exemplo para desativar:

```json
{ "ativo": false }
```

Resposta `200`:

```json
{ "id": 9, "nome": "Pizza Fatia", "categoria": "Lanches", "preco": 9.5, "estoque": 15, "ativo": false }
```

**DELETE `/api/produtos/9`** → `204` (sem corpo).

Com pedidos vinculados (R5) → `409`:

```json
{ "erro": "Não é possível excluir: existem 2 pedido(s) vinculado(s) a este produto. Desative-o (ativo = false) em vez de excluir." }
```

### Pedidos

**GET `/api/pedidos?limit=2&offset=1&aluno=ana`** — `limit` (1–100, padrão 10), `offset` (padrão 0), `aluno` (busca parcial, opcional). Ordenado do mais recente para o mais antigo.

```json
{
  "dados": [
    { "id": 5, "aluno_nome": "Ana Souza", "produto_id": 5, "quantidade": 2, "valor_total": 11, "created_at": "2026-11-24 13:10:00", "updated_at": "2026-11-24 13:10:00" }
  ],
  "paginacao": { "limit": 2, "offset": 0, "total": 2 }
}
```

**GET `/api/pedidos/8`** — inclui `produto_nome` via join:

```json
{
  "id": 8, "aluno_nome": "Guilherme", "produto_id": 1, "produto_nome": "Coxinha",
  "quantidade": 3, "valor_total": 19.5,
  "created_at": "2026-11-30 23:00:37", "updated_at": "2026-11-30 23:00:37"
}
```

**POST `/api/pedidos`** — o `valor_total` enviado pelo cliente é ignorado (R1):

```json
{ "aluno_nome": "Guilherme", "produto_id": 1, "quantidade": 3, "valor_total": 0.01 }
```

Resposta `201` (calculado pela API: 6,50 × 3):

```json
{ "id": 8, "aluno_nome": "Guilherme", "produto_id": 1, "quantidade": 3, "valor_total": 19.5, "created_at": "2026-11-30 23:00:37", "updated_at": "2026-11-30 23:00:37" }
```

Erros:

| Situação | Status | Exemplo de resposta |
|----------|--------|---------------------|
| Estoque insuficiente (R2) | 409 | `{ "erro": "Estoque insuficiente para \"Coxinha\": disponível 31, solicitado 999." }` |
| Produto inativo (R4) | 400 | `{ "erro": "O produto \"Água Mineral 500ml\" está inativo e não pode ser vendido." }` |
| Produto inexistente | 404 | `{ "erro": "Produto não encontrado." }` |
| Corpo inválido | 400 | `{ "erro": "Dados inválidos.", "detalhes": ["quantidade é obrigatória e deve ser um inteiro maior ou igual a 1."] }` |

**DELETE `/api/pedidos/8`** → `204` (sem corpo) e a quantidade volta ao estoque. Pedido inexistente → `404`.

### Relatórios

**GET `/api/relatorios/vendas-por-categoria`**

```json
[
  { "categoria": "Lanches", "total_vendido": 75, "quantidade_itens": 13, "total_pedidos": 4 },
  { "categoria": "Doces", "total_vendido": 21, "quantidade_itens": 3, "total_pedidos": 1 },
  { "categoria": "Bebidas", "total_vendido": 17, "quantidade_itens": 3, "total_pedidos": 2 }
]
```

**GET `/api/relatorios/top-produtos`** — 5 mais vendidos por quantidade; `total_vendido` é o valor em reais.

```json
[
  { "id": 1, "nome": "Coxinha", "quantidade_vendida": 6, "total_vendido": 39 },
  { "id": 2, "nome": "Pão de Queijo", "quantidade_vendida": 5, "total_vendido": 20 }
]
```

**GET `/api/relatorios/faturamento?data_inicio=2026-11-01&data_fim=2026-11-15`** — datas no formato `YYYY-MM-DD`, período inclusivo.

```json
{ "data_inicio": "2026-11-01", "data_fim": "2026-11-15", "faturamento": 40, "total_pedidos": 3 }
```

Datas ausentes, em formato inválido ou com início posterior ao fim → `400`.

## Uso da transação do Knex (`db.transaction()`)

Criar e cancelar pedidos exigem **duas operações** no banco que precisam andar juntas: mexer na tabela `pedidos` e ajustar o `estoque` em `produtos`. Se só uma delas acontecesse, os dados ficariam inconsistentes (pedido gravado sem estoque debitado, ou estoque debitado sem pedido). A transação garante **atomicidade**: ou as duas operações são confirmadas (commit), ou nenhuma é (rollback).

**Onde foi usada**

- `POST /api/pedidos` (`src/controllers/pedidosController.js`, função `criar`): dentro da transação, a API (1) busca o produto, (2) valida existência, `ativo` e estoque, (3) calcula o `valor_total` com o preço do banco, (4) debita o estoque e (5) insere o pedido. Qualquer regra violada lança um erro, o Knex faz **rollback automático** e a API responde 400/404/409 sem deixar nada gravado.
- `DELETE /api/pedidos/:id` (função `remover`): dentro da transação, devolve a quantidade ao estoque e apaga o pedido.
- O seed também usa transação para inserir os pedidos de teste e debitar o estoque em conjunto.

**Por que foi feito assim**

- **Consistência:** o estoque nunca diverge dos pedidos existentes.
- **Concorrência:** a verificação de estoque é reforçada pelo próprio `UPDATE`, que só debita se `estoque >= quantidade` (`WHERE estoque >= ?`). Se duas requisições disputarem a última unidade, apenas uma é confirmada; a outra recebe 409.
- **Defesa em profundidade:** além da validação na API, o banco tem `CHECK (estoque >= 0)`, `CHECK (quantidade >= 1)` e chave estrangeira `ON DELETE RESTRICT` (reforço da R5). O `PRAGMA foreign_keys = ON` é ativado em cada conexão no `knexfile.js`, pois o SQLite o desliga por padrão.

Todas as consultas usam apenas o Knex (com bindings); nenhuma é montada por concatenação de strings.

## Dados de teste (seed)

- 8 produtos em 3 categorias (Lanches, Bebidas, Doces), incluindo 1 produto inativo e sem pedidos (`Empada de Frango`, id 8), útil para testar R4 e o DELETE com sucesso.
- 7 pedidos de teste com datas diferentes em novembro/2026; o estoque inicial já desconta essas vendas.
- O seed limpa as tabelas antes de inserir, então pode ser executado quantas vezes for preciso para voltar ao estado inicial.
