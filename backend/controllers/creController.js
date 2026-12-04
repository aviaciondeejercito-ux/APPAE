const ProcesoCre = require('../models/ProcesoCre');

// PINs numéricos por defecto (se recomienda definir PIN_CRE_A y PIN_CRE_B en el archivo .env)
const PINS_COMISION = {
    'CRE-A': process.env.PIN_CRE_A || '1111',
    'CRE-B': process.env.PIN_CRE_B || '2222'
};

/**
 * Helper: Calcula la fecha de vencimiento (días corridos o hábiles) y alertas
 */
const calcularMetricasProceso = (procesoDoc) => {
    const p = procesoDoc.toObject ? procesoDoc.toObject() : { ...procesoDoc };

  // 1. Resumen de Renglones
    const totalRenglones = Array.isArray(p.renglones) ? p.renglones.length : 0;
    const renglonesIngresados = totalRenglones > 0
        ? p.renglones.filter(r => r.ingresado || (r.cantidad > 0 && Number(r.cantidadIngresada || 0) >= Number(r.cantidad))).length
        : 0;
    const renglonesPendientes = totalRenglones - renglonesIngresados;

    // 2. Cálculo de Vencimiento y Días Restantes
    let fechaVencimiento = null;
    let diasRestantes = null;
    let nivelAlerta = 'SIN_PLAZO'; // SIN_PLAZO | VERDE | AMARILLO | ROJO | VENCIDO | CERRADO

    if (p.estadoProceso === 'CERRADO') {
        nivelAlerta = 'CERRADO';
    } else if (p.fechaInicioContrato && p.diasDuracion !== null && p.diasDuracion !== undefined) {
        const inicio = new Date(p.fechaInicioContrato);
        const duracion = Number(p.diasDuracion);
        const venc = new Date(inicio);

        if (p.tipoDias === 'HABILES') {
            let agregados = 0;
            while (agregados < duracion) {
                venc.setDate(venc.getDate() + 1);
                const diaSemana = venc.getDay(); // 0 = Domingo, 6 = Sábado
                if (diaSemana !== 0 && diaSemana !== 6) {
                    agregados++;
                }
            }
        } else {
            // Días corridos
            venc.setDate(venc.getDate() + duracion);
        }

        fechaVencimiento = venc;

        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        const vencNormalizado = new Date(venc);
        vencNormalizado.setHours(0, 0, 0, 0);

        const diffMs = vencNormalizado - hoy;
        diasRestantes = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

        if (diasRestantes < 0) {
            nivelAlerta = 'VENCIDO';
        } else if (diasRestantes <= 5) {
            nivelAlerta = 'ROJO';
        } else if (diasRestantes <= 15) {
            nivelAlerta = 'AMARILLO';
        } else {
            nivelAlerta = 'VERDE';
        }
    }

    return {
        ...p,
        metricas: {
            totalRenglones,
            renglonesIngresados,
            renglonesPendientes,
            fechaVencimiento,
            diasRestantes,
            nivelAlerta
        }
    };
};

/**
 * POST /api/cre/verificar-pin
 * Valida la contraseña numérica para ingresar a CRE-A o CRE-B
 */
exports.verificarPinComision = async (req, res) => {
    try {
        const { comision, pin } = req.body;

        if (!['CRE-A', 'CRE-B'].includes(comision)) {
            return res.status(400).json({ ok: false, message: 'Comisión inválida.' });
        }

        const pinEsperado = String(PINS_COMISION[comision]).trim();
        const pinIngresado = String(pin || '').trim();

        if (pinIngresado !== pinEsperado) {
            return res.status(401).json({ ok: false, message: `Código numérico incorrecto para ${comision}.` });
        }

        return res.json({
            ok: true,
            comision,
            message: `Acceso concedido a ${comision}`
        });
    } catch (error) {
        console.error('Error verificando PIN CRE:', error);
        res.status(500).json({ ok: false, message: 'Error interno al verificar acceso.' });
    }
};

/**
 * GET /api/cre/:comision
 * Lista todos los procesos pertenecientes exclusivamente a CRE-A o CRE-B
 */
exports.obtenerProcesosPorComision = async (req, res) => {
    try {
        const { comision } = req.params;

        if (!['CRE-A', 'CRE-B'].includes(comision)) {
            return res.status(400).json({ message: 'Comisión no válida. Debe ser CRE-A o CRE-B.' });
        }

        const procesos = await ProcesoCre.find({ comision }).sort({ createdAt: -1 });
        const procesosConMetricas = procesos.map(calcularMetricasProceso);

        res.json(procesosConMetricas);
    } catch (error) {
        console.error('Error al obtener procesos CRE:', error);
        res.status(500).json({ message: 'Error al obtener los procesos de compra.' });
    }
};

/**
 * POST /api/cre/:comision
 * Crea un nuevo proceso (solo nroProceso es obligatorio)
 */
exports.crearProcesoCre = async (req, res) => {
    try {
        const { comision } = req.params;

        if (!['CRE-A', 'CRE-B'].includes(comision)) {
            return res.status(400).json({ message: 'Comisión no válida.' });
        }

        const { nroProceso } = req.body;
        if (!nroProceso || !nroProceso.trim()) {
            return res.status(400).json({ message: 'El Número de Proceso es obligatorio.' });
        }

        const existe = await ProcesoCre.findOne({ comision, nroProceso: nroProceso.trim() });
        if (existe) {
            return res.status(400).json({ message: `El proceso ${nroProceso.trim()} ya existe en ${comision}.` });
        }

        const nuevoProceso = new ProcesoCre({
            ...req.body,
            comision,
            nroProceso: nroProceso.trim(),
            creadoPor: req.user?._id || req.user?.id || null
        });

        const guardado = await nuevoProceso.save();
        res.status(201).json(calcularMetricasProceso(guardado));
    } catch (error) {
        console.error('Error al crear proceso CRE:', error);
        res.status(500).json({ message: 'Error al guardar el proceso de compra.', error: error.message });
    }
};

/**
 * PUT /api/cre/:comision/:id
 * Actualiza datos del proceso, renglones, enlaces a Drive o documentación de cierre/incumplimiento
 */
exports.actualizarProcesoCre = async (req, res) => {
    try {
        const { comision, id } = req.params;

        if (!['CRE-A', 'CRE-B'].includes(comision)) {
            return res.status(400).json({ message: 'Comisión no válida.' });
        }

        // Aseguramos que no se pueda cambiar la comisión de un proceso hacia la otra CRE
        const datosActualizar = { ...req.body };
        delete datosActualizar.comision;
        delete datosActualizar._id;

        if (datosActualizar.nroProceso !== undefined && !String(datosActualizar.nroProceso).trim()) {
            return res.status(400).json({ message: 'El Número de Proceso no puede quedar vacío.' });
        }

        const actualizado = await ProcesoCre.findOneAndUpdate(
            { _id: id, comision },
            { $set: datosActualizar },
            { new: true, runValidators: true }
        );

        if (!actualizado) {
            return res.status(404).json({ message: 'Proceso no encontrado en esta comisión.' });
        }

        res.json(calcularMetricasProceso(actualizado));
    } catch (error) {
        console.error('Error al actualizar proceso CRE:', error);
        res.status(500).json({ message: 'Error al actualizar el proceso.', error: error.message });
    }
};

/**
 * DELETE /api/cre/:comision/:id
 * Elimina un proceso de la comisión correspondiente
 */
exports.eliminarProcesoCre = async (req, res) => {
    try {
        const { comision, id } = req.params;

        const eliminado = await ProcesoCre.findOneAndDelete({ _id: id, comision });
        if (!eliminado) {
            return res.status(404).json({ message: 'Proceso no encontrado.' });
        }

        res.json({ ok: true, message: 'Proceso eliminado correctamente.' });
    } catch (error) {
        console.error('Error al eliminar proceso CRE:', error);
        res.status(500).json({ message: 'Error al eliminar el proceso.' });
    }
};