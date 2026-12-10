import React, { useState, useEffect, useMemo } from 'react';
import API from '../services/api';

const RUBROS_CIERRE = [
    { key: 'actaCre', label: 'Acta CRE', grupo: 'CIERRE' },
    { key: 'remito', label: 'Remito', grupo: 'CIERRE' },
    { key: 'cap', label: 'CAP', grupo: 'CIERRE' },
    { key: 'planillaIngreso', label: 'Planilla de Ingreso', grupo: 'CIERRE' },
    { key: 'gde', label: 'GDE', grupo: 'CIERRE' },
    { key: 'comunicacionesEmail', label: 'Comunicaciones por Email', grupo: 'CIERRE' },
    { key: 'notificacionIncumplimiento', label: 'Notificación de Incumplimiento', grupo: 'INCUMPLIMIENTO' },
    { key: 'actaIncumplimiento', label: 'Acta de Incumplimiento', grupo: 'INCUMPLIMIENTO' },
    { key: 'elevacionIncumplimiento', label: 'Elevación de Incumplimiento', grupo: 'INCUMPLIMIENTO' }
];

const crearCierreVacio = () => ({
    actaCre: [],
    remito: [],
    cap: [],
    planillaIngreso: [],
    gde: [],
    comunicacionesEmail: [],
    notificacionIncumplimiento: [],
    actaIncumplimiento: [],
    elevacionIncumplimiento: []
});

const crearOcVacia = (indice = 1) => ({
    tipoDocumento: 'OC',
    nroOrdenCompra: '',
    proveedor: '',
    observaciones: '',
    solicitudesProvision: [],
    fechaPerfeccionamiento: '',
    fechaInicioContrato: '',
    diasDuracion: '',
    fechaProrrogaHasta: '',
    tipoDias: 'CORRIDOS',
    renglones: [
        {
            nroRenglon: String(indice),
            alternativa: '',
            codigoItem: '',
            descripcion: '',
            cantidad: 1,
            cantidadIngresada: 0,
            ingresado: false,
            observaciones: ''
        }
    ],
    cierre: crearCierreVacio()
});

const ESTADO_INICIAL_FORM = {
    nroProceso: '',
    nroExpediente: '',
    nroMe: '',
    detalle: '',
    especificacionesTecnicas: [],
    pliegoBasesCondiciones: { detalle: '', linkDrive: '' },
    resolucion: { detalle: '', linkDrive: '' },
    ordenesCompra: []
};

const tieneUrl = (url) => Boolean(url && String(url).trim().length > 0);

const formatearFechaCorta = (fechaValor) => {
    if (!fechaValor) return '—';
    const isoDia = String(fechaValor).substring(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDia)) {
        const d = new Date(fechaValor);
        return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-AR');
    }
    const d = new Date(`${isoDia}T12:00:00`);
    return Number.isNaN(d.getTime()) ? isoDia : d.toLocaleDateString('es-AR');
};

const normalizarListaRubro = (valor) => {
    if (Array.isArray(valor)) {
        return valor.map(item => ({
            detalle: item?.detalle || '',
            linkDrive: item?.linkDrive || '',
            fecha: item?.fecha ? String(item.fecha).substring(0, 10) : ''
        }));
    }
    if (valor && (valor.detalle || valor.linkDrive || valor.fecha)) {
        return [{
            detalle: valor.detalle || '',
            linkDrive: valor.linkDrive || '',
            fecha: valor.fecha ? String(valor.fecha).substring(0, 10) : ''
        }];
    }
    return [];
};

const normalizarOrdenCompra = (oc) => {
    const cierrePrevio = oc?.cierre || {};
    const cierreNormalizado = {};
    RUBROS_CIERRE.forEach(({ key }) => {
        cierreNormalizado[key] = normalizarListaRubro(cierrePrevio[key]);
    });

    const sprLista = Array.isArray(oc?.solicitudesProvision) ? oc.solicitudesProvision : [];
    const sprNormalizadas = sprLista.length > 0
        ? sprLista.map(s => ({
            nroSolicitudProvision: s?.nroSolicitudProvision || '',
            fecha: s?.fecha ? String(s.fecha).substring(0, 10) : '',
            detalle: s?.detalle || '',
            linkDrive: s?.linkDrive || ''
        }))
        : (oc?.nroSolicitudProvision ? [{
            nroSolicitudProvision: oc.nroSolicitudProvision,
            fecha: '',
            detalle: '',
            linkDrive: ''
        }] : []);

    const renglonesNorm = (Array.isArray(oc?.renglones) ? oc.renglones : []).map(r => {
        const cantTotal = Number(r?.cantidad ?? 0);
        const cantIng = r?.cantidadIngresada !== undefined && r?.cantidadIngresada !== null
            ? Number(r.cantidadIngresada)
            : (r?.ingresado ? cantTotal : 0);
        const completo = Boolean(r?.ingresado) || (cantTotal > 0 && cantIng >= cantTotal);
        return {
            nroRenglon: r?.nroRenglon || '',
            alternativa: r?.alternativa || '',
            codigoItem: r?.codigoItem || '',
            descripcion: r?.descripcion || '',
            cantidad: cantTotal,
            cantidadIngresada: cantIng,
            ingresado: completo,
            observaciones: r?.observaciones || ''
        };
    });

    return {
        tipoDocumento: oc?.tipoDocumento || 'OC',
        nroOrdenCompra: oc?.nroOrdenCompra || '',
        proveedor: oc?.proveedor || '',
        observaciones: oc?.observaciones || '',
        solicitudesProvision: sprNormalizadas,
        fechaPerfeccionamiento: oc?.fechaPerfeccionamiento ? String(oc.fechaPerfeccionamiento).substring(0, 10) : '',
        fechaInicioContrato: oc?.fechaInicioContrato ? String(oc.fechaInicioContrato).substring(0, 10) : '',
        diasDuracion: oc?.diasDuracion !== null && oc?.diasDuracion !== undefined ? oc.diasDuracion : '',
        fechaProrrogaHasta: oc?.fechaProrrogaHasta ? String(oc.fechaProrrogaHasta).substring(0, 10) : '',
        prorrogaDias: oc?.prorrogaDias !== null && oc?.prorrogaDias !== undefined ? oc.prorrogaDias : 0,
        tipoDias: oc?.tipoDias || 'CORRIDOS',
        renglones: renglonesNorm,
        cierre: cierreNormalizado
    };
};

const getEstadoRenglon = (r) => {
    const cantTotal = Number(r?.cantidad ?? 0);
    const cantIng = r?.ingresado
        ? (Number(r?.cantidadIngresada ?? 0) > 0 ? Number(r.cantidadIngresada) : cantTotal)
        : Number(r?.cantidadIngresada ?? 0);

    if (Boolean(r?.ingresado) || (cantTotal > 0 && cantIng >= cantTotal)) {
        return { estado: 'INGRESADO', cantTotal, cantIng };
    }
    if (cantIng > 0) {
        return { estado: 'PARCIAL', cantTotal, cantIng };
    }
    return { estado: 'PENDIENTE', cantTotal, cantIng };
};

const cumpleFiltroEstadoOc = (oc, filtroEstado) => {
    if (!filtroEstado || filtroEstado === 'TODAS') return true;
    const om = oc?.metricas || {};
    const codigos = new Set((om.alertas || []).map(a => a.codigo));

    if (filtroEstado === 'COMPLETAS') {
        return Boolean(om.estaCompleta) || codigos.has('COMPLETO');
    }
    if (filtroEstado === 'ENVIAR_EMAIL') {
        return codigos.has('ENVIAR_EMAIL') || codigos.has('CONTINUA_INTIMACION');
    }
    if (filtroEstado === 'INCUMPLIMIENTO') {
        return codigos.has('INCUMPLIMIENTO') || codigos.has('NOTIF_INCUMPLIMIENTO') || Boolean(om.tieneNotifIncumplimiento);
    }
    return true;
};

const describirAlerta = (al, om) => {
    const dias = om?.diasRestantes;
    switch (al?.codigo) {
        case 'NOTIF_INCUMPLIMIENTO':
            return 'Notificación de incumplimiento cargada/efectuada.';
        case 'INCUMPLIMIENTO':
            return typeof dias === 'number' && dias < 0
                ? `Plazo vencido hace ${Math.abs(dias)} días sin cierre completo.`
                : 'Orden en situación de incumplimiento.';
        case 'CONTINUA_INTIMACION':
            return 'Tiene comunicaciones por email cargadas y prórroga vigente.';
        case 'ENVIAR_EMAIL':
            return typeof dias === 'number'
                ? (dias < 0
                    ? `Plazo vencido hace ${Math.abs(dias)} días; revisar intimación o cierre.`
                    : `Quedan ${dias} días para el vencimiento; corresponde avisar.`)
                : 'Próximo a vencer; corresponde notificar.';
        case 'INCOMPLETO':
            return `${om?.renglonesPendientes ?? 'Hay'} renglón(es) sin recepción completa.`;
        case 'CONTINUA_PRORROGA':
            return 'Tramo extendido por prórroga; sigue las reglas normales de control.';
        case 'ESPERA_FINALIZAR':
            return 'Recepción completa y documentación elevada; falta link GDE.';
        case 'ESPERANDO_SPR':
            return 'OCA pendiente de perfeccionamiento o Solicitud de Provisión.';
        case 'INICIADO':
            return 'Orden activa dentro del plazo de ejecución.';
        case 'COMPLETO':
            return 'Recepción y documentación de cierre completas.';
        default:
            return om?.observacionAlerta || '';
    }
};

const CrePage = () => {
    // Control de acceso y comisión activa ('CRE-A' | 'CRE-B' | null)
    const [comisionActiva, setComisionActiva] = useState(null);
    const [comisionPendientePin, setComisionPendientePin] = useState(null);
    const [pinInput, setPinInput] = useState('');
    const [errorPin, setErrorPin] = useState('');
    const [verificandoPin, setVerificandoPin] = useState(false);

    // Listado, expansión, filtro rápido por estado y buscadores
    const [procesos, setProcesos] = useState([]);
    const [loading, setLoading] = useState(false);
    const [filtroEstadoOc, setFiltroEstadoOc] = useState('TODAS'); // 'TODAS' | 'COMPLETAS' | 'ENVIAR_EMAIL' | 'INCUMPLIMIENTO'
    const [busquedaProceso, setBusquedaProceso] = useState('');
    const [busquedaOcImpresion, setBusquedaOcImpresion] = useState('');
    const [ocSeleccionadaClave, setOcSeleccionadaClave] = useState('');
    const [procesosExpandidos, setProcesosExpandidos] = useState({});

    // Modal de Carga / Edición
    const [modalAbierto, setModalAbierto] = useState(false);
    const [tabActiva, setTabActiva] = useState('PROCESO');
    const [ocSeleccionadaIdx, setOcSeleccionadaIdx] = useState(0);
    const [subTabOc, setSubTabOc] = useState('DATOS_SPR');
    const [procesoEditandoId, setProcesoEditandoId] = useState(null);
    const [formData, setFormData] = useState(ESTADO_INICIAL_FORM);
    const [guardando, setGuardando] = useState(false);

    // --- 1. MANEJO DE PUERTA DE INGRESO Y PIN ---
    const abrirSelectorPin = (comision) => {
        setComisionPendientePin(comision);
        setPinInput('');
        setErrorPin('');
    };

    const handleVerificarPin = async (e) => {
        e.preventDefault();
        if (!pinInput.trim()) {
            setErrorPin('Ingrese el código numérico.');
            return;
        }
        try {
            setVerificandoPin(true);
            setErrorPin('');
            const res = await API.post('/cre/verificar-pin', {
                comision: comisionPendientePin,
                pin: pinInput.trim()
            });

            if (res.data?.ok) {
                setComisionActiva(comisionPendientePin);
                setComisionPendientePin(null);
                setPinInput('');
            }
        } catch (err) {
            setErrorPin(err.response?.data?.message || 'Código numérico incorrecto.');
        } finally {
            setVerificandoPin(false);
        }
    };

    const cerrarSesionCre = () => {
        setComisionActiva(null);
        setProcesos([]);
        setFiltroEstadoOc('TODAS');
        setBusquedaProceso('');
        setBusquedaOcImpresion('');
        setOcSeleccionadaClave('');
        setProcesosExpandidos({});
    };

    // --- 2. CARGA DE PROCESOS (OCULTOS / COLAPSADOS POR DEFECTO) ---
    useEffect(() => {
        if (comisionActiva) {
            cargarProcesos();
        }
    }, [comisionActiva]);

    const cargarProcesos = async () => {
        try {
            setLoading(true);
            const res = await API.get(`/cre/${comisionActiva}`);
            const lista = Array.isArray(res.data) ? res.data : [];
            setProcesos(lista);
            setProcesosExpandidos({});
        } catch (error) {
            console.error('Error cargando procesos CRE:', error);
            alert('Error al obtener los procesos de ' + comisionActiva);
        } finally {
            setLoading(false);
        }
    };

    const toggleExpandirProceso = (id) => {
        setProcesosExpandidos(prev => ({ ...prev, [id]: !prev[id] }));
    };

    // --- LISTADO CONSOLIDADO DE OC / OCA ---
    const todasLasOrdenes = useMemo(() => {
        const items = [];
        procesos.forEach((p, pIdx) => {
            (p.ordenesCompra || []).forEach((oc, ocIdx) => {
                const clave = `${p._id || pIdx}__${oc._id || ocIdx}`;
                const nroOc = oc.nroOrdenCompra || `Orden #${ocIdx + 1}`;
                const sprTexto = (oc.solicitudesProvision || [])
                    .map(s => s.nroSolicitudProvision)
                    .filter(Boolean)
                    .join(', ');
                items.push({
                    clave,
                    proceso: p,
                    oc,
                    ocIdx,
                    etiqueta: `${oc.tipoDocumento || 'OC'} ${nroOc} — Proc. ${p.nroProceso || 'S/N'}${oc.proveedor ? ` (${oc.proveedor})` : ''}`,
                    busquedaTexto: `${p.nroProceso || ''} ${p.nroExpediente || ''} ${nroOc} ${oc.proveedor || ''} ${sprTexto}`.toLowerCase()
                });
            });
        });
        return items;
    }, [procesos]);

    const conteosEstadosOc = useMemo(() => {
        let completas = 0;
        let enviarEmail = 0;
        let incumplimiento = 0;

        todasLasOrdenes.forEach(({ oc }) => {
            if (cumpleFiltroEstadoOc(oc, 'COMPLETAS')) completas++;
            if (cumpleFiltroEstadoOc(oc, 'ENVIAR_EMAIL')) enviarEmail++;
            if (cumpleFiltroEstadoOc(oc, 'INCUMPLIMIENTO')) incumplimiento++;
        });

        return {
            total: todasLasOrdenes.length,
            completas,
            enviarEmail,
            incumplimiento
        };
    }, [todasLasOrdenes]);

    const ordenesFiltradasPorEstado = useMemo(() => {
        if (filtroEstadoOc === 'TODAS') return [];
        const q = busquedaProceso.trim().toLowerCase();
        return todasLasOrdenes.filter(({ oc, busquedaTexto }) => {
            if (!cumpleFiltroEstadoOc(oc, filtroEstadoOc)) return false;
            if (!q) return true;
            return busquedaTexto.includes(q);
        });
    }, [todasLasOrdenes, filtroEstadoOc, busquedaProceso]);

    const ordenesFiltradasParaImprimir = useMemo(() => {
        const q = busquedaOcImpresion.trim().toLowerCase();
        if (!q) return todasLasOrdenes;
        return todasLasOrdenes.filter(item => item.busquedaTexto.includes(q));
    }, [todasLasOrdenes, busquedaOcImpresion]);

    const ordenSeleccionadaParaPdf = useMemo(() => {
        if (!todasLasOrdenes.length) return null;
        if (ocSeleccionadaClave) {
            const encontrada = todasLasOrdenes.find(item => item.clave === ocSeleccionadaClave);
            if (encontrada) return encontrada;
        }
        return ordenesFiltradasParaImprimir[0] || todasLasOrdenes[0];
    }, [todasLasOrdenes, ordenesFiltradasParaImprimir, ocSeleccionadaClave]);

    const handleImprimirPdfOrden = (itemDirecto = null) => {
        const objetivo = itemDirecto || ordenSeleccionadaParaPdf;
        if (!objetivo) {
            alert('No hay ninguna OC / OCA seleccionada para imprimir.');
            return;
        }

        const { proceso, oc } = objetivo;
        const om = oc.metricas || {};
        const alertas = om.alertas || [];
        const renglones = oc.renglones || [];
        const sprLista = oc.solicitudesProvision || [];
        const tieneProrroga = Boolean(oc.fechaProrrogaHasta) || Number(oc.prorrogaDias || 0) > 0;

        const filasRenglonesHtml = renglones.length === 0
            ? '<tr><td colspan="7" style="text-align:center;color:#64748b;padding:12px;">Sin renglones cargados en esta OC / OCA.</td></tr>'
            : renglones.map((r, idx) => {
                const { estado: estadoRecepcion, cantTotal, cantIng } = getEstadoRenglon(r);
                const bgEstado = estadoRecepcion === 'INGRESADO'
                    ? 'background:#dcfce7;color:#166534;'
                    : (estadoRecepcion === 'PARCIAL' ? 'background:#fef3c7;color:#92400e;' : 'background:#fee2e2;color:#991b1b;');

                return `
                    <tr>
                        <td style="text-align:center;font-weight:bold;">${r.nroRenglon || idx + 1}</td>
                        <td>${r.codigoItem || '—'}</td>
                        <td>${r.descripcion || '—'}</td>
                        <td style="text-align:right;">${cantTotal}</td>
                        <td style="text-align:right;">${cantIng}</td>
                        <td style="text-align:center;"><span style="display:inline-block;padding:2px 7px;border-radius:4px;font-size:10px;font-weight:bold;${bgEstado}">${estadoRecepcion}</span></td>
                        <td>${r.observaciones || '—'}</td>
                    </tr>
                `;
            }).join('');

        const alertasHtml = alertas.length === 0
            ? '<span style="color:#64748b;">Sin alertas activas</span>'
            : alertas.map(a => {
                const desc = describirAlerta(a, om);
                return `<div style="margin-bottom:4px;"><strong>• ${a.label}</strong>${desc ? `: ${desc}` : ''}</div>`;
            }).join('');

        const cierreItemsHtml = [];
        RUBROS_CIERRE.forEach(({ key, label }) => {
            (oc.cierre?.[key] || []).forEach(item => {
                if (item.fecha || item.detalle || item.linkDrive) {
                    cierreItemsHtml.push(`
                        <li>
                            <strong>${label}</strong>
                            ${item.fecha ? ` (${formatearFechaCorta(item.fecha)})` : ''}:
                            ${item.detalle || 'Sin detalle'}
                            ${item.linkDrive ? ` — <a href="${item.linkDrive}">Link Drive</a>` : ''}
                        </li>
                    `);
                }
            });
        });

        const ventanaImpresion = window.open('', '_blank', 'width=960,height=780');
        if (!ventanaImpresion) {
            alert('El navegador bloqueó la ventana emergente. Habilitá pop-ups para imprimir en PDF.');
            return;
        }

        ventanaImpresion.document.write(`
            <!DOCTYPE html>
            <html lang="es">
            <head>
                <meta charset="utf-8" />
                <title>Novedades ${oc.tipoDocumento || 'OC'} ${oc.nroOrdenCompra || ''}</title>
                <style>
                    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 24px; font-size: 12px; }
                    .header-box { border: 1px solid #cbd5e1; border-top: 5px solid #1b3a57; border-radius: 8px; padding: 14px 18px; background: #f8fafc; margin-bottom: 16px; }
                    .title-row { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 10px; }
                    .title-main { font-size: 18px; font-weight: bold; color: #1b3a57; }
                    .meta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px 14px; font-size: 11px; }
                    .prorroga-box { margin-top: 10px; padding: 7px 10px; border-radius: 6px; background: #fffbeb; border: 1px solid #f59e0b; color: #92400e; font-weight: bold; }
                    .estado-box { margin-top: 10px; padding: 8px 10px; border-radius: 6px; background: #ffffff; border: 1px solid #cbd5e1; font-size: 11px; }
                    h3 { margin: 16px 0 8px 0; font-size: 13px; color: #1b3a57; text-transform: uppercase; letter-spacing: 0.4px; }
                    table { width: 100%; border-collapse: collapse; font-size: 11px; }
                    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: top; }
                    th { background: #1b3a57; color: #ffffff; text-align: left; }
                    ul { margin: 6px 0 0 18px; padding: 0; font-size: 11px; }
                    li { margin-bottom: 4px; }
                    .no-print { margin-bottom: 14px; text-align: right; }
                    .btn-print { background: #1b3a57; color: #fff; border: none; padding: 8px 14px; border-radius: 6px; font-weight: bold; cursor: pointer; }
                    @media print { .no-print { display: none; } body { margin: 10px; } }
                </style>
            </head>
            <body>
                <div class="no-print">
                    <button class="btn-print" onclick="window.print()">🖨️ Imprimir / Guardar como PDF</button>
                </div>

                <div class="header-box">
                    <div class="title-row">
                        <div class="title-main">${comisionActiva} — ${oc.tipoDocumento || 'OC'} ${oc.nroOrdenCompra || 'S/N'}</div>
                        <div style="font-size:11px;font-weight:bold;color:#475569;">Emitido: ${new Date().toLocaleDateString('es-AR')}</div>
                    </div>
                    <div class="meta-grid">
                        <div><strong>Proceso:</strong> ${proceso.nroProceso || '—'}</div>
                        <div><strong>Expediente:</strong> ${proceso.nroExpediente || '—'}</div>
                        <div><strong>ME:</strong> ${proceso.nroMe || '—'}</div>
                        <div><strong>Proveedor:</strong> ${oc.proveedor || '—'}</div>
                        <div><strong>Perfeccionamiento:</strong> ${formatearFechaCorta(oc.fechaPerfeccionamiento)}</div>
                        <div><strong>Inicio / Vencimiento:</strong> ${formatearFechaCorta(oc.fechaInicioContrato)} / ${om.fechaVencimiento ? formatearFechaCorta(om.fechaVencimiento) : '—'}</div>
                    </div>
                    ${tieneProrroga ? `<div class="prorroga-box">⚠️ CONTINÚA CON PRÓRROGA — Hasta el ${formatearFechaCorta(oc.fechaProrrogaHasta)}</div>` : ''}
                    <div class="estado-box">
                        <div style="margin-bottom:4px;">
                            <strong>Estado y recepción general:</strong>
                            ${om.renglonesIngresados ?? 0}/${om.totalRenglones ?? renglones.length} renglones ingresados
                            ${!om.estaCompleta && om.diasRestantes !== null && om.diasRestantes !== undefined ? ` • Días restantes: <strong>${om.diasRestantes}</strong>` : ''}
                        </div>
                        <div><strong>Alertas / Novedades:</strong></div>
                        ${alertasHtml}
                        ${sprLista.length > 0 ? `<div style="margin-top:6px;"><strong>SPR:</strong> ${sprLista.map(s => `${s.nroSolicitudProvision || 'S/N'}${s.fecha ? ` (${formatearFechaCorta(s.fecha)})` : ''}`).join(' | ')}</div>` : ''}
                    </div>
                </div>

                <h3>Detalle de Renglones y Estado de Recepción</h3>
                <table>
                    <thead>
                        <tr>
                            <th style="width:65px;text-align:center;">Renglón</th>
                            <th style="width:105px;">Código</th>
                            <th>Descripción</th>
                            <th style="width:65px;text-align:right;">Cant.</th>
                            <th style="width:75px;text-align:right;">Ingresada</th>
                            <th style="width:95px;text-align:center;">Recepción</th>
                            <th>Observaciones</th>
                        </tr>
                    </thead>
                    <tbody>${filasRenglonesHtml}</tbody>
                </table>

                <h3>Novedades, Cierre e Incumplimientos</h3>
                ${cierreItemsHtml.length > 0 ? `<ul>${cierreItemsHtml.join('')}</ul>` : '<div style="font-size:11px;color:#64748b;">Sin movimientos de cierre o incumplimiento registrados.</div>'}
            </body>
            </html>
        `);
        ventanaImpresion.document.close();
    };

    // --- 3. ABRIR MODAL (NUEVO / EDITAR) ---
    const abrirModalNuevo = () => {
        setProcesoEditandoId(null);
        setFormData({
            ...JSON.parse(JSON.stringify(ESTADO_INICIAL_FORM)),
            ordenesCompra: [crearOcVacia(1)]
        });
        setTabActiva('PROCESO');
        setOcSeleccionadaIdx(0);
        setSubTabOc('DATOS_SPR');
        setModalAbierto(true);
    };

    const abrirModalEditar = (proceso, tabInicial = 'PROCESO', ocIdx = 0, subTab = 'DATOS_SPR') => {
        setProcesoEditandoId(proceso._id);

        let ordenesBase = Array.isArray(proceso.ordenesCompra) ? proceso.ordenesCompra : [];

        const tieneDatosRaizViejos =
            proceso.nroOrdenCompra ||
            proceso.nroSolicitudProvision ||
            proceso.fechaPerfeccionamiento ||
            proceso.fechaInicioContrato ||
            (Array.isArray(proceso.renglones) && proceso.renglones.length > 0) ||
            (proceso.cierre && Object.values(proceso.cierre).some(v => Array.isArray(v) ? v.length > 0 : Boolean(v?.linkDrive || v?.detalle)));

        if (ordenesBase.length === 0 && tieneDatosRaizViejos) {
            ordenesBase = [{
                tipoDocumento: proceso.tipoDocumento || 'OC',
                nroOrdenCompra: proceso.nroOrdenCompra || '',
                solicitudesProvision: proceso.nroSolicitudProvision
                    ? [{ nroSolicitudProvision: proceso.nroSolicitudProvision, fecha: '', detalle: '', linkDrive: '' }]
                    : [],
                fechaPerfeccionamiento: proceso.fechaPerfeccionamiento || '',
                fechaInicioContrato: proceso.fechaInicioContrato || '',
                diasDuracion: proceso.diasDuracion ?? '',
                fechaProrrogaHasta: proceso.fechaProrrogaHasta || '',
                prorrogaDias: proceso.prorrogaDias ?? 0,
                tipoDias: proceso.tipoDias || 'CORRIDOS',
                renglones: proceso.renglones || [],
                cierre: proceso.cierre || crearCierreVacio()
            }];
        }

        const ordenesNorm = ordenesBase.map(normalizarOrdenCompra);

        setFormData({
            nroProceso: proceso.nroProceso || '',
            nroExpediente: proceso.nroExpediente || '',
            nroMe: proceso.nroMe || '',
            detalle: proceso.detalle || '',
            especificacionesTecnicas: proceso.especificacionesTecnicas || [],
            pliegoBasesCondiciones: proceso.pliegoBasesCondiciones || { detalle: '', linkDrive: '' },
            resolucion: proceso.resolucion || { detalle: '', linkDrive: '' },
            ordenesCompra: ordenesNorm
        });
        setTabActiva(tabInicial);
        setOcSeleccionadaIdx(Math.min(ocIdx, Math.max(0, ordenesNorm.length - 1)));
        setSubTabOc(subTab);
        setModalAbierto(true);
    };

    const agregarOrdenCompra = () => {
        setFormData(prev => {
            const nuevaLista = [...prev.ordenesCompra, crearOcVacia(prev.ordenesCompra.length + 1)];
            setOcSeleccionadaIdx(nuevaLista.length - 1);
            return { ...prev, ordenesCompra: nuevaLista };
        });
        setTabActiva('ORDENES');
        setSubTabOc('DATOS_SPR');
    };

    const eliminarOrdenCompra = (idx) => {
        setFormData(prev => {
            const nuevaLista = prev.ordenesCompra.filter((_, i) => i !== idx);
            setOcSeleccionadaIdx(Math.max(0, Math.min(ocSeleccionadaIdx, nuevaLista.length - 1)));
            return { ...prev, ordenesCompra: nuevaLista };
        });
    };

    // --- 4. GUARDAR / ELIMINAR ---
    const handleGuardarProceso = async (e) => {
        e.preventDefault();
        if (!formData.nroProceso.trim()) {
            alert('El Número de Proceso es obligatorio para guardar.');
            setTabActiva('PROCESO');
            return;
        }

        try {
            setGuardando(true);
            const ordenesLimpias = (formData.ordenesCompra || []).map(oc => {
                const cierreLimpio = {};
                RUBROS_CIERRE.forEach(({ key }) => {
                    cierreLimpio[key] = (oc.cierre?.[key] || []).map(item => ({
                        detalle: item.detalle || '',
                        linkDrive: item.linkDrive || '',
                        fecha: item.fecha ? item.fecha : null
                    }));
                });

                const sprLimpias = (oc.solicitudesProvision || []).map(s => ({
                    nroSolicitudProvision: s.nroSolicitudProvision || '',
                    fecha: s.fecha ? s.fecha : null,
                    detalle: s.detalle || '',
                    linkDrive: s.linkDrive || ''
                }));

                const renglonesLimpios = (oc.renglones || []).map(r => {
                    const cantTotal = Math.max(0, Number(r.cantidad ?? 0));
                    const cantIng = Math.max(0, Number(r.cantidadIngresada ?? 0));
                    const completo = Boolean(r.ingresado) || (cantTotal > 0 && cantIng >= cantTotal);
                    return {
                        ...r,
                        cantidad: cantTotal,
                        cantidadIngresada: completo && cantIng === 0 ? cantTotal : cantIng,
                        ingresado: completo
                    };
                });

                return {
                    ...oc,
                    solicitudesProvision: sprLimpias,
                    renglones: renglonesLimpios,
                    fechaPerfeccionamiento: oc.fechaPerfeccionamiento || null,
                    fechaInicioContrato: oc.fechaInicioContrato || null,
                    diasDuracion: oc.diasDuracion === '' ? null : Number(oc.diasDuracion),
                    fechaProrrogaHasta: oc.fechaProrrogaHasta || null,
                    cierre: cierreLimpio
                };
            });

            const payload = {
                ...formData,
                ordenesCompra: ordenesLimpias
            };

            if (procesoEditandoId) {
                await API.put(`/cre/${comisionActiva}/${procesoEditandoId}`, payload);
            } else {
                await API.post(`/cre/${comisionActiva}`, payload);
            }

            setModalAbierto(false);
            cargarProcesos();
        } catch (error) {
            console.error('Error guardando proceso:', error);
            alert(error.response?.data?.message || 'Error al guardar el proceso.');
        } finally {
            setGuardando(false);
        }
    };

    const handleEliminarProceso = async (id, nroProceso) => {
        if (!window.confirm(`¿Está seguro de eliminar el proceso ${nroProceso} de ${comisionActiva}?`)) return;
        try {
            await API.delete(`/cre/${comisionActiva}/${id}`);
            cargarProcesos();
        } catch (error) {
            alert('No se pudo eliminar el proceso.');
        }
    };

    // --- HELPERS DE FORMULARIO ---
    const actualizarDocBaseProceso = (campo, subcampo, valor) => {
        setFormData(prev => ({
            ...prev,
            [campo]: { ...prev[campo], [subcampo]: valor }
        }));
    };

    const agregarEspecificacion = () => {
        setFormData(prev => ({
            ...prev,
            especificacionesTecnicas: [...prev.especificacionesTecnicas, { titulo: '', linkDrive: '' }]
        }));
    };

    const actualizarEspecificacion = (idx, campo, valor) => {
        const copia = [...formData.especificacionesTecnicas];
        copia[idx][campo] = valor;
        setFormData(prev => ({ ...prev, especificacionesTecnicas: copia }));
    };

    const eliminarEspecificacion = (idx) => {
        setFormData(prev => ({
            ...prev,
            especificacionesTecnicas: prev.especificacionesTecnicas.filter((_, i) => i !== idx)
        }));
    };

    const actualizarCampoOc = (ocIdx, campo, valor) => {
        setFormData(prev => {
            const lista = [...prev.ordenesCompra];
            lista[ocIdx] = { ...lista[ocIdx], [campo]: valor };
            return { ...prev, ordenesCompra: lista };
        });
    };

    const agregarSprOc = (ocIdx) => {
        setFormData(prev => {
            const lista = [...prev.ordenesCompra];
            const sprActuales = lista[ocIdx].solicitudesProvision || [];
            lista[ocIdx] = {
                ...lista[ocIdx],
                solicitudesProvision: [...sprActuales, { nroSolicitudProvision: '', fecha: '', detalle: '', linkDrive: '' }]
            };
            return { ...prev, ordenesCompra: lista };
        });
    };

    const actualizarSprOc = (ocIdx, sprIdx, campo, valor) => {
        setFormData(prev => {
            const lista = [...prev.ordenesCompra];
            const sprCopia = [...(lista[ocIdx].solicitudesProvision || [])];
            sprCopia[sprIdx] = { ...sprCopia[sprIdx], [campo]: valor };
            lista[ocIdx] = { ...lista[ocIdx], solicitudesProvision: sprCopia };
            return { ...prev, ordenesCompra: lista };
        });
    };

    const eliminarSprOc = (ocIdx, sprIdx) => {
        setFormData(prev => {
            const lista = [...prev.ordenesCompra];
            lista[ocIdx] = {
                ...lista[ocIdx],
                solicitudesProvision: (lista[ocIdx].solicitudesProvision || []).filter((_, i) => i !== sprIdx)
            };
            return { ...prev, ordenesCompra: lista };
        });
    };

    const agregarRenglonOc = (ocIdx) => {
        setFormData(prev => {
            const lista = [...prev.ordenesCompra];
            const renglonesActuales = lista[ocIdx].renglones || [];
            lista[ocIdx] = {
                ...lista[ocIdx],
                renglones: [
                    ...renglonesActuales,
                    {
                        nroRenglon: String(renglonesActuales.length + 1),
                        alternativa: '',
                        codigoItem: '',
                        descripcion: '',
                        cantidad: 1,
                        cantidadIngresada: 0,
                        ingresado: false,
                        observaciones: ''
                    }
                ]
            };
            return { ...prev, ordenesCompra: lista };
        });
    };

    const actualizarRenglonOc = (ocIdx, rIdx, campo, valor) => {
        setFormData(prev => {
            const lista = [...prev.ordenesCompra];
            const copia = [...(lista[ocIdx].renglones || [])];
            const actual = { ...copia[rIdx], [campo]: valor };

            const cantTotal = Number(actual.cantidad ?? 0);
            const cantIng = Number(actual.cantidadIngresada ?? 0);

            if (campo === 'ingresado') {
                if (valor === true && cantIng === 0 && cantTotal > 0) {
                    actual.cantidadIngresada = cantTotal;
                } else if (valor === false && cantIng >= cantTotal && cantTotal > 0) {
                    actual.cantidadIngresada = 0;
                }
            }

            if (campo === 'cantidadIngresada') {
                const nuevaIng = Math.max(0, Number(valor ?? 0));
                actual.cantidadIngresada = nuevaIng;
                actual.ingresado = cantTotal > 0 && nuevaIng >= cantTotal;
            }

            if (campo === 'cantidad') {
                const nuevaCant = Math.max(0, Number(valor ?? 0));
                actual.cantidad = nuevaCant;
                actual.ingresado = nuevaCant > 0 && Number(actual.cantidadIngresada ?? 0) >= nuevaCant;
            }

            copia[rIdx] = actual;
            lista[ocIdx] = { ...lista[ocIdx], renglones: copia };
            return { ...prev, ordenesCompra: lista };
        });
    };

    const eliminarRenglonOc = (ocIdx, rIdx) => {
        setFormData(prev => {
            const lista = [...prev.ordenesCompra];
            lista[ocIdx] = {
                ...lista[ocIdx],
                renglones: (lista[ocIdx].renglones || []).filter((_, i) => i !== rIdx)
            };
            return { ...prev, ordenesCompra: lista };
        });
    };

    const agregarEntradaRubroOc = (ocIdx, rubroKey) => {
        setFormData(prev => {
            const lista = [...prev.ordenesCompra];
            const cierreActual = lista[ocIdx].cierre || crearCierreVacio();
            lista[ocIdx] = {
                ...lista[ocIdx],
                cierre: {
                    ...cierreActual,
                    [rubroKey]: [...(cierreActual[rubroKey] || []), { fecha: '', detalle: '', linkDrive: '' }]
                }
            };
            return { ...prev, ordenesCompra: lista };
        });
    };

    const actualizarEntradaRubroOc = (ocIdx, rubroKey, idx, campo, valor) => {
        setFormData(prev => {
            const lista = [...prev.ordenesCompra];
            const cierreActual = lista[ocIdx].cierre || crearCierreVacio();
            const copia = [...(cierreActual[rubroKey] || [])];
            copia[idx] = { ...copia[idx], [campo]: valor };
            lista[ocIdx] = {
                ...lista[ocIdx],
                cierre: { ...cierreActual, [rubroKey]: copia }
            };
            return { ...prev, ordenesCompra: lista };
        });
    };

    const eliminarEntradaRubroOc = (ocIdx, rubroKey, idx) => {
        setFormData(prev => {
            const lista = [...prev.ordenesCompra];
            const cierreActual = lista[ocIdx].cierre || crearCierreVacio();
            lista[ocIdx] = {
                ...lista[ocIdx],
                cierre: {
                    ...cierreActual,
                    [rubroKey]: (cierreActual[rubroKey] || []).filter((_, i) => i !== idx)
                }
            };
            return { ...prev, ordenesCompra: lista };
        });
    };

    const getEstiloAlerta = (tono) => {
        switch (tono) {
            case 'negro':
                return { backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #020617' };
            case 'rojo_fuerte':
                return { backgroundColor: '#991b1b', color: '#ffffff', border: '1px solid #7f1d1d' };
            case 'rojo':
                return { backgroundColor: '#fef2f2', color: '#991b1b', border: '1px solid #fca5a5' };
            case 'naranja':
                return { backgroundColor: '#fff7ed', color: '#9a3412', border: '1px solid #fdba74' };
            case 'amarillo':
                return { backgroundColor: '#fffbeb', color: '#92400e', border: '1px solid #fcd34d' };
            case 'azul':
                return { backgroundColor: '#eff6ff', color: '#1e40af', border: '1px solid #93c5fd' };
            case 'verde_fuerte':
                return { backgroundColor: '#166534', color: '#ffffff', border: '1px solid #14532d' };
            case 'verde':
                return { backgroundColor: '#f0fdf4', color: '#166534', border: '1px solid #86efac' };
            default:
                return { backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1' };
        }
    };

    const renderHipervinculosOc = (oc) => {
        const chips = [];

        (oc.solicitudesProvision || []).forEach((s, idx) => {
            if (tieneUrl(s.linkDrive)) {
                chips.push({
                    label: s.nroSolicitudProvision ? `SPR ${s.nroSolicitudProvision}` : `SPR #${idx + 1}`,
                    url: s.linkDrive
                });
            }
        });

        RUBROS_CIERRE.forEach(({ key, label }) => {
            const items = oc.cierre?.[key] || [];
            items.forEach((item, idx) => {
                if (tieneUrl(item.linkDrive)) {
                    const extra = item.detalle ? ` (${item.detalle})` : (items.length > 1 ? ` #${idx + 1}` : '');
                    chips.push({
                        label: `${label}${extra}`,
                        url: item.linkDrive
                    });
                }
            });
        });

        if (chips.length === 0) return null;

        return (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '6px' }}>
                {chips.map((ch, i) => (
                    <a
                        key={i}
                        href={ch.url}
                        target="_blank"
                        rel="noreferrer"
                        style={styles.hyperChip}
                        title={`Abrir ${ch.label}`}
                    >
                        <span>🔗</span>
                        <span>{ch.label}</span>
                    </a>
                ))}
            </div>
        );
    };

    // =========================================================================
    // VISTA 1: PUERTA DE INGRESO (CRE-A Y CRE-B)
    // =========================================================================
    if (!comisionActiva) {
        return (
            <div style={styles.gateContainer}>
                <div style={styles.gateHeader}>
                    <h2 style={styles.gateTitle}>COMISIÓN DE RECEPCIÓN DE EFECTOS (CRE)</h2>
                    <p style={styles.gateSubtitle}>Seleccione la comisión a la que desea ingresar</p>
                </div>

                <div style={styles.cardsGrid}>
                    <div
                        style={styles.bigSquareCard}
                        onClick={() => abrirSelectorPin('CRE-A')}
                        onMouseEnter={(e) => (e.currentTarget.style.transform = 'translateY(-6px)')}
                        onMouseLeave={(e) => (e.currentTarget.style.transform = 'translateY(0)')}
                    >
                        <div style={styles.squareBadge}>MÓDULO A</div>
                        <div style={styles.squareTitle}>CRE-A</div>
                        <div style={styles.squareDesc}>Visor y Control de Procesos COMPRAR - Comisión A</div>
                        <div style={styles.squareAction}>🔒 Ingresar con PIN</div>
                    </div>

                    <div
                        style={{ ...styles.bigSquareCard, borderTop: '6px solid #0284c7' }}
                        onClick={() => abrirSelectorPin('CRE-B')}
                        onMouseEnter={(e) => (e.currentTarget.style.transform = 'translateY(-6px)')}
                        onMouseLeave={(e) => (e.currentTarget.style.transform = 'translateY(0)')}
                    >
                        <div style={{ ...styles.squareBadge, backgroundColor: '#e0f2fe', color: '#0369a1' }}>MÓDULO B</div>
                        <div style={styles.squareTitle}>CRE-B</div>
                        <div style={styles.squareDesc}>Visor y Control de Procesos COMPRAR - Comisión B</div>
                        <div style={styles.squareAction}>🔒 Ingresar con PIN</div>
                    </div>
                </div>

                {comisionPendientePin && (
                    <div style={styles.modalBackdrop}>
                        <div style={styles.pinModal}>
                            <h3 style={{ margin: '0 0 8px 0', color: '#1b3a57' }}>Acceso a {comisionPendientePin}</h3>
                            <p style={{ fontSize: '13px', color: '#64748b', marginBottom: '15px' }}>
                                Ingrese la contraseña numérica para habilitar el panel.
                            </p>
                            <form onSubmit={handleVerificarPin}>
                                <input
                                    type="password"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    autoFocus
                                    placeholder="••••"
                                    value={pinInput}
                                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                                    style={styles.pinInput}
                                />
                                {errorPin && <div style={styles.pinError}>{errorPin}</div>}
                                <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
                                    <button type="button" onClick={() => setComisionPendientePin(null)} style={styles.btnSecundario}>
                                        Cancelar
                                    </button>
                                    <button type="submit" disabled={verificandoPin} style={styles.btnPrimario}>
                                        {verificandoPin ? 'Verificando...' : 'Ingresar'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    const procesosFiltrados = procesos.filter(p => {
        const q = busquedaProceso.trim().toLowerCase();
        const ordenes = p.ordenesCompra || [];

        const cumpleEstado = filtroEstadoOc === 'TODAS'
            ? true
            : ordenes.some(oc => cumpleFiltroEstadoOc(oc, filtroEstadoOc));

        if (!cumpleEstado) return false;
        if (!q) return true;

        const matchProceso =
            (p.nroProceso || '').toLowerCase().includes(q) ||
            (p.nroExpediente || '').toLowerCase().includes(q) ||
            (p.nroMe || '').toLowerCase().includes(q) ||
            (p.detalle || '').toLowerCase().includes(q);

        const matchOc = ordenes.some(oc =>
            (oc.nroOrdenCompra || '').toLowerCase().includes(q) ||
            (oc.proveedor || '').toLowerCase().includes(q) ||
            (oc.solicitudesProvision || []).some(s => (s.nroSolicitudProvision || '').toLowerCase().includes(q))
        );

        return matchProceso || matchOc;
    });

    const ocActual = formData.ordenesCompra[ocSeleccionadaIdx] || null;

    const tituloFiltroActivo = filtroEstadoOc === 'COMPLETAS'
        ? 'OC / OCA Completas'
        : (filtroEstadoOc === 'ENVIAR_EMAIL'
            ? 'OC / OCA con Enviar Email (EE)'
            : (filtroEstadoOc === 'INCUMPLIMIENTO' ? 'OC / OCA en Incumplimiento' : ''));

    // =========================================================================
    // VISTA 2: PANEL INTERNO DE LA COMISIÓN
    // =========================================================================
    return (
        <div style={styles.panelContainer}>
            {/* BARRA SUPERIOR COMPACTA */}
            <div style={styles.topBar}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span style={styles.comisionPill}>{comisionActiva}</span>
                    <h2 style={{ margin: 0, color: '#1b3a57', fontSize: '18px' }}>
                        Control de Procesos y OC / OCA
                    </h2>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <button onClick={abrirModalNuevo} style={styles.btnAgregarProceso}>
                        + Nuevo Proceso
                    </button>
                    <button onClick={cerrarSesionCre} style={styles.btnSalir}>
                        Cambiar CRE
                    </button>
                </div>
            </div>

            {/* BOTONES DE FILTRO RÁPIDO POR ESTADO DE OC / OCA */}
            <div style={styles.filterBar}>
                <span style={styles.filterBarLabel}>Filtro rápido OC / OCA:</span>
                <button
                    type="button"
                    onClick={() => setFiltroEstadoOc('TODAS')}
                    style={filtroEstadoOc === 'TODAS' ? styles.btnFiltroTodasActive : styles.btnFiltro}
                >
                    Todas ({conteosEstadosOc.total})
                </button>
                <button
                    type="button"
                    onClick={() => setFiltroEstadoOc(prev => (prev === 'COMPLETAS' ? 'TODAS' : 'COMPLETAS'))}
                    style={filtroEstadoOc === 'COMPLETAS' ? styles.btnFiltroCompletaActive : styles.btnFiltroCompleta}
                >
                    ✓ Completas ({conteosEstadosOc.completas})
                </button>
                <button
                    type="button"
                    onClick={() => setFiltroEstadoOc(prev => (prev === 'ENVIAR_EMAIL' ? 'TODAS' : 'ENVIAR_EMAIL'))}
                    style={filtroEstadoOc === 'ENVIAR_EMAIL' ? styles.btnFiltroEeActive : styles.btnFiltroEe}
                >
                    ✉ EE / Enviar Email ({conteosEstadosOc.enviarEmail})
                </button>
                <button
                    type="button"
                    onClick={() => setFiltroEstadoOc(prev => (prev === 'INCUMPLIMIENTO' ? 'TODAS' : 'INCUMPLIMIENTO'))}
                    style={filtroEstadoOc === 'INCUMPLIMIENTO' ? styles.btnFiltroIncumplActive : styles.btnFiltroIncumpl}
                >
                    ⚠ Incumplimiento ({conteosEstadosOc.incumplimiento})
                </button>
            </div>

            {/* BARRA DE HERRAMIENTAS: BUSCADOR DINÁMICO DE PROCESOS + IMPRESIÓN PDF POR OC/OCA */}
            <div style={styles.toolbarGrid}>
                <div style={styles.toolCard}>
                    <label style={styles.toolLabel}>🔍 Buscador dinámico de Procesos</label>
                    <div style={{ display: 'flex', gap: '6px' }}>
                        <input
                            type="text"
                            placeholder="Escribí Nro. Proceso, Exp., ME, detalle, OC o SPR..."
                            value={busquedaProceso}
                            onChange={(e) => setBusquedaProceso(e.target.value)}
                            style={styles.inputCompacto}
                        />
                        {busquedaProceso && (
                            <button
                                type="button"
                                onClick={() => setBusquedaProceso('')}
                                style={styles.btnLimpiar}
                                title="Limpiar filtro"
                            >
                                ✕
                            </button>
                        )}
                    </div>
                </div>

                <div style={styles.toolCard}>
                    <label style={styles.toolLabel}>🖨️ Imprimir Novedades de OC / OCA en PDF</label>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <input
                            type="text"
                            placeholder="Filtrar OC / OCA o proveedor..."
                            value={busquedaOcImpresion}
                            onChange={(e) => {
                                setBusquedaOcImpresion(e.target.value);
                                setOcSeleccionadaClave('');
                            }}
                            style={{ ...styles.inputCompacto, flex: '1 1 160px' }}
                        />
                        <select
                            value={ordenSeleccionadaParaPdf?.clave || ''}
                            onChange={(e) => setOcSeleccionadaClave(e.target.value)}
                            style={{ ...styles.inputCompacto, flex: '2 1 220px' }}
                        >
                            {ordenesFiltradasParaImprimir.length === 0 ? (
                                <option value="">Sin OC / OCA coincidente</option>
                            ) : (
                                ordenesFiltradasParaImprimir.map(item => (
                                    <option key={item.clave} value={item.clave}>
                                        {item.etiqueta}
                                    </option>
                                ))
                            )}
                        </select>
                        <button
                            type="button"
                            onClick={() => handleImprimirPdfOrden()}
                            disabled={!ordenSeleccionadaParaPdf}
                            style={styles.btnPdf}
                        >
                            📄 Imprimir PDF
                        </button>
                    </div>
                </div>
            </div>

            {/* VISTA DIRECTA DE OC / OCA CUANDO HAY UN FILTRO DE ESTADO ACTIVO */}
            {filtroEstadoOc !== 'TODAS' && (
                <div style={styles.resultadoFiltroBox}>
                    <div style={styles.resultadoFiltroHeader}>
                        <div>
                            <strong style={{ fontSize: '13px', color: '#1b3a57' }}>
                                {tituloFiltroActivo} ({ordenesFiltradasPorEstado.length})
                            </strong>
                            <span style={{ fontSize: '11px', color: '#64748b', marginLeft: '8px' }}>
                                Vista directa sin abrir procesos
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setFiltroEstadoOc('TODAS')}
                            style={styles.btnLimpiar}
                        >
                            Mostrar todas
                        </button>
                    </div>

                    {ordenesFiltradasPorEstado.length === 0 ? (
                        <div style={{ padding: '16px', textAlign: 'center', fontSize: '12px', color: '#64748b' }}>
                            No hay OC / OCA en estado <strong>{tituloFiltroActivo}</strong>.
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
                            {ordenesFiltradasPorEstado.map((item) => {
                                const { proceso, oc, ocIdx } = item;
                                const om = oc.metricas || {};
                                const alertasCoincidentes = (om.alertas || []).filter(al => {
                                    if (filtroEstadoOc === 'COMPLETAS') return al.codigo === 'COMPLETO';
                                    if (filtroEstadoOc === 'ENVIAR_EMAIL') return al.codigo === 'ENVIAR_EMAIL' || al.codigo === 'CONTINUA_INTIMACION';
                                    if (filtroEstadoOc === 'INCUMPLIMIENTO') return al.codigo === 'INCUMPLIMIENTO' || al.codigo === 'NOTIF_INCUMPLIMIENTO';
                                    return true;
                                });

                                return (
                                    <div key={item.clave} style={styles.ocFiltradaRow}>
                                        <div style={{ minWidth: 0, flex: 1 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                <span style={styles.ocTipoBadge}>{oc.tipoDocumento || 'OC'}</span>
                                                <strong style={{ fontSize: '13px', color: '#0f172a' }}>
                                                    {oc.nroOrdenCompra || `Orden #${ocIdx + 1}`}
                                                </strong>
                                                <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#1b3a57' }}>
                                                    • Proc. {proceso.nroProceso}
                                                </span>
                                                {oc.proveedor && (
                                                    <span style={{ fontSize: '12px', color: '#475569' }}>
                                                        — {oc.proveedor}
                                                    </span>
                                                )}
                                            </div>
                                            <div style={{ fontSize: '11px', color: '#475569', marginTop: '4px' }}>
                                                Renglones: <strong>{om.renglonesIngresados ?? 0}/{om.totalRenglones ?? (oc.renglones || []).length}</strong>
                                                {!om.estaCompleta && om.diasRestantes !== null && om.diasRestantes !== undefined && (
                                                    <span style={{ marginLeft: '10px', fontWeight: 'bold' }}>
                                                        • Días restantes: {om.diasRestantes}
                                                    </span>
                                                )}
                                                {om.fechaVencimiento && (
                                                    <span style={{ marginLeft: '6px', color: '#64748b' }}>
                                                        (Vto: {formatearFechaCorta(om.fechaVencimiento)})
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                            {alertasCoincidentes.map((al, idx) => (
                                                <div key={idx} style={{ ...styles.alertaCard, ...getEstiloAlerta(al.tono) }}>
                                                    <div style={styles.alertaTitulo}>{al.label}</div>
                                                    <div style={styles.alertaDesc}>{describirAlerta(al, om)}</div>
                                                </div>
                                            ))}
                                            <button
                                                type="button"
                                                onClick={() => abrirModalEditar(proceso, 'ORDENES', ocIdx, 'DATOS_SPR')}
                                                style={styles.btnAccionEditar}
                                            >
                                                ✏️ Editar OC
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleImprimirPdfOrden(item)}
                                                style={styles.btnMiniPdf}
                                            >
                                                📄 PDF
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* LISTADO / VISOR DE PROCESOS (COLAPSADOS POR DEFECTO) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {loading ? (
                    <div style={{ ...styles.tableCard, padding: '32px', textAlign: 'center', color: '#64748b' }}>
                        Cargando procesos...
                    </div>
                ) : procesosFiltrados.length === 0 ? (
                    <div style={{ ...styles.tableCard, padding: '36px', textAlign: 'center', color: '#64748b' }}>
                        No se encontraron procesos para el filtro actual en <strong>{comisionActiva}</strong>.
                    </div>
                ) : (
                    procesosFiltrados.map((p) => {
                        const m = p.metricas || {};
                        const procesoCompleto = p.estadoGeneralProceso === 'COMPLETO';
                        const estaExpandido = !!procesosExpandidos[p._id];
                        const ordenes = p.ordenesCompra || [];

                        const docBaseChips = [];
                        if (tieneUrl(p.pliegoBasesCondiciones?.linkDrive)) {
                            docBaseChips.push({
                                label: p.pliegoBasesCondiciones.detalle ? `Pliego (${p.pliegoBasesCondiciones.detalle})` : 'Pliego',
                                url: p.pliegoBasesCondiciones.linkDrive
                            });
                        }
                        if (tieneUrl(p.resolucion?.linkDrive)) {
                            docBaseChips.push({
                                label: p.resolucion.detalle ? `Resolución (${p.resolucion.detalle})` : 'Resolución',
                                url: p.resolucion.linkDrive
                            });
                        }
                        (p.especificacionesTecnicas || []).forEach((et, i) => {
                            if (tieneUrl(et.linkDrive)) {
                                docBaseChips.push({
                                    label: et.titulo || `Esp. Técnica #${i + 1}`,
                                    url: et.linkDrive
                                });
                            }
                        });

                        return (
                            <div key={p._id} style={styles.procesoCard}>
                                {/* CABECERA DEL PROCESO */}
                                <div style={styles.procesoHeader}>
                                    <div style={{ flex: 1, minWidth: '240px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                            <span style={styles.procesoTitle}>{p.nroProceso}</span>
                                            <span style={procesoCompleto ? styles.badgeVerde : styles.badgeAmarillo}>
                                                {procesoCompleto ? 'Completo' : 'Incompleto'}
                                            </span>
                                            <span style={styles.badgeNeutro}>
                                                {ordenes.length} {ordenes.length === 1 ? 'OC/OCA' : 'OC/OCA'}
                                            </span>
                                            {m.totalSpr > 0 && (
                                                <span style={styles.badgeNeutro}>
                                                    {m.totalSpr} SPR
                                                </span>
                                            )}
                                            {m.totalRenglones > 0 && (
                                                <span style={styles.badgeNeutro}>
                                                    Renglones: {m.renglonesIngresados}/{m.totalRenglones}
                                                </span>
                                            )}
                                        </div>

                                        <div style={{ display: 'flex', gap: '12px', marginTop: '4px', fontSize: '11px', color: '#64748b', flexWrap: 'wrap' }}>
                                            {p.nroExpediente && <span>Exp: <strong>{p.nroExpediente}</strong></span>}
                                            {p.nroMe && <span>ME: <strong>{p.nroMe}</strong></span>}
                                        </div>

                                        {p.detalle && (
                                            <div style={{ fontSize: '12px', color: '#1e293b', marginTop: '4px' }}>
                                                {p.detalle}
                                            </div>
                                        )}

                                        {docBaseChips.length > 0 && (
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '6px' }}>
                                                {docBaseChips.map((ch, idx) => (
                                                    <a key={idx} href={ch.url} target="_blank" rel="noreferrer" style={styles.hyperChip}>
                                                        <span>🔗</span>
                                                        <span>{ch.label}</span>
                                                    </a>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* ACCIONES DEL PROCESO */}
                                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0 }}>
                                        <button
                                            type="button"
                                            onClick={() => toggleExpandirProceso(p._id)}
                                            style={styles.btnToggleOc}
                                        >
                                            {estaExpandido ? '▲ Ocultar OC/OCA' : `▼ Abrir OC/OCA (${ordenes.length})`}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => abrirModalEditar(p, 'PROCESO')}
                                            style={styles.btnAccionEditar}
                                        >
                                            ✏️ Editar
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleEliminarProceso(p._id, p.nroProceso)}
                                            style={styles.btnAccionBorrar}
                                            title="Eliminar proceso"
                                        >
                                            🗑️
                                        </button>
                                    </div>
                                </div>

                                {/* DETALLE DE CADA OC / OCA INTERNA */}
                                {estaExpandido && (
                                    <div style={styles.ocListContainer}>
                                        {ordenes.length === 0 ? (
                                            <div style={{ padding: '12px', textAlign: 'center', fontSize: '12px', color: '#64748b' }}>
                                                Sin Órdenes de Compra cargadas. Abrí <strong>Editar</strong> para agregar una OC/OCA.
                                            </div>
                                        ) : (
                                            ordenes.map((oc, ocIdx) => {
                                                const om = oc.metricas || {};
                                                const alertasOc = om.alertas || [];
                                                const ocCompleta = !!om.estaCompleta;
                                                const sprLista = oc.solicitudesProvision || [];
                                                const renglonesOc = oc.renglones || [];
                                                const renglonesParciales = renglonesOc.filter(r => getEstadoRenglon(r).estado === 'PARCIAL').length;
                                                const tieneProrroga = Boolean(oc.fechaProrrogaHasta) || Number(oc.prorrogaDias || 0) > 0;
                                                const claveItem = `${p._id || ''}__${oc._id || ocIdx}`;

                                                return (
                                                    <div key={ocIdx} style={styles.ocCard}>
                                                        <div style={styles.ocCardGrid}>
                                                            <div style={{ minWidth: 0 }}>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                                    <span style={styles.ocTipoBadge}>
                                                                        {oc.tipoDocumento || 'OC'}
                                                                    </span>
                                                                    <strong style={{ fontSize: '13px', color: '#0f172a' }}>
                                                                        {oc.nroOrdenCompra || `Orden #${ocIdx + 1}`}
                                                                    </strong>
                                                                    {oc.proveedor && (
                                                                        <span style={{ fontSize: '12px', color: '#475569' }}>
                                                                            — {oc.proveedor}
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                {tieneProrroga && (
                                                                    <div style={styles.bannerProrroga}>
                                                                        <span>⚠️ CONTINÚA CON PRÓRROGA</span>
                                                                        {oc.fechaProrrogaHasta && (
                                                                            <span>— Hasta el <strong>{formatearFechaCorta(oc.fechaProrrogaHasta)}</strong></span>
                                                                        )}
                                                                    </div>
                                                                )}

                                                                {sprLista.length > 0 && (
                                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '6px' }}>
                                                                        {sprLista.map((s, sIdx) => (
                                                                            <span key={sIdx} style={styles.sprTag}>
                                                                                SPR: <strong>{s.nroSolicitudProvision || `#${sIdx + 1}`}</strong>
                                                                                {s.fecha ? ` (${String(s.fecha).substring(0, 10)})` : ''}
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                )}

                                                                <div style={{ marginTop: '6px', fontSize: '11px', color: '#475569' }}>
                                                                    {om.totalRenglones === 0 ? (
                                                                        <span>Sin renglones cargados</span>
                                                                    ) : (
                                                                        <span>
                                                                            Renglones: <strong>{om.renglonesIngresados}/{om.totalRenglones}</strong> ingresados
                                                                            {om.renglonesPendientes > 0 ? ` (${om.renglonesPendientes} pendientes)` : ' (Completos)'}
                                                                            {renglonesParciales > 0 ? ` • ${renglonesParciales} con entrega parcial` : ''}
                                                                        </span>
                                                                    )}
                                                                    {!ocCompleta && om.diasRestantes !== null && om.diasRestantes !== undefined && (
                                                                        <span style={{ marginLeft: '10px', fontWeight: 'bold', color: '#334155' }}>
                                                                            • Restan: {om.diasRestantes} días
                                                                        </span>
                                                                    )}
                                                                    {!ocCompleta && om.fechaVencimiento && (
                                                                        <span style={{ marginLeft: '6px', color: '#64748b' }}>
                                                                            (Vence: {formatearFechaCorta(om.fechaVencimiento)})
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                {renderHipervinculosOc(oc)}
                                                            </div>

                                                            {/* ALERTAS CLARAS CON EXPLICACIÓN + ACCIÓN RÁPIDA PDF */}
                                                            <div style={styles.ocAlertasCol}>
                                                                {alertasOc.length === 0 ? (
                                                                    <div style={styles.alertaCardGris}>
                                                                        <div style={styles.alertaTitulo}>Sin alerta</div>
                                                                        <div style={styles.alertaDesc}>Sin condiciones de aviso activas.</div>
                                                                    </div>
                                                                ) : (
                                                                    alertasOc.map((al, aIdx) => {
                                                                        const desc = describirAlerta(al, om);
                                                                        return (
                                                                            <div
                                                                                key={aIdx}
                                                                                style={{
                                                                                    ...styles.alertaCard,
                                                                                    ...getEstiloAlerta(al.tono)
                                                                                }}
                                                                            >
                                                                                <div style={styles.alertaTitulo}>{al.label}</div>
                                                                                {desc && <div style={styles.alertaDesc}>{desc}</div>}
                                                                            </div>
                                                                        );
                                                                    })
                                                                )}

                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setOcSeleccionadaClave(claveItem);
                                                                        handleImprimirPdfOrden({ proceso: p, oc, ocIdx, clave: claveItem });
                                                                    }}
                                                                    style={styles.btnMiniPdf}
                                                                >
                                                                    📄 PDF de esta OC/OCA
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>

            {/* ================================================================= */}
            {/* MODAL DE CARGA / EDICIÓN DE PROCESO Y SUS OC / OCA / SPR          */}
            {/* ================================================================= */}
            {modalAbierto && (
                <div style={styles.modalBackdrop}>
                    <div style={styles.modalLarge}>
                        <div style={styles.modalHeader}>
                            <h3 style={{ margin: 0, color: '#1b3a57' }}>
                                {procesoEditandoId ? `Editar Proceso: ${formData.nroProceso}` : `Nuevo Proceso en ${comisionActiva}`}
                            </h3>
                            <button onClick={() => setModalAbierto(false)} style={styles.btnCerrarX}>✕</button>
                        </div>

                        <div style={styles.tabsBar}>
                            <button
                                type="button"
                                onClick={() => setTabActiva('PROCESO')}
                                style={tabActiva === 'PROCESO' ? styles.tabActive : styles.tab}
                            >
                                1. Datos del Proceso y Doc. Base
                            </button>
                            <button
                                type="button"
                                onClick={() => setTabActiva('ORDENES')}
                                style={tabActiva === 'ORDENES' ? styles.tabActive : styles.tab}
                            >
                                2. Órdenes de Compra / OCA y SPR ({formData.ordenesCompra.length})
                            </button>
                        </div>

                        <form onSubmit={handleGuardarProceso} style={styles.modalBody}>
                            {tabActiva === 'PROCESO' && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                                    <div style={styles.grid3}>
                                        <div>
                                            <label style={styles.label}>Nro de Proceso * (Obligatorio)</label>
                                            <input
                                                type="text"
                                                required
                                                placeholder="Ej: 401-0123-LPU26"
                                                value={formData.nroProceso}
                                                onChange={(e) => setFormData({ ...formData, nroProceso: e.target.value })}
                                                style={{ ...styles.input, borderColor: '#1b3a57', fontWeight: 'bold' }}
                                            />
                                        </div>
                                        <div>
                                            <label style={styles.label}>Nro de Expediente</label>
                                            <input
                                                type="text"
                                                value={formData.nroExpediente}
                                                onChange={(e) => setFormData({ ...formData, nroExpediente: e.target.value })}
                                                style={styles.input}
                                            />
                                        </div>
                                        <div>
                                            <label style={styles.label}>Nro de ME</label>
                                            <input
                                                type="text"
                                                value={formData.nroMe}
                                                onChange={(e) => setFormData({ ...formData, nroMe: e.target.value })}
                                                style={styles.input}
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label style={styles.label}>Detalle del Proceso</label>
                                        <textarea
                                            rows={2}
                                            placeholder="Descripción general del proceso..."
                                            value={formData.detalle}
                                            onChange={(e) => setFormData({ ...formData, detalle: e.target.value })}
                                            style={styles.input}
                                        />
                                    </div>

                                    <div style={styles.sectionBox}>
                                        <div style={styles.sectionTitle}>🔗 Documentación Base del Proceso (Drive)</div>
                                        <div style={styles.grid2}>
                                            <div>
                                                <label style={styles.label}>Pliego (Detalle / Nro)</label>
                                                <input
                                                    type="text"
                                                    value={formData.pliegoBasesCondiciones.detalle}
                                                    onChange={(e) => actualizarDocBaseProceso('pliegoBasesCondiciones', 'detalle', e.target.value)}
                                                    style={styles.input}
                                                />
                                            </div>
                                            <div>
                                                <label style={styles.label}>Link Google Drive (Pliego)</label>
                                                <input
                                                    type="url"
                                                    placeholder="https://drive.google.com/..."
                                                    value={formData.pliegoBasesCondiciones.linkDrive}
                                                    onChange={(e) => actualizarDocBaseProceso('pliegoBasesCondiciones', 'linkDrive', e.target.value)}
                                                    style={styles.input}
                                                />
                                            </div>
                                        </div>

                                        <div style={{ ...styles.grid2, marginTop: '10px' }}>
                                            <div>
                                                <label style={styles.label}>Resolución (Detalle / Nro)</label>
                                                <input
                                                    type="text"
                                                    value={formData.resolucion.detalle}
                                                    onChange={(e) => actualizarDocBaseProceso('resolucion', 'detalle', e.target.value)}
                                                    style={styles.input}
                                                />
                                            </div>
                                            <div>
                                                <label style={styles.label}>Link Google Drive (Resolución)</label>
                                                <input
                                                    type="url"
                                                    placeholder="https://drive.google.com/..."
                                                    value={formData.resolucion.linkDrive}
                                                    onChange={(e) => actualizarDocBaseProceso('resolucion', 'linkDrive', e.target.value)}
                                                    style={styles.input}
                                                />
                                            </div>
                                        </div>

                                        <div style={{ marginTop: '12px', borderTop: '1px dashed #cbd5e1', paddingTop: '10px' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                                <span style={styles.label}>Especificaciones Técnicas</span>
                                                <button type="button" onClick={agregarEspecificacion} style={styles.btnMiniAdd}>
                                                    + Agregar ET
                                                </button>
                                            </div>
                                            {formData.especificacionesTecnicas.map((et, idx) => (
                                                <div key={idx} style={{ display: 'flex', gap: '8px', marginBottom: '6px' }}>
                                                    <input
                                                        type="text"
                                                        placeholder="Título ET..."
                                                        value={et.titulo}
                                                        onChange={(e) => actualizarEspecificacion(idx, 'titulo', e.target.value)}
                                                        style={{ ...styles.input, flex: 1 }}
                                                    />
                                                    <input
                                                        type="url"
                                                        placeholder="https://drive.google.com/..."
                                                        value={et.linkDrive}
                                                        onChange={(e) => actualizarEspecificacion(idx, 'linkDrive', e.target.value)}
                                                        style={{ ...styles.input, flex: 1 }}
                                                    />
                                                    <button type="button" onClick={() => eliminarEspecificacion(idx)} style={styles.btnMiniDel}>✕</button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {tabActiva === 'ORDENES' && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                                        {formData.ordenesCompra.map((oc, idx) => {
                                            const activa = idx === ocSeleccionadaIdx;
                                            return (
                                                <button
                                                    key={idx}
                                                    type="button"
                                                    onClick={() => setOcSeleccionadaIdx(idx)}
                                                    style={activa ? styles.ocSelectorActive : styles.ocSelector}
                                                >
                                                    {oc.tipoDocumento || 'OC'}: {oc.nroOrdenCompra || `#${idx + 1}`}
                                                </button>
                                            );
                                        })}
                                        <button type="button" onClick={agregarOrdenCompra} style={styles.btnMiniAdd}>
                                            + Agregar OC / OCA
                                        </button>
                                    </div>

                                    {!ocActual ? (
                                        <div style={{ padding: '30px', textAlign: 'center', backgroundColor: '#f8fafc', borderRadius: '8px', color: '#64748b' }}>
                                            No hay OC o OCA cargadas en este proceso. Haga clic en <strong>"+ Agregar OC / OCA"</strong>.
                                        </div>
                                    ) : (
                                        <div style={styles.sectionBox}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                                                <div style={{ display: 'flex', gap: '6px' }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSubTabOc('DATOS_SPR')}
                                                        style={subTabOc === 'DATOS_SPR' ? styles.subTabActive : styles.subTab}
                                                    >
                                                        Plazos y SPR ({(ocActual.solicitudesProvision || []).length})
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSubTabOc('RENGLONES')}
                                                        style={subTabOc === 'RENGLONES' ? styles.subTabActive : styles.subTab}
                                                    >
                                                        Renglones ({(ocActual.renglones || []).length})
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSubTabOc('CIERRE')}
                                                        style={subTabOc === 'CIERRE' ? styles.subTabActive : styles.subTab}
                                                    >
                                                        Elevación, Cierre e Incumplimientos
                                                    </button>
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() => eliminarOrdenCompra(ocSeleccionadaIdx)}
                                                    style={styles.btnMiniDel}
                                                >
                                                    Quitar esta OC/OCA
                                                </button>
                                            </div>

                                            {subTabOc === 'DATOS_SPR' && (
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                                    <div style={styles.grid3}>
                                                        <div>
                                                            <label style={styles.label}>Tipo</label>
                                                            <select
                                                                value={ocActual.tipoDocumento || 'OC'}
                                                                onChange={(e) => actualizarCampoOc(ocSeleccionadaIdx, 'tipoDocumento', e.target.value)}
                                                                style={styles.input}
                                                            >
                                                                <option value="OC">OC (Orden de Compra)</option>
                                                                <option value="OCA">OCA (Orden de Compra Abierta)</option>
                                                            </select>
                                                        </div>
                                                        <div>
                                                            <label style={styles.label}>Nro de OC / OCA</label>
                                                            <input
                                                                type="text"
                                                                placeholder="Ej: 401-0456-OC26"
                                                                value={ocActual.nroOrdenCompra || ''}
                                                                onChange={(e) => actualizarCampoOc(ocSeleccionadaIdx, 'nroOrdenCompra', e.target.value)}
                                                                style={styles.input}
                                                            />
                                                        </div>
                                                        <div>
                                                            <label style={styles.label}>Proveedor</label>
                                                            <input
                                                                type="text"
                                                                placeholder="Razón social..."
                                                                value={ocActual.proveedor || ''}
                                                                onChange={(e) => actualizarCampoOc(ocSeleccionadaIdx, 'proveedor', e.target.value)}
                                                                style={styles.input}
                                                            />
                                                        </div>
                                                    </div>

                                                    <div style={styles.grid3}>
                                                        <div>
                                                            <label style={styles.label}>Fecha de Perfeccionamiento</label>
                                                            <input
                                                                type="date"
                                                                value={ocActual.fechaPerfeccionamiento || ''}
                                                                onChange={(e) => actualizarCampoOc(ocSeleccionadaIdx, 'fechaPerfeccionamiento', e.target.value)}
                                                                style={styles.input}
                                                            />
                                                        </div>
                                                        <div>
                                                            <label style={styles.label}>Fecha Inicio Contrato</label>
                                                            <input
                                                                type="date"
                                                                value={ocActual.fechaInicioContrato || ''}
                                                                onChange={(e) => actualizarCampoOc(ocSeleccionadaIdx, 'fechaInicioContrato', e.target.value)}
                                                                style={styles.input}
                                                            />
                                                        </div>
                                                        <div>
                                                            <label style={styles.label}>Tipo de Días</label>
                                                            <select
                                                                value={ocActual.tipoDias || 'CORRIDOS'}
                                                                onChange={(e) => actualizarCampoOc(ocSeleccionadaIdx, 'tipoDias', e.target.value)}
                                                                style={styles.input}
                                                            >
                                                                <option value="CORRIDOS">Días Corridos</option>
                                                                <option value="HABILES">Días Hábiles</option>
                                                            </select>
                                                        </div>
                                                    </div>

                                                    <div style={styles.grid2}>
                                                        <div>
                                                            <label style={styles.label}>Días de duración</label>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                value={ocActual.diasDuracion ?? ''}
                                                                onChange={(e) => actualizarCampoOc(ocSeleccionadaIdx, 'diasDuracion', e.target.value)}
                                                                style={styles.input}
                                                            />
                                                        </div>
                                                        <div>
                                                            <label style={styles.label}>Prórroga hasta (Fecha)</label>
                                                            <input
                                                                type="date"
                                                                value={ocActual.fechaProrrogaHasta || ''}
                                                                onChange={(e) => actualizarCampoOc(ocSeleccionadaIdx, 'fechaProrrogaHasta', e.target.value)}
                                                                style={styles.input}
                                                            />
                                                        </div>
                                                    </div>

                                                    <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '10px' }}>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                                            <span style={styles.label}>Solicitudes de Provisión (SPR) en esta OC/OCA</span>
                                                            <button type="button" onClick={() => agregarSprOc(ocSeleccionadaIdx)} style={styles.btnMiniAdd}>
                                                                + Agregar SPR
                                                            </button>
                                                        </div>

                                                        {(ocActual.solicitudesProvision || []).length === 0 ? (
                                                            <div style={{ fontSize: '11px', color: '#94a3b8', fontStyle: 'italic' }}>
                                                                Sin SPR cargadas. Use "+ Agregar SPR" para sumar una o más.
                                                            </div>
                                                        ) : (
                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                                                {(ocActual.solicitudesProvision || []).map((spr, sIdx) => (
                                                                    <div key={sIdx} style={{ display: 'grid', gridTemplateColumns: '150px 140px 1fr 1fr auto', gap: '8px', alignItems: 'center' }}>
                                                                        <input
                                                                            type="text"
                                                                            placeholder="Nro SPR..."
                                                                            value={spr.nroSolicitudProvision || ''}
                                                                            onChange={(e) => actualizarSprOc(ocSeleccionadaIdx, sIdx, 'nroSolicitudProvision', e.target.value)}
                                                                            style={styles.input}
                                                                        />
                                                                        <input
                                                                            type="date"
                                                                            value={spr.fecha || ''}
                                                                            onChange={(e) => actualizarSprOc(ocSeleccionadaIdx, sIdx, 'fecha', e.target.value)}
                                                                            style={styles.input}
                                                                        />
                                                                        <input
                                                                            type="text"
                                                                            placeholder="Detalle / Observación..."
                                                                            value={spr.detalle || ''}
                                                                            onChange={(e) => actualizarSprOc(ocSeleccionadaIdx, sIdx, 'detalle', e.target.value)}
                                                                            style={styles.input}
                                                                        />
                                                                        <input
                                                                            type="url"
                                                                            placeholder="Link Google Drive..."
                                                                            value={spr.linkDrive || ''}
                                                                            onChange={(e) => actualizarSprOc(ocSeleccionadaIdx, sIdx, 'linkDrive', e.target.value)}
                                                                            style={styles.input}
                                                                        />
                                                                        <button type="button" onClick={() => eliminarSprOc(ocSeleccionadaIdx, sIdx)} style={styles.btnMiniDel}>✕</button>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            )}

                                            {subTabOc === 'RENGLONES' && (
                                                <div>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                                                        <span style={styles.label}>Renglones de esta OC / OCA</span>
                                                        <button type="button" onClick={() => agregarRenglonOc(ocSeleccionadaIdx)} style={styles.btnMiniAdd}>
                                                            + Agregar Renglón
                                                        </button>
                                                    </div>

                                                    {(ocActual.renglones || []).length === 0 ? (
                                                        <div style={{ padding: '20px', textAlign: 'center', fontSize: '12px', color: '#64748b' }}>
                                                            Sin renglones cargados en esta OC/OCA.
                                                        </div>
                                                    ) : (
                                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                            {(ocActual.renglones || []).map((r, rIdx) => {
                                                                const estadoInfo = getEstadoRenglon(r);
                                                                const pillStyle = estadoInfo.estado === 'INGRESADO'
                                                                    ? { backgroundColor: '#dcfce7', color: '#166534' }
                                                                    : (estadoInfo.estado === 'PARCIAL'
                                                                        ? { backgroundColor: '#fef3c7', color: '#92400e' }
                                                                        : { backgroundColor: '#fee2e2', color: '#991b1b' });

                                                                return (
                                                                    <div key={rIdx} style={{ ...styles.renglonRow, flexWrap: 'wrap' }}>
                                                                        <div style={{ width: '68px' }}>
                                                                            <label style={styles.label}>Renglón</label>
                                                                            <input
                                                                                type="text"
                                                                                value={r.nroRenglon || ''}
                                                                                onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'nroRenglon', e.target.value)}
                                                                                style={{ ...styles.input, textAlign: 'center' }}
                                                                            />
                                                                        </div>
                                                                        <div style={{ width: '82px' }}>
                                                                            <label style={styles.label}>Alternativa</label>
                                                                            <input
                                                                                type="text"
                                                                                value={r.alternativa || ''}
                                                                                onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'alternativa', e.target.value)}
                                                                                style={styles.input}
                                                                            />
                                                                        </div>
                                                                        <div style={{ width: '105px' }}>
                                                                            <label style={styles.label}>Código Ítem</label>
                                                                            <input
                                                                                type="text"
                                                                                value={r.codigoItem || ''}
                                                                                onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'codigoItem', e.target.value)}
                                                                                style={styles.input}
                                                                            />
                                                                        </div>
                                                                        <div style={{ flex: 2, minWidth: '150px' }}>
                                                                            <label style={styles.label}>Descripción</label>
                                                                            <input
                                                                                type="text"
                                                                                value={r.descripcion || ''}
                                                                                onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'descripcion', e.target.value)}
                                                                                style={styles.input}
                                                                            />
                                                                        </div>
                                                                        <div style={{ width: '78px' }}>
                                                                            <label style={styles.label}>Cant. Citada</label>
                                                                            <input
                                                                                type="number"
                                                                                min="0"
                                                                                value={r.cantidad ?? 1}
                                                                                onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'cantidad', Number(e.target.value))}
                                                                                style={styles.input}
                                                                            />
                                                                        </div>
                                                                        <div style={{ width: '88px' }}>
                                                                            <label style={styles.label}>Cant. Ingres.</label>
                                                                            <input
                                                                                type="number"
                                                                                min="0"
                                                                                value={r.cantidadIngresada ?? 0}
                                                                                onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'cantidadIngresada', Number(e.target.value))}
                                                                                style={styles.input}
                                                                            />
                                                                        </div>
                                                                        <div style={{ flex: 1.4, minWidth: '130px' }}>
                                                                            <label style={styles.label}>Observaciones</label>
                                                                            <input
                                                                                type="text"
                                                                                value={r.observaciones || ''}
                                                                                onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'observaciones', e.target.value)}
                                                                                style={styles.input}
                                                                            />
                                                                        </div>
                                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '16px', flexWrap: 'wrap' }}>
                                                                            <span style={{ ...pillStyle, fontSize: '10px', fontWeight: 'bold', padding: '2px 6px', borderRadius: '4px' }}>
                                                                                {estadoInfo.estado} ({estadoInfo.cantIng}/{estadoInfo.cantTotal})
                                                                            </span>
                                                                            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: 'bold', color: r.ingresado ? '#16a34a' : '#64748b', cursor: 'pointer' }}>
                                                                                <input
                                                                                    type="checkbox"
                                                                                    checked={!!r.ingresado}
                                                                                    onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'ingresado', e.target.checked)}
                                                                                />
                                                                                Completo
                                                                            </label>
                                                                            <button type="button" onClick={() => eliminarRenglonOc(ocSeleccionadaIdx, rIdx)} style={styles.btnMiniDel}>✕</button>
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {subTabOc === 'CIERRE' && (
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                                    {['CIERRE', 'INCUMPLIMIENTO'].map(grupo => (
                                                        <div
                                                            key={grupo}
                                                            style={grupo === 'INCUMPLIMIENTO'
                                                                ? { padding: '10px', borderRadius: '6px', backgroundColor: '#fef2f2', border: '1px solid #fecaca' }
                                                                : {}}
                                                        >
                                                            <div style={{ ...styles.sectionTitle, color: grupo === 'INCUMPLIMIENTO' ? '#991b1b' : '#1b3a57' }}>
                                                                {grupo === 'CIERRE'
                                                                    ? '📋 Documentación de Elevación y Cierre (Múltiples cargas en distintos días)'
                                                                    : '⚠️ Incumplimientos'}
                                                            </div>

                                                            {RUBROS_CIERRE.filter(r => r.grupo === grupo).map(({ key, label }) => {
                                                                const entradas = ocActual.cierre?.[key] || [];
                                                                return (
                                                                    <div key={key} style={{ marginBottom: '10px', paddingBottom: '8px', borderBottom: '1px dashed #cbd5e1' }}>
                                                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                                                            <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#334155' }}>
                                                                                {label} ({entradas.length})
                                                                            </span>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => agregarEntradaRubroOc(ocSeleccionadaIdx, key)}
                                                                                style={styles.btnMiniAdd}
                                                                            >
                                                                                + Agregar {label.split(' ')[0]}
                                                                            </button>
                                                                        </div>

                                                                        {entradas.map((item, idx) => (
                                                                            <div key={idx} style={{ display: 'grid', gridTemplateColumns: '140px 1.2fr 1.2fr auto', gap: '8px', alignItems: 'center', marginBottom: '6px' }}>
                                                                                <input
                                                                                    type="date"
                                                                                    value={item.fecha || ''}
                                                                                    onChange={(e) => actualizarEntradaRubroOc(ocSeleccionadaIdx, key, idx, 'fecha', e.target.value)}
                                                                                    style={styles.input}
                                                                                />
                                                                                <input
                                                                                    type="text"
                                                                                    placeholder="Detalle / Nro / Observación..."
                                                                                    value={item.detalle || ''}
                                                                                    onChange={(e) => actualizarEntradaRubroOc(ocSeleccionadaIdx, key, idx, 'detalle', e.target.value)}
                                                                                    style={styles.input}
                                                                                />
                                                                                <input
                                                                                    type="url"
                                                                                    placeholder="Link Google Drive..."
                                                                                    value={item.linkDrive || ''}
                                                                                    onChange={(e) => actualizarEntradaRubroOc(ocSeleccionadaIdx, key, idx, 'linkDrive', e.target.value)}
                                                                                    style={styles.input}
                                                                                />
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => eliminarEntradaRubroOc(ocSeleccionadaIdx, key, idx)}
                                                                                    style={styles.btnMiniDel}
                                                                                >
                                                                                    ✕
                                                                                </button>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            <div style={styles.modalFooter}>
                                <button type="button" onClick={() => setModalAbierto(false)} style={styles.btnSecundario}>
                                    Cancelar
                                </button>
                                <button type="submit" disabled={guardando} style={styles.btnPrimario}>
                                    {guardando ? 'Guardando...' : '💾 Guardar Proceso'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

const styles = {
    gateContainer: { minHeight: 'calc(100vh - 65px)', backgroundColor: '#f1f5f9', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px' },
    gateHeader: { textAlign: 'center', marginBottom: '28px' },
    gateTitle: { margin: 0, fontSize: '24px', color: '#1b3a57', fontWeight: 'bold', letterSpacing: '0.5px' },
    gateSubtitle: { margin: '6px 0 0 0', fontSize: '14px', color: '#64748b' },
    cardsGrid: { display: 'flex', gap: '28px', flexWrap: 'wrap', justifyContent: 'center' },
    bigSquareCard: { width: '270px', height: '270px', backgroundColor: 'white', borderRadius: '16px', borderTop: '6px solid #1b3a57', boxShadow: '0 10px 25px rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', cursor: 'pointer', transition: 'transform 0.2s ease', textAlign: 'center' },
    squareBadge: { backgroundColor: '#e2e8f0', color: '#1b3a57', fontSize: '11px', fontWeight: 'bold', padding: '4px 12px', borderRadius: '20px', marginBottom: '14px' },
    squareTitle: { fontSize: '34px', fontWeight: '900', color: '#1b3a57', marginBottom: '8px' },
    squareDesc: { fontSize: '13px', color: '#64748b', lineHeight: '1.4', marginBottom: '20px' },
    squareAction: { fontSize: '12px', fontWeight: 'bold', color: '#0284c7', backgroundColor: '#f0f9ff', padding: '8px 16px', borderRadius: '8px' },

    pinModal: { backgroundColor: 'white', padding: '26px', borderRadius: '12px', width: '340px', textAlign: 'center', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' },
    pinInput: { width: '100%', padding: '12px', fontSize: '24px', letterSpacing: '8px', textAlign: 'center', border: '2px solid #cbd5e1', borderRadius: '8px', boxSizing: 'border-box' },
    pinError: { color: '#dc2626', fontSize: '12px', fontWeight: 'bold', marginTop: '8px' },

    panelContainer: { padding: '18px 22px', backgroundColor: '#f1f5f9', minHeight: 'calc(100vh - 65px)' },
    topBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', backgroundColor: 'white', padding: '12px 16px', borderRadius: '10px', marginBottom: '10px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' },
    comisionPill: { backgroundColor: '#1b3a57', color: 'white', fontWeight: 'bold', fontSize: '12px', padding: '4px 10px', borderRadius: '6px' },

    filterBar: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', backgroundColor: 'white', padding: '9px 14px', borderRadius: '10px', marginBottom: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.04)' },
    filterBarLabel: { fontSize: '11px', fontWeight: 'bold', color: '#334155', marginRight: '4px' },
    btnFiltro: { backgroundColor: '#f8fafc', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '6px 11px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnFiltroTodasActive: { backgroundColor: '#1b3a57', color: '#ffffff', border: '1px solid #1b3a57', borderRadius: '6px', padding: '6px 11px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnFiltroCompleta: { backgroundColor: '#f0fdf4', color: '#166534', border: '1px solid #86efac', borderRadius: '6px', padding: '6px 11px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnFiltroCompletaActive: { backgroundColor: '#166534', color: '#ffffff', border: '1px solid #14532d', borderRadius: '6px', padding: '6px 11px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnFiltroEe: { backgroundColor: '#fff7ed', color: '#9a3412', border: '1px solid #fdba74', borderRadius: '6px', padding: '6px 11px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnFiltroEeActive: { backgroundColor: '#c2410c', color: '#ffffff', border: '1px solid #9a3412', borderRadius: '6px', padding: '6px 11px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnFiltroIncumpl: { backgroundColor: '#fef2f2', color: '#991b1b', border: '1px solid #fca5a5', borderRadius: '6px', padding: '6px 11px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnFiltroIncumplActive: { backgroundColor: '#991b1b', color: '#ffffff', border: '1px solid #7f1d1d', borderRadius: '6px', padding: '6px 11px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },

    resultadoFiltroBox: { backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px 16px', marginBottom: '12px', boxShadow: '0 2px 6px rgba(0,0,0,0.05)' },
    resultadoFiltroHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '8px', borderBottom: '1px solid #e2e8f0' },
    ocFiltradaRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', padding: '10px 12px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' },

    toolbarGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '10px', marginBottom: '12px' },
    toolCard: { backgroundColor: 'white', borderRadius: '10px', padding: '10px 14px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.04)' },
    toolLabel: { display: 'block', fontSize: '11px', fontWeight: 'bold', color: '#1b3a57', marginBottom: '6px' },
    inputCompacto: { flex: 1, padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box', minWidth: 0 },
    btnLimpiar: { backgroundColor: '#e2e8f0', color: '#334155', border: 'none', borderRadius: '6px', padding: '5px 10px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnPdf: { backgroundColor: '#1b3a57', color: 'white', border: 'none', borderRadius: '6px', padding: '7px 12px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer', whiteSpace: 'nowrap' },

    btnAgregarProceso: { backgroundColor: '#16a34a', color: 'white', border: 'none', padding: '8px 14px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' },
    btnSalir: { backgroundColor: '#e2e8f0', color: '#334155', border: 'none', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' },

    tableCard: { backgroundColor: 'white', borderRadius: '10px', boxShadow: '0 2px 6px rgba(0,0,0,0.05)' },
    procesoCard: { backgroundColor: 'white', borderRadius: '10px', boxShadow: '0 1px 4px rgba(0,0,0,0.06)', border: '1px solid #e2e8f0', overflow: 'hidden' },
    procesoHeader: { padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap', backgroundColor: '#ffffff' },
    procesoTitle: { fontSize: '15px', fontWeight: '900', color: '#1b3a57' },

    ocListContainer: { backgroundColor: '#f8fafc', borderTop: '1px solid #e2e8f0', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '8px' },
    ocCard: { backgroundColor: 'white', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px 14px' },
    ocCardGrid: { display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(240px, 1fr)', gap: '14px', alignItems: 'start' },
    ocAlertasCol: { display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'stretch' },

    ocTipoBadge: { backgroundColor: '#1b3a57', color: 'white', fontSize: '10px', fontWeight: 'bold', padding: '2px 7px', borderRadius: '4px' },
    sprTag: { backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', fontSize: '11px', padding: '2px 7px', borderRadius: '4px' },

    bannerProrroga: {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        flexWrap: 'wrap',
        backgroundColor: '#fffbeb',
        border: '1px solid #f59e0b',
        borderLeft: '4px solid #d97706',
        color: '#92400e',
        padding: '5px 9px',
        borderRadius: '6px',
        fontSize: '11px',
        fontWeight: 'bold',
        marginTop: '6px'
    },

    alertaCard: { borderRadius: '6px', padding: '6px 9px' },
    alertaCardGris: { borderRadius: '6px', padding: '6px 9px', backgroundColor: '#f8fafc', color: '#64748b', border: '1px solid #e2e8f0' },
    alertaTitulo: { fontSize: '11px', fontWeight: 'bold', lineHeight: 1.25 },
    alertaDesc: { fontSize: '10px', lineHeight: 1.3, marginTop: '2px', opacity: 0.92 },

    hyperChip: { display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', padding: '2px 8px', borderRadius: '999px', fontSize: '11px', textDecoration: 'none', fontWeight: 'bold' },

    badgeVerde: { backgroundColor: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' },
    badgeAmarillo: { backgroundColor: '#fef3c7', color: '#92400e', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' },
    badgeNeutro: { backgroundColor: '#e2e8f0', color: '#334155', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' },

    btnToggleOc: { backgroundColor: '#f1f5f9', color: '#1b3a57', border: '1px solid #cbd5e1', padding: '6px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnAccionEditar: { backgroundColor: '#e0f2fe', color: '#0369a1', border: '1px solid #bae6fd', padding: '6px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnAccionBorrar: { backgroundColor: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca', padding: '6px 8px', borderRadius: '6px', fontSize: '11px', cursor: 'pointer' },
    btnMiniPdf: { backgroundColor: '#f8fafc', color: '#1b3a57', border: '1px solid #cbd5e1', padding: '5px 8px', borderRadius: '5px', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer', textAlign: 'center' },

    modalBackdrop: { position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '15px' },
    modalLarge: { backgroundColor: 'white', borderRadius: '12px', width: '100%', maxWidth: '920px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' },
    modalHeader: { padding: '16px 22px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc' },
    btnCerrarX: { background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#64748b' },
    tabsBar: { display: 'flex', borderBottom: '1px solid #cbd5e1', backgroundColor: '#f1f5f9', padding: '0 15px' },
    tab: { padding: '10px 16px', border: 'none', background: 'none', fontSize: '12px', fontWeight: 'bold', color: '#64748b', cursor: 'pointer' },
    tabActive: { padding: '10px 16px', border: 'none', borderBottom: '3px solid #1b3a57', backgroundColor: 'white', fontSize: '12px', fontWeight: 'bold', color: '#1b3a57', cursor: 'pointer' },
    modalBody: { padding: '20px', overflowY: 'auto', flex: 1 },
    modalFooter: { padding: '14px 20px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '15px' },

    ocSelector: { backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', padding: '6px 12px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    ocSelectorActive: { backgroundColor: '#1b3a57', color: 'white', border: '1px solid #1b3a57', padding: '6px 12px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    subTab: { backgroundColor: '#e2e8f0', color: '#334155', border: 'none', padding: '5px 10px', borderRadius: '5px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    subTabActive: { backgroundColor: '#0284c7', color: 'white', border: 'none', padding: '5px 10px', borderRadius: '5px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },

    grid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' },
    grid3: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' },
    label: { display: 'block', fontSize: '11px', fontWeight: 'bold', color: '#334155', marginBottom: '4px' },
    input: { width: '100%', padding: '7px 10px', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' },
    sectionBox: { backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px' },
    sectionTitle: { fontSize: '12px', fontWeight: 'bold', color: '#1b3a57', marginBottom: '10px' },
    renglonRow: { display: 'flex', gap: '8px', alignItems: 'center', backgroundColor: '#ffffff', padding: '8px', borderRadius: '6px', border: '1px solid #e2e8f0' },
    btnMiniAdd: { backgroundColor: '#0284c7', color: 'white', border: 'none', padding: '5px 10px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnMiniDel: { backgroundColor: '#fee2e2', color: '#dc2626', border: 'none', padding: '5px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnPrimario: { backgroundColor: '#1b3a57', color: 'white', border: 'none', padding: '9px 18px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer', flex: 1, maxWidth: '180px' },
    btnSecundario: { backgroundColor: '#e2e8f0', color: '#334155', border: 'none', padding: '9px 18px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }
};

export default CrePage;