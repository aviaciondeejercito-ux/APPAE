const ProcesoCre = require('../models/ProcesoCre');

// PINs numéricos por defecto (se recomienda definir PIN_CRE_A y PIN_CRE_B en el archivo .env)
const PINS_COMISION = {
    'CRE-A': process.env.PIN_CRE_A || '1111',
    'CRE-B': process.env.PIN_CRE_B || '2222'
};

/**
 * Helper: Parsea una fecha evitando desfases de zona horaria cuando viene en formato YYYY-MM-DD o ISO.
 */
const parsearFechaSegura = (valor) => {
    if (!valor) return null;
    if (valor instanceof Date) {
        return Number.isNaN(valor.getTime()) ? null : new Date(valor.getTime());
    }
    const str = String(valor).trim();
    const matchDia = str.match(/^(\d{4}-\d{2}-\d{2})/);
    if (matchDia) {
        const d = new Date(`${matchDia[1]}T12:00:00`);
        return Number.isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? null : d;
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
 * Helper: Verifica si un rubro documental tiene entradas cargadas (con link o registro).
 */
const tieneRegistrosRubro = (rubro) => {
    if (!rubro) return false;
    if (Array.isArray(rubro)) {
        return rubro.some(
            item => item && (
                (item.linkDrive && String(item.linkDrive).trim().length > 0) ||
                (item.detalle && String(item.detalle).trim().length > 0) ||
                Boolean(item.fecha)
            )
        );
    }
    return Boolean(
        (rubro.linkDrive && String(rubro.linkDrive).trim().length > 0) ||
        (rubro.detalle && String(rubro.detalle).trim().length > 0) ||
        Boolean(rubro.fecha)
    );
};

/**
 * Helper: Verifica si existe al menos una Solicitud de Provisión (SPR) cargada
 */
const tieneAlgunaSprCargada = (oc) => {
    const lista = Array.isArray(oc.solicitudesProvision) ? oc.solicitudesProvision : [];
    const tieneEnArreglo = lista.some(
        spr => spr && (
            (spr.nroSolicitudProvision && String(spr.nroSolicitudProvision).trim().length > 0) ||
            (spr.linkDrive && String(spr.linkDrive).trim().length > 0)
        )
    );
    if (tieneEnArreglo) return true;
    return Boolean(oc.nroSolicitudProvision && String(oc.nroSolicitudProvision).trim().length > 0);
};

/**
 * Helper: Calcula métricas, plazos, prórroga ("hasta" una fecha), renglones y alertas de una OC / OCA
 */
const calcularMetricasOrdenCompra = (ocDoc) => {
    const oc = ocDoc.toObject ? ocDoc.toObject() : { ...ocDoc };

    // 1. Renglones y cantidades de la OC / OCA
    const renglones = Array.isArray(oc.renglones) ? oc.renglones : [];
    const totalRenglones = renglones.length;

    let renglonesIngresados = 0;
    let renglonesParciales = 0;
    let unidadesCitadas = 0;
    let unidadesIngresadas = 0;

    renglones.forEach(r => {
        const cantTotal = Math.max(0, Number(r.cantidad ?? 0));
        const cantIngRaw = Math.max(0, Number(r.cantidadIngresada ?? 0));
        const estaCompleto = Boolean(r.ingresado) || (cantTotal > 0 && cantIngRaw >= cantTotal);
        const cantIngEfectiva = estaCompleto
            ? (cantIngRaw > 0 ? cantIngRaw : cantTotal)
            : cantIngRaw;

        unidadesCitadas += cantTotal;
        unidadesIngresadas += cantIngEfectiva;

        if (estaCompleto) {
            renglonesIngresados++;
        } else if (cantIngEfectiva > 0) {
            renglonesParciales++;
        }
    });

    const renglonesPendientes = totalRenglones - renglonesIngresados;
    const renglonesCompletos = totalRenglones > 0 && renglonesPendientes === 0;

    // 2. Plazo, prórroga ("hasta" una fecha) y días restantes de la OC / OCA
    let fechaVencimiento = null;
    let diasRestantes = null;

    const fechaBase = parsearFechaSegura(oc.fechaInicioContrato) || parsearFechaSegura(oc.fechaPerfeccionamiento);
    const duracion = (oc.diasDuracion !== null && oc.diasDuracion !== undefined && oc.diasDuracion !== '')
        ? Number(oc.diasDuracion)
        : null;

    if (fechaBase && duracion !== null && !Number.isNaN(duracion)) {
        const venc = new Date(fechaBase.getTime());

        if (oc.tipoDias === 'HABILES') {
            let agregados = 0;
            while (agregados < duracion) {
                venc.setDate(venc.getDate() + 1);
                const diaSemana = venc.getDay(); // 0 = Domingo, 6 = Sábado
                if (diaSemana !== 0 && diaSemana !== 6) {
                    agregados++;
                }
            }
        } else {
            venc.setDate(venc.getDate() + duracion);
        }

        fechaVencimiento = venc;
    }

    // Si se cargó prórroga "hasta" una fecha, ese es el vencimiento vigente
    const fechaProrrogaParseada = parsearFechaSegura(oc.fechaProrrogaHasta);
    const tieneFechaProrroga = Boolean(fechaProrrogaParseada);
    if (tieneFechaProrroga) {
        fechaVencimiento = fechaProrrogaParseada;
    }

    if (fechaVencimiento) {
        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        const vencNormalizado = new Date(fechaVencimiento.getTime());
        vencNormalizado.setHours(0, 0, 0, 0);

        const diffMs = vencNormalizado - hoy;
        diasRestantes = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    }

    const tieneProrroga = tieneFechaProrroga || Number(oc.prorrogaDias || 0) > 0;

    // 3. Condiciones de estado y alertas
    const tipoDoc = (oc.tipoDocumento || 'OC').toUpperCase();
    const tienePerfeccionamiento = Boolean(parsearFechaSegura(oc.fechaPerfeccionamiento));
    const tieneSpr = tieneAlgunaSprCargada(oc);

    const cierre = oc.cierre || {};
    const tieneNotifIncumplimiento =
        tieneAlgunLinkCargado(cierre.notificacionIncumplimiento) ||
        tieneRegistrosRubro(cierre.notificacionIncumplimiento);
    const tieneEmail = tieneAlgunLinkCargado(cierre.comunicacionesEmail);
    const tieneGde = tieneAlgunLinkCargado(cierre.gde);

    const tieneDocumentacionElevacion =
        tieneAlgunLinkCargado(cierre.actaCre) ||
        tieneAlgunLinkCargado(cierre.remito) ||
        tieneAlgunLinkCargado(cierre.cap) ||
        tieneAlgunLinkCargado(cierre.planillaIngreso);

    const estaCompleta = tieneGde && renglonesCompletos;
    const plazoVencido = !estaCompleta && typeof diasRestantes === 'number' && diasRestantes < 0;
    const porVencerSieteDias =
        !estaCompleta &&
        typeof diasRestantes === 'number' &&
        diasRestantes >= 0 &&
        diasRestantes <= 7;

    const alertas = [];

    if (estaCompleta) {
        alertas.push({ codigo: 'COMPLETO', label: 'Completo', tono: 'verde_fuerte', prioridad: 10 });
    } else {
        // Prioridad 1: Notificación de Incumplimiento ya efectuada -> cartel negro
        if (tieneNotifIncumplimiento) {
            alertas.push({
                codigo: 'NOTIF_INCUMPLIMIENTO',
                label: 'Notificación de Incumplimiento',
                tono: 'negro',
                prioridad: 1
            });
        }

        // Prioridad 2: Plazo vencido sin cerrar (y sin notificación aún) -> incumplimiento en rojo
        if (plazoVencido && !tieneNotifIncumplimiento) {
            alertas.push({
                codigo: 'INCUMPLIMIENTO',
                label: 'Incumplimiento',
                tono: 'rojo_fuerte',
                prioridad: 2
            });
        }

        // Prioridad 3: Continúa con prórroga (sigue el mismo ciclo de alertas sobre el plazo prorrogado)
        if (tieneProrroga) {
            alertas.push({
                codigo: 'CONTINUA_PRORROGA',
                label: 'Continúa con prórroga',
                tono: 'azul',
                prioridad: 3
            });
        }

        // Prioridad 4: Continúa con intimación (link de email cargado + prórroga)
        if (tieneEmail && tieneProrroga) {
            alertas.push({
                codigo: 'CONTINUA_INTIMACION',
                label: 'Continúa con intimación',
                tono: 'rojo',
                prioridad: 4
            });
        }

        // Prioridad 5: Enviar Email (faltan 7 días o menos y aún no venció)
        if (porVencerSieteDias) {
            alertas.push({
                codigo: 'ENVIAR_EMAIL',
                label: 'Enviar Email',
                tono: 'naranja',
                prioridad: 5
            });
        }

        // Prioridad 6: Incompleto (hay renglones sin ingresar en la OC/OCA)
        if (renglonesPendientes > 0) {
            alertas.push({
                codigo: 'INCOMPLETO',
                label: 'Incompleto',
                tono: 'amarillo',
                prioridad: 6
            });
        }

        // Prioridad 7: A Espera de finalizar (renglones completos y documentación de elevación con link, esperando link GDE)
        if (renglonesCompletos && tieneDocumentacionElevacion && !tieneGde) {
            alertas.push({
                codigo: 'ESPERA_FINALIZAR',
                label: 'A Espera de finalizar',
                tono: 'azul',
                prioridad: 7
            });
        }

        // Prioridad 8: Esperando SPR (OCA sin fecha de perfeccionamiento ni SPR)
        if (tipoDoc === 'OCA' && !tienePerfeccionamiento && !tieneSpr) {
            alertas.push({
                codigo: 'ESPERANDO_SPR',
                label: 'Esperando SPR',
                tono: 'amarillo',
                prioridad: 8
            });
        }

        // Prioridad 9: Iniciado (fecha de perfeccionamiento puesta; OC sin exigir SPR o OCA con SPR)
        if (tienePerfeccionamiento && (tipoDoc === 'OC' || (tipoDoc === 'OCA' && tieneSpr))) {
            alertas.push({
                codigo: 'INICIADO',
                label: 'Iniciado',
                tono: 'verde',
                prioridad: 9
            });
        }
    }

    alertas.sort((a, b) => a.prioridad - b.prioridad);

    return {
        ...oc,
        metricas: {
            totalRenglones,
            renglonesIngresados,
            renglonesParciales,
            renglonesPendientes,
            renglonesCompletos,
            unidadesCitadas,
            unidadesIngresadas,
            totalSpr: Array.isArray(oc.solicitudesProvision) ? oc.solicitudesProvision.length : 0,
            tieneGde,
            tieneProrroga,
            tieneNotifIncumplimiento,
            plazoVencido,
            estaCompleta,
            fechaVencimiento,
            diasRestantes,
            alertas,
            alertaPrincipal: alertas.length > 0 ? alertas[0] : null
        }
    };
};

/**
 * Helper: Calcula métricas consolidadas del Proceso y de cada OC / OCA interna
 */
const calcularMetricasProceso = (procesoDoc) => {
    const p = procesoDoc.toObject ? procesoDoc.toObject() : { ...procesoDoc };

    let ordenesRaw = Array.isArray(p.ordenesCompra) ? [...p.ordenesCompra] : [];

    // Compatibilidad con estructura anterior si ordenesCompra está vacío pero había campos en la raíz
    const tieneDatosRaizViejos =
        p.nroOrdenCompra ||
        p.nroSolicitudProvision ||
        p.fechaPerfeccionamiento ||
        p.fechaInicioContrato ||
        (Array.isArray(p.renglones) && p.renglones.length > 0) ||
        (p.cierre && Object.values(p.cierre).some(v => Array.isArray(v) ? v.length > 0 : Boolean(v?.linkDrive || v?.detalle)));

    if (ordenesRaw.length === 0 && tieneDatosRaizViejos) {
        ordenesRaw = [{
            tipoDocumento: p.tipoDocumento || 'OC',
            nroOrdenCompra: p.nroOrdenCompra || '',
            solicitudesProvision: p.nroSolicitudProvision
                ? [{ nroSolicitudProvision: p.nroSolicitudProvision, fecha: null, detalle: '', linkDrive: '' }]
                : [],
            fechaPerfeccionamiento: p.fechaPerfeccionamiento || null,
            fechaInicioContrato: p.fechaInicioContrato || null,
            diasDuracion: p.diasDuracion ?? null,
            fechaProrrogaHasta: p.fechaProrrogaHasta || null,
            prorrogaDias: p.prorrogaDias ?? 0,
            tipoDias: p.tipoDias || 'CORRIDOS',
            renglones: p.renglones || [],
            cierre: p.cierre || {}
        }];
    }

    const ordenesCalculadas = ordenesRaw.map(calcularMetricasOrdenCompra);

    const totalOrdenes = ordenesCalculadas.length;
    const ordenesCompletas = ordenesCalculadas.filter(oc => oc.metricas.estaCompleta).length;
    const ordenesPendientes = totalOrdenes - ordenesCompletas;

    // Estado macro del Proceso: COMPLETO si tiene OC/OCA y todas están completas; sino INCOMPLETO
    const estadoGeneralProceso = (totalOrdenes > 0 && ordenesCompletas === totalOrdenes)
        ? 'COMPLETO'
        : 'INCOMPLETO';

    const totalRenglones = ordenesCalculadas.reduce((acc, oc) => acc + oc.metricas.totalRenglones, 0);
    const renglonesIngresados = ordenesCalculadas.reduce((acc, oc) => acc + oc.metricas.renglonesIngresados, 0);
    const renglonesParciales = ordenesCalculadas.reduce((acc, oc) => acc + oc.metricas.renglonesParciales, 0);
    const renglonesPendientes = ordenesCalculadas.reduce((acc, oc) => acc + oc.metricas.renglonesPendientes, 0);
    const unidadesCitadas = ordenesCalculadas.reduce((acc, oc) => acc + oc.metricas.unidadesCitadas, 0);
    const unidadesIngresadas = ordenesCalculadas.reduce((acc, oc) => acc + oc.metricas.unidadesIngresadas, 0);
    const totalSpr = ordenesCalculadas.reduce((acc, oc) => acc + oc.metricas.totalSpr, 0);

    const alertasConsolidado = [];
    ordenesCalculadas.forEach(oc => {
        (oc.metricas.alertas || []).forEach(al => {
            alertasConsolidado.push({
                ...al,
                nroOrdenCompra: oc.nroOrdenCompra || oc.tipoDocumento
            });
        });
    });
    alertasConsolidado.sort((a, b) => a.prioridad - b.prioridad);

    return {
        ...p,
        ordenesCompra: ordenesCalculadas,
        estadoGeneralProceso,
        metricas: {
            totalOrdenes,
            ordenesCompletas,
            ordenesPendientes,
            totalRenglones,
            renglonesIngresados,
            renglonesParciales,
            renglonesPendientes,
            unidadesCitadas,
            unidadesIngresadas,
            totalSpr,
            alertasConsolidado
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