import React from 'react';
import { ESTADOS, ESTADO_LABELS } from '../config/constants';

const STATUS_STYLES = {
  [ESTADOS.Z000]: 'bg-amber-50 text-amber-800 border-amber-200',
  [ESTADOS.Z001]: 'bg-purple-50 text-purple-700 border-purple-200',
  [ESTADOS.Z002]: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  [ESTADOS.Z003]: 'bg-amber-50 text-amber-700 border-amber-200',
  [ESTADOS.LIBERADO]: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  [ESTADOS.LIBERADO_TEJ]: 'bg-sky-100 text-sky-800 border-sky-200',
  [ESTADOS.LIBERADO_TINT]: 'bg-teal-100 text-teal-800 border-teal-200',
  [ESTADOS.RECHAZADO]: 'bg-red-100 text-red-700 border-red-200',
  [ESTADOS.ELIMINADO_ERP]: 'bg-slate-200 text-slate-600 border-slate-300'
};

export function Badge({ status, label, variant, className = '' }) {
  if (variant) {
    const styles = { blue: 'bg-blue-50 text-blue-700', green: 'bg-emerald-50 text-emerald-700', gray: 'bg-slate-100 text-slate-600', modificada: 'bg-orange-100 text-orange-800 border-orange-300 font-bold' };
    return <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${styles[variant] || styles.gray} ${className}`}>{label}</span>;
  }
  const displayLabel = label ?? ESTADO_LABELS[status] ?? status ?? '—';
  const style = STATUS_STYLES[status] || 'bg-gray-100 text-gray-600 border-gray-200';
  return <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${style} ${className}`}>{displayLabel}</span>;
}
