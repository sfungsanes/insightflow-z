// URL desde variable de entorno (Vercel) o fallback para desarrollo local
const GOOGLE_SCRIPT_URL = import.meta.env.VITE_API_URL || 'https://script.google.com/macros/s/AKfycbwb7YwIbRWcqMHyQql2G1Qhb8_FG2uyxzmbH7cJnPlcSXmDXTM-1dTR-ak02FADsfM6fw/exec';

function parseJsonArray(val) {
  if (Array.isArray(val)) return val;
  if (val == null || val === '') return [];
  try {
    const parsed = typeof val === 'string' ? JSON.parse(val) : val;
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) { return []; }
}

function normalizePedido(p) {
  if (!p) return p;
  const raw = p.OrdenModificada ?? p.ordenModificada;
  const ordenModificada = raw === true || raw === 'true' || raw === 'TRUE' || raw === 1 || raw === '1' || String(raw).trim().toUpperCase() === 'VERDADERO';
  return {
    ...p,
    id_unico: p.id_unico,
    codPedido: p.CodPedido ?? p.codPedido,
    cliente: p.NombreCliente ?? p.cliente,
    articulo: p.CodArticulo ?? p.articulo,
    metros: p.Metros ?? p.metros,
    estadoFlujo: p.EstadoFlujo ?? p.estadoFlujo,
    timeline: p.Timeline ?? p.timeline,
    valor: p.Valor ?? p.valor,
    fechaProg: p.FechaProg ?? p.Fecha ?? p.fechaProg,
    tipoTela: p.TipoTela ?? p.tipoTela,
    hora: p.Hora ?? p.hora,
    codCliente: p.CodCliente ?? p.codCliente,
    nombreVendedor: p.NombreVendedor ?? p.nombreVendedor,
    tipoMercado: p.TipoMercado ?? p.tipoMercado,
    observacionPedido: p.ObservacionPedido ?? p.observacionPedido,
    ordenModificada,
    EstadoERP: p.EstadoERP ?? p.estadoERP,
    DestinoArea: p.DestinoArea ?? p.destinoArea,
    TipoPedidoPCP: p.TipoPedidoPCP ?? p.tipoPedidoPCP,
    SubEstadoTej: p.SubEstadoTej ?? p.subEstadoTej,
    SubEstadoTint: p.SubEstadoTint ?? p.subEstadoTint,
    ComentariosPCP: parseJsonArray(p.ComentariosPCP ?? p.comentariosPCP),
    EnlacesPCP: parseJsonArray(p.EnlacesPCP ?? p.enlacesPCP)
  };
}

export const api = {
  async request(action, data = {}) {
    try {
      const payload = { action: (action || '').toString().trim(), ...data };
      const res = await fetch(GOOGLE_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      return json;
    } catch (e) {
      console.error("Error API:", e);
      return { success: false, error: e.message };
    }
  },

  async getPedidosCompletos() {
    const res = await api.request('getPedidosCompletos');
    if (!res.success) return res;
    const pedidos = (res.pedidos || []).map(normalizePedido);
    return { success: true, pedidos };
  },

  updateStatus(id_unico, updates) {
    return api.request('updateStatus', { id: id_unico, updates });
  },

  rollbackPedido(id, motivo, usuario) {
    return api.request('rollbackPedido', { id, motivo, usuario });
  },

  restoreRejected(id, usuario) {
    return api.request('restoreRejected', { id, usuario });
  },

  updateSubEstado(id_unico, area, nuevoSubEstado, usuario) {
    return api.request('updatesubestado', { id: id_unico, area, nuevoSubEstado, usuario });
  },

  rollbackSubEstado(id_unico, area, motivo, usuario) {
    return api.request('rollbacksubestado', { id: id_unico, area, motivo, usuario });
  },

  getPlanificacion: () => api.request('getPlanificacion'),
  getUsuarios: () => api.request('getUsuarios'),
  login: (username, password) => api.request('login', { username, password })
};
