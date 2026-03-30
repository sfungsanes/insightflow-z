import React, { useState, useRef } from 'react';
import {
  Search, Clock, CheckCircle, XCircle, Loader2, Lock, FileText, Undo2,
  List, Settings, Download, Calendar, ArrowLeft, MessageSquare, Link2
} from 'lucide-react';
import { Badge } from '../components';
import {
  ProgressBar,
  RevertirModal,
  SUB_ESTADOS_TEJ,
  SUB_ESTADOS_TINT,
  LABELS_TEJ,
  LABELS_TINT,
  COLOR_TEJ,
  COLOR_TINT,
  getCurrentIndex,
  getNextStepAndLabel
} from '../components/PlantaProgress';
import { ESTADOS, ESTADO_LABELS, TIPO_TELA, TIPO_MERCADO, DESTINO_AREA, DESTINO_LABELS, TIPO_PEDIDO_PCP, SUB_ESTADOS, TIPO_ENLACE_PCP } from '../config/constants';
import { exportPedidoPdf } from '../utils/exportPedidoPdf';
import { filtrarPorPeriodo } from '../utils/fechasPedido';

function getTipoTelaLabel(t) { return TIPO_TELA[t] || TIPO_TELA.default; }
function getTipoMercadoLabel(m) { return TIPO_MERCADO[m] || TIPO_MERCADO.default; }

/** Timestamp para ordenar por última modificación (último evento Timeline o Fecha+Hora creación) */
function getUltimaModificacion(p) {
  const tl = p.timeline || p.Timeline;
  if (Array.isArray(tl) && tl.length > 0) {
    const last = tl[tl.length - 1];
    const str = String(last.fecha || '').trim() + ' ' + String(last.hora || '').trim();
    let d = new Date(str);
    if (!isNaN(d.getTime())) return d.getTime();
    const m = String(last.fecha || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) {
      const [, dd, mm, yyyy] = m;
      const [hh = 0, min = 0, sec = 0] = String(last.hora || '0:0:0').split(':').map((n) => parseInt(n, 10) || 0);
      d = new Date(parseInt(yyyy, 10), parseInt(mm, 10) - 1, parseInt(dd, 10), hh, min, sec);
      return isNaN(d.getTime()) ? 0 : d.getTime();
    }
  }
  const f = p.Fecha || p.fechaProg || '';
  const h = p.Hora || p.hora || '';
  let d = new Date(String(f).trim() + ' ' + String(h).trim());
  if (!isNaN(d.getTime())) return d.getTime();
  const m = String(f).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) {
    const [, dd, mm, yyyy] = m;
    const [hh = 0, min = 0, sec = 0] = String(h || '0:0:0').split(':').map((n) => parseInt(n, 10) || 0);
    d = new Date(parseInt(yyyy, 10), parseInt(mm, 10) - 1, parseInt(dd, 10), hh, min, sec);
    return isNaN(d.getTime()) ? 0 : d.getTime();
  }
  return 0;
}

const SORT_OPTIONS = [
  { value: 'ultimaModificacion-desc', label: 'Última modificación (más reciente)' },
  { value: 'ultimaModificacion-asc', label: 'Última modificación (más antigua)' },
  { value: 'pedido-desc', label: 'Pedido (Z→A)' },
  { value: 'pedido-asc', label: 'Pedido (A→Z)' },
  { value: 'cliente-asc', label: 'Cliente (A→Z)' },
  { value: 'cliente-desc', label: 'Cliente (Z→A)' },
  { value: 'metros-desc', label: 'Metros (mayor)' },
  { value: 'metros-asc', label: 'Metros (menor)' },
  { value: 'fecha-desc', label: 'Fecha pedido (más reciente)' },
  { value: 'fecha-asc', label: 'Fecha pedido (más antigua)' }
];

function sortPedidos(list, sortBy) {
  const [field, dir] = (sortBy || 'ultimaModificacion-desc').split('-');
  const desc = dir === 'desc';
  const sorted = [...list].sort((a, b) => {
    let cmp = 0;
    if (field === 'ultimaModificacion') {
      cmp = getUltimaModificacion(a) - getUltimaModificacion(b);
    } else if (field === 'pedido') {
      cmp = String(a.CodPedido || a.codPedido || '').localeCompare(String(b.CodPedido || b.codPedido || ''));
    } else if (field === 'cliente') {
      cmp = String(a.NombreCliente || a.cliente || '').localeCompare(String(b.NombreCliente || b.cliente || ''));
    } else if (field === 'metros') {
      cmp = (a.totalMetros ?? 0) - (b.totalMetros ?? 0);
    } else if (field === 'fecha') {
      cmp = getUltimaModificacion(a) - getUltimaModificacion(b);
    }
    return desc ? -cmp : cmp;
  });
  return sorted;
}

function getApprovalButtonLabel(estadoFlujo, user) {
  const e = String(estadoFlujo || '').trim().toUpperCase();
  // 🆕 v5.12 — botón específico para confirmar recepción en Tintorería
  if (e === 'LISTO_PARA_TINTO') return '🎨 Confirmar recepción para acabado';
  if (estadoFlujo === ESTADOS.Z003 || e === 'Z003' || e === 'PENDIENTE_Z003') {
    if (user?.liberacionTipo === 'TEJ') return 'Liberar Tejeduría (LIB TEJ)';
    if (user?.liberacionTipo === 'TINT') return 'Liberar Tintorería (LIB TINT)';
    return 'Confirmar Recepción';
  }
  if (estadoFlujo === ESTADOS.Z000 || e === 'Z000' || e === 'PENDIENTE_Z000') return 'Aprobar Nivel 1 (Z001)';
  if (estadoFlujo === ESTADOS.Z001 || e === 'Z001' || e === 'PENDIENTE_Z001') return 'Aprobar Nivel 2 (Z002)';
  if (estadoFlujo === ESTADOS.Z002 || e === 'Z002' || e === 'PENDIENTE_Z002') return 'Aprobar Nivel 3 (Z003)';
  return 'Aprobar / Avanzar';
}

function PcpEtiquetaModal({ onConfirm, onCancel, loading }) {
  const [destinoArea, setDestinoArea] = useState(DESTINO_AREA.AMBOS);
  const [tipoPedido, setTipoPedido] = useState('');
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={onCancel}>
      <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl p-5 w-full sm:max-w-sm sm:mx-4 max-h-[90vh] overflow-y-auto border border-slate-200" onClick={(e) => e.stopPropagation()}>
        <p className="text-sm font-semibold text-slate-700 mb-2">Etiquetar destino del pedido (PCP)</p>
        <p className="text-xs text-slate-500 mb-3">Indica para qué área va este pedido. Solo ese área podrá liberarlo.</p>
        <label className="block text-xs font-medium text-slate-600 mb-1">¿Para qué área va? *</label>
        <select
          value={destinoArea}
          onChange={(e) => setDestinoArea(e.target.value)}
          className="w-full px-4 py-3 text-base border border-slate-300 rounded-lg mb-4 focus:ring-2 focus:ring-blue-500 touch-manipulation"
        >
          {Object.entries(DESTINO_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <label className="block text-xs font-medium text-slate-600 mb-1">Tipo (opcional)</label>
        <select
          value={tipoPedido}
          onChange={(e) => setTipoPedido(e.target.value)}
          className="w-full px-4 py-3 text-base border border-slate-300 rounded-lg mb-4 focus:ring-2 focus:ring-blue-500 touch-manipulation"
        >
          <option value="">— Sin especificar —</option>
          {Object.entries(TIPO_PEDIDO_PCP).map(([k, v]) => (
            <option key={k} value={v}>{v}</option>
          ))}
        </select>
        <div className="flex gap-3 justify-end mt-4">
          <button type="button" onClick={onCancel} className="px-5 py-3 min-h-[48px] text-base font-medium text-slate-600 hover:bg-slate-100 rounded-xl touch-manipulation">Cancelar</button>
          <button
            type="button"
            onClick={() => onConfirm({ destinoArea, tipoPedido: tipoPedido || undefined })}
            disabled={loading}
            className="px-5 py-3 min-h-[48px] text-base font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-50 touch-manipulation"
          >
            Aprobar
          </button>
        </div>
      </div>
    </div>
  );
}

function AdminDelegateModal({ estado, approversByEstado, onConfirm, onCancel, loading }) {
  const list = approversByEstado[estado] || [];
  const defaultOpt = list[0];
  const [selected, setSelected] = useState(defaultOpt ? { approverName: defaultOpt.name, liberacionTipo: defaultOpt.liberacionTipo } : null);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={onCancel}>
      <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl p-5 w-full sm:max-w-sm sm:mx-4 max-h-[90vh] overflow-y-auto border border-slate-200" onClick={(e) => e.stopPropagation()}>
        <p className="text-sm font-semibold text-slate-700 mb-3">Aprobar en nombre de (ej. vacaciones):</p>
        <select
          value={selected?.approverName || ''}
          onChange={(e) => {
            const opt = list.find((o) => o.name === e.target.value);
            if (opt) setSelected({ approverName: opt.name, liberacionTipo: opt.liberacionTipo });
          }}
          className="w-full px-4 py-3 text-base border border-slate-300 rounded-lg mb-4 focus:ring-2 focus:ring-blue-500 touch-manipulation"
        >
          {list.map((o) => (
            <option key={o.name} value={o.name}>{o.label}</option>
          ))}
        </select>
        <div className="flex gap-3 justify-end mt-4">
          <button type="button" onClick={onCancel} className="px-5 py-3 min-h-[48px] text-base font-medium text-slate-600 hover:bg-slate-100 rounded-xl touch-manipulation">Cancelar</button>
          <button
            type="button"
            onClick={() => selected && onConfirm(selected)}
            disabled={loading}
            className="px-5 py-3 min-h-[48px] text-base font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-50 touch-manipulation"
          >
            Aprobar
          </button>
        </div>
      </div>
    </div>
  );
}

export function BandejaView({
  pedidos,
  selectedPedido,
  setSelectedPedido,
  user,
  canApprove,
  canRollback,
  canRestoreRejected,
  executeAction,
  executeRollback,
  executeRestoreToZ001,
  updateSubEstado,
  updateSubEstadoPlanta,
  rollbackSubEstadoPlanta,
  loadData,
  updateComentariosPCP,
  updateEnlacesPCP,
  updateDestinoArea,
  executeSetStatus,
  approversByEstado = {},
  loading,
  syncing,
  refreshing
}) {
  const [search, setSearch] = useState('');
  const [showAdminDelegate, setShowAdminDelegate] = useState(false);
  const [showPcpEtiqueta, setShowPcpEtiqueta] = useState(false);
  const [pendingPcpOptions, setPendingPcpOptions] = useState(null);
  const [afterPcpShowDelegate, setAfterPcpShowDelegate] = useState(false);
  const [nuevoComentario, setNuevoComentario] = useState('');
  const [nuevoEnlaceTipo, setNuevoEnlaceTipo] = useState(Object.values(TIPO_ENLACE_PCP)[0]);
  const [nuevoEnlaceUrl, setNuevoEnlaceUrl] = useState('');
  const [nuevoEnlaceLabel, setNuevoEnlaceLabel] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [revertirState, setRevertirState] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const [filterTela, setFilterTela] = useState('');
  const [filterMercado, setFilterMercado] = useState('');
  const [filterEstado, setFilterEstado] = useState('');
  const [filterTipoPedido, setFilterTipoPedido] = useState(''); // '' | 'AL' | 'CL'
  const [filterPeriodo, setFilterPeriodo] = useState('todos');
  const [sortBy, setSortBy] = useState('ultimaModificacion-desc');
  const [tabLista, setTabLista] = useState('miBandeja');
  const [tabDetalle, setTabDetalle] = useState('posiciones');

  const showToast = (msg) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => { setToast(null); toastTimer.current = null; }, 2500);
  };

  const cod = (p) => p.CodPedido || p.codPedido;

  // Estado efectivo: órdenes modificadas = Z000 para flujo (backend v5.0)
  // 🆕 v5.12 — agrega LISTO_PARA_TINTO cuando Tej liberó y el pedido es AMBOS
  const necesitaReaprobacion = (p) => p && (p.AlertaCambio || p.ordenModificada);
  const estadoEfectivo = (p) => {
    if (!p) return undefined;
    if (p.AlertaCambio || p.ordenModificada) return ESTADOS.Z000;
    // 🆕 v5.12 — estado visual derivado para pedidos en tránsito Tej→Tinto
    const pendienteTinto = p.PendienteTinto === true
      || String(p.PendienteTinto || '').toUpperCase() === 'TRUE';
    if (pendienteTinto && (p.EstadoFlujo || p.estadoFlujo) === 'LIBERADO_TEJ') {
      return 'LISTO_PARA_TINTO';
    }
    return p?.estadoFlujo || p?.EstadoFlujo;
  };
  // Backend puede enviar "Z000" o "PENDIENTE_Z000"; el modal de etiqueta debe abrirse en ambos casos
  const isEstadoZ000 = (p) => {
    const e = estadoEfectivo(p);
    if (!e) return false;
    const s = String(e).trim().toUpperCase();
    return s === 'PENDIENTE_Z000' || s === 'Z000';
  };
  const isPendiente = (p) => {
    const e = estadoEfectivo(p);
    return e === ESTADOS.Z000 || e === ESTADOS.Z001 || e === ESTADOS.Z002 || e === ESTADOS.Z003
      || e === 'LISTO_PARA_TINTO'; // 🆕 v5.12 — también es "pendiente" para Tintorería
  };
  const isHistorico = (p) => {
    const e = p.estadoFlujo || p.EstadoFlujo;
    return e === ESTADOS.RECHAZADO || e === ESTADOS.LIBERADO || e === ESTADOS.LIBERADO_TEJ || e === ESTADOS.LIBERADO_TINT;
  };
  // Para TEJ/TINT: en Mi Bandeja solo ver pedidos destinados a su área (o Ambos). Sin asignar no se muestran.
  // 🆕 v5.12 — Tintorería también ve pedidos LISTO_PARA_TINTO aunque vengan de AMBOS con Tej ya liberado
  const matchesMyArea = (p) => {
    const dest = (p?.DestinoArea || p?.destinoArea || '').toUpperCase();
    // LISTO_PARA_TINTO siempre va a bandeja de Tintorería
    const pendienteTinto = p?.PendienteTinto === true
      || String(p?.PendienteTinto || '').toUpperCase() === 'TRUE';
    if (pendienteTinto && user?.liberacionTipo === 'TINT') return true;
    if (user?.liberacionTipo === 'TEJ') return dest === DESTINO_AREA.TEJ || dest === DESTINO_AREA.AMBOS;
    if (user?.liberacionTipo === 'TINT') return dest === DESTINO_AREA.TINT || dest === DESTINO_AREA.AMBOS;
    return true;
  };
  const getDestinoLabel = (p) => {
    const d = p?.DestinoArea || p?.destinoArea || '';
    if (!d) return 'Sin asignar';
    return DESTINO_LABELS[d.toUpperCase()] || d;
  };

  // Pedidos liberados que siguen en proceso (planta): siguen en bandeja hasta SubEstado FINALIZADO
  const isEnProceso = (p) => {
    const e = (p?.estadoFlujo || p?.EstadoFlujo || '').toString().trim().toUpperCase();
    if (e !== 'LIBERADO_TEJ' && e !== 'LIBERADO_TINT' && e !== 'LIBERADO') return false;
    const dest = (p?.DestinoArea || p?.destinoArea || '').toUpperCase();
    const subTej = (p?.SubEstadoTej ?? p?.subEstadoTej ?? '').toString().toUpperCase();
    const subTint = (p?.SubEstadoTint ?? p?.subEstadoTint ?? '').toString().toUpperCase();
    if (user?.liberacionTipo === 'TEJ') {
      if (dest !== DESTINO_AREA.TEJ && dest !== DESTINO_AREA.AMBOS) return false;
      return subTej !== 'FINALIZADO';
    }
    if (user?.liberacionTipo === 'TINT') {
      if (dest !== DESTINO_AREA.TINT && dest !== DESTINO_AREA.AMBOS) return false;
      if (dest === DESTINO_AREA.TINT) return subTint !== 'FINALIZADO';
      return subTej !== 'FINALIZADO' || subTint !== 'FINALIZADO';
    }
    if (user?.role === 'PCP' || user?.role === 'ADMIN') {
      if (dest === DESTINO_AREA.TEJ) return subTej !== 'FINALIZADO';
      if (dest === DESTINO_AREA.TINT) return subTint !== 'FINALIZADO';
      return subTej !== 'FINALIZADO' || subTint !== 'FINALIZADO';
    }
    return false;
  };
  const canSeeEnProceso = user && (user.liberacionTipo === 'TEJ' || user.liberacionTipo === 'TINT' || user.role === 'PCP' || user.role === 'ADMIN' || user.role === 'PLANTA');
  const destinoUpper = (p) => (p?.DestinoArea || p?.destinoArea || '').toUpperCase();
  const roleUpperBv = String(user?.role ?? '').toUpperCase();
  const ltUpperBv = String(user?.liberacionTipo ?? '').toUpperCase();
  const puedeAvanzarTEJ = (p) => {
    const d = destinoUpper(p);
    if (d !== DESTINO_AREA.TEJ && d !== DESTINO_AREA.AMBOS) return false;
    if (roleUpperBv === 'ADMIN' || roleUpperBv === 'PCP') return true;
    if (roleUpperBv === 'PLANTA') return true;
    if (ltUpperBv === 'TEJ') return true;
    return false;
  };
  const puedeAvanzarTINT = (p) => {
    const d = destinoUpper(p);
    if (d !== DESTINO_AREA.TINT && d !== DESTINO_AREA.AMBOS) return false;
    if (roleUpperBv === 'ADMIN' || roleUpperBv === 'PCP') return true;
    if (roleUpperBv === 'PLANTA') return true;
    if (ltUpperBv === 'TINT') return true;
    return false;
  };
  const destAmbos = (p) => (p?.DestinoArea || p?.destinoArea || '').toUpperCase() === DESTINO_AREA.AMBOS;
  const isTintWaitingTej = (p) => destAmbos(p) && (p?.SubEstadoTej ?? p?.subEstadoTej) !== 'FINALIZADO';

  const handleAvanzarPlanta = async (p, area, nuevoSubEstado) => {
    if (!updateSubEstadoPlanta || loading) return;
    const idUnico = (p.items && p.items[0]) ? (p.items[0].id_unico || p.items[0].idUnico) : cod(p);
    const res = await updateSubEstadoPlanta(idUnico, area, nuevoSubEstado, user?.name || 'Usuario');
    if (res?.success) {
      if (loadData) await loadData();
      showToast('Sub-estado actualizado');
    } else if (res?.error) {
      alert(res.error);
    }
  };
  const openRevertirPlanta = (p, area) => setRevertirState({ pedido: p, area });
  const handleRevertirPlantaConfirm = async (motivo) => {
    if (!revertirState || !rollbackSubEstadoPlanta || loading) return;
    const p = revertirState.pedido;
    const idUnico = (p.items && p.items[0]) ? (p.items[0].id_unico || p.items[0].idUnico) : cod(p);
    const res = await rollbackSubEstadoPlanta(idUnico, revertirState.area, motivo, user?.name || 'Usuario');
    setRevertirState(null);
    if (res?.success) {
      if (loadData) await loadData();
      showToast('Sub-estado revertido');
    }
  };

  let listSource = [];
  if (tabLista === 'miBandeja') listSource = pedidos.filter((p) => isPendiente(p) && canApprove(p) && matchesMyArea(p));
  else if (tabLista === 'enProceso') listSource = pedidos.filter(isEnProceso);
  else if (tabLista === 'pendienteTodos') listSource = pedidos.filter(isPendiente);
  else if (tabLista === 'aprobadosPorMi') listSource = pedidos.filter(canRollback);
  else listSource = pedidos.filter(isHistorico);

  if (tabLista === 'pendienteTodos' && filterEstado) {
    listSource = listSource.filter((p) => estadoEfectivo(p) === filterEstado);
  }
  if (search.trim()) {
    const q = search.trim().toLowerCase();
    listSource = listSource.filter((p) => {
      const codPedido = (cod(p) || '').toLowerCase();
      const cliente = (p.NombreCliente || p.cliente || '').toLowerCase();
      const matchOrden = codPedido.includes(q);
      const matchCliente = cliente.includes(q);
      const matchArticulo = (p.items || []).some(
        (it) =>
          (it.CodArticulo || it.codArticulo || '').toLowerCase().includes(q) ||
          (it.DesArticulo || it.desArticulo || '').toLowerCase().includes(q) ||
          (it.NombreColor || it.nombreColor || '').toLowerCase().includes(q)
      );
      return matchOrden || matchCliente || matchArticulo;
    });
  }
  if (filterTela) listSource = listSource.filter((p) => (p.TipoTela || p.tipoTela) === filterTela);
  if (filterMercado) listSource = listSource.filter((p) => (p.TipoMercado || p.tipoMercado) === filterMercado);
  // Filtro por tipo AL / CL (prefijo del código de pedido)
  if (filterTipoPedido) {
    const pref = filterTipoPedido.toUpperCase();
    listSource = listSource.filter((p) => {
      const c = String(cod(p) || '').toUpperCase();
      return c.startsWith(pref);
    });
  }
  // Filtro por periodo: mes actual (default), esta semana, o todos
  listSource = filtrarPorPeriodo(listSource, filterPeriodo);

  listSource = sortPedidos(listSource, sortBy);

  let baseMiBandeja = pedidos.filter((p) => isPendiente(p) && canApprove(p) && matchesMyArea(p));
  if (filterTipoPedido) {
    const pref = filterTipoPedido.toUpperCase();
    baseMiBandeja = baseMiBandeja.filter((p) => String(cod(p) || '').toUpperCase().startsWith(pref));
  }
  const miBandejaCount = filtrarPorPeriodo(baseMiBandeja, filterPeriodo).length;
  const enProcesoCount = canSeeEnProceso ? pedidos.filter(isEnProceso).length : 0;

  return (
    <div className="relative grid grid-cols-1 lg:grid-cols-3 gap-3 h-[calc(100vh-140px)] md:h-[calc(100vh-160px)] min-h-[400px] lg:min-h-[520px]">
      {toast && (
        <div className="fixed bottom-20 md:bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-emerald-600 text-white text-sm font-medium rounded-lg shadow-lg">{toast}</div>
      )}
      {revertirState && (
        <RevertirModal onConfirm={handleRevertirPlantaConfirm} onCancel={() => setRevertirState(null)} loading={loading} />
      )}
      {/* Lista - oculta en móvil cuando hay pedido seleccionado */}
      <div className={`bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden shadow-sm lg:col-span-1 ${selectedPedido ? 'hidden lg:flex' : ''}`}>
        <div className="p-1.5 md:p-2 bg-slate-50 border-b space-y-1.5">
          <div className="relative">
            <Search className="absolute left-2 top-1.5 text-slate-400" size={12} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por orden, cliente o artículo..."
              className="w-full pl-7 py-1 text-sm border border-slate-300 rounded focus:border-blue-500 outline-none bg-white"
            />
          </div>
          <div className="flex flex-wrap gap-1 text-[11px]">
            <select value={filterTela} onChange={(e) => setFilterTela(e.target.value)} className="flex-1 px-1.5 py-1 border border-slate-300 rounded text-slate-600 bg-white">
              <option value="">Tela</option>
              <option value="A">Tela Acabada</option>
              <option value="H">Hilo</option>
            </select>
            <select value={filterMercado} onChange={(e) => setFilterMercado(e.target.value)} className="flex-1 px-1.5 py-1 border border-slate-300 rounded text-slate-600 bg-white">
              <option value="">Mercado</option>
              <option value="L">Local</option>
              <option value="E">Export</option>
              <option value="F">Futura</option>
            </select>
            <select value={filterTipoPedido} onChange={(e) => setFilterTipoPedido(e.target.value)} className="flex-1 px-1.5 py-1 border border-slate-300 rounded text-slate-600 bg-white" title="Tipo de pedido (prefijo)">
              <option value="">Todos</option>
              <option value="AL">AL</option>
              <option value="CL">CL</option>
            </select>
            {tabLista === 'pendienteTodos' && (
              <select value={filterEstado} onChange={(e) => setFilterEstado(e.target.value)} className="flex-1 px-1.5 py-1 border border-amber-300 rounded text-amber-800 bg-amber-50 font-medium" title="Filtrar por nivel para ver cuellos de botella">
                <option value="">Estado</option>
                <option value={ESTADOS.Z000}>Z000</option>
                <option value={ESTADOS.Z001}>Z001</option>
                <option value={ESTADOS.Z002}>Z002</option>
                <option value={ESTADOS.Z003}>Z003</option>
                <option value="LISTO_PARA_TINTO">Listo p/ Tinto</option>{/* 🆕 v5.12 */}
              </select>
            )}
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="flex-1 min-w-0 px-1.5 py-1 border border-slate-300 rounded text-slate-600 bg-white" title="Ordenar lista">
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <select value={filterPeriodo} onChange={(e) => setFilterPeriodo(e.target.value)} className="flex-1 min-w-0 px-1.5 py-1 border border-slate-300 rounded text-slate-600 bg-white font-medium" title="Período">
              <option value="todos">Todos</option>
              <option value="mes">Este mes</option>
              <option value="semana">Esta semana</option>
            </select>
          </div>
          <div className={`grid gap-0.5 text-[10px] font-bold ${canSeeEnProceso ? 'grid-cols-5' : 'grid-cols-4'}`}>
            <button type="button" onClick={() => setTabLista('miBandeja')} className={`py-1.5 sm:py-1 rounded transition-all touch-manipulation min-h-[40px] sm:min-h-0 ${tabLista === 'miBandeja' ? 'bg-blue-600 text-white shadow' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'}`} title="Pendientes que yo puedo aprobar">
              Mi Bandeja {miBandejaCount > 0 && <span className="ml-0.5 bg-red-500 text-white px-1 rounded-full">{miBandejaCount}</span>}
            </button>
            {canSeeEnProceso && (
              <button type="button" onClick={() => setTabLista('enProceso')} className={`py-1.5 sm:py-1 rounded transition-all touch-manipulation min-h-[40px] sm:min-h-0 ${tabLista === 'enProceso' ? 'bg-blue-600 text-white shadow' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'}`} title="Liberados, aún en proceso en planta">
                En proceso {enProcesoCount > 0 && <span className="ml-0.5 bg-amber-500 text-white px-1 rounded-full">{enProcesoCount}</span>}
              </button>
            )}
            <button type="button" onClick={() => setTabLista('pendienteTodos')} className={`py-1.5 sm:py-1 rounded transition-all touch-manipulation min-h-[40px] sm:min-h-0 ${tabLista === 'pendienteTodos' ? 'bg-blue-600 text-white shadow' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'}`} title="Todos los pendientes">
              Pend. Todos
            </button>
            <button type="button" onClick={() => setTabLista('aprobadosPorMi')} className={`py-1.5 sm:py-1 rounded transition-all touch-manipulation min-h-[40px] sm:min-h-0 ${tabLista === 'aprobadosPorMi' ? 'bg-blue-600 text-white shadow' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'}`} title="Aprobados por mí">
              Aprob. mí
            </button>
            <button type="button" onClick={() => setTabLista('historico')} className={`py-1.5 sm:py-1 rounded transition-all touch-manipulation min-h-[40px] sm:min-h-0 ${tabLista === 'historico' ? 'bg-blue-600 text-white shadow' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'}`}>
              Histórico
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto min-h-0">
          {listSource.map((p) => {
            const selected = selectedPedido && cod(selectedPedido) === cod(p);
            const esListoPT = estadoEfectivo(p) === 'LISTO_PARA_TINTO';
            const enProceso = tabLista === 'enProceso' && isEnProceso(p);
            const dest = (p?.DestinoArea || p?.destinoArea || '').toUpperCase();
            const nextTej = enProceso ? getNextStepAndLabel(p, 'TEJ') : null;
            const nextTint = enProceso ? getNextStepAndLabel(p, 'TINT') : null;
            const showTintBtn = dest !== DESTINO_AREA.AMBOS || (p?.SubEstadoTej ?? p?.subEstadoTej) === 'FINALIZADO';

            if (enProceso) {
              return (
                <div
                  key={cod(p)}
                  onClick={() => setSelectedPedido(p)}
                  className={`list-item py-2 px-2.5 border-b border-slate-100 cursor-pointer transition-colors hover:bg-slate-50 flex flex-col gap-1.5 min-h-0 ${selected ? 'bg-blue-50 border-l-4 border-l-blue-600' : ''}`}
                >
                  <div className="flex justify-between items-center gap-1">
                    <span className="font-bold text-[11px] text-slate-800 truncate">{cod(p)}</span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">En proceso</span>
                  </div>
                  <p className="text-[11px] text-slate-600 truncate">{p.NombreCliente || p.cliente || '—'}</p>
                  <span className="text-[10px] text-slate-500">Para: {getDestinoLabel(p)} · {(p.totalMetros ?? 0).toLocaleString()} m</span>
                  {dest === DESTINO_AREA.TEJ && (
                    <>
                      <ProgressBar steps={SUB_ESTADOS_TEJ} labels={LABELS_TEJ} currentIndex={getCurrentIndex(p, 'TEJ')} color={COLOR_TEJ} variant="mini" />
                      {puedeAvanzarTEJ(p) && nextTej && (
                        <button type="button" onClick={(e) => { e.stopPropagation(); handleAvanzarPlanta(p, 'TEJ', nextTej.step); }} disabled={loading}
                          className="w-full text-sm font-bold py-2.5 rounded-lg border-2 min-h-[44px]" style={{ borderColor: COLOR_TEJ, color: COLOR_TEJ, backgroundColor: `${COLOR_TEJ}18` }}>Siguiente → {nextTej.label}</button>
                      )}
                    </>
                  )}
                  {dest === DESTINO_AREA.TINT && (
                    <>
                      <ProgressBar steps={SUB_ESTADOS_TINT} labels={LABELS_TINT} currentIndex={getCurrentIndex(p, 'TINT')} color={COLOR_TINT} variant="mini" />
                      {puedeAvanzarTINT(p) && nextTint && (
                        <button type="button" onClick={(e) => { e.stopPropagation(); handleAvanzarPlanta(p, 'TINT', nextTint.step); }} disabled={loading}
                          className="w-full text-sm font-bold py-2.5 rounded-lg border-2 min-h-[44px]" style={{ borderColor: COLOR_TINT, color: COLOR_TINT, backgroundColor: `${COLOR_TINT}18` }}>Siguiente → {nextTint.label}</button>
                      )}
                    </>
                  )}
                  {dest === DESTINO_AREA.AMBOS && (
                    <>
                      {showTintBtn ? (
                        <>
                          <ProgressBar steps={SUB_ESTADOS_TINT} labels={LABELS_TINT} currentIndex={getCurrentIndex(p, 'TINT')} color={COLOR_TINT} variant="mini" />
                          {puedeAvanzarTINT(p) && nextTint && (
                            <button type="button" onClick={(e) => { e.stopPropagation(); handleAvanzarPlanta(p, 'TINT', nextTint.step); }} disabled={loading}
                              className="w-full text-sm font-bold py-2.5 rounded-lg border-2 min-h-[44px]" style={{ borderColor: COLOR_TINT, color: COLOR_TINT, backgroundColor: `${COLOR_TINT}18` }}>Siguiente → {nextTint.label}</button>
                          )}
                        </>
                      ) : (
                        <>
                          <ProgressBar steps={SUB_ESTADOS_TEJ} labels={LABELS_TEJ} currentIndex={getCurrentIndex(p, 'TEJ')} color={COLOR_TEJ} variant="mini" />
                          {puedeAvanzarTEJ(p) && nextTej && (
                            <button type="button" onClick={(e) => { e.stopPropagation(); handleAvanzarPlanta(p, 'TEJ', nextTej.step); }} disabled={loading}
                              className="w-full text-sm font-bold py-2.5 rounded-lg border-2 min-h-[44px]" style={{ borderColor: COLOR_TEJ, color: COLOR_TEJ, backgroundColor: `${COLOR_TEJ}18` }}>Siguiente → {nextTej.label}</button>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              );
            }

            return (
              <div
                key={cod(p)}
                onClick={() => setSelectedPedido(p)}
                className={`list-item py-1.5 px-2.5 border-b border-slate-100 cursor-pointer transition-colors hover:bg-slate-50 active:bg-slate-100 touch-manipulation flex flex-col justify-center min-h-[52px]
                  ${selected ? 'bg-blue-50 border-l-4 border-l-blue-600' : ''}
                  ${necesitaReaprobacion(p) ? 'bg-orange-50/80 border-l-4 border-l-orange-500' : ''}
                  ${esListoPT && !selected ? 'bg-orange-50/60 border-l-4 border-l-orange-400' : ''}`}
              >
                <div className="flex justify-between items-center gap-1">
                  <span className="font-bold text-[11px] text-slate-800 truncate flex-1 min-w-0">{cod(p)}</span>
                  {necesitaReaprobacion(p) && <Badge variant="modificada" label="MODIFICADA" />}
                  {esListoPT
                    ? <span className="text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ color: '#ea580c', background: '#fff7ed', border: '1px solid #fed7aa' }}>LISTO P/ TINTO</span>
                    : <Badge status={estadoEfectivo(p)} label={necesitaReaprobacion(p) ? 'Z000 Modificada' : undefined} />
                  }
                </div>
                <p className="text-[11px] text-slate-600 truncate leading-tight">{p.NombreCliente || p.cliente || '—'}</p>
                <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                  <span className={`text-[10px] px-1.5 py-0.5 rounded ${(p.DestinoArea || p.destinoArea) ? 'bg-slate-100 text-slate-600' : 'bg-amber-100 text-amber-800'}`} title="Destino del pedido">
                    Para: {getDestinoLabel(p)}
                  </span>
                  <div className="flex gap-0.5 shrink-0">
                    <Badge variant="blue" label={getTipoTelaLabel(p.TipoTela || p.tipoTela).split(' ')[0]} />
                    <Badge variant="green" label={getTipoMercadoLabel(p.TipoMercado || p.tipoMercado)[0]} />
                  </div>
                  <span className="font-bold text-blue-700 text-[11px] ml-auto">{(p.totalMetros ?? p.metros ?? 0).toLocaleString()} m</span>
                </div>
              </div>
            );
          })}
        </div>
        <div className="bg-slate-100 text-[10px] text-center py-1 border-t flex items-center justify-center gap-2">
          {(syncing || refreshing) ? (
            <span className="flex items-center gap-1 text-red-600 font-bold"><span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" /> Sincronizando...</span>
          ) : (
            <span className="flex items-center gap-1 text-emerald-600 font-bold"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Actualizado {new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}</span>
          )}
        </div>
      </div>

      {/* Panel detalle - en móvil se muestra cuando hay pedido seleccionado */}
      <div className={`lg:col-span-2 bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden shadow-sm min-h-0 h-full ${!selectedPedido ? 'hidden lg:flex' : ''}`}>
        {selectedPedido ? (
          <>
            {/* Botón Volver en móvil */}
            <div className="lg:hidden flex-shrink-0 border-b border-slate-200 bg-slate-50">
              <button type="button" onClick={() => setSelectedPedido(null)} className="w-full flex items-center gap-2 px-4 py-3 text-slate-700 font-medium hover:bg-slate-100 active:bg-slate-200 touch-manipulation min-h-[48px]">
                <ArrowLeft size={20} /> Volver a la lista
              </button>
            </div>
            {/* Header detalle - compacto para más espacio */}
            <div className="p-2.5 md:p-3 border-b border-slate-200 bg-white flex-shrink-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h1 className="text-base md:text-lg font-bold text-slate-800 truncate">{cod(selectedPedido)}</h1>
                    {necesitaReaprobacion(selectedPedido) && <Badge variant="modificada" label="ORDEN MODIFICADA" />}
                    {/* 🆕 v5.12 — badge naranja en header del detalle */}
                    {estadoEfectivo(selectedPedido) === 'LISTO_PARA_TINTO'
                      ? <span className="text-xs font-bold px-2 py-0.5 rounded" style={{ color: '#ea580c', background: '#fff7ed', border: '1px solid #fed7aa' }}>🎨 LISTO P/ TINTO</span>
                      : <Badge status={estadoEfectivo(selectedPedido)} label={necesitaReaprobacion(selectedPedido) ? 'Z000 - Viene de modificación' : undefined} />
                    }
                    <Badge variant="blue" label={getTipoTelaLabel(selectedPedido.TipoTela || selectedPedido.tipoTela).split(' ')[0]} />
                    <Badge variant="green" label={getTipoMercadoLabel(selectedPedido.TipoMercado || selectedPedido.tipoMercado)} />
                    <span className={`text-xs px-2 py-0.5 rounded ${(selectedPedido.DestinoArea || selectedPedido.destinoArea) ? 'text-slate-600 bg-slate-100' : 'text-amber-800 bg-amber-100'}`}>
                      Para: {getDestinoLabel(selectedPedido)}
                    </span>
                    {(user?.role === 'PCP' || user?.role === 'ADMIN') && updateDestinoArea && (
                      <select
                        value={(selectedPedido.DestinoArea || selectedPedido.destinoArea) || ''}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v) updateDestinoArea(selectedPedido, v);
                        }}
                        disabled={syncing}
                        className="text-[10px] border border-slate-300 rounded px-1.5 py-0.5 bg-white disabled:opacity-60"
                        title="Editar destino del pedido"
                      >
                        <option value="">— Editar —</option>
                        {Object.entries(DESTINO_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>{label}</option>
                        ))}
                      </select>
                    )}
                    {(selectedPedido.TipoPedidoPCP || selectedPedido.tipoPedidoPCP) && (
                      <span className="text-xs text-amber-700 bg-amber-100 px-2 py-0.5 rounded truncate max-w-[180px]" title={selectedPedido.TipoPedidoPCP || selectedPedido.tipoPedidoPCP}>
                        {selectedPedido.TipoPedidoPCP || selectedPedido.tipoPedidoPCP}
                      </span>
                    )}
                  </div>
                  <p className="text-sm md:text-base text-blue-700 font-medium truncate">{selectedPedido.NombreCliente || selectedPedido.cliente}</p>
                  <p className="text-[11px] text-slate-500">Cod: {selectedPedido.CodCliente || selectedPedido.codCliente || '—'} · {selectedPedido.NombreVendedor || selectedPedido.nombreVendedor || '—'}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{selectedPedido.Fecha || selectedPedido.fechaProg || '—'} {selectedPedido.Hora || selectedPedido.hora || ''} · {(selectedPedido.items || []).length} ítems</p>
                </div>
                <div className="flex flex-col items-end shrink-0">
                  <p className="text-xl md:text-2xl font-bold text-slate-800">{(selectedPedido.totalMetros ?? selectedPedido.metros ?? 0).toLocaleString()} m</p>
                  {(selectedPedido.totalValor ?? 0) > 0 && <p className="text-sm font-bold text-green-600">S/ {(selectedPedido.totalValor ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}</p>}
                </div>
              </div>
              {necesitaReaprobacion(selectedPedido) && (
                <div className="mt-2 p-2.5 bg-orange-100 border-l-4 border-orange-500 rounded-r text-sm font-bold text-orange-900">
                  ⚠️ VIENE DE UNA MODIFICACIÓN — Salió de los estados de aprobación y vuelve a Z000. Sol debe re-aprobarlo para que entre al flujo.
                </div>
              )}
              {/* 🆕 v5.12 — banner informativo para LISTO_PARA_TINTO */}
              {estadoEfectivo(selectedPedido) === 'LISTO_PARA_TINTO' && (
                <div className="mt-2 p-2.5 bg-orange-50 border-l-4 border-orange-400 rounded-r text-sm font-bold text-orange-800">
                  🎨 Tejeduría liberó este pedido. Tela lista para ingreso a Tintorería — confirmar recepción para iniciar acabado.
                </div>
              )}
              {(selectedPedido.ObservacionPedido || selectedPedido.observacionPedido) && (
                <div className="mt-2 p-2 bg-yellow-50 border-l-4 border-yellow-400 rounded-r text-xs text-amber-800">
                  <strong>Obs:</strong> {selectedPedido.ObservacionPedido || selectedPedido.observacionPedido}
                </div>
              )}
            </div>

            {/* Bloque En proceso: pipelines + Avanzar / Revertir (mismo espacio que en Planta) */}
            {selectedPedido && isEnProceso(selectedPedido) && updateSubEstadoPlanta && (
              <div className="px-2.5 md:px-3 pb-3 space-y-4 border-b border-slate-200">
                <p className="text-sm font-bold text-slate-700 uppercase tracking-wide">Estado en planta</p>
                {((selectedPedido?.DestinoArea || selectedPedido?.destinoArea || '').toUpperCase() === DESTINO_AREA.TEJ || destAmbos(selectedPedido)) && (
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
                    <h3 className="text-sm font-bold text-slate-700 mb-3">🧵 Tejeduría</h3>
                    <ProgressBar steps={SUB_ESTADOS_TEJ} labels={LABELS_TEJ} currentIndex={getCurrentIndex(selectedPedido, 'TEJ')} color={COLOR_TEJ} variant="large" />
                    {puedeAvanzarTEJ(selectedPedido) && getNextStepAndLabel(selectedPedido, 'TEJ') && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" onClick={() => handleAvanzarPlanta(selectedPedido, 'TEJ', getNextStepAndLabel(selectedPedido, 'TEJ').step)} disabled={loading}
                          className="px-4 py-3 font-bold rounded-lg text-base text-white min-h-[48px]" style={{ backgroundColor: COLOR_TEJ }}>Siguiente → {getNextStepAndLabel(selectedPedido, 'TEJ').label}</button>
                        <button type="button" onClick={() => openRevertirPlanta(selectedPedido, 'TEJ')} disabled={loading}
                          className="px-4 py-3 text-sm font-medium text-slate-500 bg-slate-100 rounded-lg hover:bg-red-50 hover:text-red-700 border border-transparent hover:border-red-200 min-h-[48px]">← Revertir</button>
                      </div>
                    )}
                  </div>
                )}
                {((selectedPedido?.DestinoArea || selectedPedido?.destinoArea || '').toUpperCase() === DESTINO_AREA.TINT || destAmbos(selectedPedido)) && (
                  <div className={`rounded-xl border p-4 ${isTintWaitingTej(selectedPedido) ? 'border-dashed border-slate-300 bg-slate-50' : 'border-slate-200 bg-slate-50/50'}`}>
                    <h3 className="text-sm font-bold text-slate-700 mb-3">🎨 Tintorería {isTintWaitingTej(selectedPedido) && <span className="font-normal text-slate-500">(esperando TEJ)</span>}</h3>
                    {destAmbos(selectedPedido) && isTintWaitingTej(selectedPedido) ? (
                      <>
                        <ProgressBar steps={SUB_ESTADOS_TEJ} labels={LABELS_TEJ} currentIndex={getCurrentIndex(selectedPedido, 'TEJ')} color={COLOR_TEJ} variant="large" ghost />
                        <p className="mt-2 py-2 px-2 rounded bg-slate-100 border border-dashed border-slate-300 text-xs text-slate-600 text-center">Esperando que TEJ finalice</p>
                      </>
                    ) : (
                      <>
                        <ProgressBar steps={SUB_ESTADOS_TINT} labels={LABELS_TINT} currentIndex={getCurrentIndex(selectedPedido, 'TINT')} color={COLOR_TINT} variant="large" />
                        {puedeAvanzarTINT(selectedPedido) && getNextStepAndLabel(selectedPedido, 'TINT') && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button type="button" onClick={() => handleAvanzarPlanta(selectedPedido, 'TINT', getNextStepAndLabel(selectedPedido, 'TINT').step)} disabled={loading}
                              className="px-4 py-3 font-bold rounded-lg text-base text-white min-h-[48px]" style={{ backgroundColor: COLOR_TINT }}>Siguiente → {getNextStepAndLabel(selectedPedido, 'TINT').label}</button>
                            <button type="button" onClick={() => openRevertirPlanta(selectedPedido, 'TINT')} disabled={loading}
                              className="px-4 py-3 text-sm font-medium text-slate-500 bg-slate-100 rounded-lg hover:bg-red-50 hover:text-red-700 border border-transparent hover:border-red-200 min-h-[48px]">← Revertir</button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Tabs Posiciones | Detalles Técnicos | Historial */}
            <div className="flex border-b border-slate-200 bg-white px-2 flex-shrink-0 overflow-x-auto">
              <button type="button" onClick={() => setTabDetalle('posiciones')} className={`flex-1 min-w-0 px-2 md:px-3 py-2 text-xs md:text-sm font-medium border-b-2 transition-colors flex items-center justify-center gap-1 touch-manipulation whitespace-nowrap ${tabDetalle === 'posiciones' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:bg-slate-50'}`}>
                <List size={14} /> Posiciones
              </button>
              <button type="button" onClick={() => setTabDetalle('tecnico')} className={`flex-1 min-w-0 px-2 md:px-3 py-2 text-xs md:text-sm font-medium border-b-2 transition-colors flex items-center justify-center gap-1 touch-manipulation whitespace-nowrap ${tabDetalle === 'tecnico' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:bg-slate-50'}`}>
                <Settings size={14} /> Técnico
              </button>
              <button type="button" onClick={() => setTabDetalle('historial')} className={`flex-1 min-w-0 px-2 md:px-3 py-2 text-xs md:text-sm font-medium border-b-2 transition-colors flex items-center justify-center gap-1 touch-manipulation whitespace-nowrap ${tabDetalle === 'historial' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:bg-slate-50'}`}>
                <Clock size={14} /> Historial
              </button>
              <button type="button" onClick={() => setTabDetalle('pcp')} className={`flex-1 min-w-0 px-2 md:px-3 py-2 text-xs md:text-sm font-medium border-b-2 transition-colors flex items-center justify-center gap-1 touch-manipulation whitespace-nowrap ${tabDetalle === 'pcp' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:bg-slate-50'}`}>
                <MessageSquare size={14} /> Comentarios
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2 md:p-3 flex flex-col overscroll-contain" style={{ WebkitOverflowScrolling: 'touch' }}>
              {tabDetalle === 'posiciones' && (
                <div className="bg-white rounded border border-slate-200 overflow-hidden shadow-sm flex-1 min-h-[250px] shrink-0 flex flex-col">
                  {/* Vista móvil: cards en vez de tabla - scrollable */}
                  <div className="lg:hidden space-y-3 pb-4">
                    {(selectedPedido.items || []).map((item, idx) => (
                      <div key={item.id_unico || idx} className="p-4 rounded-lg border border-slate-200 bg-slate-50/50">
                        <div className="flex justify-between items-start mb-2">
                          <span className="font-mono text-slate-500 text-xs">#{item.Item}</span>
                          <span className="font-bold text-blue-700">{Number(item.Metros || 0).toLocaleString()} m</span>
                        </div>
                        <div className="font-medium text-slate-800">{item.CodArticulo}</div>
                        <div className="text-sm text-blue-700">{item.NombreColor}</div>
                        <div className="text-xs text-slate-500 mt-1">{item.DesArticulo}</div>
                        <div className="flex gap-2 mt-2 text-xs">
                          <span className="px-1.5 py-0.5 bg-slate-200 rounded">{item.Combinacion}</span>
                          <span>{item.CodAcabado}</span>
                          <span>{item.Ancho}</span>
                          {item.Valor > 0 && <span className="font-bold text-green-600 ml-auto">S/ {Number(item.Valor).toLocaleString('es-PE', { minimumFractionDigits: 2 })}</span>}
                        </div>
                      </div>
                    ))}
                    {selectedPedido.items?.length > 0 && (
                      <div className="p-3 bg-slate-100 rounded-lg font-bold flex justify-between text-slate-800">
                        <span>TOTAL</span>
                        <span>{(selectedPedido.totalMetros ?? 0).toLocaleString()} m · {((selectedPedido.totalValor ?? 0) > 0 ? 'S/ ' + (selectedPedido.totalValor ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2 }) : '-')}</span>
                      </div>
                    )}
                  </div>
                  {/* Vista desktop: tabla */}
                  <div className="hidden lg:block overflow-auto flex-1 min-h-0">
                    <table className="w-full text-sm min-w-[700px]">
                      <thead className="bg-slate-50 text-slate-600 font-medium text-[10px] uppercase sticky top-0 z-[1]">
                        <tr>
                          <th className="py-1 px-1.5 text-left">Item</th>
                          <th className="py-1 px-1.5 text-left">Artículo</th>
                          <th className="py-1 px-1.5 text-left">Color</th>
                          <th className="py-1 px-1 text-center">C/B</th>
                          <th className="py-1 px-1 text-center">Acab.</th>
                          <th className="py-1 px-1 text-center">Ancho</th>
                          <th className="py-1 px-1.5 text-right">Metros</th>
                          <th className="py-1 px-1 text-right">Precio</th>
                          <th className="py-1 px-1.5 text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(selectedPedido.items || []).map((item, idx) => (
                          <tr key={item.id_unico || idx} className="hover:bg-blue-50/50">
                            <td className="py-1 px-1.5 font-mono text-slate-500 text-[11px]">#{item.Item}</td>
                            <td className="py-1 px-1.5 max-w-[140px]">
                              <div className="font-medium text-slate-800 text-xs truncate" title={item.CodArticulo}>{item.CodArticulo}</div>
                              <div className="text-[10px] text-slate-500 truncate" title={item.DesArticulo}>{item.DesArticulo}</div>
                            </td>
                            <td className="py-1 px-1.5 max-w-[100px]">
                              <div className="font-medium text-blue-700 text-[11px] truncate">{item.NombreColor}</div>
                              <div className="text-[10px] text-slate-500 font-mono truncate">{item.CodColorLargo}</div>
                            </td>
                            <td className="py-1 px-1 text-center"><span className="px-1 py-0.5 bg-slate-100 rounded text-[10px] font-mono">{item.Combinacion}</span></td>
                            <td className="py-1 px-1 text-center text-slate-600 text-[10px] font-mono">{item.CodAcabado}</td>
                            <td className="py-1 px-1 text-center text-slate-600 text-[11px]">{item.Ancho}</td>
                            <td className="py-1 px-1.5 text-right font-bold text-slate-800 text-xs">{Number(item.Metros || 0).toLocaleString()}</td>
                            <td className="py-1 px-1 text-right text-slate-600 text-[11px]">
                              {item.Precio > 0 ? Number(item.Precio).toFixed(2) : '-'}
                              {(!item.Precio || item.Precio === 0) && <span className="text-amber-500" title="Precio no definido">⚠</span>}
                            </td>
                            <td className="py-1 px-1.5 text-right font-bold text-green-600 text-[11px]">{item.Valor > 0 ? Number(item.Valor).toLocaleString('es-PE', { minimumFractionDigits: 2 }) : '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-50 font-bold sticky bottom-0">
                        <tr>
                          <td colSpan={6} className="py-1 px-1.5 text-right uppercase text-[10px] text-slate-600">TOTAL:</td>
                          <td className="py-1 px-1.5 text-right text-blue-700 text-xs">{(selectedPedido.totalMetros ?? 0).toLocaleString()} m</td>
                          <td className="py-1 px-1"></td>
                          <td className="py-1 px-1.5 text-right text-green-600 text-xs">
                            {(selectedPedido.totalValor ?? 0) > 0 ? 'S/ ' + (selectedPedido.totalValor ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2 }) : '-'}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {tabDetalle === 'tecnico' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {(selectedPedido.items || []).map((item, idx) => (
                    <div key={item.id_unico || idx} className="bg-white p-4 rounded border border-slate-200 shadow-sm">
                      <h4 className="font-bold text-slate-800 mb-3">Item #{item.Item} – {item.CodArticulo}</h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between"><span className="text-slate-500">Color:</span><span className="font-medium text-blue-700">{item.NombreColor} ({item.CodColorLargo})</span></div>
                        <div className="flex justify-between"><span className="text-slate-500">Metros:</span><span className="font-bold text-blue-600">{Number(item.Metros || 0).toLocaleString()} m</span></div>
                        <div className="flex justify-between"><span className="text-slate-500">Acabado:</span><span className="font-medium">{item.CodAcabado}</span></div>
                        <div className="flex justify-between"><span className="text-slate-500">Ancho:</span><span>{item.Ancho}</span></div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {tabDetalle === 'historial' && (
                <div className="space-y-4 pl-2">
                  {selectedPedido.timeline && Array.isArray(selectedPedido.timeline) && selectedPedido.timeline.length > 0 ? (
                    selectedPedido.timeline.map((ev, i) => (
                      <div key={i} className="relative pl-6 border-l-2 border-slate-200 pb-2">
                        <div className="absolute -left-[5px] top-0 w-2.5 h-2.5 rounded-full bg-blue-500 ring-4 ring-white" />
                        <div className="text-sm font-bold text-slate-800">{ev.accion}</div>
                        <div className="text-xs text-slate-500">{ev.user} · {ev.fecha} {ev.hora}</div>
                        {ev.comment && <div className="mt-2 bg-amber-50 text-amber-800 text-xs p-2 rounded border border-amber-200">{ev.comment}</div>}
                      </div>
                    ))
                  ) : (
                    <p className="text-slate-500 text-sm">Sin eventos aún.</p>
                  )}
                </div>
              )}

              {tabDetalle === 'pcp' && (
                <div className="space-y-6">
                  <p className="text-xs text-slate-600">Todos pueden comentar, preguntar y responder. Enlaces a ficha técnica o CAD (Drive/Dropbox).</p>
                  {/* Comentarios: todos pueden ver y escribir; responder entre sí */}
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
                    <h4 className="text-sm font-bold text-slate-700 mb-2 flex items-center gap-2">
                      <MessageSquare size={16} /> Comentarios y preguntas
                    </h4>
                    <ul className="space-y-2 mb-4 max-h-56 overflow-y-auto">
                      {(selectedPedido.ComentariosPCP || selectedPedido.comentariosPCP || []).length === 0 ? (
                        <li className="text-slate-500 text-sm">Sin comentarios aún. ¡Sé el primero!</li>
                      ) : (
                        (selectedPedido.ComentariosPCP || selectedPedido.comentariosPCP || []).map((c, i) => (
                          <li key={i} className="text-sm bg-white p-3 rounded border border-slate-200">
                            {c.enRespuestaA && (
                              <div className="text-xs text-slate-500 mb-1.5 pl-2 border-l-2 border-blue-200">↳ En respuesta a: {c.enRespuestaA}</div>
                            )}
                            <div className="text-slate-800">{c.texto || c.comentario}</div>
                            <div className="flex items-center justify-between gap-2 mt-1.5 flex-wrap">
                              <span className="text-xs text-slate-500">{c.user || c.usuario} · {c.fecha || ''} {c.hora || ''}</span>
                              <button
                                type="button"
                                onClick={() => setReplyingTo({ user: c.user || c.usuario, texto: (c.texto || c.comentario || '').slice(0, 60) + ((c.texto || c.comentario || '').length > 60 ? '…' : ''), index: i })}
                                className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                              >
                                Responder
                              </button>
                            </div>
                          </li>
                        ))
                      )}
                    </ul>
                    {replyingTo && (
                      <div className="mb-2 py-2 px-3 bg-blue-50 rounded-lg border border-blue-200 text-xs text-slate-600">
                        Respondiendo a <strong>{replyingTo.user}</strong>: “{replyingTo.texto}”
                        <button type="button" onClick={() => setReplyingTo(null)} className="ml-2 text-blue-600 hover:underline">Cancelar</button>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={nuevoComentario}
                        onChange={(e) => setNuevoComentario(e.target.value)}
                        placeholder={replyingTo ? 'Escribe tu respuesta...' : 'Comentario o pregunta...'}
                        className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const texto = nuevoComentario.trim();
                          if (!texto || !updateComentariosPCP) return;
                          const arr = selectedPedido.ComentariosPCP || selectedPedido.comentariosPCP || [];
                          const now = new Date();
                          const nuevo = [...arr, {
                            texto,
                            user: user?.name || 'Usuario',
                            fecha: now.toLocaleDateString('es-PE'),
                            hora: now.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
                            ...(replyingTo ? { enRespuestaA: `${replyingTo.user}: ${replyingTo.texto}` } : {})
                          }];
                          updateComentariosPCP(selectedPedido, nuevo);
                          setNuevoComentario('');
                          setReplyingTo(null);
                        }}
                        disabled={syncing || !nuevoComentario.trim()}
                        className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                      >
                        {replyingTo ? 'Responder' : 'Agregar'}
                      </button>
                    </div>
                  </div>
                  {/* Enlaces PCP (Drive / Dropbox) */}
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
                    <h4 className="text-sm font-bold text-slate-700 mb-2 flex items-center gap-2">
                      <Link2 size={16} /> Enlaces (Drive / Dropbox)
                    </h4>
                    <p className="text-xs text-slate-500 mb-3">Ficha técnica PDF, CAD de tela, etc.</p>
                    <ul className="space-y-2 mb-4 max-h-40 overflow-y-auto">
                      {(selectedPedido.EnlacesPCP || selectedPedido.enlacesPCP || []).length === 0 ? (
                        <li className="text-slate-500 text-sm">Sin enlaces aún.</li>
                      ) : (
                        (selectedPedido.EnlacesPCP || selectedPedido.enlacesPCP || []).map((e, i) => (
                          <li key={i} className="text-sm flex items-center gap-2">
                            <span className="px-1.5 py-0.5 bg-blue-100 text-blue-800 rounded text-xs shrink-0">{e.tipo || e.label || 'Enlace'}</span>
                            <a href={e.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline truncate flex-1 min-w-0">
                              {e.label || e.url}
                            </a>
                          </li>
                        ))
                      )}
                    </ul>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
                      <select
                        value={nuevoEnlaceTipo}
                        onChange={(e) => setNuevoEnlaceTipo(e.target.value)}
                        className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      >
                        {Object.entries(TIPO_ENLACE_PCP).map(([k, v]) => (
                          <option key={k} value={v}>{v}</option>
                        ))}
                      </select>
                      <input
                        type="url"
                        value={nuevoEnlaceUrl}
                        onChange={(e) => setNuevoEnlaceUrl(e.target.value)}
                        placeholder="https://..."
                        className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <input
                      type="text"
                      value={nuevoEnlaceLabel}
                      onChange={(e) => setNuevoEnlaceLabel(e.target.value)}
                      placeholder="Etiqueta opcional (ej. Ficha art. 123)"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 mb-2"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const url = (nuevoEnlaceUrl || '').trim();
                        if (!url || !updateEnlacesPCP) return;
                        const arr = selectedPedido.EnlacesPCP || selectedPedido.enlacesPCP || [];
                        const nuevo = [...arr, { tipo: nuevoEnlaceTipo, url, label: (nuevoEnlaceLabel || url).trim() }];
                        updateEnlacesPCP(selectedPedido, nuevo);
                        setNuevoEnlaceUrl('');
                        setNuevoEnlaceLabel('');
                      }}
                      disabled={syncing || !nuevoEnlaceUrl.trim()}
                      className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                    >
                      Agregar enlace
                    </button>
                  </div>
                </div>
              )}

              {/* Seguimiento: sub-estado por área (Programado / Inició / Finalizó) para pedidos liberados */}
              {(estadoEfectivo(selectedPedido) === ESTADOS.LIBERADO_TEJ || estadoEfectivo(selectedPedido) === ESTADOS.LIBERADO_TINT || estadoEfectivo(selectedPedido) === ESTADOS.LIBERADO) && updateSubEstado && (
                <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
                  <h4 className="text-sm font-bold text-slate-700 mb-3">Seguimiento por área</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {(estadoEfectivo(selectedPedido) === ESTADOS.LIBERADO_TEJ || estadoEfectivo(selectedPedido) === ESTADOS.LIBERADO) && (
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Tejeduría</label>
                        <select
                          value={selectedPedido.SubEstadoTej ?? selectedPedido.subEstadoTej ?? ''}
                          onChange={(e) => updateSubEstado(selectedPedido, 'TEJ', e.target.value)}
                          disabled={syncing}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
                        >
                          <option value="">— Estado —</option>
                          {Object.entries(SUB_ESTADOS).map(([k, v]) => (
                            <option key={k} value={v}>{v}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    {(estadoEfectivo(selectedPedido) === ESTADOS.LIBERADO_TINT || estadoEfectivo(selectedPedido) === ESTADOS.LIBERADO) && (
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Tintorería</label>
                        <select
                          value={selectedPedido.SubEstadoTint ?? selectedPedido.subEstadoTint ?? ''}
                          onChange={(e) => updateSubEstado(selectedPedido, 'TINT', e.target.value)}
                          disabled={syncing}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
                        >
                          <option value="">— Estado —</option>
                          {Object.entries(SUB_ESTADOS).map(([k, v]) => (
                            <option key={k} value={v}>{v}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-2">Programado → Inició → Finalizó (cerrar orden pendiente)</p>
                </div>
              )}
            </div>

            {/* Barra de acciones - siempre visible abajo (todos los botones conservados) */}
            <div className="flex-shrink-0 sticky bottom-0 z-10 bg-white border-t-2 border-slate-200 p-2 md:p-3 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] safe-area-bottom">
              <div className="flex items-center gap-2 order-2 sm:order-1">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      exportPedidoPdf(selectedPedido);
                    } catch (e) {
                      console.error(e);
                      alert('Error al generar PDF: ' + (e?.message || e));
                    }
                  }}
                  className="flex items-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs md:text-sm font-medium text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50 touch-manipulation"
                >
                  <Download size={14} /> Exportar PDF
                </button>
                <button type="button" onClick={() => alert('Agendar reunión: ' + cod(selectedPedido))} className="flex items-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs md:text-sm font-medium text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50 touch-manipulation">
                  <Calendar size={14} /> Agendar
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 flex-wrap justify-end order-1 sm:order-2 w-full sm:w-auto">
                {canApprove(selectedPedido) ? (
                  <>
                    {/* 🆕 v5.12 — botón naranja CONFIRMAR RECEPCIÓN para LISTO_PARA_TINTO */}
                    {estadoEfectivo(selectedPedido) === 'LISTO_PARA_TINTO' ? (
                      <button
                        onClick={() => executeAction('approve')}
                        disabled={loading}
                        className="flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] text-sm md:text-base font-bold text-white rounded-xl disabled:opacity-50 shadow-sm touch-manipulation w-full sm:w-auto"
                        style={{ background: '#ea580c', borderColor: '#ea580c', border: '1px solid #ea580c' }}
                      >
                        {loading ? <Loader2 className="animate-spin" size={20} /> : <span>🎨</span>}
                        Confirmar recepción para acabado
                      </button>
                    ) : (
                      <>
                    <button
                      onClick={() => { const r = prompt('Motivo de rechazo:'); if (r) executeAction('reject', r); }}
                      disabled={loading}
                      className="flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] text-sm md:text-base font-bold text-white bg-red-600 border border-red-600 rounded-xl hover:bg-red-700 disabled:opacity-50 shadow-sm touch-manipulation w-full sm:w-auto"
                    >
                      <XCircle size={20} /> Rechazar
                    </button>
                    {user?.role === 'ADMIN' ? (
                      <>
                        <button
                          onClick={() => {
                            if (isEstadoZ000(selectedPedido)) {
                              setAfterPcpShowDelegate(true);
                              setShowPcpEtiqueta(true);
                            } else setShowAdminDelegate(true);
                          }}
                          disabled={loading}
                          className="flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] text-sm md:text-base font-bold text-white bg-blue-600 border border-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50 shadow-sm touch-manipulation w-full sm:w-auto"
                        >
                          {loading ? <Loader2 className="animate-spin" size={20} /> : <CheckCircle size={20} />}
                          Aprobar en nombre de...
                        </button>
                        {showAdminDelegate && (
                          <AdminDelegateModal
                            estado={estadoEfectivo(selectedPedido)}
                            approversByEstado={approversByEstado}
                            onConfirm={(opts) => {
                              executeAction('approve', '', opts, isEstadoZ000(selectedPedido) ? pendingPcpOptions : null);
                              setShowAdminDelegate(false);
                              setPendingPcpOptions(null);
                            }}
                            onCancel={() => { setShowAdminDelegate(false); setPendingPcpOptions(null); }}
                            loading={loading}
                          />
                        )}
                      </>
                    ) : (
                      <button
                        onClick={() => {
                          if (isEstadoZ000(selectedPedido)) {
                            setAfterPcpShowDelegate(false);
                            setShowPcpEtiqueta(true);
                          } else executeAction('approve');
                        }}
                        disabled={loading}
                        className="flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] text-sm md:text-base font-bold text-white bg-blue-600 border border-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50 shadow-sm touch-manipulation w-full sm:w-auto"
                      >
                        {loading ? <Loader2 className="animate-spin" size={20} /> : <CheckCircle size={20} />}
                        {getApprovalButtonLabel(estadoEfectivo(selectedPedido), user)}
                      </button>
                    )}
                    {showPcpEtiqueta && (
                      <PcpEtiquetaModal
                        onConfirm={(opts) => {
                          setPendingPcpOptions(opts);
                          setShowPcpEtiqueta(false);
                          if (afterPcpShowDelegate && user?.role === 'ADMIN') setShowAdminDelegate(true);
                          else executeAction('approve', '', null, opts);
                        }}
                        onCancel={() => { setShowPcpEtiqueta(false); setAfterPcpShowDelegate(false); }}
                        loading={loading}
                      />
                    )}
                      </>
                    )}
                  </>
                ) : !canRestoreRejected?.(selectedPedido) ? (
                  <div className="flex items-center gap-2 px-4 py-3 text-slate-500 bg-slate-100 rounded-xl text-sm border border-slate-200 min-h-[48px]">
                    <Lock size={18} /> Esperando aprobación de nivel superior
                  </div>
                ) : null}
                {canRollback(selectedPedido) && (
                  <button
                    type="button"
                    onClick={() => executeRollback()}
                    disabled={loading}
                    className="flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] text-sm font-bold text-red-700 bg-red-100 border border-red-300 rounded-xl hover:bg-red-200 touch-manipulation w-full sm:w-auto"
                  >
                    <Undo2 size={18} /> Deshacer
                  </button>
                )}
                {canRestoreRejected?.(selectedPedido) && (
                  <button
                    type="button"
                    onClick={() => executeRestoreToZ001?.()}
                    disabled={loading}
                    className="flex items-center justify-center gap-2 px-4 py-3.5 min-h-[48px] text-sm font-bold text-white bg-emerald-600 border border-emerald-600 rounded-xl hover:bg-emerald-700 disabled:opacity-50 shadow-sm touch-manipulation w-full sm:w-auto"
                  >
                    {loading ? <Loader2 className="animate-spin" size={20} /> : <Undo2 size={20} />}
                    Volver a Z001
                  </button>
                )}
                {user.role === 'ADMIN' && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-medium text-slate-500">Admin:</span>
                    <select
                      className="text-xs border border-slate-300 rounded px-2 py-1.5 bg-white font-medium text-slate-700"
                      value=""
                      onChange={(e) => {
                        const v = e.target.value;
                        e.target.value = '';
                        if (!v || !executeSetStatus) return;
                        const motivo = prompt('Motivo (opcional):');
                        if (motivo !== null) executeSetStatus(selectedPedido, v, motivo || '');
                      }}
                      disabled={loading || syncing}
                    >
                      <option value="">Establecer estado…</option>
                      {Object.entries(ESTADOS).filter(([, val]) => val !== ESTADOS.ELIMINADO_ERP).map(([key, val]) => (
                        <option key={val} value={val}>{ESTADO_LABELS[val] || key}</option>
                      ))}
                    </select>
                    <button type="button" onClick={() => { const m = prompt('Motivo Override (volver a Z000):'); if (m) executeAction('override', m); }} className="text-xs font-bold text-red-500 hover:text-red-700" disabled={loading}>Override Z000</button>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-center h-full text-slate-400 flex-col">
            <FileText size={48} className="mb-4 opacity-20" />
            <p>Selecciona un pedido</p>
          </div>
        )}
      </div>
    </div>
  );
}
