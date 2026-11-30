const { Router } = require('express');
const controller = require('../controllers/pedidosController');

const router = Router();

router.get('/', controller.listar);
router.get('/:id', controller.buscarPorId);
router.post('/', controller.criar);
router.delete('/:id', controller.remover);

module.exports = router;
