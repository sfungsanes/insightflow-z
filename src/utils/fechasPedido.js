/**
 * Utilidades para fechas de pedidos (Fecha/fechaProg en formato dd/mm/yyyy).
 * Usado para filtros por mes/semana y reporte semanal.
 */

/**
 * Parsea Fecha (dd/mm/yyyy) y opcional Hora; devuelve Date o null si no se puede parsear.
 * @param {string} fechaStr - Fecha en formato dd/mm/yyyy
 * @param {string} [horaStr] - Hora opcional (hh:mm o hh:mm:ss)
 */
export function parseFechaPedido(fechaStr, horaStr = '') {
  if (!fechaStr || typeof fechaStr !== 'string') return null;
  const m = String(fechaStr).trim().match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const [hh = 0, min = 0] = String(horaStr || '0:0').split(':').map((n) => parseInt(n, 10) || 0);
  const d = new Date(parseInt(yyyy, 10), parseInt(mm, 10) - 1, parseInt(dd, 10), hh, min, 0);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Parsea fecha desde un evento del timeline (ej. "27/02/2025").
 */
export function parseFechaTimeline(fechaStr, horaStr = '') {
  return parseFechaPedido(fechaStr, horaStr);
}

/**
 * Devuelve el timestamp del pedido (para comparaciones). Usa Fecha + Hora o timeline.
 */
export function getFechaPedidoTimestamp(p) {
  const d = parseFechaPedido(p?.Fecha || p?.fechaProg || '', p?.Hora || p?.hora || '');
  if (d) return d.getTime();
  const tl = p?.timeline || p?.Timeline;
  if (Array.isArray(tl) && tl.length > 0) {
    const first = tl[0];
    const fd = parseFechaTimeline(first.fecha, first.hora);
    if (fd) return fd.getTime();
  }
  return 0;
}

/** Inicio de la semana (lunes) que contiene la fecha. */
export function getStartOfWeek(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day; // Lunes = 1
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Fin de la semana (domingo 23:59:59.999). */
export function getEndOfWeek(date) {
  const start = getStartOfWeek(date);
  return start + 7 * 24 * 60 * 60 * 1000 - 1;
}

/**
 * Semanas que tocan un mes dado. Devuelve { key, label, startTs, endTs }[] ordenadas.
 */
export function getSemanasEnMes(year, month) {
  const first = new Date(year, month - 1, 1).getTime();
  const last = new Date(year, month, 0, 23, 59, 59, 999).getTime();
  const seen = new Set();
  const out = [];
  for (let ts = getStartOfWeek(first); ts <= last; ts += 7 * 24 * 60 * 60 * 1000) {
    const key = getSemanaKey(ts);
    if (seen.has(key)) continue;
    seen.add(key);
    const endTs = getEndOfWeek(ts);
    if (endTs < first) continue; // semana termina antes del mes
    if (ts > last) break;        // semana empieza después del mes
    out.push({
      key,
      label: getSemanaLabel(ts),
      startTs: ts,
      endTs
    });
  }
  return out.sort((a, b) => a.startTs - b.startTs);
}

/**
 * ¿El pedido cae en el mes dado (año, mes 1-12)?
 */
export function pedidoEnMes(p, year, month) {
  const ts = getFechaPedidoTimestamp(p);
  if (!ts) return false;
  const d = new Date(ts);
  return d.getFullYear() === year && d.getMonth() + 1 === month;
}

/**
 * ¿El pedido cae en la semana actual (lunes a domingo)?
 */
export function pedidoEnSemanaActual(p) {
  const ts = getFechaPedidoTimestamp(p);
  if (!ts) return false;
  const now = Date.now();
  return ts >= getStartOfWeek(now) && ts <= getEndOfWeek(now);
}

/**
 * ¿El pedido cae en el mes actual?
 */
export function pedidoEnMesActual(p) {
  const now = new Date();
  return pedidoEnMes(p, now.getFullYear(), now.getMonth() + 1);
}

/**
 * Filtra lista de pedidos por periodo: 'mes' (mes actual), 'semana' (esta semana), 'todos'.
 */
export function filtrarPorPeriodo(pedidos, periodo) {
  if (!Array.isArray(pedidos)) return [];
  if (periodo === 'todos') return pedidos;
  if (periodo === 'semana') return pedidos.filter(pedidoEnSemanaActual);
  if (periodo === 'mes') return pedidos.filter(pedidoEnMesActual);
  return pedidos;
}

/**
 * Clave de semana para agrupar: "YYYY-Wnn" (número de semana ISO).
 */
export function getSemanaKey(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 4 - (d.getDay() || 7)); // Jueves de la semana
  const y = d.getFullYear();
  const start = new Date(y, 0, 1);
  const weekNum = Math.ceil((((d - start) / 86400000) + start.getDay() + 1) / 7);
  return `${y}-W${String(weekNum).padStart(2, '0')}`;
}

/**
 * Etiqueta legible de la semana (ej. "3–9 Mar 2025").
 */
export function getSemanaLabel(date) {
  const start = new Date(getStartOfWeek(date));
  const end = new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000);
  const fmt = (x) => x.toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${start.getDate()}–${end.getDate()} ${end.toLocaleDateString('es-PE', { month: 'short' })} ${end.getFullYear()}`;
}

/**
 * Fecha en que el pedido fue liberado (Z003 → LIBERADO/LIB TEJ/LIB TINT), según timeline.
 * Busca el último evento que indique liberación y devuelve su fecha (timestamp) o null.
 */
export function getFechaLiberacionTimestamp(p) {
  const tl = p?.timeline || p?.Timeline;
  if (!Array.isArray(tl) || tl.length === 0) return null;
  const liberacionKeys = ['Liberado', 'LIB TEJ', 'LIB TINT', 'Liberado Tejeduría', 'Liberado Tintorería', 'Recepcionado'];
  for (let i = tl.length - 1; i >= 0; i--) {
    const ev = tl[i];
    const accion = String(ev.accion || '').trim();
    if (liberacionKeys.some((k) => accion.includes(k))) {
      const d = parseFechaTimeline(ev.fecha, ev.hora);
      if (d) return d.getTime();
      return null;
    }
  }
  return null;
}
