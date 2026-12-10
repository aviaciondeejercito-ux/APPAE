const mongoose = require('mongoose');

// Sub-esquema para cada carga individual con hipervínculo a Google Drive
const EntradaDocumentoDriveSchema = new mongoose.Schema({
    detalle: { type: String, trim: true, default: '' },
    linkDrive: { type: String, trim: true, default: '' },
    fecha: { type: Date, default: null }
});

// Sub-esquema para Especificaciones Técnicas / Memorias Descriptivas del Proceso
const EspecificacionTecnicaSchema = new mongoose.Schema({
    titulo: { type: String, trim: true, default: '' },
    linkDrive: { type: String, trim: true, default: '' }
});

// Sub-esquema para Solicitudes de Provisión (SPR) asociadas a una OC / OCA
const SolicitudProvisionSchema = new mongoose.Schema({
    nroSolicitudProvision: { type: String, trim: true, default: '' },
    fecha: { type: Date, default: null },
    detalle: { type: String, trim: true, default: '' },
    linkDrive: { type: String, trim: true, default: '' }
});

// Sub-esquema para los Renglones de cada OC / OCA
const RenglonCreSchema = new mongoose.Schema({
    nroRenglon: { type: String, trim: true, default: '' },
    alternativa: { type: String, trim: true, default: '' },
    codigoItem: { type: String, trim: true, default: '' },
    descripcion: { type: String, trim: true, default: '' },
    cantidad: { type: Number, default: 1 },
    cantidadIngresada: { type: Number, default: 0 },
    ingresado: { type: Boolean, default: false },
    observaciones: { type: String, trim: true, default: '' }
});

// Sub-esquema para cada OC o OCA dentro del Proceso
const OrdenCompraCreSchema = new mongoose.Schema({
    tipoDocumento: {
        type: String,
        enum: ['OC', 'OCA'],
        default: 'OC'
    },
    nroOrdenCompra: {
        type: String,
        trim: true,
        default: ''
    },
    proveedor: {
        type: String,
        trim: true,
        default: ''
    },
    observaciones: {
        type: String,
        trim: true,
        default: ''
    },

    // Múltiples Solicitudes de Provisión (SPR) dentro de esta OC / OCA
    solicitudesProvision: {
        type: [SolicitudProvisionSchema],
        default: []
    },

    // Plazos, perfeccionamiento y prórroga ("hasta" una fecha) propios de esta OC / OCA
    fechaPerfeccionamiento: {
        type: Date,
        default: null
    },
    fechaInicioContrato: {
        type: Date,
        default: null
    },
    diasDuracion: {
        type: Number,
        default: null
    },
    fechaProrrogaHasta: {
        type: Date,
        default: null
    },
    // Campo legado opcional por compatibilidad con registros anteriores
    prorrogaDias: {
        type: Number,
        default: 0
    },
    tipoDias: {
        type: String,
        enum: ['CORRIDOS', 'HABILES'],
        default: 'CORRIDOS'
    },

    // Renglones adjudicados en esta OC / OCA
    renglones: {
        type: [RenglonCreSchema],
        default: []
    },

    // Elevación, Cierre e Incumplimientos propios de esta OC / OCA (múltiples cargas por rubro)
    cierre: {
        actaCre: { type: [EntradaDocumentoDriveSchema], default: [] },
        remito: { type: [EntradaDocumentoDriveSchema], default: [] },
        cap: { type: [EntradaDocumentoDriveSchema], default: [] },
        planillaIngreso: { type: [EntradaDocumentoDriveSchema], default: [] },
        gde: { type: [EntradaDocumentoDriveSchema], default: [] },
        comunicacionesEmail: { type: [EntradaDocumentoDriveSchema], default: [] },

        notificacionIncumplimiento: { type: [EntradaDocumentoDriveSchema], default: [] },
        actaIncumplimiento: { type: [EntradaDocumentoDriveSchema], default: [] },
        elevacionIncumplimiento: { type: [EntradaDocumentoDriveSchema], default: [] }
    }
});

const ProcesoCreSchema = new mongoose.Schema({
    // Identificador interno de comisión para aislamiento total entre CRE-A y CRE-B
    comision: {
        type: String,
        enum: ['CRE-A', 'CRE-B'],
        required: [true, 'La comisión (CRE-A o CRE-B) es obligatoria'],
        index: true
    },

    // --- 1. DATOS GENERALES DEL PROCESO (COMPRAR) ---
    // ÚNICO CAMPO OBLIGATORIO PARA CREAR Y GUARDAR EL PROCESO
    nroProceso: {
        type: String,
        required: [true, 'El Número de Proceso es obligatorio'],
        trim: true
    },
    nroExpediente: {
        type: String,
        trim: true,
        default: ''
    },
    nroMe: {
        type: String,
        trim: true,
        default: ''
    },
    detalle: {
        type: String,
        trim: true,
        default: ''
    },

    // --- 2. DOCUMENTACIÓN BASE DEL PROCESO (HIPERVÍNCULOS A DRIVE) ---
    especificacionesTecnicas: {
        type: [EspecificacionTecnicaSchema],
        default: []
    },
    pliegoBasesCondiciones: {
        type: EntradaDocumentoDriveSchema,
        default: () => ({})
    },
    resolucion: {
        type: EntradaDocumentoDriveSchema,
        default: () => ({})
    },

    // --- 3. MÚLTIPLES ÓRDENES DE COMPRA (OC / OCA) ---
    ordenesCompra: {
        type: [OrdenCompraCreSchema],
        default: []
    },

    // --- 4. AUDITORÍA ---
    creadoPor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    }
}, {
    timestamps: true
});

// Índice compuesto para evitar duplicados del mismo Nro de Proceso dentro de una misma CRE
ProcesoCreSchema.index({ comision: 1, nroProceso: 1 }, { unique: true });

module.exports = mongoose.model('ProcesoCre', ProcesoCreSchema);
