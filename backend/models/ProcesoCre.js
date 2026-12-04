const mongoose = require('mongoose');

// Sub-esquema reutilizable para documentos con texto descriptivo + hipervínculo a Google Drive
const DocumentoDriveSchema = new mongoose.Schema({
    detalle: { type: String, trim: true, default: '' },
    linkDrive: { type: String, trim: true, default: '' },
    fechaCarga: { type: Date }
}, { _id: false });

// Sub-esquema para Especificaciones Técnicas / Memorias Descriptivas (cantidad ilimitada)
const EspecificacionTecnicaSchema = new mongoose.Schema({
    titulo: { type: String, trim: true, default: '' },
    linkDrive: { type: String, trim: true, default: '' }
});

// Sub-esquema para los Renglones del Contrato (repuestos, servicios, bienes)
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

const ProcesoCreSchema = new mongoose.Schema({
    // Identificador interno de comisión para aislamiento total entre CRE-A y CRE-B
    comision: {
        type: String,
        enum: ['CRE-A', 'CRE-B'],
        required: [true, 'La comisión (CRE-A o CRE-B) es obligatoria'],
        index: true
    },

    // --- 1. DATOS DEL PORTAL COMPRAR ---
    // ÚNICO CAMPO OBLIGATORIO PARA CREAR Y GUARDAR EL PROCESO
    nroProceso: {
        type: String,
        required: [true, 'El Número de Proceso es obligatorio'],
        trim: true
    },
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
    nroSolicitudProvision: {
        type: String,
        trim: true,
        default: ''
    },
    nroExpediente: {
        type: String,
        trim: true,
        default: ''
    },
    detalle: {
        type: String,
        trim: true,
        default: ''
    },
    nroMe: {
        type: String,
        trim: true,
        default: ''
    },

    // --- 2. DOCUMENTACIÓN BASE (HIPERVÍNCULOS A DRIVE) ---
    especificacionesTecnicas: {
        type: [EspecificacionTecnicaSchema],
        default: []
    },
    pliegoBasesCondiciones: {
        type: DocumentoDriveSchema,
        default: () => ({})
    },
    resolucion: {
        type: DocumentoDriveSchema,
        default: () => ({})
    },

    // --- 3. PLAZOS, PRÓRROGA Y ALERTAS DE VENCIMIENTO ---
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
    prorrogaDias: {
        type: Number,
        default: 0
    },
    tipoDias: {
        type: String,
        enum: ['CORRIDOS', 'HABILES'],
        default: 'CORRIDOS'
    },

    // --- 4. RENGLONES DEL CONTRATO ---
    renglones: {
        type: [RenglonCreSchema],
        default: []
    },

    // --- 5. ELEVACIÓN, CIERRE E INCUMPLIMIENTOS (TEXTO + LINK DRIVE) ---
    cierre: {
        actaCre: { type: DocumentoDriveSchema, default: () => ({}) },
        remito: { type: DocumentoDriveSchema, default: () => ({}) },
        cap: { type: DocumentoDriveSchema, default: () => ({}) },
        planillaIngreso: { type: DocumentoDriveSchema, default: () => ({}) },
        gde: { type: DocumentoDriveSchema, default: () => ({}) },
        comunicacionesEmail: { type: DocumentoDriveSchema, default: () => ({}) },
        
        // Bloque específico de Incumplimientos
        notificacionIncumplimiento: { type: DocumentoDriveSchema, default: () => ({}) },
        actaIncumplimiento: { type: DocumentoDriveSchema, default: () => ({}) },
        elevacionIncumplimiento: { type: DocumentoDriveSchema, default: () => ({}) }
    },

    // --- 6. ESTADO GENERAL Y AUDITORÍA ---
    estadoProceso: {
        type: String,
        enum: ['EN_CURSO', 'CERRADO', 'CON_INCUMPLIMIENTO'],
        default: 'EN_CURSO'
    },
    creadoPor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    }
}, {
    timestamps: true // Guarda automáticamente createdAt y updatedAt
});

// Índice compuesto para evitar duplicados del mismo Nro de Proceso dentro de una misma CRE
ProcesoCreSchema.index({ comision: 1, nroProceso: 1 }, { unique: true });

module.exports = mongoose.model('ProcesoCre', ProcesoCreSchema);