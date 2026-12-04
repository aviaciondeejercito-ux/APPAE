const ProcesoCre = require('../models/ProcesoCre');

// PINs numéricos por defecto (se recomienda definir PIN_CRE_A y PIN_CRE_B en el archivo .env)
const PINS_COMISION = {
    'CRE-A': process.env.PIN_CRE_A || '1111',
    'CRE-B': process.env.PIN_CRE_B || '2222'
};

/**
 * Helper: Verifica si un documento (texto o enlace a Drive) tiene información cargada
 */
const tieneDocCargado = (doc) => {
    if (!doc) return false;
    return Boolean((doc.detalle && String(doc.detalle).trim()) || (doc.linkDrive && String(doc.linkDrive).trim()));
};

/**
 * Helper: Calcula la fecha de vencimiento (días corridos o hábiles, incluyendo prórroga) y alertas
 */
const calcularMetricasProceso = (procesoDoc) => {
    const p = procesoDoc.toObject ? procesoDoc.toObject() : { ...procesoDoc };

    // 1. Resumen de Renglones
    const totalRenglones = Array.isArray(p.renglones) ? p.renglones.length : 0;
    const renglonesIngresados = totalRenglones > 0
        ? p.renglones.filter(r => r.ingresado || (r.cantidad > 0 && Number(r.cantidadIngresada || 0) >= Number(r.cantidad))).length
        : 0;
    const renglonesPendientes = totalRenglones - renglonesIngresados;

    // 2. Cálculo de Vencimiento (sumando prórroga) y Días Restantes
    let fechaVencimiento = null;
    let diasRestantes = null;
    let nivelAlerta = 'SIN_PLAZO'; // SIN_PLAZO | VERDE | AMARILLO | ROJO | VENCIDO | CERRADO

    const fechaBase = p.fechaInicioContrato || p.fechaPerfeccionamiento;
    const prorroga = Number(p.prorrogaDias || 0);
    const duracionTotal = (p.diasDuracion !== null && p.diasDuracion !== undefined && p.diasDuracion !== '')
        ? Number(p.diasDuracion) + prorroga
        : null;

    if (fechaBase && duracionTotal !== null) {
        const inicio = new Date(fechaBase);
        const venc = new Date(inicio);

        if (p.tipoDias === 'HABILES') {
            let agregados = 0;
            while (agregados < duracionTotal) {
                venc.setDate(venc.getDate() + 1);
                const diaSemana = venc.getDay(); // 0 = Domingo, 6 = Sábado
                if (diaSemana !== 0 && diaSemana !== 6) {
                    agregados++;
                }
            }
        } else {
            // Días corridos
            venc.setDate(venc.getDate() + duracionTotal);
        }

        fechaVencimiento = venc;

        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        const vencNormalizado = new Date(venc);
        vencNormalizado.setHours(0, 0, 0, 0);

        const diffMs = vencNormalizado - hoy;
        diasRestantes = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

        if (p.estadoProceso === 'CERRADO') {
            nivelAlerta = 'CERRADO';
        } else if (diasRestantes < 0) {
            nivelAlerta = 'VENCIDO';
        } else if (diasRestantes <= 7) {
            nivelAlerta = 'ROJO';
        } else if (diasRestantes <= 15) {
            nivelAlerta = 'AMARILLO';
        } else {
            nivelAlerta = 'VERDE';
        }
    } else if (p.estadoProceso === 'CERRADO') {
        nivelAlerta = 'CERRADO';
    }

    // 3. Evaluación de Alertas Operativas
    const tipoDoc = (p.tipoDocumento || 'OC').toUpperCase();
    const tienePerfeccionamiento = Boolean(p.fechaPerfeccionamiento);
    const tieneSpr = Boolean(p.nroSolicitudProvision && String(p.nroSolicitudProvision).trim());

    const cierre = p.cierre || {};
    const tieneActaIncumplimiento = tieneDocCargado(cierre.actaIncumplimiento);
    const tieneNotifIncumplimiento = tieneDocCargado(cierre.notificacionIncumplimiento);
    const tieneEmail = tieneDocCargado(cierre.comunicacionesEmail);
    const tieneProrroga = prorroga > 0;
    const tieneGde = tieneDocCargado(cierre.gde);

    const tieneDocCierreBase =
        tieneDocCargado(cierre.actaCre) ||
        tieneDocCargado(cierre.remito) ||
        tieneDocCargado(cierre.cap) ||
        tieneDocCargado(cierre.planillaIngreso);

    const alertas = [];

    // Iniciado: OC no requiere SPR; OCA requiere SPR; siempre que esté puesta la fecha de perfeccionamiento
    if (tienePerfeccionamiento && (tipoDoc === 'OC' || (tipoDoc === 'OCA' && tieneSpr))) {
        alertas.push({ codigo: 'INICIADO', label: 'Iniciado', tono: 'verde' });
    }

    // Esperando SPR: OCA sin fecha de perfeccionamiento ni SPR
    if (tipoDoc === 'OCA' && !tienePerfeccionamiento && !tieneSpr) {
        alertas.push({ codigo: 'ESPERANDO_SPR', label: 'Esperando SPR', tono: 'amarillo' });
    }

    // Enviar Email: cuando falten 7 días o menos para que termine el tiempo
    if (diasRestantes !== null && diasRestantes <= 7 && diasRestantes >= 0 && p.estadoProceso !== 'CERRADO') {
        alertas.push({ codigo: 'ENVIAR_EMAIL', label: 'Enviar Email', tono: 'naranja' });
    }

    // Continúa con intimación: si se avisó por email y se le dio prórroga
    if (tieneEmail && tieneProrroga) {
        alertas.push({ codigo: 'CONTINUA_INTIMACION', label: 'Continúa con intimación', tono: 'rojo' });
    }

    // Incompleto: cuando haya renglones sin ingresar
    if (renglonesPendientes > 0) {
        alertas.push({ codigo: 'INCOMPLETO', label: 'Incompleto', tono: 'amarillo' });
    }

    // A Espera de finalizar: documentación/renglones listos y esperando elevación del GDE
    if (tieneDocCierreBase && renglonesPendientes === 0 && !tieneGde) {
        alertas.push({ codigo: 'ESPERA_FINALIZAR', label: 'A Espera de finalizar', tono: 'azul' });
    }

    // Completo: todo cargado (incluyendo GDE y renglones completos)
    if (tieneGde && renglonesPendientes === 0 && totalRenglones > 0) {
        alertas.push({ codigo: 'COMPLETO', label: 'Completo', tono: 'verde_fuerte' });
    }

    // Notificación de Incumplimiento
    if (tieneNotifIncumplimiento) {
        alertas.push({ codigo: 'NOTIF_INCUMPLIMIENTO', label: 'Notificación de Incumplimiento', tono: 'rojo' });
    }

    // Incumplimiento: cuando esté cargada el Acta de Incumplimiento
    if (tieneActaIncumplimiento) {
        alertas.push({ codigo: 'INCUMPLIMIENTO', label: 'Incumplimiento', tono: 'rojo_fuerte' });
    }

    const alertaPrincipal = alertas.length > 0 ? alertas[alertas.length - 1] : null;

    return {
        ...p,
        metricas: {
            totalRenglones,
            renglonesIngresados,
            renglonesPendientes,
            fechaVencimiento,
            diasRestantes,
            nivelAlerta,
            alertas,
            alertaPrincipal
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
