import React, { useMemo, useState } from 'react';
import { BarChart3, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  getFechaPedidoTimestamp,
  getFechaLiberacionTimestamp,
  getSemanasEnMes
} from '../utils/fechasPedido';
import { Badge } from '../components';
import { TIPO_TELA, TIPO_MERCADO, DESTINO_LABELS } from '../config/constants';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

function cod(p) { return p?.CodPedido || p?.codPedido || ''; }
function getTipoTelaLabel(t) { return TIPO_TELA[t] || TIPO_TELA.default; }
function getTipoMercadoLabel(m) { return TIPO_MERCADO[m] || TIPO_MERCADO.default; }
function getDestinoLabel(p) {
  const d = p?.DestinoArea || p?.destinoArea || '';
  if (!d) return 'Sin asignar';
  return DESTINO_LABELS[d.toUpperCase()] || d;
}

const PedidoResumenModal = React.memo(function PedidoResumenModal({ pedido, onClose }) {
  if (!pedido) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={onClose}>
      <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-lg max-h-[90vh] overflow-hidden flex flex-col border border-slate-200" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
          <h3 className="text-lg font-bold text-slate-800">Resumen del pedido</h3>
          <button type="button" onClick={onClose} className="p-2 rounded-lg hover:bg-slate-200 text-slate-600">
            <X size={20} />
          </button>
        </div>
        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          <div>
            <p className="text-2xl font-bold text-slate-800">{cod(pedido)}</p>
            <p className="text-blue-700 font-medium">{pedido.NombreCliente || pedido.cliente || '—'}</p>
            <p className="text-xs text-slate-500">Cod: {pedido.CodCliente || pedido.codCliente || '—'} · {pedido.NombreVendedor || pedido.nombreVendedor || '—'}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge status={pedido.EstadoFlujo || pedido.estadoFlujo} />
            <Badge variant="blue" label={getTipoTelaLabel(pedido.TipoTela || pedido.tipoTela).split(' ')[0]} />
            <Badge variant="green" label={getTipoMercadoLabel(pedido.TipoMercado || pedido.tipoMercado)} />
            <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">Para: {getDestinoLabel(pedido)}</span>
          </div>
          <div className="flex justify-between items-baseline">
            <span className="text-slate-600">Metros totales</span>
            <span className="text-xl font-bold text-blue-700">{(pedido.totalMetros ?? pedido.metros ?? 0).toLocaleString()} m</span>
          </div>
          {(pedido.totalValor ?? 0) > 0 && (
            <div className="flex justify-between items-baseline">
              <span className="text-slate-600">Valor</span>
              <span className="font-bold text-green-600">S/ {(pedido.totalValor ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}</span>
            </div>
          )}
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Posiciones ({(pedido.items || []).length} ítems)</p>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {(pedido.items || []).map((it, idx) => (
                <div key={it.id_unico || idx} className="flex justify-between text-sm py-1.5 px-2 bg-slate-50 rounded border border-slate-100">
                  <span className="font-medium text-slate-800 truncate flex-1">#{it.Item} {it.CodArticulo} · {it.NombreColor}</span>
                  <span className="font-bold text-blue-700 shrink-0 ml-2">{Number(it.Metros || 0).toLocaleString()} m</span>
                </div>
              ))}
            </div>
          </div>
          <p className="text-xs text-slate-400">Fecha: {pedido.Fecha || pedido.fechaProg || '—'} {pedido.Hora || pedido.hora || ''}</p>
        </div>
      </div>
    </div>
  );
});

const ESTADOS_LIB = ['LIBERADO', 'LIBERADO_TEJ', 'LIBERADO_TINT'];
const ESTADOS_PEND = ['PENDIENTE_Z000', 'PENDIENTE_Z001', 'PENDIENTE_Z002', 'PENDIENTE_Z003', 'Z000', 'Z001', 'Z002', 'Z003'];

/**
 * Reporte por semana del mes: pedidos que llegaron y pedidos liberados (Z003) por semana, con metros.
 * Optimizado: pre-cache de timestamps. Filtros por estado. Pedidos únicos sin duplicar.
 */
export function ReporteSemanalView({ pedidos = [] }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [filterTipo, setFilterTipo] = useState('');
  const [filterLlegados, setFilterLlegados] = useState(''); // '' | 'pendientes' | 'liberados'
  const [filterLiberados, setFilterLiberados] = useState(''); // '' | 'lib_tej' | 'lib_tint'
  const [pedidoModal, setPedidoModal] = useState(null);

  // Pre-cache timestamps UNA vez por pedido (evita parsear fechas N*weeks veces)
  const cacheTs = useMemo(() => {
    const map = new Map();
    pedidos.forEach((p) => {
      const c = cod(p);
      if (map.has(c)) return;
      map.set(c, {
        fechaTs: getFechaPedidoTimestamp(p),
        liberacionTs: getFechaLiberacionTimestamp(p),
        estado: (p?.EstadoFlujo || p?.estadoFlujo || '').toString()
      });
    });
    return map;
  }, [pedidos]);

  const pedidosFiltrados = useMemo(() => {
    let list = pedidos;
    if (filterTipo) {
      const pref = filterTipo.toUpperCase();
      list = list.filter((p) => String(cod(p)).toUpperCase().startsWith(pref));
    }
    return list;
  }, [pedidos, filterTipo]);

  const { semanas, filas, totales } = useMemo(() => {
    const semanas = getSemanasEnMes(year, month);
    const filas = semanas.map((sem) => {
      const { startTs, endTs } = sem;
      let llegados = pedidosFiltrados.filter((p) => {
        const ts = cacheTs.get(cod(p))?.fechaTs ?? getFechaPedidoTimestamp(p);
        if (!ts || ts < startTs || ts > endTs) return false;
        if (filterLlegados === 'pendientes') {
          const est = cacheTs.get(cod(p))?.estado ?? (p?.EstadoFlujo || p?.estadoFlujo || '');
          return ESTADOS_PEND.some((e) => est.includes(e));
        }
        if (filterLlegados === 'liberados') {
          const est = cacheTs.get(cod(p))?.estado ?? (p?.EstadoFlujo || p?.estadoFlujo || '');
          return ESTADOS_LIB.some((e) => est.includes(e));
        }
        return true;
      });
      let liberados = pedidosFiltrados.filter((p) => {
        const ts = cacheTs.get(cod(p))?.liberacionTs ?? getFechaLiberacionTimestamp(p);
        if (ts == null || ts < startTs || ts > endTs) return false;
        if (filterLiberados === 'lib_tej') return (p?.EstadoFlujo || p?.estadoFlujo || '').includes('LIBERADO_TEJ');
        if (filterLiberados === 'lib_tint') return (p?.EstadoFlujo || p?.estadoFlujo || '').includes('LIBERADO_TINT');
        return true;
      });
      const metrosLlegados = llegados.reduce((s, p) => s + (p.totalMetros ?? p.metros ?? 0), 0);
      const metrosLiberados = liberados.reduce((s, p) => s + (p.totalMetros ?? p.metros ?? 0), 0);
      const unicosSemana = new Set([...llegados.map(cod), ...liberados.map(cod)]);
      return {
        ...sem,
        llegados,
        liberados,
        pedidosLlegados: llegados.length,
        pedidosLiberados: liberados.length,
        metrosLlegados,
        metrosLiberados,
        unicosSemana: Array.from(unicosSemana).map((c) => pedidosFiltrados.find((p) => cod(p) === c)).filter(Boolean)
      };
    });
    const allUnicos = new Map();
    filas.forEach((r) => {
      r.unicosSemana.forEach((p) => {
        const c = cod(p);
        if (!allUnicos.has(c)) allUnicos.set(c, p);
      });
    });
    const unicosList = Array.from(allUnicos.values());
    const totales = {
      pedidosLlegados: filas.reduce((s, r) => s + r.pedidosLlegados, 0),
      pedidosLiberados: filas.reduce((s, r) => s + r.pedidosLiberados, 0),
      metrosLlegados: filas.reduce((s, r) => s + r.metrosLlegados, 0),
      metrosLiberados: filas.reduce((s, r) => s + r.metrosLiberados, 0),
      pedidosUnicos: unicosList.length,
      metrosUnicos: unicosList.reduce((s, p) => s + (p.totalMetros ?? p.metros ?? 0), 0)
    };
    return { semanas, filas, totales };
  }, [pedidosFiltrados, year, month, cacheTs, filterLlegados, filterLiberados]);

  const prevMonth = () => {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };
  const nextMonth = () => {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };
  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg md:text-xl font-bold text-slate-800 flex items-center gap-2">
          <BarChart3 size={24} />
          Reporte por semana
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterTipo}
            onChange={(e) => setFilterTipo(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-medium"
            title="Filtrar por tipo de pedido"
          >
            <option value="">Todos</option>
            <option value="AL">Solo AL</option>
            <option value="CL">Solo CL</option>
          </select>
          <button
            type="button"
            onClick={prevMonth}
            className="p-2 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100"
            aria-label="Mes anterior"
          >
            <ChevronLeft size={20} />
          </button>
          <span className="min-w-[160px] text-center font-bold text-slate-800">
            {MESES[month - 1]} {year}
          </span>
          <button
            type="button"
            onClick={nextMonth}
            className="p-2 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100"
            aria-label="Mes siguiente"
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select
          value={filterLlegados}
          onChange={(e) => setFilterLlegados(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          title="Filtrar llegados por estado"
        >
          <option value="">Llegados: Todos</option>
          <option value="pendientes">Llegados: Solo pendientes</option>
          <option value="liberados">Llegados: Solo liberados</option>
        </select>
        <select
          value={filterLiberados}
          onChange={(e) => setFilterLiberados(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          title="Filtrar liberados por tipo"
        >
          <option value="">Liberados: Todos</option>
          <option value="lib_tej">Liberados: Solo LIB TEJ</option>
          <option value="lib_tint">Liberados: Solo LIB TINT</option>
        </select>
      </div>

      <p className="text-sm text-slate-600">
        Pedidos que <strong>llegaron</strong> (por fecha de pedido) y pedidos <strong>liberados en planta (Z003)</strong> por semana. Un mismo pedido puede aparecer en ambas columnas si llegó y se liberó en la misma semana.
      </p>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[700px]">
            <thead className="bg-slate-100 text-slate-700 font-semibold">
              <tr>
                <th className="py-3 px-3 text-left border-b border-slate-200">Semana</th>
                <th className="py-3 px-3 border-b border-slate-200">Pedidos llegados</th>
                <th className="py-3 px-3 text-right border-b border-slate-200">Metros</th>
                <th className="py-3 px-3 border-b border-slate-200">Pedidos liberados (Z003)</th>
                <th className="py-3 px-3 text-right border-b border-slate-200">Metros</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filas.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No hay datos para este mes o las fechas de los pedidos no están en formato dd/mm/yyyy.
                  </td>
                </tr>
              ) : (
                filas.map((r) => (
                  <tr key={r.key} className="hover:bg-slate-50/50">
                    <td className="py-2.5 px-3 font-medium text-slate-800 align-top">{r.label}</td>
                    <td className="py-2.5 px-3 align-top">
                      <div className="flex flex-col gap-1">
                        {r.llegados.length === 0 ? (
                          <span className="text-slate-400 text-xs">—</span>
                        ) : (
                          r.llegados.map((p) => (
                            <button
                              key={cod(p)}
                              type="button"
                              onClick={() => setPedidoModal(p)}
                              className="text-left text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline py-0.5 px-1.5 rounded hover:bg-blue-50 -mx-1"
                            >
                              {cod(p)} · {(p.totalMetros ?? p.metros ?? 0).toLocaleString()} m
                            </button>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-medium text-blue-700 align-top">
                      {Number(r.metrosLlegados).toLocaleString()} m
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <div className="flex flex-col gap-1">
                        {r.liberados.length === 0 ? (
                          <span className="text-slate-400 text-xs">—</span>
                        ) : (
                          r.liberados.map((p) => (
                            <button
                              key={cod(p)}
                              type="button"
                              onClick={() => setPedidoModal(p)}
                              className="text-left text-xs font-medium text-emerald-700 hover:text-emerald-900 hover:underline py-0.5 px-1.5 rounded hover:bg-emerald-50 -mx-1"
                            >
                              {cod(p)} · {(p.totalMetros ?? p.metros ?? 0).toLocaleString()} m
                            </button>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-medium text-emerald-700 align-top">
                      {Number(r.metrosLiberados).toLocaleString()} m
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {filas.length > 0 && (
              <tfoot className="bg-slate-100 font-bold border-t-2 border-slate-200">
                <tr>
                  <td className="py-3 px-3 text-slate-800">Total</td>
                  <td className="py-3 px-3">{totales.pedidosLlegados}</td>
                  <td className="py-3 px-3 text-right text-blue-700">
                    {Number(totales.metrosLlegados).toLocaleString()} m
                  </td>
                  <td className="py-3 px-3">{totales.pedidosLiberados}</td>
                  <td className="py-3 px-3 text-right text-emerald-700">
                    {Number(totales.metrosLiberados).toLocaleString()} m
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {pedidoModal && (
        <PedidoResumenModal pedido={pedidoModal} onClose={() => setPedidoModal(null)} />
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
          <p className="text-xs font-semibold text-blue-800 uppercase tracking-wider">Llegados (mes)</p>
          <p className="text-2xl font-bold text-blue-700">{totales.pedidosLlegados}</p>
          <p className="text-sm text-blue-600">{Number(totales.metrosLlegados).toLocaleString()} m</p>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3">
          <p className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">Liberados (mes)</p>
          <p className="text-2xl font-bold text-emerald-700">{totales.pedidosLiberados}</p>
          <p className="text-sm text-emerald-600">{Number(totales.metrosLiberados).toLocaleString()} m</p>
        </div>
        <div className="bg-slate-100 border border-slate-300 rounded-lg p-3 col-span-2 md:col-span-1">
          <p className="text-xs font-semibold text-slate-700 uppercase tracking-wider">Únicos (sin duplicar)</p>
          <p className="text-2xl font-bold text-slate-800">{totales.pedidosUnicos ?? 0}</p>
          <p className="text-sm text-slate-600">{Number(totales.metrosUnicos ?? 0).toLocaleString()} m</p>
          <p className="text-[10px] text-slate-500 mt-1">Pedidos que llegaron o se liberaron este mes (cada uno contado 1 vez)</p>
        </div>
      </div>
    </div>
  );
}
