// ESTADOS DEL WORKFLOW Z (alineado con backend v5.0)
export const ESTADOS = {
  Z000: 'PENDIENTE_Z000',
  Z001: 'PENDIENTE_Z001',
  Z002: 'PENDIENTE_Z002',
  Z003: 'PENDIENTE_Z003',
  LIBERADO: 'LIBERADO',
  LIBERADO_TEJ: 'LIBERADO_TEJ',
  LIBERADO_TINT: 'LIBERADO_TINT',
  RECHAZADO: 'RECHAZADO',
  ELIMINADO_ERP: 'ELIMINADO_ERP' // Backend v5.0: items eliminados del ERP (no se muestran en lista)
};

export const ESTADO_LABELS = {
  [ESTADOS.Z000]: 'Z000 Pendiente',
  [ESTADOS.Z001]: 'Z001 Pendiente',
  [ESTADOS.Z002]: 'Z002 Pendiente',
  [ESTADOS.Z003]: 'Z003 Pendiente',
  [ESTADOS.LIBERADO]: 'Liberado',
  [ESTADOS.LIBERADO_TEJ]: 'LIB TEJ',
  [ESTADOS.LIBERADO_TINT]: 'LIB TINT',
  [ESTADOS.RECHAZADO]: 'Rechazado',
  [ESTADOS.ELIMINADO_ERP]: 'Eliminado ERP'
};

export const TIPO_TELA = { A: 'TELA ACABADA', H: 'HILO', default: 'TELA' };
export const TIPO_MERCADO = { L: 'LOCAL', E: 'EXPORT', F: 'FUTURA', default: 'LOCAL' };

export const ROLES = {
  PCP: { label: 'PCP / Planeamiento', nivel: 'Z000', color: 'bg-blue-600' },
  GERENCIA_TEXTIL: { label: 'Gerencia Unidad Textil', nivel: 'Z001', color: 'bg-purple-600' },
  GERENCIA_GRAL: { label: 'Gerencia General', nivel: 'Z002', color: 'bg-indigo-800' },
  PLANTA: { label: 'Planta / Recepción', nivel: 'Z003', color: 'bg-emerald-600' },
  ADMIN: { label: 'Super Admin', nivel: 'ALL', color: 'bg-slate-800' }
};

export const USERS = {
  'sol.fung': { name: 'Sol Fung', role: 'PCP', code: 'Z004', avatar: 'SF' },
  'jose.vives': { name: 'Jose Vives', role: 'PCP', code: 'Z005', avatar: 'JV' },
  'renzo.valdivia': { name: 'Renzo Valdivia', role: 'PCP', code: 'Z003', avatar: 'RV' },
  'gustavo.gomez': { name: 'Gustavo Gomez', role: 'GERENCIA_TEXTIL', code: 'Z001', avatar: 'GG' },
  'manuel.bello': { name: 'Manuel Bello', role: 'GERENCIA_GRAL', code: 'Z002', avatar: 'MB' },
  'jose.davila': { name: 'José Dávila', role: 'PLANTA', code: 'PL01', avatar: 'JD', liberacionTipo: 'TEJ' },
  'maribel.flores': { name: 'Maribel Flores', role: 'PLANTA', code: 'PL02', avatar: 'MF', liberacionTipo: 'TINT' },
  'admin': { name: 'Super Admin', role: 'ADMIN', code: 'ADM', avatar: 'AD' }
};

export const USERS_VER_TODOS = ['sol.fung', 'jose.vives', 'renzo.valdivia'];

/** Para Admin: usuarios que pueden aprobar en cada nivel (delegación cuando están de vacaciones) */
export const APPROVERS_BY_ESTADO = {
  [ESTADOS.Z000]: [
    { name: 'Sol Fung', label: 'Sol Fung (PCP)' },
    { name: 'Jose Vives', label: 'Jose Vives (PCP)' },
    { name: 'Renzo Valdivia', label: 'Renzo Valdivia (PCP)' }
  ],
  [ESTADOS.Z001]: [
    { name: 'Gustavo Gomez', label: 'Gustavo Gomez (Gerencia Textil)' }
  ],
  [ESTADOS.Z002]: [
    { name: 'Manuel Bello', label: 'Manuel Bello (Gerencia General)' }
  ],
  [ESTADOS.Z003]: [
    { name: 'José Dávila', label: 'José Dávila (Tejeduría)', liberacionTipo: 'TEJ' },
    { name: 'Maribel Flores', label: 'Maribel Flores (Tintorería)', liberacionTipo: 'TINT' }
  ],
  [ESTADOS.LIBERADO_TEJ]: [
    { name: 'Maribel Flores', label: 'Maribel Flores (Tintorería)', liberacionTipo: 'TINT' }
  ],
  [ESTADOS.LIBERADO_TINT]: [
    { name: 'José Dávila', label: 'José Dávila (Tejeduría)', liberacionTipo: 'TEJ' }
  ]
};
