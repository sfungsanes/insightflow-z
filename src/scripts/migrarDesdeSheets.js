import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadDotEnv(filePath) {
  let content;
  try {
    content = readFileSync(filePath, 'utf8');
  } catch {
    return;
  }
  for (const line of content.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    const key = t.slice(0, eq).trim();
    let val = t.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    process.env[key] = val;
  }
}

loadDotEnv(join(__dirname, '../../.env'));

const VITE_API_URL = process.env.VITE_API_URL;
const VITE_SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const VITE_SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY;

function first(p, keys) {
  for (const k of keys) {
    if (p[k] !== undefined && p[k] !== null) return p[k];
  }
  return undefined;
}

function safeJsonParse(str, fallback) {
  try {
    return JSON.parse(str || 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

function asText(v) {
  return v === undefined || v === null ? undefined : String(v);
}

function buildRow(p, sourceMap) {
  const row = {};
  for (const [target, keys] of Object.entries(sourceMap)) {
    const val = first(p, keys);
    if (val !== undefined) row[target] = val;
  }
  return row;
}

const MAESTRO_SOURCE_MAP = {
  // Lista blanca exacta pedida para maestro_pedidos
  id_unico: ['id_unico'],
  cod_pedido: ['CodPedido', 'codPedido'],
  item: ['Item', 'item'],
  cod_articulo: ['CodArticulo', 'articulo'],
  des_articulo: ['DesArticulo'],
  nombre_color: ['NombreColor'],
  cod_color_largo: ['CodColorLargo'],
  combinacion: ['Combinacion'],
  cod_acabado: ['CodAcabado'],
  ancho: ['Ancho'],
  metros: ['Metros', 'metros'],
  precio: ['Precio'],
  valor: ['Valor', 'valor'],
  fecha: ['FechaProg', 'Fecha', 'fechaProg'],
  hora: ['Hora', 'hora'],
  cod_cliente: ['CodCliente', 'codCliente'],
  nombre_cliente: ['NombreCliente', 'cliente'],
  cod_vendedor: ['CodVendedor'],
  nombre_vendedor: ['NombreVendedor', 'nombreVendedor'],
  tipo_tela: ['TipoTela', 'tipoTela'],
  tipo_mercado: ['TipoMercado', 'tipoMercado'],
  observacion_pedido: ['ObservacionPedido', 'observacionPedido'],
  estado_erp: ['EstadoERP', 'estadoERP'],
  orden_modificada: ['OrdenModificada', 'ordenModificada'],
  fecha_ultimo_sync: ['FechaUltimoSync'],
  destino_area: ['DestinoArea', 'destinoArea'],
  tipo_tenido: ['TipoTenido', 'tipoTenido'],
  cod_uso: ['CodUso', 'codUso'],
  numero_articulo: ['NumeroArticulo', 'numeroArticulo']
};

const GESTION_SOURCE_MAP = {
  // Lista blanca exacta pedida para gestion_status
  id_unico: ['id_unico'],
  estado_flujo: ['EstadoFlujo', 'estadoFlujo'],
  timeline: ['Timeline', 'timeline'],
  aprobador_z000: ['Aprobador_Z000'],
  fecha_z000: ['Fecha_Z000', 'fecha_z000'],
  comentario_z000: ['Comentario_Z000', 'comentario_z000'],
  aprobador_z001: ['Aprobador_Z001'],
  fecha_z001: ['Fecha_Z001', 'fecha_z001'],
  comentario_z001: ['Comentario_Z001', 'comentario_z001'],
  aprobador_z002: ['Aprobador_Z002'],
  fecha_z002: ['Fecha_Z002', 'fecha_z002'],
  comentario_z002: ['Comentario_Z002', 'comentario_z002'],
  receptor_z003: ['Receptor_Z003'],
  receptor_z003_tej: ['Receptor_Z003_Tej'],
  receptor_z003_tint: ['Receptor_Z003_Tint'],
  destino_area: ['DestinoArea', 'destinoArea'],
  tipo_pedido: ['TipoPedido'],
  tipo_pedido_pcp: ['TipoPedidoPCP', 'tipoPedidoPCP'],
  sub_estado_tej: ['SubEstadoTej', 'subEstadoTej'],
  sub_estado_tint: ['SubEstadoTint', 'subEstadoTint'],
  fecha_sub_estado_tej: ['Fecha_SubEstadoTej', 'fecha_sub_estado_tej'],
  fecha_sub_estado_tint: ['Fecha_SubEstadoTint', 'fecha_sub_estado_tint'],
  comentarios_pcp: ['ComentariosPCP', 'comentariosPCP'],
  enlaces_pcp: ['EnlacesPCP', 'enlacesPCP'],
  pendiente_tinto: ['PendienteTinto'],
  ghost_visible_para: ['GhostVisiblePara'],
  motivo_rechazo: ['Motivo_Rechazo'],
  alerta_cambio: ['AlertaCambio'],
  admin_override_user: ['AdminOverrideUser'],
  admin_set_status_user: ['AdminSetStatusUser'],
  admin_set_status_motivo: ['AdminSetStatusMotivo']
};

function flatToMaestroSnake(p) {
  const row = buildRow(p, MAESTRO_SOURCE_MAP);
  // Siempre como texto tal cual (sin conversión a Date)
  if (row.fecha_ultimo_sync !== undefined) row.fecha_ultimo_sync = asText(row.fecha_ultimo_sync);
  if (row.fecha !== undefined) row.fecha = asText(row.fecha);
  return row;
}

function flatToGestionSnake(p) {
  const row = buildRow(p, GESTION_SOURCE_MAP);
  const tl = first(p, ['Timeline', 'timeline']);
  if (tl !== undefined) {
    row.timeline = typeof tl === 'string' ? safeJsonParse(tl, []) : tl;
  }

  if (row.comentarios_pcp !== undefined && typeof row.comentarios_pcp !== 'string') {
    row.comentarios_pcp = JSON.stringify(row.comentarios_pcp);
  }
  if (row.enlaces_pcp !== undefined && typeof row.enlaces_pcp !== 'string') {
    row.enlaces_pcp = JSON.stringify(row.enlaces_pcp);
  }

  // Todos los campos de fecha como texto tal cual
  const fechaFields = [
    'fecha_z000',
    'fecha_z001',
    'fecha_z002',
    'fecha_sub_estado_tej',
    'fecha_sub_estado_tint'
  ];
  for (const f of fechaFields) {
    if (row[f] !== undefined) row[f] = asText(row[f]);
  }

  return row;
}

async function main() {
  if (!VITE_API_URL) {
    console.error('Falta VITE_API_URL en .env');
    process.exit(1);
  }
  if (!VITE_SUPABASE_URL || !VITE_SUPABASE_ANON_KEY) {
    console.error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY en .env');
    process.exit(1);
  }

  const supabase = createClient(VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY);

  const res = await fetch(VITE_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'getPedidosCompletos' })
  });

  let json;
  try {
    json = await res.json();
  } catch (e) {
    console.error('Respuesta no es JSON:', e.message);
    process.exit(1);
  }

  if (!json.success) {
    console.error('Apps Script respondió error:', json.error || json);
    process.exit(1);
  }

  const pedidos = Array.isArray(json.pedidos) ? json.pedidos : [];
  let migrated = 0;

  for (const p of pedidos) {
    const id = String(p.id_unico ?? '').trim();
    if (!id) {
      console.warn('Ítem sin id_unico, se omite.');
      continue;
    }

    const maestroRow = flatToMaestroSnake(p);
    const gestionRow = flatToGestionSnake(p);

    maestroRow.id_unico = id;
    gestionRow.id_unico = id;

    const { error: errM } = await supabase
      .from('maestro_pedidos')
      .upsert(maestroRow, { onConflict: 'id_unico' });

    if (errM) {
      console.warn(`maestro_pedidos upsert falló (${id}):`, errM.message);
      continue;
    }

    const { error: errG } = await supabase
      .from('gestion_status')
      .upsert(gestionRow, { onConflict: 'id_unico' });

    if (errG) {
      console.warn(`gestion_status upsert falló (${id}):`, errG.message);
      continue;
    }

    migrated += 1;
  }

  console.log(`Migrados ${migrated} pedidos (de ${pedidos.length} recibidos).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
