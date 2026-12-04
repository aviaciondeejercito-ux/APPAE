const ProcesoCre = require('../models/ProcesoCre');

// PINs numéricos por defecto (se recomienda definir PIN_CRE_A y PIN_CRE_B en el archivo .env)
const PINS_COMISION = {
    'CRE-A': process.env.PIN_CRE_A || '1111',
    'CRE-B': process.env.PIN_CRE_B || '2222'
};

/**
 * Helper: Verifica si un rubro documental (arreglo de cargas o documento único)
 * tiene al menos un casillero de linkDrive lleno.
 */
const tieneAlgunLinkCargado = (rubro) => {
    if (!rubro) return false;
    if (Array.isArray(rubro)) {
        return rubro.some(item => item && item.linkDrive && String(item.linkDrive).trim().length > 0);
    }
    return Boolean(rubro.linkDrive && String(rubro.linkDrive).trim().length > 0);
};

/**
 * Helper: Calcula plazos (incluyendo prórroga), renglones y alertas ordenadas por prioridad
 */
const calcularMetricasProceso = (procesoDoc) => {
    const p = procesoDoc.toObject ? procesoDoc.toObject() : { ...procesoDoc };

    // 1. Resumen de Renglones
    const totalRenglones = Array.isArray(p.renglones) ? p.renglones.length : 0;
    const renglonesIngresados = totalRenglones > 0
        ? p.renglones.filter(r => r.ingresado || (r.cantidad > 0 && Number(r.cantidadIngresada || 0) >= Number(r.cantidad))).length
        : 0;
    const renglonesPendientes = totalRenglones - renglonesIngresados;
    const renglonesCompletos = totalRenglones > 0 && renglonesPendientes === 0;

    // 2. Cálculo de Vencimiento (sumando prórroga) y Días Restantes
    let fechaVencimiento = null;
    let diasRestantes = null;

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
            venc.setDate(venc.getDate() + duracionTotal);
        }

        fechaVencimiento = venc;

        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        const vencNormalizado = new Date(venc);
        vencNormalizado.setHours(0, 0, 0, 0);

        const diffMs = vencNormalizado - hoy;
        diasRestantes = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    }

    // 3. Evaluación de condiciones (siempre teniendo en cuenta el link de Drive)
    const tipoDoc = (p.tipoDocumento || 'OC').toUpperCase();
    const tienePerfeccionamiento = Boolean(p.fechaPerfeccionamiento);
    const tieneSpr = Boolean(p.nroSolicitudProvision && String(p.nroSolicitudProvision).trim());

    const cierre = p.cierre || {};
    const tieneActaIncumplimiento = tieneAlgunLinkCargado(cierre.actaIncumplimiento);
    const tieneNotifIncumplimiento = tieneAlgunLinkCargado(cierre.notificacionIncumplimiento);
    const tieneEmail = tieneAlgunLinkCargado(cierre.comunicacionesEmail);
    const tieneProrroga = prorroga > 0;
    const tieneGde = tieneAlgunLinkCargado(cierre.gde);

    const tieneDocumentacionElevacion =
        tieneAlgunLinkCargado(cierre.actaCre) ||
        tieneAlgunLinkCargado(cierre.remito) ||
        tieneAlgunLinkCargado(cierre.cap) ||
        tieneAlgunLinkCargado(cierre.planillaIngreso);

    const alertas = [];

    // Si tiene link de GDE y los renglones están completos -> Finalizado (Completo)
    if (tieneGde && renglonesCompletos) {
        alertas.push({ codigo: 'COMPLETO', label: 'Completo', tono: 'verde_fuerte', prioridad: 9 });
    } else {
        // Prioridad 1: Incumplimiento (link de Acta de Incumplimiento cargado)
        if (tieneActaIncumplimiento) {
            alertas.push({ codigo: 'INCUMPLIMIENTO', label: 'Incumplimiento', tono: 'rojo_fuerte', prioridad: 1 });
        }

        // Prioridad 2: Notificación de Incumplimiento (link cargado)
        if (tieneNotifIncumplimiento) {
            alertas.push({ codigo: 'NOTIF_INCUMPLIMIENTO', label: 'Notificación de Incumplimiento', tono: 'rojo', prioridad: 2 });
        }

        // Prioridad 3: Continúa con intimación (link de email cargado + prórroga)
        if (tieneEmail && tieneProrroga) {
            alertas.push({ codigo: 'CONTINUA_INTIMACION', label: 'Continúa con intimación', tono: 'rojo', prioridad: 3 });
        }

        // Prioridad 4: Enviar Email (faltan 7 días o menos)
        if (diasRestantes !== null && diasRestantes <= 7) {
            alertas.push({ codigo: 'ENVIAR_EMAIL', label: 'Enviar Email', tono: 'naranja', prioridad: 4 });
        }

        // Prioridad 5: Incompleto (hay renglones sin ingresar)
        if (renglonesPendientes > 0) {
            alertas.push({ codigo: 'INCOMPLETO', label: 'Incompleto', tono: 'amarillo', prioridad: 5 });
        }

        // Prioridad 6: A Espera de finalizar (renglones completos y documentación de elevación con link, esperando link GDE)
        if (renglonesCompletos && tieneDocumentacionElevacion && !tieneGde) {
            alertas.push({ codigo: 'ESPERA_FINALIZAR', label: 'A Espera de finalizar', tono: 'azul', prioridad: 6 });
        }

        // Prioridad 7: Esperando SPR (OCA sin fecha de perfeccionamiento ni SPR)
        if (tipoDoc === 'OCA' && !tienePerfeccionamiento && !tieneSpr) {
            alertas.push({ codigo: 'ESPERANDO_SPR', label: 'Esperando SPR', tono: 'amarillo', prioridad: 7 });
        }

        // Prioridad 8: Iniciado (fecha de perfeccionamiento puesta; OC sin exigir SPR o OCA con SPR)
        if (tienePerfeccionamiento && (tipoDoc === 'OC' || (tipoDoc === 'OCA' && tieneSpr))) {
            alertas.push({ codigo: 'INICIADO', label: 'Iniciado', tono: 'verde', prioridad: 8 });
        }
    }

    alertas.sort((a, b) => a.prioridad - b.prioridad);
    const alertaPrincipal = alertas.length > 0 ? alertas[0] : null;

    return {
        ...p,
        metricas: {
            totalRenglones,
            renglonesIngresados,
            renglonesPendientes,
            fechaVencimiento,
            diasRestantes,
            alertas,
            alertaPrincipal
        }
    };
};

/**
 * POST /api/cre/verificar-pin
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