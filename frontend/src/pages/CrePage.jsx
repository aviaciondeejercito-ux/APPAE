import React, { useState, useEffect } from 'react';
import API from '../services/api';

const RUBROS_CIERRE = [
    { key: 'actaCre', label: 'Acta CRE', grupo: 'CIERRE' },
    { key: 'remito', label: 'Remito', grupo: 'CIERRE' },
    { key: 'cap', label: 'CAP (Certificado de Recepción)', grupo: 'CIERRE' },
    { key: 'planillaIngreso', label: 'Planilla de Ingreso', grupo: 'CIERRE' },
    { key: 'gde', label: 'GDE (Elevación / Expediente)', grupo: 'CIERRE' },
    { key: 'comunicacionesEmail', label: 'Comunicaciones por Email', grupo: 'CIERRE' },
    { key: 'notificacionIncumplimiento', label: 'Notificación de Incumplimiento', grupo: 'INCUMPLIMIENTO' },
    { key: 'actaIncumplimiento', label: 'Acta de Incumplimiento', grupo: 'INCUMPLIMIENTO' },
    { key: 'elevacionIncumplimiento', label: 'Elevación de Incumplimiento', grupo: 'INCUMPLIMIENTO' }
];

const CIERRE_INICIAL = {
    actaCre: [],
    remito: [],
    cap: [],
    planillaIngreso: [],
    gde: [],
    comunicacionesEmail: [],
    notificacionIncumplimiento: [],
    actaIncumplimiento: [],
    elevacionIncumplimiento: []
};

const ESTADO_INICIAL_FORM = {
    nroProceso: '',
    tipoDocumento: 'OC',
    nroOrdenCompra: '',
    nroSolicitudProvision: '',
    nroExpediente: '',
    detalle: '',
    nroMe: '',
    especificacionesTecnicas: [],
    pliegoBasesCondiciones: { detalle: '', linkDrive: '' },
    resolucion: { detalle: '', linkDrive: '' },
    fechaPerfeccionamiento: '',
    fechaInicioContrato: '',
    diasDuracion: '',
    prorrogaDias: 0,
    tipoDias: 'CORRIDOS',
    renglones: [],
    estadoProceso: 'EN_CURSO',
    cierre: { ...CIERRE_INICIAL }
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

const CrePage = () => {
    // Control de acceso y comisión activa ('CRE-A' | 'CRE-B' | null)
    const [comisionActiva, setComisionActiva] = useState(null);
    const [comisionPendientePin, setComisionPendientePin] = useState(null);
    const [pinInput, setPinInput] = useState('');
    const [errorPin, setErrorPin] = useState('');
    const [verificandoPin, setVerificandoPin] = useState(false);

    // Listado y filtros
    const [procesos, setProcesos] = useState([]);
    const [loading, setLoading] = useState(false);
    const [busqueda, setBusqueda] = useState('');

    // Modal de Carga / Edición
    const [modalAbierto, setModalAbierto] = useState(false);
    const [tabActiva, setTabActiva] = useState('GENERAL'); // GENERAL | RENGLONES | CIERRE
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
    };

    // --- 2. CARGA DE PROCESOS DE LA COMISIÓN ACTIVA ---
    useEffect(() => {
        if (comisionActiva) {
            cargarProcesos();
        }
    }, [comisionActiva]);

    const cargarProcesos = async () => {
        try {
            setLoading(true);
            const res = await API.get(`/cre/${comisionActiva}`);
            setProcesos(Array.isArray(res.data) ? res.data : []);
        } catch (error) {
            console.error('Error cargando procesos CRE:', error);
            alert('Error al obtener los procesos de ' + comisionActiva);
        } finally {
            setLoading(false);
        }
    };

    // --- 3. ABRIR FORMULARIO (NUEVO O EDITAR) ---
    const abrirModalNuevo = () => {
        setProcesoEditandoId(null);
        setFormData(JSON.parse(JSON.stringify(ESTADO_INICIAL_FORM)));
        setTabActiva('GENERAL');
        setModalAbierto(true);
    };

    const abrirModalEditar = (proceso, tabInicial = 'GENERAL') => {
        setProcesoEditandoId(proceso._id);
        const cierrePrevio = proceso.cierre || {};
        const cierreNormalizado = {};
        RUBROS_CIERRE.forEach(({ key }) => {
            cierreNormalizado[key] = normalizarListaRubro(cierrePrevio[key]);
        });

        setFormData({
            nroProceso: proceso.nroProceso || '',
            tipoDocumento: proceso.tipoDocumento || 'OC',
            nroOrdenCompra: proceso.nroOrdenCompra || '',
            nroSolicitudProvision: proceso.nroSolicitudProvision || '',
            nroExpediente: proceso.nroExpediente || '',
            detalle: proceso.detalle || '',
            nroMe: proceso.nroMe || '',
            especificacionesTecnicas: proceso.especificacionesTecnicas || [],
            pliegoBasesCondiciones: proceso.pliegoBasesCondiciones || { detalle: '', linkDrive: '' },
            resolucion: proceso.resolucion || { detalle: '', linkDrive: '' },
            fechaPerfeccionamiento: proceso.fechaPerfeccionamiento ? proceso.fechaPerfeccionamiento.substring(0, 10) : '',
            fechaInicioContrato: proceso.fechaInicioContrato ? proceso.fechaInicioContrato.substring(0, 10) : '',
            diasDuracion: proceso.diasDuracion !== null && proceso.diasDuracion !== undefined ? proceso.diasDuracion : '',
            prorrogaDias: proceso.prorrogaDias !== null && proceso.prorrogaDias !== undefined ? proceso.prorrogaDias : 0,
            tipoDias: proceso.tipoDias || 'CORRIDOS',
            renglones: proceso.renglones || [],
            estadoProceso: proceso.estadoProceso || 'EN_CURSO',
            cierre: cierreNormalizado
        });
        setTabActiva(tabInicial);
        setModalAbierto(true);
    };

    // --- 4. GUARDAR / ACTUALIZAR / BORRAR ---
    const handleGuardarProceso = async (e) => {
        e.preventDefault();
        if (!formData.nroProceso.trim()) {
            alert('El Número de Proceso es obligatorio para guardar.');
            setTabActiva('GENERAL');
            return;
        }

        try {
            setGuardando(true);
            const cierreLimpio = {};
            RUBROS_CIERRE.forEach(({ key }) => {
                cierreLimpio[key] = (formData.cierre[key] || []).map(item => ({
                    detalle: item.detalle || '',
                    linkDrive: item.linkDrive || '',
                    fecha: item.fecha ? item.fecha : null
                }));
            });

            const payload = {
                ...formData,
                fechaPerfeccionamiento: formData.fechaPerfeccionamiento || null,
                fechaInicioContrato: formData.fechaInicioContrato || null,
                diasDuracion: formData.diasDuracion === '' ? null : Number(formData.diasDuracion),
                prorrogaDias: formData.prorrogaDias === '' ? 0 : Number(formData.prorrogaDias),
                cierre: cierreLimpio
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

    // --- HELPERS DE FORMULARIO DINÁMICO ---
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

    const agregarRenglon = () => {
        setFormData(prev => ({
            ...prev,
            renglones: [
                ...prev.renglones,
                {
                    nroRenglon: String(prev.renglones.length + 1),
                    alternativa: '',
                    codigoItem: '',
                    descripcion: '',
                    cantidad: 1,
                    cantidadIngresada: 0,
                    ingresado: false,
                    observaciones: ''
                }
            ]
        }));
    };

    const actualizarRenglon = (idx, campo, valor) => {
        const copia = [...formData.renglones];
        copia[idx][campo] = valor;
        if (campo === 'ingresado' && valor === true && Number(copia[idx].cantidadIngresada || 0) === 0) {
            copia[idx].cantidadIngresada = Number(copia[idx].cantidad || 1);
        }
        setFormData(prev => ({ ...prev, renglones: copia }));
    };

    const eliminarRenglon = (idx) => {
        setFormData(prev => ({
            ...prev,
            renglones: prev.renglones.filter((_, i) => i !== idx)
        }));
    };

    const actualizarDocSimple = (campo, subcampo, valor) => {
        setFormData(prev => ({
            ...prev,
            [campo]: { ...prev[campo], [subcampo]: valor }
        }));
    };

    const agregarEntradaRubro = (rubroKey) => {
        setFormData(prev => ({
            ...prev,
            cierre: {
                ...prev.cierre,
                [rubroKey]: [
                    ...(prev.cierre[rubroKey] || []),
                    { fecha: '', detalle: '', linkDrive: '' }
                ]
            }
        }));
    };

    const actualizarEntradaRubro = (rubroKey, idx, campo, valor) => {
        setFormData(prev => {
            const listaActual = [...(prev.cierre[rubroKey] || [])];
            listaActual[idx] = { ...listaActual[idx], [campo]: valor };
            return {
                ...prev,
                cierre: {
                    ...prev.cierre,
                    [rubroKey]: listaActual
                }
            };
        });
    };

    const eliminarEntradaRubro = (rubroKey, idx) => {
        setFormData(prev => ({
            ...prev,
            cierre: {
                ...prev.cierre,
                [rubroKey]: (prev.cierre[rubroKey] || []).filter((_, i) => i !== idx)
            }
        }));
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

    // =========================================================================
    // VISTA 1: PUERTA DE INGRESO (DOS CUADRADOS GRANDES CRE-A Y CRE-B)
    // =========================================================================
    if (!comisionActiva) {
        return (
            <div style={styles.gateContainer}>
                <div style={styles.gateHeader}>
                    <h2 style={styles.gateTitle}>COMISIÓN DE RECEPCIÓN DE EFECTOS (CRE)</h2>
                    <p style={styles.gateSubtitle}>Seleccione la comisión a la que desea ingresar</p>
                </div>

                <div style={styles.cardsGrid}>
                    {/* CUADRADO GRANDE CRE-A */}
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

                    {/* CUADRADO GRANDE CRE-B */}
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

                {/* MODAL DE CONTRASEÑA NUMÉRICA (PIN) */}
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
                                    <button
                                        type="button"
                                        onClick={() => setComisionPendientePin(null)}
                                        style={styles.btnSecundario}
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={verificandoPin}
                                        style={styles.btnPrimario}
                                    >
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

    // Filtrado rápido en buscador
    const procesosFiltrados = procesos.filter(p => {
        const q = busqueda.toLowerCase();
        return (
            (p.nroProceso || '').toLowerCase().includes(q) ||
            (p.nroOrdenCompra || '').toLowerCase().includes(q) ||
            (p.nroExpediente || '').toLowerCase().includes(q) ||
            (p.detalle || '').toLowerCase().includes(q)
        );
    });

    const renderBloqueRubros = (grupoFiltro) =>
        RUBROS_CIERRE.filter(r => r.grupo === grupoFiltro).map(({ key, label }) => {
            const entradas = formData.cierre[key] || [];
            return (
                <div key={key} style={{ marginBottom: '12px', paddingBottom: '10px', borderBottom: '1px dashed #cbd5e1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 'bold', color: grupoFiltro === 'INCUMPLIMIENTO' ? '#7f1d1d' : '#334155' }}>
                            {label} ({entradas.length})
                        </span>
                        <button
                            type="button"
                            onClick={() => agregarEntradaRubro(key)}
                            style={styles.btnMiniAdd}
                        >
                            + Agregar {label.split(' ')[0]}
                        </button>
                    </div>

                    {entradas.length === 0 ? (
                        <div style={{ fontSize: '11px', color: '#94a3b8', fontStyle: 'italic' }}>
                            Sin cargas registradas. Use "+ Agregar" para cargar una o más entradas.
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            {entradas.map((item, idx) => (
                                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '140px 1.2fr 1.2fr auto', gap: '8px', alignItems: 'center' }}>
                                    <input
                                        type="date"
                                        title="Fecha de entrega / actuación"
                                        value={item.fecha || ''}
                                        onChange={(e) => actualizarEntradaRubro(key, idx, 'fecha', e.target.value)}
                                        style={styles.input}
                                    />
                                    <input
                                        type="text"
                                        placeholder="Texto / Nro / Observación..."
                                        value={item.detalle || ''}
                                        onChange={(e) => actualizarEntradaRubro(key, idx, 'detalle', e.target.value)}
                                        style={styles.input}
                                    />
                                    <input
                                        type="url"
                                        placeholder="Link Google Drive..."
                                        value={item.linkDrive || ''}
                                        onChange={(e) => actualizarEntradaRubro(key, idx, 'linkDrive', e.target.value)}
                                        style={styles.input}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => eliminarEntradaRubro(key, idx)}
                                        style={styles.btnMiniDel}
                                        title="Quitar esta carga"
                                    >
                                        ✕
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            );
        });

    // =========================================================================
    // VISTA 2: PANEL INTERNO DE LA COMISIÓN (CRE-A o CRE-B)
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
                        Control de plazos, renglones pendientes y documentación de elevación/cierre.
                    </p>
                </div>

                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    <input
                        type="text"
                        placeholder="🔍 Buscar proceso, OC, detalle..."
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

            {/* TABLA / PANEL DE PROCESOS */}
            <div style={styles.tableCard}>
                {loading ? (
                    <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Cargando procesos...</div>
                ) : procesosFiltrados.length === 0 ? (
                    <div style={{ padding: '50px', textAlign: 'center', color: '#64748b' }}>
                        No hay procesos cargados en <strong>{comisionActiva}</strong>. Haga clic en <strong>"+ Agregar Proceso"</strong> para iniciar uno.
                    </div>
                ) : (
                    <table style={styles.table}>
                        <thead>
                            <tr style={styles.theadRow}>
                                <th style={styles.th}>Nro Proceso / OC</th>
                                <th style={styles.th}>Detalle del Proceso</th>
                                <th style={styles.th}>Doc. Base (Drive)</th>
                                <th style={{ ...styles.th, textAlign: 'center' }}>Alertas</th>
                                <th style={{ ...styles.th, textAlign: 'center' }}>Renglones</th>
                                <th style={{ ...styles.th, textAlign: 'center' }}>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {procesosFiltrados.map((p) => {
                                const m = p.metricas || {};
                                const alertas = m.alertas || [];
                                const estaCompleto = alertas.some(a => a.codigo === 'COMPLETO');

                                return (
                                    <tr key={p._id} style={styles.tr}>
                                        <td style={styles.td}>
                                            <div style={{ fontWeight: 'bold', color: '#1b3a57', fontSize: '13px' }}>
                                                {p.nroProceso} {p.tipoDocumento ? `(${p.tipoDocumento})` : ''}
                                            </div>
                                            {p.nroOrdenCompra && <div style={styles.subDato}>OC: {p.nroOrdenCompra}</div>}
                                            {p.nroExpediente && <div style={styles.subDato}>Exp: {p.nroExpediente}</div>}
                                            {Number(p.prorrogaDias || 0) > 0 && (
                                                <div style={{ ...styles.subDato, color: '#b45309', fontWeight: 'bold' }}>
                                                    Prórroga: +{p.prorrogaDias} días
                                                </div>
                                            )}
                                        </td>

                                        <td style={{ ...styles.td, maxWidth: '280px' }}>
                                            <div style={{ fontSize: '12px', color: '#1e293b', fontWeight: '500' }}>
                                                {p.detalle || <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Sin detalle cargado</span>}
                                            </div>
                                            <div style={{ display: 'flex', gap: '8px', marginTop: '4px', fontSize: '11px', color: '#64748b' }}>
                                                {p.nroSolicitudProvision && <span>SP: {p.nroSolicitudProvision}</span>}
                                                {p.nroMe && <span>ME: {p.nroMe}</span>}
                                            </div>
                                        </td>

                                        <td style={styles.td}>
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                                {p.pliegoBasesCondiciones?.linkDrive && (
                                                    <a href={p.pliegoBasesCondiciones.linkDrive} target="_blank" rel="noreferrer" style={styles.linkChip}>
                                                        📄 Pliego
                                                    </a>
                                                )}
                                                {p.resolucion?.linkDrive && (
                                                    <a href={p.resolucion.linkDrive} target="_blank" rel="noreferrer" style={styles.linkChip}>
                                                        ⚖️ Resolución
                                                    </a>
                                                )}
                                                {(p.especificacionesTecnicas || []).map((et, i) =>
                                                    et.linkDrive ? (
                                                        <a key={i} href={et.linkDrive} target="_blank" rel="noreferrer" style={styles.linkChip}>
                                                            📐 {et.titulo || `ET #${i + 1}`}
                                                        </a>
                                                    ) : null
                                                )}
                                            </div>
                                        </td>

                                        <td style={{ ...styles.td, textAlign: 'center' }}>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'center' }}>
                                                {alertas.length === 0 ? (
                                                    <span style={styles.badgeGris}>Sin alerta</span>
                                                ) : (
                                                    alertas.map((al, idx) => (
                                                        <span
                                                            key={idx}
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
                                            </div>

                                            {!estaCompleto && m.diasRestantes !== null && m.diasRestantes !== undefined && (
                                                <div style={{ fontSize: '10px', color: '#475569', marginTop: '5px', fontWeight: '600' }}>
                                                    Restan: {m.diasRestantes} días
                                                </div>
                                            )}

                                            {!estaCompleto && m.fechaVencimiento && (
                                                <div style={{ fontSize: '10px', color: '#64748b', marginTop: '2px' }}>
                                                    Vence: {new Date(m.fechaVencimiento).toLocaleDateString('es-AR')}
                                                </div>
                                            )}
                                        </td>

                                        <td style={{ ...styles.td, textAlign: 'center' }}>
                                            {m.totalRenglones === 0 ? (
                                                <span style={{ fontSize: '11px', color: '#94a3b8' }}>Sin renglones</span>
                                            ) : m.renglonesPendientes === 0 ? (
                                                <span style={styles.badgeVerde}>✔ Completos ({m.totalRenglones}/{m.totalRenglones})</span>
                                            ) : (
                                                <span style={styles.badgeAmarillo}>
                                                    📦 Faltan {m.renglonesPendientes} de {m.totalRenglones}
                                                </span>
                                            )}
                                        </td>

                                        <td style={{ ...styles.td, textAlign: 'center' }}>
                                            <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                                <button
                                                    onClick={() => abrirModalEditar(p, 'GENERAL')}
                                                    style={styles.btnAccionEditar}
                                                    title="Editar datos y renglones"
                                                >
                                                    ✏️ Editar
                                                </button>
                                                <button
                                                    onClick={() => abrirModalEditar(p, 'CIERRE')}
                                                    style={styles.btnAccionCierre}
                                                    title="Cargar Acta CRE, Remito, CAP, GDE, Incumplimientos"
                                                >
                                                    📂 Elevación / Cierre
                                                </button>
                                                <button
                                                    onClick={() => handleEliminarProceso(p._id, p.nroProceso)}
                                                    style={styles.btnAccionBorrar}
                                                    title="Eliminar proceso"
                                                >
                                                    🗑️
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>

            {/* ================================================================= */}
            {/* MODAL DE CARGA / EDICIÓN / RENGLONES / CIERRE E INCUMPLIMIENTOS   */}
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

                        {/* PESTAÑAS DEL FORMULARIO */}
                        <div style={styles.tabsBar}>
                            <button
                                type="button"
                                onClick={() => setTabActiva('GENERAL')}
                                style={tabActiva === 'GENERAL' ? styles.tabActive : styles.tab}
                            >
                                1. Datos COMPRAR y Plazos
                            </button>
                            <button
                                type="button"
                                onClick={() => setTabActiva('RENGLONES')}
                                style={tabActiva === 'RENGLONES' ? styles.tabActive : styles.tab}
                            >
                                2. Renglones ({formData.renglones.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setTabActiva('CIERRE')}
                                style={tabActiva === 'CIERRE' ? styles.tabActive : styles.tab}
                            >
                                3. Elevación, Cierre e Incumplimientos
                            </button>
                        </div>

                        <form onSubmit={handleGuardarProceso} style={styles.modalBody}>
                            {/* TAB 1: DATOS GENERALES Y DOCUMENTACIÓN BASE */}
                            {tabActiva === 'GENERAL' && (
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
                                            <label style={styles.label}>Nro de Orden de Compra</label>
                                            <input
                                                type="text"
                                                placeholder="Ej: 401-0456-OC26"
                                                value={formData.nroOrdenCompra}
                                                onChange={(e) => setFormData({ ...formData, nroOrdenCompra: e.target.value })}
                                                style={styles.input}
                                            />
                                        </div>
                                        <div>
                                            <label style={styles.label}>Nro Solicitud de Provisión (SPR)</label>
                                            <input
                                                type="text"
                                                value={formData.nroSolicitudProvision}
                                                onChange={(e) => setFormData({ ...formData, nroSolicitudProvision: e.target.value })}
                                                style={styles.input}
                                            />
                                        </div>
                                    </div>

                                    <div style={styles.grid3}>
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
                                        <div>
                                            <label style={styles.label}>Estado General</label>
                                            <select
                                                value={formData.estadoProceso}
                                                onChange={(e) => setFormData({ ...formData, estadoProceso: e.target.value })}
                                                style={styles.input}
                                            >
                                                <option value="EN_CURSO">En Curso</option>
                                                <option value="CERRADO">Cerrado / Finalizado</option>
                                                <option value="CON_INCUMPLIMIENTO">Con Incumplimiento</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div>
                                        <label style={styles.label}>Detalle de qué es el proceso</label>
                                        <textarea
                                            rows={2}
                                            placeholder="Descripción del objeto de la contratación..."
                                            value={formData.detalle}
                                            onChange={(e) => setFormData({ ...formData, detalle: e.target.value })}
                                            style={styles.input}
                                        />
                                    </div>

                                    {/* PLAZOS, PERFECCIONAMIENTO Y PRÓRROGA */}
                                    <div style={styles.sectionBox}>
                                        <div style={styles.sectionTitle}>⏱️ Plazo de Ejecución, Perfeccionamiento y Prórroga</div>
                                        <div style={styles.grid3}>
                                            <div>
                                                <label style={styles.label}>Tipo de Documento</label>
                                                <select
                                                    value={formData.tipoDocumento}
                                                    onChange={(e) => setFormData({ ...formData, tipoDocumento: e.target.value })}
                                                    style={styles.input}
                                                >
                                                    <option value="OC">OC (Orden de Compra)</option>
                                                    <option value="OCA">OCA (Orden de Compra Abierta)</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label style={styles.label}>Fecha de Perfeccionamiento</label>
                                                <input
                                                    type="date"
                                                    value={formData.fechaPerfeccionamiento}
                                                    onChange={(e) => setFormData({ ...formData, fechaPerfeccionamiento: e.target.value })}
                                                    style={styles.input}
                                                />
                                            </div>
                                            <div>
                                                <label style={styles.label}>Fecha Inicio Contrato</label>
                                                <input
                                                    type="date"
                                                    value={formData.fechaInicioContrato}
                                                    onChange={(e) => setFormData({ ...formData, fechaInicioContrato: e.target.value })}
                                                    style={styles.input}
                                                />
                                            </div>
                                        </div>

                                        <div style={{ ...styles.grid3, marginTop: '10px' }}>
                                            <div>
                                                <label style={styles.label}>Días que dura el contrato</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    placeholder="Ej: 30"
                                                    value={formData.diasDuracion}
                                                    onChange={(e) => setFormData({ ...formData, diasDuracion: e.target.value })}
                                                    style={styles.input}
                                                />
                                            </div>
                                            <div>
                                                <label style={styles.label}>Prórroga (días)</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    placeholder="Ej: 10"
                                                    value={formData.prorrogaDias}
                                                    onChange={(e) => setFormData({ ...formData, prorrogaDias: e.target.value })}
                                                    style={styles.input}
                                                />
                                            </div>
                                            <div>
                                                <label style={styles.label}>Tipo de Días</label>
                                                <select
                                                    value={formData.tipoDias}
                                                    onChange={(e) => setFormData({ ...formData, tipoDias: e.target.value })}
                                                    style={styles.input}
                                                >
                                                    <option value="CORRIDOS">Días Corridos</option>
                                                    <option value="HABILES">Días Hábiles</option>
                                                </select>
                                            </div>
                                        </div>
                                    </div>

                                    {/* DOCUMENTACIÓN BASE CON LINKS A DRIVE */}
                                    <div style={styles.sectionBox}>
                                        <div style={styles.sectionTitle}>🔗 Documentación Base (Texto + Hipervínculo a Drive)</div>
                                        
                                        <div style={styles.grid2}>
                                            <div>
                                                <label style={styles.label}>Pliego de Bases y Cláusulas Particulares (Nota/Texto)</label>
                                                <input
                                                    type="text"
                                                    placeholder="Detalle o nro de pliego..."
                                                    value={formData.pliegoBasesCondiciones.detalle}
                                                    onChange={(e) => actualizarDocSimple('pliegoBasesCondiciones', 'detalle', e.target.value)}
                                                    style={styles.input}
                                                />
                                            </div>
                                            <div>
                                                <label style={styles.label}>Link Google Drive (Pliego)</label>
                                                <input
                                                    type="url"
                                                    placeholder="https://drive.google.com/..."
                                                    value={formData.pliegoBasesCondiciones.linkDrive}
                                                    onChange={(e) => actualizarDocSimple('pliegoBasesCondiciones', 'linkDrive', e.target.value)}
                                                    style={styles.input}
                                                />
                                            </div>
                                        </div>

                                        <div style={{ ...styles.grid2, marginTop: '10px' }}>
                                            <div>
                                                <label style={styles.label}>Resolución (Nro / Nota)</label>
                                                <input
                                                    type="text"
                                                    placeholder="Ej: RESOL-2026-..."
                                                    value={formData.resolucion.detalle}
                                                    onChange={(e) => actualizarDocSimple('resolucion', 'detalle', e.target.value)}
                                                    style={styles.input}
                                                />
                                            </div>
                                            <div>
                                                <label style={styles.label}>Link Google Drive (Resolución)</label>
                                                <input
                                                    type="url"
                                                    placeholder="https://drive.google.com/..."
                                                    value={formData.resolucion.linkDrive}
                                                    onChange={(e) => actualizarDocSimple('resolucion', 'linkDrive', e.target.value)}
                                                    style={styles.input}
                                                />
                                            </div>
                                        </div>

                                        {/* ESPECIFICACIONES TÉCNICAS DINÁMICAS */}
                                        <div style={{ marginTop: '14px', borderTop: '1px dashed #cbd5e1', paddingTop: '10px' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                                <span style={styles.label}>Especificaciones Técnicas / Memorias Descriptivas</span>
                                                <button type="button" onClick={agregarEspecificacion} style={styles.btnMiniAdd}>
                                                    + Agregar Especificación Técnica
                                                </button>
                                            </div>

                                            {formData.especificacionesTecnicas.map((et, idx) => (
                                                <div key={idx} style={{ display: 'flex', gap: '8px', marginBottom: '6px' }}>
                                                    <input
                                                        type="text"
                                                        placeholder="Título / Descripción ET..."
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

                            {/* TAB 2: RENGLONES DEL CONTRATO */}
                            {tabActiva === 'RENGLONES' && (
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                                        <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#1b3a57' }}>
                                            Detalle de Renglones (Repuestos, Servicios, Bienes)
                                        </span>
                                        <button type="button" onClick={agregarRenglon} style={styles.btnMiniAdd}>
                                            + Agregar Renglón
                                        </button>
                                    </div>

                                    {formData.renglones.length === 0 ? (
                                        <div style={{ padding: '30px', textAlign: 'center', backgroundColor: '#f8fafc', borderRadius: '6px', color: '#64748b' }}>
                                            No hay renglones cargados aún. Presione "+ Agregar Renglón" para comenzar.
                                        </div>
                                    ) : (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                            {formData.renglones.map((r, idx) => (
                                                <div key={idx} style={{ ...styles.renglonRow, flexWrap: 'wrap' }}>
                                                    <div style={{ width: '75px' }}>
                                                        <label style={styles.label}>Renglón</label>
                                                        <input
                                                            type="text"
                                                            placeholder="Ej: 1"
                                                            value={r.nroRenglon || ''}
                                                            onChange={(e) => actualizarRenglon(idx, 'nroRenglon', e.target.value)}
                                                            style={{ ...styles.input, textAlign: 'center' }}
                                                        />
                                                    </div>

                                                    <div style={{ width: '95px' }}>
                                                        <label style={styles.label}>Alternativa</label>
                                                        <input
                                                            type="text"
                                                            placeholder="Ej: Base / Alt 1"
                                                            value={r.alternativa || ''}
                                                            onChange={(e) => actualizarRenglon(idx, 'alternativa', e.target.value)}
                                                            style={styles.input}
                                                        />
                                                    </div>

                                                    <div style={{ width: '130px' }}>
                                                        <label style={styles.label}>Código Ítem</label>
                                                        <input
                                                            type="text"
                                                            placeholder="Código"
                                                            value={r.codigoItem || ''}
                                                            onChange={(e) => actualizarRenglon(idx, 'codigoItem', e.target.value)}
                                                            style={styles.input}
                                                        />
                                                    </div>

                                                    <div style={{ flex: 2, minWidth: '180px' }}>
                                                        <label style={styles.label}>Descripción</label>
                                                        <input
                                                            type="text"
                                                            placeholder="Descripción del repuesto o servicio..."
                                                            value={r.descripcion || ''}
                                                            onChange={(e) => actualizarRenglon(idx, 'descripcion', e.target.value)}
                                                            style={styles.input}
                                                        />
                                                    </div>

                                                    <div style={{ width: '85px' }}>
                                                        <label style={styles.label}>Cantidad</label>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            value={r.cantidad ?? 1}
                                                            onChange={(e) => actualizarRenglon(idx, 'cantidad', Number(e.target.value))}
                                                            style={styles.input}
                                                        />
                                                    </div>

                                                    <div style={{ flex: 1.5, minWidth: '150px' }}>
                                                        <label style={styles.label}>Observaciones</label>
                                                        <input
                                                            type="text"
                                                            placeholder="Observaciones..."
                                                            value={r.observaciones || ''}
                                                            onChange={(e) => actualizarRenglon(idx, 'observaciones', e.target.value)}
                                                            style={styles.input}
                                                        />
                                                    </div>

                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '16px' }}>
                                                        <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: 'bold', color: r.ingresado ? '#16a34a' : '#64748b', cursor: 'pointer' }}>
                                                            <input
                                                                type="checkbox"
                                                                checked={!!r.ingresado}
                                                                onChange={(e) => actualizarRenglon(idx, 'ingresado', e.target.checked)}
                                                            />
                                                            Ingresado
                                                        </label>
                                                        <button type="button" onClick={() => eliminarRenglon(idx)} style={styles.btnMiniDel}>✕</button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* TAB 3: ELEVACIÓN, CIERRE E INCUMPLIMIENTOS */}
                            {tabActiva === 'CIERRE' && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                    <div style={styles.sectionBox}>
                                        <div style={styles.sectionTitle}>📋 Documentación de Recepción, Elevación y Cierre (Múltiples cargas por día)</div>
                                        {renderBloqueRubros('CIERRE')}
                                    </div>

                                    <div style={{ ...styles.sectionBox, borderColor: '#fca5a5', backgroundColor: '#fef2f2' }}>
                                        <div style={{ ...styles.sectionTitle, color: '#991b1b' }}>⚠️ Gestión de Incumplimientos</div>
                                        {renderBloqueRubros('INCUMPLIMIENTO')}
                                    </div>
                                </div>
                            )}

                            {/* PIE DEL MODAL */}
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
    /* GATE / SELECTOR CRE-A y CRE-B */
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

    /* PIN MODAL */
    pinModal: { backgroundColor: 'white', padding: '28px', borderRadius: '12px', width: '340px', textAlign: 'center', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' },
    pinInput: { width: '100%', padding: '12px', fontSize: '24px', letterSpacing: '8px', textAlign: 'center', border: '2px solid #cbd5e1', borderRadius: '8px', boxSizing: 'border-box' },
    pinError: { color: '#dc2626', fontSize: '12px', fontWeight: 'bold', marginTop: '8px' },

    /* PANEL INTERNO */
    panelContainer: { padding: '25px', backgroundColor: '#f1f5f9', minHeight: 'calc(100vh - 65px)' },
    topBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px', backgroundColor: 'white', padding: '16px 20px', borderRadius: '10px', marginBottom: '20px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' },
    comisionPill: { backgroundColor: '#1b3a57', color: 'white', fontWeight: 'bold', fontSize: '13px', padding: '4px 10px', borderRadius: '6px' },
    searchInput: { padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px', width: '240px' },
    btnAgregarProceso: { backgroundColor: '#16a34a', color: 'white', border: 'none', padding: '9px 16px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' },
    btnSalir: { backgroundColor: '#e2e8f0', color: '#334155', border: 'none', padding: '9px 14px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' },

    /* TABLA */
    tableCard: { backgroundColor: 'white', borderRadius: '10px', boxShadow: '0 2px 6px rgba(0,0,0,0.05)', overflowX: 'auto' },
    table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
    theadRow: { backgroundColor: '#1b3a57', color: 'white' },
    th: { padding: '12px 14px', fontSize: '12px', fontWeight: 'bold' },
    tr: { borderBottom: '1px solid #e2e8f0' },
    td: { padding: '12px 14px', fontSize: '12px', verticalAlign: 'middle' },
    subDato: { fontSize: '11px', color: '#64748b', marginTop: '2px' },
    linkChip: { display: 'inline-block', backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', textDecoration: 'none', fontWeight: 'bold' },

    /* BADGES ALERTA */
    badgeVerde: { backgroundColor: '#dcfce7', color: '#166534', padding: '4px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' },
    badgeAmarillo: { backgroundColor: '#fef3c7', color: '#92400e', padding: '4px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' },
    badgeGris: { backgroundColor: '#f1f5f9', color: '#64748b', padding: '4px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' },

    /* BOTONES ACCION TABLA */
    btnAccionEditar: { backgroundColor: '#e0f2fe', color: '#0369a1', border: '1px solid #bae6fd', padding: '5px 10px', borderRadius: '5px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnAccionCierre: { backgroundColor: '#f3e8ff', color: '#6b21a8', border: '1px solid #e9d5ff', padding: '5px 10px', borderRadius: '5px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnAccionBorrar: { backgroundColor: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca', padding: '5px 8px', borderRadius: '5px', fontSize: '11px', cursor: 'pointer' },

    /* MODAL FORMULARIO */
    modalBackdrop: { position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '15px' },
    modalLarge: { backgroundColor: 'white', borderRadius: '12px', width: '100%', maxWidth: '880px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' },
    modalHeader: { padding: '16px 22px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc' },
    btnCerrarX: { background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#64748b' },
    tabsBar: { display: 'flex', borderBottom: '1px solid #cbd5e1', backgroundColor: '#f1f5f9', padding: '0 15px' },
    tab: { padding: '10px 16px', border: 'none', background: 'none', fontSize: '12px', fontWeight: 'bold', color: '#64748b', cursor: 'pointer' },
    tabActive: { padding: '10px 16px', border: 'none', borderBottom: '3px solid #1b3a57', backgroundColor: 'white', fontSize: '12px', fontWeight: 'bold', color: '#1b3a57', cursor: 'pointer' },
    modalBody: { padding: '20px', overflowY: 'auto', flex: 1 },
    modalFooter: { padding: '14px 20px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '15px' },

    /* FORM CONTROLS */
    grid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' },
    grid3: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' },
    label: { display: 'block', fontSize: '11px', fontWeight: 'bold', color: '#334155', marginBottom: '4px' },
    input: { width: '100%', padding: '7px 10px', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '12px', boxSizing: 'border-box' },
    sectionBox: { backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px' },
    sectionTitle: { fontSize: '12px', fontWeight: 'bold', color: '#1b3a57', marginBottom: '10px' },
    renglonRow: { display: 'flex', gap: '8px', alignItems: 'center', backgroundColor: '#f8fafc', padding: '8px', borderRadius: '6px', border: '1px solid #e2e8f0' },
    btnMiniAdd: { backgroundColor: '#0284c7', color: 'white', border: 'none', padding: '5px 10px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnMiniDel: { backgroundColor: '#fee2e2', color: '#dc2626', border: 'none', padding: '5px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' },
    btnPrimario: { backgroundColor: '#1b3a57', color: 'white', border: 'none', padding: '9px 18px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer', flex: 1, maxWidth: '180px' },
    btnSecundario: { backgroundColor: '#e2e8f0', color: '#334155', border: 'none', padding: '9px 18px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }
};

export default CrePage;