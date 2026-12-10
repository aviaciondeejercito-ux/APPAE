import React, { useState, useEffect } from 'react';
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
    if (!fechaValor) return '';
    const isoDia = String(fechaValor).substring(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDia)) {
        const d = new Date(fechaValor);
        return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-AR');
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
        renglones: Array.isArray(oc?.renglones) ? oc.renglones : [],
        cierre: cierreNormalizado
    };
};

const CrePage = () => {
    // Control de acceso y comisión activa ('CRE-A' | 'CRE-B' | null)
    const [comisionActiva, setComisionActiva] = useState(null);
    const [comisionPendientePin, setComisionPendientePin] = useState(null);
    const [pinInput, setPinInput] = useState('');
    const [errorPin, setErrorPin] = useState('');
    const [verificandoPin, setVerificandoPin] = useState(false);

    // Listado, expansión y búsqueda
    const [procesos, setProcesos] = useState([]);
    const [loading, setLoading] = useState(false);
    const [busqueda, setBusqueda] = useState('');
    const [procesosExpandidos, setProcesosExpandidos] = useState({});

    // Modal de Carga / Edición
    const [modalAbierto, setModalAbierto] = useState(false);
    const [tabActiva, setTabActiva] = useState('PROCESO'); // PROCESO | ORDENES
    const [ocSeleccionadaIdx, setOcSeleccionadaIdx] = useState(0);
    const [subTabOc, setSubTabOc] = useState('DATOS_SPR'); // DATOS_SPR | RENGLONES | CIERRE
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
        setBusqueda('');
        setProcesosExpandidos({});
    };

    // --- 2. CARGA DE PROCESOS ---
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
            if (lista.length <= 3) {
                const exp = {};
                lista.forEach(p => { exp[p._id] = true; });
                setProcesosExpandidos(exp);
            }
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

    // --- 3. ABRIR MODAL (NUEVO / EDITAR / NUEVA OC EN PROCESO) ---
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

                return {
                    ...oc,
                    solicitudesProvision: sprLimpias,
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
            copia[rIdx] = { ...copia[rIdx], [campo]: valor };
            if (campo === 'ingresado' && valor === true && Number(copia[rIdx].cantidadIngresada || 0) === 0) {
                copia[rIdx].cantidadIngresada = Number(copia[rIdx].cantidad || 1);
            }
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
            case 'rojo_fuerte':
                return { backgroundColor: '#991b1b', color: 'white' };
            case 'rojo':
                return { backgroundColor: '#fee2e2', color: '#991b1b', border: '1px solid #fca5a5' };
            case 'naranja':
                return { backgroundColor: '#ffedd5', color: '#9a3412', border: '1px solid #fdba74' };
            case 'amarillo':
                return { backgroundColor: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d' };
            case 'azul':
                return { backgroundColor: '#dbeafe', color: '#1e40af', border: '1px solid #93c5fd' };
            case 'verde_fuerte':
                return { backgroundColor: '#166534', color: 'white' };
            case 'verde':
                return { backgroundColor: '#dcfce7', color: '#166534', border: '1px solid #86efac' };
            default:
                return { backgroundColor: '#e2e8f0', color: '#334155' };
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
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '8px' }}>
                {chips.map((ch, i) => (
                    <a
                        key={i}
                        href={ch.url}
                        target="_blank"
                        rel="noreferrer"
                        style={styles.hyperChip}
                        title={`Abrir ${ch.label}`}
                    >
                        <span style={styles.hyperIcon}>🔗</span>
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
        const q = busqueda.toLowerCase();
        if (!q) return true;
        const matchProceso =
            (p.nroProceso || '').toLowerCase().includes(q) ||
            (p.nroExpediente || '').toLowerCase().includes(q) ||
            (p.nroMe || '').toLowerCase().includes(q) ||
            (p.detalle || '').toLowerCase().includes(q);

        const matchOc = (p.ordenesCompra || []).some(oc =>
            (oc.nroOrdenCompra || '').toLowerCase().includes(q) ||
            (oc.proveedor || '').toLowerCase().includes(q) ||
            (oc.solicitudesProvision || []).some(s => (s.nroSolicitudProvision || '').toLowerCase().includes(q))
        );

        return matchProceso || matchOc;
    });

    const ocActual = formData.ordenesCompra[ocSeleccionadaIdx] || null;

    // =========================================================================
    // VISTA 2: PANEL INTERNO DE LA COMISIÓN
    // =========================================================================
    return (
        <div style={styles.panelContainer}>
            {/* BARRA SUPERIOR */}
            <div style={styles.topBar}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={styles.comisionPill}>{comisionActiva}</span>
                        <h2 style={{ margin: 0, color: '#1b3a57', fontSize: '20px' }}>
                            Visor de Procesos de Compra (COMPRAR)
                        </h2>
                    </div>
                    <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                        Estado general del proceso y detalle operativo por cada OC / OCA y Solicitud de Provisión (SPR).
                    </p>
                </div>

                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                        type="text"
                        placeholder="🔍 Buscar proceso, OC/OCA, SPR..."
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                        style={styles.searchInput}
                    />
                    <button onClick={abrirModalNuevo} style={styles.btnAgregarProceso}>
                        + Agregar Proceso
                    </button>
                    <button onClick={cerrarSesionCre} style={styles.btnSalir}>
                        Cambiar CRE
                    </button>
                </div>
            </div>

            {/* LISTADO / VISOR DE PROCESOS */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {loading ? (
                    <div style={{ ...styles.tableCard, padding: '40px', textAlign: 'center', color: '#64748b' }}>
                        Cargando procesos...
                    </div>
                ) : procesosFiltrados.length === 0 ? (
                    <div style={{ ...styles.tableCard, padding: '50px', textAlign: 'center', color: '#64748b' }}>
                        No hay procesos cargados en <strong>{comisionActiva}</strong>. Haga clic en <strong>"+ Agregar Proceso"</strong> para iniciar uno.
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
                                    <div style={{ flex: 1, minWidth: '250px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                            <span style={styles.procesoTitle}>{p.nroProceso}</span>
                                            <span style={procesoCompleto ? styles.badgeVerde : styles.badgeAmarillo}>
                                                Proceso: {procesoCompleto ? 'Completo' : 'Incompleto'}
                                            </span>
                                            <span style={styles.badgeNeutro}>
                                                {ordenes.length} {ordenes.length === 1 ? 'OC/OCA' : 'OC/OCA'}
                                            </span>
                                            {m.totalSpr > 0 && (
                                                <span style={styles.badgeNeutro}>
                                                    {m.totalSpr} {m.totalSpr === 1 ? 'SPR' : 'SPR'}
                                                </span>
                                            )}
                                        </div>

                                        <div style={{ display: 'flex', gap: '12px', marginTop: '4px', fontSize: '11px', color: '#64748b', flexWrap: 'wrap' }}>
                                            {p.nroExpediente && <span>Exp: <strong>{p.nroExpediente}</strong></span>}
                                            {p.nroMe && <span>ME: <strong>{p.nroMe}</strong></span>}
                                            {m.totalRenglones > 0 && (
                                                <span>Renglones: <strong>{m.renglonesIngresados}/{m.totalRenglones}</strong></span>
                                            )}
                                        </div>

                                        {p.detalle && (
                                            <div style={{ fontSize: '12px', color: '#1e293b', marginTop: '6px' }}>
                                                {p.detalle}
                                            </div>
                                        )}

                                        {docBaseChips.length > 0 && (
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '8px' }}>
                                                {docBaseChips.map((ch, idx) => (
                                                    <a key={idx} href={ch.url} target="_blank" rel="noreferrer" style={styles.hyperChip}>
                                                        <span style={styles.hyperIcon}>🔗</span>
                                                        <span>{ch.label}</span>
                                                    </a>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* ACCIONES DEL PROCESO */}
                                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                                        <button
                                            type="button"
                                            onClick={() => toggleExpandirProceso(p._id)}
                                            style={styles.btnToggleOc}
                                        >
                                            {estaExpandido ? '▲ Ocultar OC/OCA' : `▼ Ver OC/OCA (${ordenes.length})`}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => abrirModalEditar(p, 'PROCESO')}
                                            style={styles.btnAccionEditar}
                                        >
                                            ✏️ Editar Proceso
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const copia = {
                                                    ...p,
                                                    ordenesCompra: [...ordenes, crearOcVacia(ordenes.length + 1)]
                                                };
                                                abrirModalEditar(copia, 'ORDENES', ordenes.length, 'DATOS_SPR');
                                            }}
                                            style={styles.btnAccionNuevaOc}
                                        >
                                            + OC/OCA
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
                                            <div style={{ padding: '16px', textAlign: 'center', fontSize: '12px', color: '#64748b' }}>
                                                Este proceso aún no tiene Órdenes de Compra (OC / OCA) cargadas. Use <strong>"+ OC/OCA"</strong> para agregar una.
                                            </div>
                                        ) : (
                                            ordenes.map((oc, ocIdx) => {
                                                const om = oc.metricas || {};
                                                const alertasOc = om.alertas || [];
                                                const ocCompleta = !!om.estaCompleta;
                                                const sprLista = oc.solicitudesProvision || [];
                                                const tieneProrroga = Boolean(oc.fechaProrrogaHasta) || Number(oc.prorrogaDias || 0) > 0;

                                                return (
                                                    <div key={ocIdx} style={styles.ocCard}>
                                                        <div style={styles.ocCardTop}>
                                                            <div style={{ flex: 1 }}>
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

                                                                {/* CARTEL VISIBLE DE CONTINÚA CON PRÓRROGA */}
                                                                {tieneProrroga && (
                                                                    <div style={styles.bannerProrroga}>
                                                                        <span>⚠️ CONTINÚA CON PRÓRROGA</span>
                                                                        {oc.fechaProrrogaHasta && (
                                                                            <span>
                                                                                — Vigente hasta el <strong>{formatearFechaCorta(oc.fechaProrrogaHasta)}</strong>
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                )}

                                                                {sprLista.length > 0 && (
                                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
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
                                                                        </span>
                                                                    )}
                                                                    {!ocCompleta && om.diasRestantes !== null && om.diasRestantes !== undefined && (
                                                                        <span style={{ marginLeft: '12px', fontWeight: 'bold', color: '#334155' }}>
                                                                            • Restan: {om.diasRestantes} días
                                                                        </span>
                                                                    )}
                                                                    {!ocCompleta && om.fechaVencimiento && (
                                                                        <span style={{ marginLeft: '8px', color: '#64748b' }}>
                                                                            (Vence: {new Date(om.fechaVencimiento).toLocaleDateString('es-AR')})
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                {renderHipervinculosOc(oc)}
                                                            </div>

                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-end', minWidth: '150px' }}>
                                                                {alertasOc.length === 0 ? (
                                                                    <span style={styles.badgeGris}>Sin alerta</span>
                                                                ) : (
                                                                    alertasOc.map((al, aIdx) => (
                                                                        <span
                                                                            key={aIdx}
                                                                            style={{
                                                                                padding: '3px 8px',
                                                                                borderRadius: '5px',
                                                                                fontSize: '10px',
                                                                                fontWeight: 'bold',
                                                                                ...getEstiloAlerta(al.tono)
                                                                            }}
                                                                        >
                                                                            {al.label}
                                                                        </span>
                                                                    ))
                                                                )}

                                                                <div style={{ display: 'flex', gap: '5px', marginTop: '6px' }}>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => abrirModalEditar(p, 'ORDENES', ocIdx, 'DATOS_SPR')}
                                                                        style={styles.btnMiniEditarOc}
                                                                    >
                                                                        Gestionar OC/OCA
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => abrirModalEditar(p, 'ORDENES', ocIdx, 'CIERRE')}
                                                                        style={styles.btnMiniCierreOc}
                                                                    >
                                                                        Cierre / Links
                                                                    </button>
                                                                </div>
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
                                                            {(ocActual.renglones || []).map((r, rIdx) => (
                                                                <div key={rIdx} style={{ ...styles.renglonRow, flexWrap: 'wrap' }}>
                                                                    <div style={{ width: '70px' }}>
                                                                        <label style={styles.label}>Renglón</label>
                                                                        <input
                                                                            type="text"
                                                                            value={r.nroRenglon || ''}
                                                                            onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'nroRenglon', e.target.value)}
                                                                            style={{ ...styles.input, textAlign: 'center' }}
                                                                        />
                                                                    </div>
                                                                    <div style={{ width: '90px' }}>
                                                                        <label style={styles.label}>Alternativa</label>
                                                                        <input
                                                                            type="text"
                                                                            value={r.alternativa || ''}
                                                                            onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'alternativa', e.target.value)}
                                                                            style={styles.input}
                                                                        />
                                                                    </div>
                                                                    <div style={{ width: '120px' }}>
                                                                        <label style={styles.label}>Código Ítem</label>
                                                                        <input
                                                                            type="text"
                                                                            value={r.codigoItem || ''}
                                                                            onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'codigoItem', e.target.value)}
                                                                            style={styles.input}
                                                                        />
                                                                    </div>
                                                                    <div style={{ flex: 2, minWidth: '160px' }}>
                                                                        <label style={styles.label}>Descripción</label>
                                                                        <input
                                                                            type="text"
                                                                            value={r.descripcion || ''}
                                                                            onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'descripcion', e.target.value)}
                                                                            style={styles.input}
                                                                        />
                                                                    </div>
                                                                    <div style={{ width: '80px' }}>
                                                                        <label style={styles.label}>Cantidad</label>
                                                                        <input
                                                                            type="number"
                                                                            min="0"
                                                                            value={r.cantidad ?? 1}
                                                                            onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'cantidad', Number(e.target.value))}
                                                                            style={styles.input}
                                                                        />
                                                                    </div>
                                                                    <div style={{ flex: 1.5, minWidth: '140px' }}>
                                                                        <label style={styles.label}>Observaciones</label>
                                                                        <input
                                                                            type="text"
                                                                            value={r.observaciones || ''}
                                                                            onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'observaciones', e.target.value)}
                                                                            style={styles.input}
                                                                        />
                                                                    </div>
                                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '16px' }}>
                                                                        <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: 'bold', color: r.ingresado ? '#16a34a' : '#64748b', cursor: 'pointer' }}>
                                                                            <input
                                                                                type="checkbox"
                                                                                checked={!!r.ingresado}
                                                                                onChange={(e) => actualizarRenglonOc(ocSeleccionadaIdx, rIdx, 'ingresado', e.target.checked)}
                                                                            />
                                                                            Ingresado
                                                                        </label>
                                                                        <button type="button" onClick={() => eliminarRenglonOc(ocSeleccionadaIdx, rIdx)} style={styles.btnMiniDel}>✕</button>
                                                                    </div>
                                                                </div>
                                                            ))}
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
    gateContainer: { minHeight: 'calc(100vh - 65px)', backgroundColor: '#f1f5f9', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '30px' },
    gateHeader: { textAlign: 'center', marginBottom: '35px' },
    gateTitle: { margin: 0, fontSize: '24px', color: '#1b3a57', fontWeight: 'bold', letterSpacing: '0.5px' },
    gateSubtitle: { margin: '6px 0 0 0', fontSize: '14px', color: '#64748b' },
    cardsGrid: { display: 'flex', gap: '35px', flexWrap: 'wrap', justifyContent: 'center' },
    bigSquareCard: { width: '280px', height: '280px', backgroundColor: 'white', borderRadius: '16px', borderTop: '6px solid #1b3a57', boxShadow: '0 10px 25px rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '25px', cursor: 'pointer', transition: 'transform 0.2s ease', textAlign: 'center' },
    squareBadge: { backgroundColor: '#e2e8f0', color: '#1b3a57', fontSize: '11px', fontWeight: 'bold', padding: '4px 12px', borderRadius: '20px', marginBottom: '15px' },
    squareTitle: { fontSize: '36px', fontWeight: '900', color: '#1b3a57', marginBottom: '10px' },
    squareDesc: { fontSize: '13px', color: '#64748b', lineHeight: '1.4', marginBottom: '22px' },
    squareAction: { fontSize: '12px', fontWeight: 'bold', color: '#0284c7', backgroundColor: '#f0f9ff', padding: '8px 16px', borderRadius: '8px' },

    pinModal: { backgroundColor: 'white', padding: '28px', borderRadius: '12px', width: '340px', textAlign: 'center', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' },
    pinInput: { width: '100%', padding: '12px', fontSize: '24px', letterSpacing: '8px', textAlign: 'center', border: '2px solid #cbd5e1', borderRadius: '8px', boxSizing: 'border-box' },
    pinError: { color: '#dc2626', fontSize: '12px', fontWeight: 'bold', marginTop: '8px' },

    panelContainer: { padding: '25px', backgroundColor: '#f1f5f9', minHeight: 'calc(100vh - 65px)' },
    topBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px', backgroundColor: 'white', padding: '16px 20px', borderRadius: '10px', marginBottom: '20px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' },
    comisionPill: { backgroundColor: '#1b3a57', color: 'white', fontWeight: 'bold', fontSize: '13px', padding: '4px 10px', borderRadius: '6px' },
    searchInput: { padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px', width: '250px' },
    btnAgregarProceso: { backgroundColor: '#16a34a', color: 'white', border: 'none', padding: '9px 16px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' },
    btnSalir: { backgroundColor: '#e2e8f0', color: '#334155', border: 'none', padding: '9px 14px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' },

    tableCard: { backgroundColor: 'white', borderRadius: '10px', boxShadow: '0 2px 6px rgba(0,0,0,0.05)' },
    procesoCard: { backgroundColor: 'white', borderRadius: '10px', boxShadow: '0 2px 6px rgba(0,0,0,0.06)', border: '1px solid #e2e8f0', overflow: 'hidden' },
    procesoHeader: { padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap', backgroundColor: '#ffffff' },
    procesoTitle: { fontSize: '16px', fontWeight: '900', color: '#1b3a57' },

    ocListContainer: { backgroundColor: '#f8fafc', borderTop: '1px solid #e2e8f0', padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: '10px' },
    ocCard: { backgroundColor: 'white', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '12px 16px' },
    ocCardTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '14px', flexWrap: 'wrap' },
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
        padding: '6px 10px',
        borderRadius: '6px',
        fontSize: '11px',
        fontWeight: 'bold',
        marginTop: '8px'
    },

    hyperChip: { display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', padding: '3px 9px', borderRadius: '999px', fontSize: '11px', textDecoration: 'none', fontWeight: 'bold' },
    hyperIcon: { fontSize: '12px' },

    badgeVerde: { backgroundColor: '#dcfce7', color: '#166534', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' },
    badgeAmarillo: { backgroundColor: '#fef3c7', color: '#92400e', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' },
    badgeNeutro: { backgroundColor: '#e2e8f0', color: '#334155', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' },
    badgeGris: { backgroundColor: '#f1f5f9', color: '#64748b', padding: '3px 8px', borderRadius: '6px', fontSize: '10px', fontWeight: 'bold' },

    btnToggleOc: { backgroundColor: '#f1f5f9', color: '#1b3a57', border: '1px solid #cbd5e1', padding: '6px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnAccionEditar: { backgroundColor: '#e0f2fe', color: '#0369a1', border: '1px solid #bae6fd', padding: '6px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnAccionNuevaOc: { backgroundColor: '#dcfce7', color: '#166534', border: '1px solid #86efac', padding: '6px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnAccionBorrar: { backgroundColor: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca', padding: '6px 8px', borderRadius: '6px', fontSize: '11px', cursor: 'pointer' },
    btnMiniEditarOc: { backgroundColor: '#e0f2fe', color: '#0369a1', border: '1px solid #bae6fd', padding: '4px 8px', borderRadius: '5px', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer' },
    btnMiniCierreOc: { backgroundColor: '#f3e8ff', color: '#6b21a8', border: '1px solid #e9d5ff', padding: '4px 8px', borderRadius: '5px', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer' },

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