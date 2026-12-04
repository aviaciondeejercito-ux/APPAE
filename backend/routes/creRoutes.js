const express = require('express');
const router = express.Router();
const creController = require('../controllers/creController');

// Si usás middleware de autenticación global (ej. authMiddleware), descomentalo e importalo:
// const { protect } = require('../middleware/authMiddleware');
// router.use(protect);

// Puerta de ingreso con contraseña numérica
router.post('/verificar-pin', creController.verificarPinComision);

// Rutas aisladas por comisión (CRE-A / CRE-B)
router.get('/:comision', creController.obtenerProcesosPorComision);
router.post('/:comision', creController.crearProcesoCre);
router.put('/:comision/:id', creController.actualizarProcesoCre);
router.delete('/:comision/:id', creController.eliminarProcesoCre);

module.exports = router;