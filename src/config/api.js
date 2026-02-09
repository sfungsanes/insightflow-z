// URL desde variable de entorno (Vercel) o fallback para desarrollo local
const GOOGLE_SCRIPT_URL = import.meta.env.VITE_API_URL || 'https://script.google.com/macros/s/AKfycbwb7YwIbRWcqMHyQql2G1Qhb8_FG2uyxzmbH7cJnPlcSXmDXTM-1dTR-ak02FADsfM6fw/exec';

function normalizePedido(p) {
  if (!p) return p;
  const ordenModificada = p.OrdenModificada === true || p.ordenModificada === true || (p.OrdenModificada || p.ordenModificada) === 'TRUE';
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
    EstadoERP: p.EstadoERP ?? p.estadoERP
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

  getPlanificacion: () => api.request('getPlanificacion'),
  getUsuarios: () => api.request('getUsuarios'),
  login: (username, password) => api.request('login', { username, password })
};
