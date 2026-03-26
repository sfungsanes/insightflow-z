import React, { useState, useMemo } from 'react';
import { Search, Inbox, CheckCircle, Clock, Archive, ArrowRight } from 'lucide-react';
import { Badge } from '../components';
import { ESTADOS, ESTADO_LABELS, DESTINO_AREA, DESTINO_LABELS } from '../config/constants';

function getUltimaModificacion(p) {
  const tl = p.timeline || p.Timeline;
  if (Array.isArray(tl) && tl.length > 0) {
    const last = tl[tl.length - 1];
    const str = String(last.fecha || '').trim() + ' ' + String(last.hora || '').trim();
    const d = new Date(str);
    if (!isNaN(d.getTime())) return d.getTime();
  }
  const f = p.Fecha || p.fechaProg || '';
  const h = p.Hora || p.hora || '';
  const d = new Date(String(f).trim() + ' ' + String(h).trim());
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

const BUCKETS = [
  { id: 'miBandeja', label: 'Lo que me toca', icon: Inbox, desc: 'Pendientes de tu acción' },
  { id: 'aprobadosPorMi', label: 'Aprobados por mí', icon: CheckCircle, desc: 'Los que ya aprobaste' },
  { id: 'pendienteTodos', label: 'Pendientes todos', icon: Clock, desc: 'Todos en flujo' },
  { id: 'historico', label: 'Histórico', icon: Archive, desc: 'Liberados o rechazados' }
];

export function VistaRapidaView({
  pedidos,
  user,
  selectedPedido,
  setSelectedPedido,
  onOpenBandeja,
  canApprove,
  canRollback
}) {
  const [search, setSearch] = useState('');
  const [bucket, setBucket] = useState('miBandeja');

  const estadoEfectivo = (p) => (p && (p.AlertaCambio || p.ordenModificada)) ? ESTADOS.Z000 : (p?.estadoFlujo || p?.EstadoFlujo);
  const isPendiente = (p) => {
    const e = estadoEfectivo(p);
    return e === ESTADOS.Z000 || e === ESTADOS.Z001 || e === ESTADOS.Z002 || e === ESTADOS.Z003;
  };
  const isHistorico = (p) => {
    const e = p.estadoFlujo || p.EstadoFlujo;
    return e === ESTADOS.RECHAZADO || e === ESTADOS.LIBERADO || e === ESTADOS.LIBERADO_TEJ || e === ESTADOS.LIBERADO_TINT;
  };
  const matchesMyArea = (p) => {
    const dest = (p?.DestinoArea || p?.destinoArea || '').toUpperCase();
    if (user?.liberacionTipo === 'TEJ') return dest === DESTINO_AREA.TEJ || dest === DESTINO_AREA.AMBOS;
    if (user?.liberacionTipo === 'TINT') return dest === DESTINO_AREA.TINT || dest === DESTINO_AREA.AMBOS;
    return true;
  };
  const getDestinoLabel = (p) => {
    const d = p?.DestinoArea || p?.destinoArea || '';
    return d ? (DESTINO_LABELS[d.toUpperCase()] || d) : 'Sin asignar';
  };

  const cod = (p) => p.CodPedido || p.codPedido;

  const bucketCounts = useMemo(() => {
    const miBandeja = pedidos.filter((p) => isPendiente(p) && canApprove(p) && matchesMyArea(p));
    const aprobadosPorMi = pedidos.filter((p) => canRollback(p));
    const pendienteTodos = pedidos.filter(isPendiente);
    const historico = pedidos.filter(isHistorico);
    return { miBandeja: miBandeja.length, aprobadosPorMi: aprobadosPorMi.length, pendienteTodos: pendienteTodos.length, historico: historico.length };
  }, [pedidos, isPendiente, canApprove, canRollback, matchesMyArea, isHistorico]);

  let listSource = [];
  if (bucket === 'miBandeja') listSource = pedidos.filter((p) => isPendiente(p) && canApprove(p) && matchesMyArea(p));
  else if (bucket === 'aprobadosPorMi') listSource = pedidos.filter(canRollback);
  else if (bucket === 'pendienteTodos') listSource = pedidos.filter(isPendiente);
  else listSource = pedidos.filter(isHistorico);

  if (search.trim()) {
    const q = search.trim().toLowerCase();
    listSource = listSource.filter((p) => {
      const codPedido = (cod(p) || '').toLowerCase();
      const cliente = (p.NombreCliente || p.cliente || '').toLowerCase();
      const matchArticulo = (p.items || []).some(
        (it) =>
          (it.CodArticulo || it.codArticulo || '').toLowerCase().includes(q) ||
          (it.DesArticulo || it.desArticulo || '').toLowerCase().includes(q) ||
          (it.NombreColor || it.nombreColor || '').toLowerCase().includes(q)
      );
      return codPedido.includes(q) || cliente.includes(q) || matchArticulo;
    });
  }

  const sorted = [...listSource].sort((a, b) => getUltimaModificacion(b) - getUltimaModificacion(a));

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <p className="text-slate-600 text-sm">Encuentra pedidos rápido. Elige un bloque y usa la búsqueda si quieres.</p>

      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        <input
          type="text"
          placeholder="Buscar por orden, cliente o artículo..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-12 pr-4 py-4 rounded-2xl border border-slate-200 bg-white text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-base shadow-sm"
        />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {BUCKETS.map(({ id, label, icon: Icon, desc }) => (
          <button
            key={id}
            type="button"
            onClick={() => setBucket(id)}
            className={`flex flex-col items-center justify-center p-4 rounded-2xl border-2 text-left transition-all touch-manipulation ${
              bucket === id
                ? 'border-blue-500 bg-blue-50 text-blue-800 shadow-md'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Icon className="w-8 h-8 mb-2 opacity-80" />
            <span className="font-bold text-sm leading-tight">{label}</span>
            <span className="text-xs text-slate-500 mt-0.5">{desc}</span>
            <span className="mt-2 text-lg font-bold text-slate-800">{bucketCounts[id]}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-800">
          {BUCKETS.find((b) => b.id === bucket)?.label} — {sorted.length} pedido{sorted.length !== 1 ? 's' : ''}
        </h2>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {sorted.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            {search.trim() ? 'Ningún pedido coincide con la búsqueda.' : 'No hay pedidos en este bloque.'}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {sorted.map((p) => (
              <li key={cod(p)}>
                <button
                  type="button"
                  onClick={() => setSelectedPedido(p)}
                  className={`w-full flex flex-wrap items-center gap-2 md:gap-4 p-4 text-left hover:bg-slate-50 active:bg-slate-100 transition-colors touch-manipulation ${
                    selectedPedido && cod(selectedPedido) === cod(p) ? 'bg-blue-50 ring-2 ring-blue-200' : ''
                  }`}
                >
                  <span className="font-mono font-bold text-slate-800 min-w-[120px]">{cod(p)}</span>
                  <span className="text-slate-600 truncate flex-1 min-w-0">{p.NombreCliente || p.cliente || '—'}</span>
                  <span className="text-slate-700 font-semibold">{(p.totalMetros ?? 0).toLocaleString()} m</span>
                  <Badge status={estadoEfectivo(p)} />
                  <span className="text-xs text-slate-500">{getDestinoLabel(p)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {selectedPedido && (
        <div className="fixed inset-x-0 bottom-16 md:bottom-auto md:relative bg-white border-t md:border border-slate-200 rounded-t-2xl md:rounded-2xl shadow-lg p-4 md:mt-6 z-20">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 max-w-4xl mx-auto">
            <div className="min-w-0">
              <p className="font-bold text-slate-800 truncate">{cod(selectedPedido)} · {selectedPedido.NombreCliente || selectedPedido.cliente || '—'}</p>
              <p className="text-sm text-slate-600">
                {(selectedPedido.totalMetros ?? 0).toLocaleString()} m · {getDestinoLabel(selectedPedido)} · <Badge status={estadoEfectivo(selectedPedido)} />
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onOpenBandeja();
              }}
              className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 text-white font-bold hover:bg-blue-700 transition-colors touch-manipulation shrink-0"
            >
              Abrir en Bandeja <ArrowRight size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
