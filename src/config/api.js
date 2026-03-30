import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

function parseJsonArray(val) {
  if (Array.isArray(val)) return val;
  if (val == null || val === '') return [];
  try {
    const parsed = typeof val === 'string' ? JSON.parse(val) : val;
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

/** Maestro: snake_case → mismas claves que esperaba AppScript / groupPedidos */
function maestroSnakeToFlat(row) {
  if (!row) return {};
  const m = {};
  const g = (k, outK) => {
    if (row[k] !== undefined) m[outK] = row[k];
  };
  g('id_unico', 'id_unico');
  g('cod_pedido', 'CodPedido');
  g('item', 'Item');
  g('cod_articulo', 'CodArticulo');
  g('des_articulo', 'DesArticulo');
  g('cod_color_largo', 'CodColorLargo');
  g('nombre_color', 'NombreColor');
  g('combinacion', 'Combinacion');
  g('cod_acabado', 'CodAcabado');
  g('ancho', 'Ancho');
  g('metros', 'Metros');
  g('precio', 'Precio');
  g('valor', 'Valor');
  g('fecha', 'Fecha');
  g('hora', 'Hora');
  g('cod_cliente', 'CodCliente');
  g('nombre_cliente', 'NombreCliente');
  g('cod_vendedor', 'CodVendedor');
  g('nombre_vendedor', 'NombreVendedor');
  g('tipo_tela', 'TipoTela');
  g('tipo_mercado', 'TipoMercado');
  g('observacion_pedido', 'ObservacionPedido');
  g('estado_erp', 'EstadoERP');
  g('orden_modificada', 'OrdenModificada');
  g('fecha_ultimo_sync', 'FechaUltimoSync');
  return m;
}

/** Gestion: snake_case → PascalCase / claves legacy */
function gestionSnakeToFlat(row) {
  if (!row) return {};
  const m = {};
  const g = (k, outK) => {
    if (row[k] !== undefined) m[outK] = row[k];
  };
  g('id_unico', 'id_unico');
  g('estado_flujo', 'EstadoFlujo');
  g('timeline', 'Timeline');
  g('aprobador_z000', 'Aprobador_Z000');
  g('aprobador_z001', 'Aprobador_Z001');
  g('aprobador_z002', 'Aprobador_Z002');
  g('receptor_z003', 'Receptor_Z003');
  g('receptor_z003_tej', 'Receptor_Z003_Tej');
  g('receptor_z003_tint', 'Receptor_Z003_Tint');
  g('destino_area', 'DestinoArea');
  g('tipo_pedido_pcp', 'TipoPedidoPCP');
  g('tipo_pedido', 'TipoPedido');
  g('sub_estado_tej', 'SubEstadoTej');
  g('sub_estado_tint', 'SubEstadoTint');
  g('fecha_sub_estado_tej', 'Fecha_SubEstadoTej');
  g('fecha_sub_estado_tint', 'Fecha_SubEstadoTint');
  g('comentarios_pcp', 'ComentariosPCP');
  g('enlaces_pcp', 'EnlacesPCP');
  g('pendiente_tinto', 'PendienteTinto');
  g('ghost_visible_para', 'GhostVisiblePara');
  g('alerta_cambio', 'AlertaCambio');
  g('orden_modificada', 'OrdenModificada');
  g('motivo_rechazo', 'Motivo_Rechazo');
  g('admin_override_user', 'AdminOverrideUser');
  g('admin_set_status_user', 'AdminSetStatusUser');
  g('admin_set_status_motivo', 'AdminSetStatusMotivo');
  return m;
}

function normalizePedido(p) {
  if (!p) return p;
  const raw = p.OrdenModificada ?? p.ordenModificada;
  const ordenModificada =
    raw === true ||
    raw === 'true' ||
    raw === 'TRUE' ||
    raw === 1 ||
    raw === '1' ||
    String(raw).trim().toUpperCase() === 'VERDADERO';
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

/** Convierte objeto updates (PascalCase) → columnas gestion_status (snake_case) */
function updatesToGestionRow(updates) {
  const MAP = {
    EstadoFlujo: 'estado_flujo',
    Timeline: 'timeline',
    Aprobador_Z000: 'aprobador_z000',
    Aprobador_Z001: 'aprobador_z001',
    Aprobador_Z002: 'aprobador_z002',
    Receptor_Z003: 'receptor_z003',
    Receptor_Z003_Tej: 'receptor_z003_tej',
    Receptor_Z003_Tint: 'receptor_z003_tint',
    DestinoArea: 'destino_area',
    TipoPedidoPCP: 'tipo_pedido_pcp',
    TipoPedido: 'tipo_pedido',
    SubEstadoTej: 'sub_estado_tej',
    SubEstadoTint: 'sub_estado_tint',
    ComentariosPCP: 'comentarios_pcp',
    EnlacesPCP: 'enlaces_pcp',
    Motivo_Rechazo: 'motivo_rechazo',
    OrdenModificada: 'orden_modificada',
    ordenModificada: 'orden_modificada',
    AlertaCambio: 'alerta_cambio',
    AdminOverrideUser: 'admin_override_user',
    AdminSetStatusUser: 'admin_set_status_user',
    AdminSetStatusMotivo: 'admin_set_status_motivo',
    PendienteTinto: 'pendiente_tinto',
    GhostVisiblePara: 'ghost_visible_para',
    Fecha_SubEstadoTej: 'fecha_sub_estado_tej',
    Fecha_SubEstadoTint: 'fecha_sub_estado_tint'
  };
  const row = {};
  for (const [k, v] of Object.entries(updates)) {
    const col = MAP[k];
    if (!col) continue;
    if (col === 'timeline' && typeof v === 'object' && v !== null) {
      row[col] = v;
    } else if ((col === 'comentarios_pcp' || col === 'enlaces_pcp') && typeof v !== 'string') {
      row[col] = JSON.stringify(v);
    } else {
      row[col] = v;
    }
  }
  return row;
}

const SUB_TEJ = ['RECIBIDO', 'CONSOLIDADO_ENVIADO', 'HILO_RECIBIDO', 'URDIDO', 'PROGRAMADO', 'INICIADO', 'FINALIZADO'];
const SUB_TINT = ['RECIBIDO', 'PROGRAMADO', 'INICIADO', 'FINALIZADO'];

function subAnterior(area, actual) {
  const seq = area === 'TEJ' ? SUB_TEJ : SUB_TINT;
  const a = String(actual || '').trim().toUpperCase();
  if (!a) return { ok: false, error: 'Sin sub-estado' };
  const idx = seq.indexOf(a);
  if (idx < 0) return { ok: false, error: 'Sub-estado inválido' };
  if (idx === 0) return { ok: true, valor: '' };
  return { ok: true, valor: seq[idx - 1] };
}

async function ensureClient() {
  if (!supabase) {
    return { ok: false, error: 'Supabase no configurado (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)' };
  }
  return { ok: true };
}

export const api = {
  async getPedidosCompletos() {
    const c = await ensureClient();
    if (!c.ok) return { success: false, error: c.error };

    const { data: maestro, error: e1 } = await supabase.from('maestro_pedidos').select('*');
    if (e1) return { success: false, error: e1.message };

    const { data: gestion, error: e2 } = await supabase.from('gestion_status').select('*');
    if (e2) return { success: false, error: e2.message };

    const gMap = {};
    (gestion || []).forEach((r) => {
      const id = String(r.id_unico || '').trim();
      if (id) gMap[id] = gestionSnakeToFlat(r);
    });

    const pedidos = (maestro || []).map((raw) => {
      const m = maestroSnakeToFlat(raw);
      const id = String(m.id_unico || '').trim();
      const g = gMap[id] || {};
      const merged = { ...m, ...g };
      return normalizePedido(merged);
    });

    return { success: true, pedidos };
  },

  async updateStatus(id_unico, updates) {
    const c = await ensureClient();
    if (!c.ok) return { success: false, error: c.error };
    const row = updatesToGestionRow(updates);
    if (Object.keys(row).length === 0) return { success: true, updated: true };
    const { error } = await supabase.from('gestion_status').update(row).eq('id_unico', id_unico);
    if (error) return { success: false, error: error.message };
    return { success: true, updated: true };
  },

  async rollbackPedido(id, motivo, usuario) {
    const c = await ensureClient();
    if (!c.ok) return { success: false, error: c.error };

    const { data: raw, error: fe } = await supabase.from('gestion_status').select('*').eq('id_unico', id).maybeSingle();
    if (fe) return { success: false, error: fe.message };
    if (!raw) return { success: false, error: 'Pedido no encontrado' };

    const estadoActual = String(raw.estado_flujo || '').trim();
    const usuarioStr = String(usuario || '').trim();
    const valorTej = String(raw.receptor_z003_tej || '').trim();
    const valorTint = String(raw.receptor_z003_tint || '').trim();

    let nuevoEstado = '';
    const patch = {};

    if (estadoActual === 'LIBERADO_TINT') {
      if (valorTint && valorTint !== usuarioStr) {
        return { success: false, error: `Solo ${valorTint} puede revertir este estado` };
      }
      nuevoEstado = 'LIBERADO_TEJ';
      patch.receptor_z003_tint = null;
      patch.pendiente_tinto = true;
      patch.sub_estado_tint = null;
      patch.fecha_sub_estado_tint = null;
    } else if (estadoActual === 'LIBERADO_TEJ') {
      if (valorTej && valorTej !== usuarioStr) {
        return { success: false, error: `Solo ${valorTej} puede revertir este estado` };
      }
      nuevoEstado = valorTint ? 'LIBERADO_TINT' : 'PENDIENTE_Z003';
      patch.receptor_z003_tej = null;
      patch.pendiente_tinto = false;
      patch.sub_estado_tej = null;
      patch.fecha_sub_estado_tej = null;
      patch.ghost_visible_para = null;
    } else if (estadoActual === 'LIBERADO') {
      nuevoEstado = 'PENDIENTE_Z003';
      patch.receptor_z003 = null;
      patch.sub_estado_tej = null;
      patch.sub_estado_tint = null;
      patch.fecha_sub_estado_tej = null;
      patch.fecha_sub_estado_tint = null;
      patch.ghost_visible_para = null;
      patch.pendiente_tinto = false;
    } else if (estadoActual === 'PENDIENTE_Z003') {
      nuevoEstado = 'PENDIENTE_Z002';
      patch.aprobador_z002 = null;
      patch.sub_estado_tej = null;
      patch.sub_estado_tint = null;
      patch.fecha_sub_estado_tej = null;
      patch.fecha_sub_estado_tint = null;
      patch.ghost_visible_para = null;
      patch.pendiente_tinto = false;
    } else if (estadoActual === 'PENDIENTE_Z002') {
      nuevoEstado = 'PENDIENTE_Z001';
      patch.aprobador_z001 = null;
    } else if (estadoActual === 'PENDIENTE_Z001') {
      nuevoEstado = 'PENDIENTE_Z000';
      patch.aprobador_z000 = null;
    } else if (estadoActual === 'PENDIENTE_Z000') {
      return { success: false, error: 'El pedido ya está en el estado inicial (Z000)' };
    } else {
      return { success: false, error: `No se puede revertir desde estado: ${estadoActual}` };
    }

    patch.estado_flujo = nuevoEstado;

    let timeline = [];
    try {
      timeline = typeof raw.timeline === 'string' ? JSON.parse(raw.timeline || '[]') : raw.timeline || [];
    } catch (_) {
      timeline = [];
    }
    if (!Array.isArray(timeline)) timeline = [];
    timeline.push({
      fecha: new Date().toLocaleString('es-PE'),
      user: usuarioStr || 'Sistema',
      accion: `⏪ REVERTIDO de ${estadoActual} a ${nuevoEstado}`,
      comment: String(motivo || '').trim(),
      status: 'warning'
    });
    patch.timeline = timeline;

    const { error } = await supabase.from('gestion_status').update(patch).eq('id_unico', id);
    if (error) return { success: false, error: error.message };
    return { success: true, estadoAnterior: estadoActual, estadoNuevo: nuevoEstado, id };
  },

  async restoreRejected(id, usuario) {
    const c = await ensureClient();
    if (!c.ok) return { success: false, error: c.error };

    const { data: raw, error: fe } = await supabase.from('gestion_status').select('*').eq('id_unico', id).maybeSingle();
    if (fe) return { success: false, error: fe.message };
    if (!raw) return { success: false, error: 'Pedido no encontrado' };
    if (String(raw.estado_flujo).trim() !== 'RECHAZADO') {
      return { success: false, error: `Solo se puede restaurar RECHAZADO. Estado actual: ${raw.estado_flujo}` };
    }

    let timeline = [];
    try {
      timeline = typeof raw.timeline === 'string' ? JSON.parse(raw.timeline || '[]') : raw.timeline || [];
    } catch (_) {
      timeline = [];
    }
    if (!Array.isArray(timeline)) timeline = [];
    timeline.push({
      fecha: new Date().toLocaleString('es-PE'),
      user: String(usuario || '').trim() || 'Sistema',
      accion: `🔄 RESTAURADO de RECHAZADO a Z001 por ${usuario}`,
      comment: 'Pedido reactivado.',
      status: 'success'
    });

    const patch = {
      estado_flujo: 'PENDIENTE_Z001',
      aprobador_z000: usuario,
      motivo_rechazo: null,
      timeline,
      sub_estado_tej: null,
      sub_estado_tint: null,
      fecha_sub_estado_tej: null,
      fecha_sub_estado_tint: null,
      tipo_pedido: null,
      ghost_visible_para: null,
      pendiente_tinto: false
    };

    const { error } = await supabase.from('gestion_status').update(patch).eq('id_unico', id);
    if (error) return { success: false, error: error.message };
    return { success: true, estadoNuevo: 'PENDIENTE_Z001', id };
  },

  async updateSubEstado(id_unico, area, nuevoSubEstado, usuario) {
    const c = await ensureClient();
    if (!c.ok) return { success: false, error: c.error };
    const a = String(area || '').trim().toUpperCase();
    if (a !== 'TEJ' && a !== 'TINT') return { success: false, error: "Área debe ser 'TEJ' o 'TINT'" };

    const { data: raw, error: fe } = await supabase.from('gestion_status').select('*').eq('id_unico', id_unico).maybeSingle();
    if (fe) return { success: false, error: fe.message };
    if (!raw) return { success: false, error: 'Pedido no encontrado' };

    const ahora = new Date().toLocaleString('es-PE');
    const patch = {};
    if (a === 'TEJ') {
      patch.sub_estado_tej = String(nuevoSubEstado || '').trim().toUpperCase();
      patch.fecha_sub_estado_tej = ahora;
    } else {
      patch.sub_estado_tint = String(nuevoSubEstado || '').trim().toUpperCase();
      patch.fecha_sub_estado_tint = ahora;
    }

    let timeline = [];
    try {
      timeline = typeof raw.timeline === 'string' ? JSON.parse(raw.timeline || '[]') : raw.timeline || [];
    } catch (_) {
      timeline = [];
    }
    if (!Array.isArray(timeline)) timeline = [];
    const emoji = a === 'TEJ' ? '🧵' : '🎨';
    const label = a === 'TEJ' ? 'Tejeduría' : 'Tintorería';
    timeline.push({
      fecha: ahora,
      user: String(usuario || '').trim() || 'Sistema',
      accion: `${emoji} ${label}: → ${nuevoSubEstado}`,
      comment: '',
      status: 'success',
      tipo: 'subestado',
      area: a
    });
    patch.timeline = timeline;

    const { error } = await supabase.from('gestion_status').update(patch).eq('id_unico', id_unico);
    if (error) return { success: false, error: error.message };
    return { success: true, id: id_unico, area: a, subEstadoNuevo: nuevoSubEstado };
  },

  async rollbackSubEstado(id_unico, area, motivo, usuario) {
    const c = await ensureClient();
    if (!c.ok) return { success: false, error: c.error };
    const a = String(area || '').trim().toUpperCase();
    if (a !== 'TEJ' && a !== 'TINT') return { success: false, error: "Área debe ser 'TEJ' o 'TINT'" };

    const { data: raw, error: fe } = await supabase.from('gestion_status').select('*').eq('id_unico', id_unico).maybeSingle();
    if (fe) return { success: false, error: fe.message };
    if (!raw) return { success: false, error: 'Pedido no encontrado' };

    const col = a === 'TEJ' ? 'sub_estado_tej' : 'sub_estado_tint';
    const fechaCol = a === 'TEJ' ? 'fecha_sub_estado_tej' : 'fecha_sub_estado_tint';
    const actual = String(raw[col] || '').trim().toUpperCase();
    const prev = subAnterior(a, actual);
    if (!prev.ok) return { success: false, error: prev.error };

    const ahora = new Date().toLocaleString('es-PE');
    const patch = { [col]: prev.valor, [fechaCol]: ahora };

    let timeline = [];
    try {
      timeline = typeof raw.timeline === 'string' ? JSON.parse(raw.timeline || '[]') : raw.timeline || [];
    } catch (_) {
      timeline = [];
    }
    if (!Array.isArray(timeline)) timeline = [];
    timeline.push({
      fecha: ahora,
      user: String(usuario || '').trim() || 'Sistema',
      accion: `⏪ ${a === 'TEJ' ? 'Tejeduría' : 'Tintorería'}: rollback sub-estado`,
      comment: String(motivo || '').trim(),
      status: 'warning',
      tipo: 'rollback_subestado',
      area: a
    });
    patch.timeline = timeline;

    const { error } = await supabase.from('gestion_status').update(patch).eq('id_unico', id_unico);
    if (error) return { success: false, error: error.message };
    return { success: true, id: id_unico, area: a, subEstadoNuevo: prev.valor };
  },

  async getPlanificacion() {
    const c = await ensureClient();
    if (!c.ok) return { success: false, error: c.error, data: [] };
    const { data, error } = await supabase.from('planificacion').select('*');
    if (error) return { success: false, error: error.message, data: [] };
    return { success: true, data: data || [] };
  },

  async getUsuarios() {
    const c = await ensureClient();
    if (!c.ok) return { success: false, error: c.error };
    const { data, error } = await supabase.from('usuarios').select('*');
    if (error) return { success: false, error: error.message };
    return { success: true, data: data || [] };
  },

  async login(username, password) {
    const c = await ensureClient();
    if (!c.ok) return { success: false, error: c.error };
    const u = String(username || '').trim();
    const p = String(password || '');
    const { data, error } = await supabase
      .from('usuarios')
      .select('*')
      .eq('username', u)
      .eq('password', p)
      .maybeSingle();
    if (error) return { success: false, error: error.message };
    if (!data) return { success: false, error: 'Credenciales incorrectas' };
    const { password: _pw, ...user } = data;
    return { success: true, user };
  }
};
