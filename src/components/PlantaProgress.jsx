import React, { useState } from 'react';
import { X } from 'lucide-react';

export const SUB_ESTADOS_TEJ = ['RECIBIDO', 'CONSOLIDADO_ENVIADO', 'HILO_RECIBIDO', 'URDIDO', 'PROGRAMADO', 'INICIADO', 'FINALIZADO'];
export const SUB_ESTADOS_TINT = ['RECIBIDO', 'PROGRAMADO', 'INICIADO', 'FINALIZADO'];

export const LABELS_TEJ = ['Recibido', 'Consolidado', 'Hilo Recib.', 'Urdido', 'Programado', 'Iniciado', 'Finalizado'];
export const LABELS_TINT = ['Recibido', 'Programado', 'Iniciado', 'Finalizado'];

export const COLOR_TEJ = '#22d3ee';
export const COLOR_TINT = '#a78bfa';

export function getCurrentIndex(p, area) {
  const raw = area === 'TEJ' ? (p?.SubEstadoTej ?? p?.subEstadoTej) : (p?.SubEstadoTint ?? p?.subEstadoTint);
  const v = String(raw || '').trim().toUpperCase();
  if (!v) return -1;
  const arr = area === 'TEJ' ? SUB_ESTADOS_TEJ : SUB_ESTADOS_TINT;
  const idx = arr.indexOf(v);
  return idx >= 0 ? idx : -1;
}

export function getNextStepAndLabel(p, area) {
  const idx = getCurrentIndex(p, area);
  const steps = area === 'TEJ' ? SUB_ESTADOS_TEJ : SUB_ESTADOS_TINT;
  const labels = area === 'TEJ' ? LABELS_TEJ : LABELS_TINT;
  if (idx >= steps.length - 1) return null;
  if (idx < 0) return { step: steps[0], label: labels[0] };
  return { step: steps[idx + 1], label: labels[idx + 1] };
}

export function ProgressBar({ steps, labels, currentIndex, color, variant, ghost }) {
  const isMini = variant === 'mini';
  const dotSize = isMini ? 12 : 24;
  const connectorWidth = isMini ? 8 : 16;
  const colorStyle = { backgroundColor: color };
  return (
    <div className={ghost ? 'opacity-40' : ''}>
      <div className={`flex items-center w-full min-h-[28px] ${ghost ? 'border border-dashed border-slate-400 rounded-lg p-2' : ''}`}>
        {steps.map((_, i) => (
          <React.Fragment key={i}>
            {i > 0 && (
              <div className="flex-shrink-0 transition-colors rounded-full" style={{ width: connectorWidth, minWidth: connectorWidth, height: 3, backgroundColor: currentIndex >= i ? color : '#e2e8f0' }} />
            )}
            <div className="flex flex-col items-center shrink-0">
              <span
                className={`rounded-full shrink-0 transition-all ${currentIndex > i ? '' : currentIndex === i ? 'ring-2 ring-offset-2 ring-offset-white' : 'border-2 border-slate-300 bg-white'}`}
                style={{ width: dotSize, height: dotSize, ...(currentIndex > i ? colorStyle : {}), ...(currentIndex === i ? { ...colorStyle, boxShadow: `0 0 12px ${color}99, 0 0 4px ${color}` } : {}) }}
              />
              {!isMini && <span className={`text-xs font-medium mt-1.5 text-center max-w-[64px] leading-tight ${currentIndex === i ? 'text-slate-800 font-bold' : 'text-slate-500'}`}>{labels[i]}</span>}
            </div>
          </React.Fragment>
        ))}
      </div>
      {isMini && currentIndex >= 0 && currentIndex < labels.length && (
        <p className="text-xs font-semibold text-slate-800 mt-1 min-h-[18px]" title={labels[currentIndex]}>{labels[currentIndex]}</p>
      )}
    </div>
  );
}

export function RevertirModal({ onConfirm, onCancel, loading }) {
  const [motivo, setMotivo] = useState('');
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4" onClick={onCancel}>
      <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl p-5 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-3">
          <h3 className="text-sm font-bold text-slate-800">Revertir paso</h3>
          <button type="button" onClick={onCancel} className="p-1 rounded hover:bg-slate-100 text-slate-500"><X size={18} /></button>
        </div>
        <p className="text-xs text-slate-600 mb-2">Motivo (obligatorio):</p>
        <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: Hilo defectuoso..." className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg resize-none" rows={3} />
        <div className="flex gap-2 mt-4">
          <button type="button" onClick={onCancel} className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg">Cancelar</button>
          <button type="button" onClick={() => motivo.trim() && onConfirm(motivo.trim())} disabled={!motivo.trim() || loading} className="flex-1 py-2.5 text-sm font-bold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50">Revertir</button>
        </div>
      </div>
    </div>
  );
}
