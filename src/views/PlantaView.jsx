import React, { useState, useMemo, useRef } from 'react';
import {
  Search, ArrowLeft, Loader2, Factory, X, AlertTriangle, ArrowRightLeft, LayoutGrid
} from 'lucide-react';
import { DESTINO_AREA, DESTINO_LABELS, ESTADOS } from '../config/constants';

const SUB_ESTADOS_TEJ = ['RECIBIDO', 'CONSOLIDADO_ENVIADO', 'HILO_RECIBIDO', 'URDIDO', 'PROGRAMADO', 'INICIADO', 'FINALIZADO'];
const SUB_ESTADOS_TINT = ['RECIBIDO', 'PROGRAMADO', 'INICIADO', 'FINALIZADO'];

const LABELS_TEJ = ['Recibido', 'Consolidado', 'Hilo Recib.', 'Urdido', 'Programado', 'Iniciado', 'Finalizado'];
const LABELS_TINT = ['Recibido', 'Programado', 'Iniciado', 'Finalizado'];

const COLOR_TEJ = '#22d3ee';
const COLOR_TINT = '#a78bfa';

const TIPO_PEDIDO_COLORS = {
  TEJ_Y_ACABADO: { bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-300' },
  SOLO_ACABADO: { bg: 'bg-purple-100', text: 'text-purple-800', border: 'border-purple-300' },
  SOLO_CRUDA: { bg: 'bg-cyan-100', text: 'text-cyan-800', border: 'border-cyan-300' }
};

function cod(p) { return p?.CodPedido || p?.codPedido || ''; }

/** Estados operativos de planta (coincide con updatesubestado en App Script). */
const ESTADOS_VISTA_PLANTA = new Set([
  ESTADOS.Z003,
  ESTADOS.LIBERADO_TEJ,
  ESTADOS.LIBERADO_TINT,
  ESTADOS.LIBERADO
]);

function normEstadoFlujo(p) {
  const raw = String(p?.estadoFlujo || p?.EstadoFlujo || '').trim().toUpperCase();
  if (raw === 'Z003' || raw === 'PENDIENTE_Z003') return 'PENDIENTE_Z003';
  return raw;
}

function estaEnVistaPlanta(p) {
  return ESTADOS_VISTA_PLANTA.has(normEstadoFlujo(p));
}

/** Parsea fechas tipo App Script es-PE (dd/mm/yyyy ...) o ISO. */
function parseFechaSubEstado(val) {
  if (val == null || String(val).trim() === '') return null;
  const str = String(val).trim();
  let d = new Date(str);
  if (!isNaN(d.getTime())) return d;
  const m = str.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) {
    const [, dd, mm, yyyy] = m;
    const timePart = str.includes(' ') ? str.split(/\s+/).slice(1).join(' ') : '';
    const [hh = 0, min = 0, sec = 0] = (timePart || '0:0:0').split(':').map((n) => parseInt(n, 10) || 0);
    d = new Date(parseInt(yyyy, 10), parseInt(mm, 10) - 1, parseInt(dd, 10), hh, min, sec);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function ultimaFechaSubEstado(p) {
  const f1 = parseFechaSubEstado(p?.Fecha_SubEstadoTej ?? p?.fecha_SubEstadoTej);
  const f2 = parseFechaSubEstado(p?.Fecha_SubEstadoTint ?? p?.fecha_SubEstadoTint);
  const ok = [f1, f2].filter(Boolean);
  if (ok.length === 0) return null;
  return new Date(Math.max(...ok.map((x) => x.getTime())));
}

/** Pedido en planta con último movimiento de sub-estado hace más de 3 días (y no está finalizado operativamente). */
function esAtascadoMas3Dias(p) {
  if (esFinalizadoOperacion(p)) return false;
  const ult = ultimaFechaSubEstado(p);
  if (!ult) return false;
  const dias = (Date.now() - ult.getTime()) / 86400000;
  return dias > 3;
}

function esFinalizadoOperacion(p) {
  const e = normEstadoFlujo(p);
  if (e === ESTADOS.LIBERADO) return true;
  const dest = (p?.DestinoArea || p?.destinoArea || '').toUpperCase();
  const st = String(p?.SubEstadoTej ?? p?.subEstadoTej ?? '').toUpperCase();
  const stt = String(p?.SubEstadoTint ?? p?.subEstadoTint ?? '').toUpperCase();
  if (dest === DESTINO_AREA.TEJ) return st === 'FINALIZADO';
  if (dest === DESTINO_AREA.TINT) return stt === 'FINALIZADO';
  if (dest === DESTINO_AREA.AMBOS) return st === 'FINALIZADO' && stt === 'FINALIZADO';
  return false;
}

function getDestinoLabel(p) {
  const d = p?.DestinoArea || p?.destinoArea || '';
  return d ? (DESTINO_LABELS[d.toUpperCase()] || d) : 'Sin asignar';
}

function getCurrentIndex(p, area) {
  const raw = area === 'TEJ' ? (p?.SubEstadoTej ?? p?.subEstadoTej) : (p?.SubEstadoTint ?? p?.subEstadoTint);
  const v = String(raw || '').trim().toUpperCase();
  if (!v) return -1;
  const arr = area === 'TEJ' ? SUB_ESTADOS_TEJ : SUB_ESTADOS_TINT;
  const idx = arr.indexOf(v);
  return idx >= 0 ? idx : -1;
}

function getNextStepAndLabel(p, area) {
  const idx = getCurrentIndex(p, area);
  const steps = area === 'TEJ' ? SUB_ESTADOS_TEJ : SUB_ESTADOS_TINT;
  const labels = area === 'TEJ' ? LABELS_TEJ : LABELS_TINT;
  if (idx >= steps.length - 1) return null;
  if (idx < 0) return { step: steps[0], label: labels[0] };
  return { step: steps[idx + 1], label: labels[idx + 1] };
}

/** Progress bar: bolitas + conectores. variant: 'mini' (lista) | 'large' (panel detalle) — tamaños visibles */
function ProgressBar({ steps, labels, currentIndex, color, variant = 'large', ghost }) {
  const isMini = variant === 'mini';
  const dotSize = isMini ? 12 : 24;
  const connectorWidth = isMini ? 8 : 16;
  const colorStyle = { backgroundColor: color };
  return (
    <div className={`flex flex-col ${ghost ? 'opacity-40' : ''}`}>
      <div className={`flex items-center w-full min-h-[28px] ${ghost ? 'border border-dashed border-slate-400 rounded-lg p-2' : ''}`}>
        {steps.map((_, i) => (
          <React.Fragment key={i}>
            {i > 0 && (
              <div
                className="flex-shrink-0 transition-colors rounded-full"
                style={{
                  width: connectorWidth,
                  minWidth: connectorWidth,
                  height: 3,
                  backgroundColor: currentIndex >= i ? color : '#e2e8f0'
                }}
              />
            )}
            <div className="flex flex-col items-center shrink-0">
              <span
                className={`rounded-full shrink-0 transition-all ${
                  currentIndex > i ? '' : currentIndex === i ? 'ring-2 ring-offset-2 ring-offset-white' : 'border-2 border-slate-300 bg-white'
                }`}
                style={{
                  width: dotSize,
                  height: dotSize,
                  ...(currentIndex > i ? colorStyle : {}),
                  ...(currentIndex === i ? { ...colorStyle, boxShadow: `0 0 12px ${color}99, 0 0 4px ${color}` } : {})
                }}
              />
              {!isMini && (
                <span className={`text-xs font-medium mt-1.5 text-center max-w-[64px] leading-tight ${currentIndex === i ? 'text-slate-800 font-bold' : 'text-slate-500'}`}>
                  {labels[i]}
                </span>
              )}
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

/** Modal motivo para Revertir */
function RevertirModal({ onConfirm, onCancel, loading }) {
  const [motivo, setMotivo] = useState('');
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4" onClick={onCancel}>
      <div
        className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl p-5 w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-3">
          <h3 className="text-sm font-bold text-slate-800">← Revertir paso</h3>
          <button type="button" onClick={onCancel} className="p-1 rounded hover:bg-slate-100 text-slate-500">
            <X size={18} />
          </button>
        </div>
        <p className="text-xs text-slate-600 mb-2">Motivo del retroceso (obligatorio):</p>
        <textarea
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Ej: Hilo defectuoso, error de programación..."
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-red-400 focus:border-red-400 resize-none"
          rows={3}
        />
        <div className="flex gap-2 mt-4">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => motivo.trim() && onConfirm(motivo.trim())}
            disabled={!motivo.trim() || loading}
            className="flex-1 py-2.5 text-sm font-bold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? '...' : 'Revertir'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function PlantaView({
  pedidos,
  user,
  selectedPedido,
  setSelectedPedido,
  updateSubEstado,
  rollbackSubEstado,
  loadData,
  loading,
  syncing,
  refreshing
}) {
  const [search, setSearch] = useState('');
  const [filterChip, setFilterChip] = useState('activos');
  const [filterTipo, setFilterTipo] = useState('todos');
  const [toast, setToast] = useState(null);
  const [revertirState, setRevertirState] = useState(null);
  const toastTimer = useRef(null);
  const showToast = (msg) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => { setToast(null); toastTimer.current = null; }, 2500);
  };

  const liberacionTipo = user?.liberacionTipo;
  const isPCP = user?.role === 'PCP' || user?.role === 'ADMIN';
  const isPLANTA = user?.role === 'PLANTA';
  const isTEJ = liberacionTipo === 'TEJ';
  const isTINT = liberacionTipo === 'TINT';

  const puedeVerPedido = (p) => {
    const dest = (p?.DestinoArea || p?.destinoArea || '').toUpperCase();
    if (isPCP) return true;
    if (isPLANTA) return dest === DESTINO_AREA.TEJ || dest === DESTINO_AREA.TINT || dest === DESTINO_AREA.AMBOS;
    if (isTEJ) return dest === DESTINO_AREA.TEJ || dest === DESTINO_AREA.AMBOS;
    if (isTINT) return dest === DESTINO_AREA.TINT || dest === DESTINO_AREA.AMBOS;
    return false;
  };

  const tipoPedido = (p) => {
    const t = (p?.TipoPedido || p?.tipoPedido || '').toUpperCase();
    if (t === 'SOLO_ACABADO' || t === 'SOLO_CRUDA' || t === 'TEJ_Y_ACABADO') return t;
    const dest = (p?.DestinoArea || p?.destinoArea || '').toUpperCase();
    if (dest === DESTINO_AREA.AMBOS) return 'TEJ_Y_ACABADO';
    if (dest === DESTINO_AREA.TINT) return 'SOLO_ACABADO';
    if (dest === DESTINO_AREA.TEJ) return 'SOLO_CRUDA';
    return 'TEJ_Y_ACABADO';
  };

  const plantPool = useMemo(() => pedidos.filter(estaEnVistaPlanta), [pedidos]);

  const pcpSnapshot = useMemo(() => {
    const pool = plantPool;
    const pendTinto = (p) => p.PendienteTinto === true || String(p.PendienteTinto || '').toUpperCase() === 'TRUE';
    return {
      total: pool.length,
      atascados: pool.filter(esAtascadoMas3Dias),
      handoffs: pool.filter(pendTinto),
      finalizadosCount: pool.filter(esFinalizadoOperacion).length
    };
  }, [plantPool]);

  const baseList = useMemo(() => {
    let list = plantPool.filter(puedeVerPedido);
    if (filterTipo !== 'todos') {
      const map = { tejAcab: 'TEJ_Y_ACABADO', soloAcab: 'SOLO_ACABADO', soloCruda: 'SOLO_CRUDA' };
      list = list.filter((p) => tipoPedido(p) === map[filterTipo]);
    }
    if (filterChip === 'porRecibir' && isTINT) {
      list = list.filter((p) => p.PendienteTinto === true || String(p.PendienteTinto || '').toUpperCase() === 'TRUE');
    } else if (filterChip === 'enCamino' && isTINT) {
      list = list.filter((p) => p.GhostVisiblePara === 'TINT' || p.ghostVisiblePara === 'TINT');
    } else if (filterChip === 'finalizados') {
      list = list.filter((p) => {
        const st = p.SubEstadoTej ?? p.subEstadoTej;
        const stt = p.SubEstadoTint ?? p.subEstadoTint;
        const dest = (p?.DestinoArea || p?.destinoArea || '').toUpperCase();
        if (dest === DESTINO_AREA.AMBOS) return st === 'FINALIZADO' && stt === 'FINALIZADO';
        if (dest === DESTINO_AREA.TEJ) return st === 'FINALIZADO';
        return stt === 'FINALIZADO';
      });
    } else if (filterChip === 'activos') {
      list = list.filter((p) => {
        const st = p.SubEstadoTej ?? p.subEstadoTej;
        const stt = p.SubEstadoTint ?? p.subEstadoTint;
        const dest = (p?.DestinoArea || p?.destinoArea || '').toUpperCase();
        if (dest === DESTINO_AREA.AMBOS) return st !== 'FINALIZADO' || stt !== 'FINALIZADO';
        if (dest === DESTINO_AREA.TEJ) return st !== 'FINALIZADO';
        return stt !== 'FINALIZADO';
      });
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((p) => {
        const codPedido = (cod(p) || '').toLowerCase();
        const cliente = (p.NombreCliente || p.cliente || '').toLowerCase();
        const matchArt = (p.items || []).some(
          (it) =>
            (it.CodArticulo || it.codArticulo || '').toLowerCase().includes(q) ||
            (it.NombreColor || it.nombreColor || '').toLowerCase().includes(q)
        );
        return codPedido.includes(q) || cliente.includes(q) || matchArt;
      });
    }
    return list.sort((a, b) => (b.Fecha ?? b.fechaProg ?? '').localeCompare(a.Fecha ?? a.fechaProg ?? ''));
  }, [plantPool, filterChip, filterTipo, search, isTINT, user]);

  const handleAvanzar = async (p, area, nuevoSubEstado) => {
    if (!updateSubEstado || loading) return;
    const idUnico = (p.items && p.items[0]) ? (p.items[0].id_unico || p.items[0].idUnico) : cod(p);
    const res = await updateSubEstado(idUnico, area, nuevoSubEstado, user?.name || 'Usuario');
    if (res?.success) {
      if (loadData) await loadData();
      showToast('Sub-estado actualizado');
    } else if (res?.error) {
      alert(res.error);
    }
  };

  const openRevertir = (p, area) => setRevertirState({ pedido: p, area });

  const handleRevertirConfirm = async (motivo) => {
    if (!revertirState || !rollbackSubEstado || loading) return;
    const p = revertirState.pedido;
    const idUnico = (p.items && p.items[0]) ? (p.items[0].id_unico || p.items[0].idUnico) : cod(p);
    const res = await rollbackSubEstado(idUnico, revertirState.area, motivo, user?.name || 'Usuario');
    setRevertirState(null);
    if (res?.success) {
      if (loadData) await loadData();
      showToast('Sub-estado revertido');
    }
  };

  const isGhost = (p) => p.GhostVisiblePara === 'TINT' || p.ghostVisiblePara === 'TINT';
  const isPendienteTinto = (p) => p.PendienteTinto === true || String(p.PendienteTinto || '').toUpperCase() === 'TRUE';

  const roleUpper = String(user?.role ?? '').toUpperCase();
  const ltUpper = String(user?.liberacionTipo ?? '').toUpperCase();
  const esPlantaRol = roleUpper === 'PLANTA';
  const esAdminOPcp = roleUpper === 'ADMIN' || roleUpper === 'PCP';

  /** TEJ: destino TEJ o AMBOS; incluye PLANTA aunque no tenga liberacionTipo. */
  const puedeAvanzarTEJ = (p) => {
    const d = (p?.DestinoArea || p?.destinoArea || '').toUpperCase();
    if (d !== DESTINO_AREA.TEJ && d !== DESTINO_AREA.AMBOS) return false;
    if (esAdminOPcp) return true;
    if (esPlantaRol) return true;
    if (ltUpper === 'TEJ') return true;
    return false;
  };
  /** TINT: destino TINT o AMBOS */
  const puedeAvanzarTINT = (p) => {
    const d = (p?.DestinoArea || p?.destinoArea || '').toUpperCase();
    if (d !== DESTINO_AREA.TINT && d !== DESTINO_AREA.AMBOS) return false;
    if (esAdminOPcp) return true;
    if (esPlantaRol) return true;
    if (ltUpper === 'TINT') return true;
    return false;
  };

  const destAmbos = (p) => (p?.DestinoArea || p?.destinoArea || '').toUpperCase() === DESTINO_AREA.AMBOS;
  const showTejInDetail = (p) => (p?.DestinoArea || p?.destinoArea || '').toUpperCase() === DESTINO_AREA.TEJ || destAmbos(p);
  const showTintInDetail = (p) => (p?.DestinoArea || p?.destinoArea || '').toUpperCase() === DESTINO_AREA.TINT || destAmbos(p);
  const isTintWaitingTej = (p) => destAmbos(p) && (p?.SubEstadoTej ?? p?.subEstadoTej) !== 'FINALIZADO';

  return (
    <div className="relative">
      {toast && (
        <div className="fixed bottom-20 md:bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-emerald-600 text-white text-sm font-medium rounded-lg shadow-lg">
          {toast}
        </div>
      )}

      {revertirState && (
        <RevertirModal
          key={`${cod(revertirState.pedido)}-${revertirState.area}`}
          onConfirm={handleRevertirConfirm}
          onCancel={() => setRevertirState(null)}
          loading={loading}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 h-[calc(100vh-140px)] md:h-[calc(100vh-160px)] min-h-[400px] lg:min-h-[520px]">
        {/* Lista izquierda */}
        <div className={`bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden shadow-sm lg:col-span-1 ${selectedPedido ? 'hidden lg:flex' : ''}`}>
          {isPCP && (
            <div className="px-2 pt-2 pb-2 border-b border-indigo-100 bg-gradient-to-r from-indigo-50/90 to-slate-50 shrink-0">
              <div className="flex items-center gap-1.5 mb-1.5">
                <LayoutGrid size={14} className="text-indigo-600 shrink-0" />
                <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-900">PCP · Control planta</span>
              </div>
              <div className="grid grid-cols-4 gap-1 text-center mb-2">
                <div className="rounded-md bg-white/80 border border-indigo-100 px-1 py-1">
                  <p className="text-sm font-bold text-indigo-900 leading-tight">{pcpSnapshot.total}</p>
                  <p className="text-[9px] text-slate-600 leading-tight">En planta</p>
                </div>
                <div className="rounded-md bg-white/80 border border-amber-100 px-1 py-1">
                  <p className="text-sm font-bold text-amber-800 leading-tight">{pcpSnapshot.atascados.length}</p>
                  <p className="text-[9px] text-slate-600 leading-tight">Atascados +3d</p>
                </div>
                <div className="rounded-md bg-white/80 border border-blue-100 px-1 py-1">
                  <p className="text-sm font-bold text-blue-800 leading-tight">{pcpSnapshot.handoffs.length}</p>
                  <p className="text-[9px] text-slate-600 leading-tight">Handoff TEJ→TINT</p>
                </div>
                <div className="rounded-md bg-white/80 border border-emerald-100 px-1 py-1">
                  <p className="text-sm font-bold text-emerald-800 leading-tight">{pcpSnapshot.finalizadosCount}</p>
                  <p className="text-[9px] text-slate-600 leading-tight">Finalizados</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10px]">
                <div className="rounded border border-amber-200/80 bg-amber-50/50 p-1.5 min-h-[52px] max-h-20 overflow-y-auto">
                  <div className="flex items-center gap-0.5 font-semibold text-amber-900 mb-0.5">
                    <AlertTriangle size={10} /> Atascados (&gt;3 días sin mov.)
                  </div>
                  {pcpSnapshot.atascados.length === 0 ? (
                    <p className="text-slate-500">—</p>
                  ) : (
                    <ul className="space-y-0.5">
                      {pcpSnapshot.atascados.slice(0, 8).map((p) => (
                        <li key={cod(p)} className="flex justify-between gap-1">
                          <button
                            type="button"
                            className="text-left truncate text-indigo-700 font-medium hover:underline"
                            onClick={() => setSelectedPedido(p)}
                          >
                            {cod(p)}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {pcpSnapshot.atascados.length > 8 && (
                    <p className="text-slate-400 mt-0.5">+{pcpSnapshot.atascados.length - 8} más</p>
                  )}
                </div>
                <div className="rounded border border-blue-200/80 bg-blue-50/50 p-1.5 min-h-[52px] max-h-20 overflow-y-auto">
                  <div className="flex items-center gap-0.5 font-semibold text-blue-900 mb-0.5">
                    <ArrowRightLeft size={10} /> Pendiente TINT
                  </div>
                  {pcpSnapshot.handoffs.length === 0 ? (
                    <p className="text-slate-500">—</p>
                  ) : (
                    <ul className="space-y-0.5">
                      {pcpSnapshot.handoffs.slice(0, 8).map((p) => (
                        <li key={cod(p)}>
                          <button
                            type="button"
                            className="text-left truncate text-indigo-700 font-medium hover:underline w-full"
                            onClick={() => setSelectedPedido(p)}
                          >
                            {cod(p)}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {pcpSnapshot.handoffs.length > 8 && (
                    <p className="text-slate-400 mt-0.5">+{pcpSnapshot.handoffs.length - 8} más</p>
                  )}
                </div>
              </div>
            </div>
          )}
          <div className="p-2 bg-slate-50 border-b space-y-2">
            <div className="relative">
              <Search className="absolute left-2 top-1.5 text-slate-400" size={12} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por orden, cliente o artículo..."
                className="w-full pl-7 py-1.5 text-sm border border-slate-300 rounded focus:border-blue-500 outline-none bg-white"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {['activos', 'porRecibir', 'enCamino', 'finalizados'].map((chip) => {
                if ((chip === 'porRecibir' || chip === 'enCamino') && !isTINT) return null;
                const label = { activos: 'Activos', porRecibir: 'Por Recibir', enCamino: 'En camino/Ghost', finalizados: 'Finalizados' }[chip];
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setFilterChip(chip)}
                    className={`px-2.5 py-1 rounded font-medium ${filterChip === chip ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1">
              {['todos', 'tejAcab', 'soloAcab', 'soloCruda'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilterTipo(t)}
                  className={`px-2 py-1 rounded text-[10px] ${filterTipo === t ? 'bg-slate-700 text-white' : 'bg-white border border-slate-300 text-slate-600 hover:bg-slate-50'}`}
                >
                  {t === 'todos' ? 'Todos' : t === 'tejAcab' ? 'Tej+Acab' : t === 'soloAcab' ? 'Solo Acab' : 'Solo Cruda'}
                </button>
              ))}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto min-h-0">
            {baseList.map((p) => {
              const selected = selectedPedido && cod(selectedPedido) === cod(p);
              const ghost = isGhost(p);
              const pendienteTinto = isPendienteTinto(p);
              const tipo = tipoPedido(p);
              const colors = TIPO_PEDIDO_COLORS[tipo] || TIPO_PEDIDO_COLORS.TEJ_Y_ACABADO;
              const dest = (p?.DestinoArea || p?.destinoArea || '').toUpperCase();
              const idxTej = dest !== DESTINO_AREA.TINT ? getCurrentIndex(p, 'TEJ') : -1;
              const idxTint = dest !== DESTINO_AREA.TEJ ? getCurrentIndex(p, 'TINT') : -1;
              const nextTej = getNextStepAndLabel(p, 'TEJ');
              const nextTint = getNextStepAndLabel(p, 'TINT');
              const showTintBtn = dest !== DESTINO_AREA.AMBOS || (p?.SubEstadoTej ?? p?.subEstadoTej) === 'FINALIZADO';

              return (
                <div
                  key={cod(p)}
                  onClick={() => !ghost && setSelectedPedido(p)}
                  className={`py-2.5 px-2.5 border-b border-slate-100 cursor-pointer transition-colors hover:bg-slate-50 flex flex-col gap-1.5 min-h-0
                    ${selected ? 'bg-blue-50 border-l-4 border-l-blue-600' : ''}
                    ${ghost ? 'opacity-50 border border-dashed border-slate-400' : ''}`}
                >
                  <div className="flex justify-between items-start gap-1">
                    <span className="font-bold text-[11px] text-slate-800 truncate">{cod(p)}</span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${colors.bg} ${colors.text} ${colors.border}`}>
                      {tipo === 'TEJ_Y_ACABADO' ? 'Tej+Acab' : tipo === 'SOLO_ACABADO' ? 'Solo Acab' : 'Solo Cruda'}
                    </span>
                  </div>
                  {ghost && (
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">👻 EN TEJ</span>
                  )}
                  {pendienteTinto && !ghost && (
                    <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">⏳ RECIBIR</span>
                  )}
                  <p className="text-[11px] text-slate-600 truncate">{p.NombreCliente || p.cliente || '—'}</p>
                  <div className="flex items-center gap-1 text-[10px] text-slate-500">
                    <span>{(p.items || []).length} ítems</span>
                    <span>·</span>
                    <span>{(p.totalMetros ?? 0).toLocaleString()} m</span>
                  </div>

                  {/* Progress MINI: una sola barra por card (área activa). Botón "Siguiente → [label]" full-width */}
                  {dest === DESTINO_AREA.TEJ && (
                    <div className="mt-1">
                      <ProgressBar steps={SUB_ESTADOS_TEJ} labels={LABELS_TEJ} currentIndex={idxTej} color={COLOR_TEJ} variant="mini" />
                      {!ghost && puedeAvanzarTEJ(p) && nextTej && (
                        <button type="button" onClick={(e) => { e.stopPropagation(); handleAvanzar(p, 'TEJ', nextTej.step); }} disabled={loading}
                          className="mt-2 w-full text-sm font-bold py-2.5 rounded-lg border-2 min-h-[44px] transition-colors" style={{ borderColor: COLOR_TEJ, color: COLOR_TEJ, backgroundColor: `${COLOR_TEJ}18` }}>
                          Siguiente → {nextTej.label}
                        </button>
                      )}
                    </div>
                  )}
                  {dest === DESTINO_AREA.TINT && (
                    <div className="mt-1">
                      <ProgressBar steps={SUB_ESTADOS_TINT} labels={LABELS_TINT} currentIndex={idxTint} color={COLOR_TINT} variant="mini" />
                      {!ghost && puedeAvanzarTINT(p) && nextTint && (
                        <button type="button" onClick={(e) => { e.stopPropagation(); handleAvanzar(p, 'TINT', nextTint.step); }} disabled={loading}
                          className="mt-2 w-full text-sm font-bold py-2.5 rounded-lg border-2 min-h-[44px] transition-colors" style={{ borderColor: COLOR_TINT, color: COLOR_TINT, backgroundColor: `${COLOR_TINT}18` }}>
                          Siguiente → {nextTint.label}
                        </button>
                      )}
                    </div>
                  )}
                  {dest === DESTINO_AREA.AMBOS && (
                    <div className="mt-1">
                      {showTintBtn ? (
                        <>
                          <ProgressBar steps={SUB_ESTADOS_TINT} labels={LABELS_TINT} currentIndex={idxTint} color={COLOR_TINT} variant="mini" />
                          {!ghost && puedeAvanzarTINT(p) && nextTint && (
                            <button type="button" onClick={(e) => { e.stopPropagation(); handleAvanzar(p, 'TINT', nextTint.step); }} disabled={loading}
                              className="mt-2 w-full text-sm font-bold py-2.5 rounded-lg border-2 min-h-[44px] transition-colors" style={{ borderColor: COLOR_TINT, color: COLOR_TINT, backgroundColor: `${COLOR_TINT}18` }}>
                              Siguiente → {nextTint.label}
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          <ProgressBar steps={SUB_ESTADOS_TEJ} labels={LABELS_TEJ} currentIndex={idxTej} color={COLOR_TEJ} variant="mini" />
                          {!ghost && puedeAvanzarTEJ(p) && nextTej && (
                            <button type="button" onClick={(e) => { e.stopPropagation(); handleAvanzar(p, 'TEJ', nextTej.step); }} disabled={loading}
                              className="mt-2 w-full text-sm font-bold py-2.5 rounded-lg border-2 min-h-[44px] transition-colors" style={{ borderColor: COLOR_TEJ, color: COLOR_TEJ, backgroundColor: `${COLOR_TEJ}18` }}>
                              Siguiente → {nextTej.label}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Panel derecho */}
        <div className={`lg:col-span-2 bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden shadow-sm min-h-0 h-full ${!selectedPedido ? 'hidden lg:flex' : ''}`}>
          {selectedPedido ? (
            <>
              <div className="lg:hidden flex-shrink-0 border-b border-slate-200 bg-slate-50">
                <button type="button" onClick={() => setSelectedPedido(null)} className="w-full flex items-center gap-2 px-4 py-3 text-slate-700 font-medium hover:bg-slate-100 min-h-[48px]">
                  <ArrowLeft size={20} /> Volver a la lista
                </button>
              </div>
              <div className="p-3 border-b border-slate-200 flex-shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-bold text-slate-800">{cod(selectedPedido)}</h1>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded border ${TIPO_PEDIDO_COLORS[tipoPedido(selectedPedido)]?.bg || ''} ${TIPO_PEDIDO_COLORS[tipoPedido(selectedPedido)]?.text || ''}`}>
                    {tipoPedido(selectedPedido) === 'TEJ_Y_ACABADO' ? 'Tej+Acab' : tipoPedido(selectedPedido) === 'SOLO_ACABADO' ? 'Solo Acab' : 'Solo Cruda'}
                  </span>
                  <span className="text-xs text-slate-600">Para: {getDestinoLabel(selectedPedido)}</span>
                  <span className="font-bold text-blue-700">{(selectedPedido.totalMetros ?? 0).toLocaleString()} m</span>
                </div>
                <p className="text-sm text-slate-600 mt-1">{selectedPedido.NombreCliente || selectedPedido.cliente}</p>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-6">
                {/* Sección Tejeduría */}
                {showTejInDetail(selectedPedido) && (
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
                    <h3 className="text-sm font-bold text-slate-700 mb-3 flex items-center gap-2">🧵 Tejeduría</h3>
                    <ProgressBar
                      steps={SUB_ESTADOS_TEJ}
                      labels={LABELS_TEJ}
                      currentIndex={getCurrentIndex(selectedPedido, 'TEJ')}
                      color={COLOR_TEJ}
                      variant="large"
                    />
                    {puedeAvanzarTEJ(selectedPedido) && getNextStepAndLabel(selectedPedido, 'TEJ') && (
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAvanzar(selectedPedido, 'TEJ', getNextStepAndLabel(selectedPedido, 'TEJ').step)}
                          disabled={loading}
                          className="px-4 py-3 font-bold rounded-lg flex items-center gap-2 disabled:opacity-50 text-base min-h-[48px]"
                          style={{ backgroundColor: COLOR_TEJ, color: '#fff' }}
                        >
                          {loading ? <Loader2 size={18} className="animate-spin" /> : null}
                          Siguiente → {getNextStepAndLabel(selectedPedido, 'TEJ').label}
                        </button>
                        <button
                          type="button"
                          onClick={() => openRevertir(selectedPedido, 'TEJ')}
                          disabled={loading}
                          className="px-4 py-3 text-sm font-medium text-slate-500 bg-slate-100 rounded-lg hover:bg-red-50 hover:text-red-700 hover:border hover:border-red-200 transition-colors min-h-[48px]"
                        >
                          ← Revertir
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Sección Tintorería: normal o ghost (mostrar progreso TEJ con opacity + "Esperando que TEJ finalice") */}
                {showTintInDetail(selectedPedido) && (
                  <div className={`rounded-xl border p-4 ${isTintWaitingTej(selectedPedido) ? 'border-dashed border-slate-300 bg-slate-50' : 'border-slate-200 bg-slate-50/50'}`}>
                    <h3 className="text-sm font-bold text-slate-700 mb-3 flex items-center gap-2">
                      🎨 Tintorería
                      {isTintWaitingTej(selectedPedido) && (
                        <span className="text-xs font-normal text-slate-500">(esperando TEJ)</span>
                      )}
                    </h3>

                    {/* Si es AMBOS y TEJ no ha finalizado: mostrar progress TEJ como ghost + mensaje TINT vacío */}
                    {destAmbos(selectedPedido) && isTintWaitingTej(selectedPedido) && (
                      <>
                        <p className="text-xs text-slate-500 mb-2">Progreso en Tejeduría (aún no te toca):</p>
                        <ProgressBar
                          steps={SUB_ESTADOS_TEJ}
                          labels={LABELS_TEJ}
                          currentIndex={getCurrentIndex(selectedPedido, 'TEJ')}
                          color={COLOR_TEJ}
                          variant="large"
                          ghost
                        />
                        <div className="mt-3 py-3 px-3 rounded-lg bg-slate-100 border border-dashed border-slate-300 text-sm text-slate-600 text-center">
                          Esperando que TEJ finalice
                        </div>
                      </>
                    )}

                    {/* Progress TINT (cuando ya aplica: no AMBOS o TEJ ya finalizado) */}
                    {(!destAmbos(selectedPedido) || !isTintWaitingTej(selectedPedido)) && (
                      <>
                        <ProgressBar
                          steps={SUB_ESTADOS_TINT}
                          labels={LABELS_TINT}
                          currentIndex={getCurrentIndex(selectedPedido, 'TINT')}
                          color={COLOR_TINT}
                          variant="large"
                        />
                        {puedeAvanzarTINT(selectedPedido) && getNextStepAndLabel(selectedPedido, 'TINT') && (
                          <div className="mt-4 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleAvanzar(selectedPedido, 'TINT', getNextStepAndLabel(selectedPedido, 'TINT').step)}
                              disabled={loading}
                              className="px-4 py-3 font-bold rounded-lg flex items-center gap-2 disabled:opacity-50 text-base min-h-[48px]"
                              style={{ backgroundColor: COLOR_TINT, color: '#fff' }}
                            >
                              {loading ? <Loader2 size={18} className="animate-spin" /> : null}
                              Siguiente → {getNextStepAndLabel(selectedPedido, 'TINT').label}
                            </button>
                            <button
                              type="button"
                              onClick={() => openRevertir(selectedPedido, 'TINT')}
                              disabled={loading}
                              className="px-4 py-3 text-sm font-medium text-slate-500 bg-slate-100 rounded-lg hover:bg-red-50 hover:text-red-700 hover:border hover:border-red-200 transition-colors min-h-[48px]"
                            >
                              ← Revertir
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                <div className="bg-white rounded border border-slate-200 overflow-hidden">
                  <h4 className="text-xs font-bold text-slate-600 bg-slate-50 px-3 py-2 border-b">Detalle del pedido</h4>
                  <div className="p-3">
                    {(selectedPedido.items || []).map((item, idx) => (
                      <div key={item.id_unico || idx} className="py-2 border-b border-slate-100 last:border-0 flex justify-between items-start gap-2">
                        <div>
                          <span className="font-mono text-slate-500 text-xs">#{item.Item}</span>
                          <span className="ml-2 font-medium text-slate-800">{item.CodArticulo}</span>
                          <span className="ml-2 text-sm text-blue-700">{item.NombreColor}</span>
                        </div>
                        <span className="font-bold text-slate-800">{Number(item.Metros || 0).toLocaleString()} m</span>
                      </div>
                    ))}
                    <div className="pt-2 mt-2 border-t border-slate-200 font-bold flex justify-between text-slate-800">
                      <span>TOTAL</span>
                      <span>{(selectedPedido.totalMetros ?? 0).toLocaleString()} m</span>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-400 flex-col gap-2">
              <Factory size={48} className="opacity-30" />
              <p>Selecciona un pedido</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
