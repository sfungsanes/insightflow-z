// =================================================================
// 🚀 INSIGHTFLOW Z - BACKEND MASTER v6.4 (TIMELINE-CENTRIC: AlertaCambio en GestionStatus)
// =================================================================
// MaestroPedidos = espejo del ERP (sin banderas). Ciclo de vida y alertas en GestionStatus:
// AlertaCambio + detalle en Timeline ("Metros: 1000 → 1200"). Frontend usa AlertaCambio u OrdenModificada.

const HOJAS = {
  MAESTRO: 'MaestroPedidos',
  GESTION: 'GestionStatus',
  USUARIOS: 'Usuarios',
  PLANIFICACION: 'Planificacion',
  AGENDA: 'Agenda'
};

const ID_COL = 'id_unico';

// 🛡️ Solo si cambia uno de estos se resetea a Z000
const CAMPOS_CRITICOS = [
  'Metros', 'Precio', 'Valor',
  'CodArticulo', 'NumeroArticulo', 'DesArticulo',
  'CodColorCorto', 'CodColorLargo', 'NombreColor',
  'Combinacion', 'Combina',
  'CodAcabado', 'Ancho', 'CodUso', 'TipoTenido'
];

// =================================================================
// 🌐 ENDPOINT PRINCIPAL
// =================================================================
function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    return respuestaJSON({ success: false, error: "Servidor ocupado, intenta de nuevo" });
  }
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return respuestaJSON({ success: false, error: "No se recibieron datos" });
    }
    let data;
    try { data = JSON.parse(e.postData.contents); } catch (parseError) {
      return respuestaJSON({ success: false, error: "JSON inválido: " + parseError.toString() });
    }
    const action = String(data.action || '').trim().toLowerCase();
    if (!action) return respuestaJSON({ success: false, error: "Falta el parámetro 'action'" });
    let result = { success: false, error: 'Acción no válida: ' + data.action };
    switch (action) {
      case 'upsertmaestro': result = upsertMaestroPedidos(data.pedidos); break;
      case 'getpedidoscompletos': result = getPedidosCompletos(); break;
      case 'updatestatus': result = updateGestionStatus(data.id, data.updates); break;
      case 'rollbackpedido': result = rollbackPedido(data.id, data.motivo, data.usuario); break;
      case 'restorerejected': result = restoreRejected(data.id, data.usuario); break;
      case 'login': result = loginUsuario(data.username, data.password); break;
      case 'getusuarios': result = getHojaData(HOJAS.USUARIOS); break;
      case 'getplanificacion': result = getHojaData(HOJAS.PLANIFICACION); break;
      case 'updateplanificacion': result = updateCelda(HOJAS.PLANIFICACION, data.id, data.field, data.value); break;
      case 'getagenda': result = getHojaData(HOJAS.AGENDA); break;
      case 'updateagenda': result = updateCelda(HOJAS.AGENDA, data.id, data.field, data.value); break;
      case 'ping': result = { success: true, message: 'pong', timestamp: new Date().toISOString() }; break;
    }
    return respuestaJSON(result);
  } catch (error) {
    Logger.log('ERROR en doPost: ' + error.toString());
    return respuestaJSON({ success: false, error: 'Error interno: ' + error.toString() });
  } finally {
    lock.releaseLock();
  }
}

function respuestaJSON(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// =================================================================
// 📦 UPSERT MAESTRO v6.3 (FIX: IGNORAR FECHAS EN COMPARACIÓN)
// =================================================================
function upsertMaestroPedidos(pedidosNuevos) {
  if (!pedidosNuevos || !Array.isArray(pedidosNuevos)) {
    return { success: false, error: "Se requiere un array de pedidos" };
  }
  if (pedidosNuevos.length === 0) {
    return { success: true, insertados: 0, actualizados: 0, eliminados: 0, total: 0, message: "No hay pedidos para sincronizar" };
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(HOJAS.MAESTRO);
  const sheetGestion = ss.getSheetByName(HOJAS.GESTION);
  if (!sheet) return { success: false, error: "Hoja '" + HOJAS.MAESTRO + "' no existe" };
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idIndex = headers.indexOf(ID_COL);
  const codPedidoIndex = headers.indexOf('CodPedido');
  const estadoERPIndex = headers.indexOf('EstadoERP');
  if (idIndex === -1) return { success: false, error: "Columna 'id_unico' no encontrada en MaestroPedidos" };
  const existingMap = {};
  const pedidosExistentes = {};
  for (let i = 1; i < data.length; i++) {
    const idUnico = String(data[i][idIndex] || '').trim();
    const codPedido = String(data[i][codPedidoIndex] || '').trim();
    if (idUnico) {
      existingMap[idUnico] = i + 1;
      if (codPedido) {
        if (!pedidosExistentes[codPedido]) pedidosExistentes[codPedido] = [];
        pedidosExistentes[codPedido].push(idUnico);
      }
    }
  }
  const pedidosEnSync = {};
  const idsEnSync = new Set();
  const codPedidosParaResetear = new Set();
  pedidosNuevos.forEach(function(pedido) {
    if (!pedido.id_unico) pedido.id_unico = generarIdUnico(pedido);
    const codPedido = String(pedido.CodPedido || '').trim();
    const idUnico = String(pedido.id_unico || '').trim();
    if (codPedido && idUnico) {
      if (!pedidosEnSync[codPedido]) pedidosEnSync[codPedido] = [];
      pedidosEnSync[codPedido].push(idUnico);
      idsEnSync.add(idUnico);
    }
  });
  const idsAEliminar = [];
  Object.keys(pedidosEnSync).forEach(function(codPedido) {
    if (pedidosExistentes[codPedido]) {
      pedidosExistentes[codPedido].forEach(function(idExistente) {
        if (!idsEnSync.has(idExistente)) {
          idsAEliminar.push(idExistente);
          codPedidosParaResetear.add(codPedido);
        }
      });
    }
  });
  let eliminados = 0;
  if (estadoERPIndex >= 0 && idsAEliminar.length > 0) {
    idsAEliminar.forEach(function(idUnico) {
      const rowNum = existingMap[idUnico];
      if (rowNum) {
        sheet.getRange(rowNum, estadoERPIndex + 1).setValue('ELIMINADO_ERP');
        marcarEliminadoEnGestion(sheetGestion, idUnico);
        eliminados++;
      }
    });
  }
  let insertados = 0;
  let actualizados = 0;
  const nuevosParaGestion = [];
  const ahora = new Date().toLocaleString('es-PE');
  const detallesPorCod = {};
  pedidosNuevos.forEach(function(pedido) {
    pedido.FechaUltimoSync = ahora;
    pedido.EstadoERP = 'ACTIVO';
    if (existingMap[pedido.id_unico]) {
      const rowNum = existingMap[pedido.id_unico];
      const filaActual = data[rowNum - 1];
      const cambioCritico = esCambioCritico(headers, filaActual, pedido);
      const hayDiferencia = filasSonDiferentesCualquiera(headers, filaActual, pedido);
      if (hayDiferencia) {
        const rowDataUpdate = headers.map(function(h, idx) {
          return pedido[h] !== undefined ? pedido[h] : filaActual[idx];
        });
        const idxFecha = headers.indexOf('FechaUltimoSync');
        if (idxFecha >= 0) rowDataUpdate[idxFecha] = ahora;
        const idxEstado = headers.indexOf('EstadoERP');
        if (idxEstado >= 0) rowDataUpdate[idxEstado] = 'ACTIVO';
        sheet.getRange(rowNum, 1, 1, headers.length).setValues([rowDataUpdate]);
        if (cambioCritico && pedido.CodPedido) {
          codPedidosParaResetear.add(pedido.CodPedido);
          const cod = String(pedido.CodPedido).trim();
          if (!detallesPorCod[cod]) detallesPorCod[cod] = [];
          detallesPorCod[cod].push({ idUnico: pedido.id_unico, detalle: obtenerDetalleCambios(headers, filaActual, pedido) });
        }
        actualizados++;
      } else {
        const idxFecha = headers.indexOf('FechaUltimoSync');
        if (idxFecha >= 0) sheet.getRange(rowNum, idxFecha + 1).setValue(ahora);
      }
    } else {
      const rowDataInsert = headers.map(function(h) { return pedido[h] !== undefined ? pedido[h] : ''; });
      sheet.appendRow(rowDataInsert);
      insertados++;
      nuevosParaGestion.push(pedido.id_unico);
      if (pedido.CodPedido && pedidosExistentes[pedido.CodPedido]) codPedidosParaResetear.add(pedido.CodPedido);
    }
  });
  if (sheetGestion && nuevosParaGestion.length > 0) {
    const gestionData = sheetGestion.getDataRange().getValues();
    const gestionHeaders = gestionData[0];
    const gestionExistente = new Set();
    const idIdx = gestionHeaders.indexOf('id_unico');
    for (let i = 1; i < gestionData.length; i++) gestionExistente.add(String(gestionData[i][idIdx] || '').trim());
    nuevosParaGestion.forEach(function(id) {
      if (!gestionExistente.has(id)) {
        const gestionRow = gestionHeaders.map(function(h) {
          if (h === 'id_unico') return id;
          if (h === 'EstadoFlujo') return 'PENDIENTE_Z000';
          if (h === 'Timeline') return JSON.stringify([{ fecha: ahora, accion: '📥 Pedido Sincronizado desde ERP', user: 'Sistema', status: 'info' }]);
          if (h === 'ComentariosPCP' || h === 'EnlacesPCP') return '[]';
          return '';
        });
        sheetGestion.appendRow(gestionRow);
      }
    });
  }
  const listaPedidosReset = Array.from(codPedidosParaResetear);
  let resetsEjecutados = 0;
  if (listaPedidosReset.length > 0) {
    listaPedidosReset.forEach(function(cod) { marcarPedidoModificadoPorERP(cod, detallesPorCod[cod] || []); resetsEjecutados++; });
  }
  return {
    success: true,
    insertados: insertados,
    actualizados: actualizados,
    eliminados: eliminados,
    resetsZ000: resetsEjecutados,
    pedidosReseteados: listaPedidosReset,
    total: pedidosNuevos.length
  };
}

// =================================================================
// 🧠 DETECCIÓN DE CAMBIOS (v6.3: IGNORAR FECHAS PARA EVITAR FALSOS POSITIVOS)
// =================================================================
function esCambioCritico(headers, filaActual, pedidoNuevo) {
  for (let i = 0; i < headers.length; i++) {
    const header = headers[i];
    if (CAMPOS_CRITICOS.indexOf(header) === -1) continue;
    if (pedidoNuevo[header] === undefined) continue;
    const valHoja = normalizarValor(filaActual[i]);
    const valNuevo = normalizarValor(pedidoNuevo[header]);
    if (valHoja !== valNuevo) return true;
  }
  return false;
}

function filasSonDiferentesCualquiera(headers, filaActual, pedidoNuevo) {
  // Sheets devuelve Date para fechas; ERP envía string → siempre "diferentes". Ignorar en comparación.
  const ignorarSiempre = [
    'FechaUltimoSync', 'OrdenModificada', 'OrdenModific', 'EstadoERP', 'id_unico',
    'DestinoArea', 'TipoPedidoPCP', 'SubEstadoTej', 'SubEstadoTint',
    'Fecha', 'Hora', 'FechaSolicitud', 'FechaPrograma', 'FechaDespacho',
    'ObservacionPedido', 'ObservacionItem'
  ];
  for (let i = 0; i < headers.length; i++) {
    const header = headers[i];
    if (ignorarSiempre.indexOf(header) >= 0) continue;
    if (pedidoNuevo[header] === undefined) continue;
    const valHoja = normalizarValor(filaActual[i]);
    const valNuevo = normalizarValor(pedidoNuevo[header]);
    if (valHoja !== valNuevo) return true;
  }
  return false;
}

function normalizarValor(val) {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  const num = parseFloat(s);
  if (!isNaN(num) && s !== '') return num;
  return s;
}

/** Devuelve texto "Campo: valorHoja → valorERP" para cada campo crítico que cambió (para Timeline). */
function obtenerDetalleCambios(headers, filaActual, pedido) {
  const lineas = [];
  for (let i = 0; i < headers.length; i++) {
    const h = headers[i];
    if (CAMPOS_CRITICOS.indexOf(h) === -1 || pedido[h] === undefined) continue;
    const vH = normalizarValor(filaActual[i]);
    const vE = normalizarValor(pedido[h]);
    if (vH !== vE) lineas.push(h + ': ' + vH + ' → ' + vE);
  }
  return lineas.length ? lineas.join(' | ') : 'Modificación detectada en datos críticos';
}

// =================================================================
// 🚨 REGISTRAR EN GESTION: AlertaCambio + Timeline con detalle (NO toca Maestro)
// =================================================================
function marcarPedidoModificadoPorERP(codPedido, listaDetalles) {
  if (!codPedido || String(codPedido).trim() === '') return;
  listaDetalles = listaDetalles || [];
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetMaestro = ss.getSheetByName(HOJAS.MAESTRO);
  const sheetGestion = ss.getSheetByName(HOJAS.GESTION);
  if (!sheetMaestro || !sheetGestion) return;
  const dataMaestro = sheetMaestro.getDataRange().getValues();
  const headersMaestro = dataMaestro[0];
  const colCodPedido = headersMaestro.indexOf('CodPedido');
  const colEstadoERP = headersMaestro.indexOf('EstadoERP');
  const colIdUnicoM = headersMaestro.indexOf('id_unico');
  const codStr = String(codPedido).trim();
  const idsAfectados = [];
  if (colCodPedido >= 0) {
    for (let i = 1; i < dataMaestro.length; i++) {
      const rowCod = String(dataMaestro[i][colCodPedido] || '').trim();
      if (rowCod === codStr) {
        if (colEstadoERP >= 0) {
          const estadoERP = String(dataMaestro[i][colEstadoERP] || '').trim().toUpperCase();
          if (estadoERP === 'ELIMINADO_ERP') continue;
        }
        const idUnico = String(dataMaestro[i][colIdUnicoM] || '');
        if (idUnico) idsAfectados.push(idUnico);
      }
    }
  }
  if (idsAfectados.length === 0) return;
  const dataGestion = sheetGestion.getDataRange().getValues();
  const headersGestion = dataGestion[0];
  const idIndexG = headersGestion.indexOf('id_unico');
  const colEstadoG = headersGestion.indexOf('EstadoFlujo');
  const colTimelineG = headersGestion.indexOf('Timeline');
  let colAlerta = headersGestion.indexOf('AlertaCambio');
  if (colAlerta === -1) {
    sheetGestion.getRange(1, headersGestion.length + 1).setValue('AlertaCambio');
    colAlerta = headersGestion.length;
  }
  if (idIndexG < 0 || colEstadoG < 0) return;
  const columnasALimpiar = [
    'Aprobador_Z000', 'Fecha_Z000', 'Comentario_Z000',
    'Aprobador_Z001', 'Fecha_Z001', 'Comentario_Z001',
    'Aprobador_Z002', 'Fecha_Z002', 'Comentario_Z002',
    'Receptor_Z003', 'Receptor_Z003_Tej', 'Receptor_Z003_Tint'
  ];
  const ahora = new Date().toLocaleString('es-PE');
  for (let i = 1; i < dataGestion.length; i++) {
    const idUnico = String(dataGestion[i][idIndexG] || '').trim();
    if (idsAfectados.indexOf(idUnico) === -1) continue;
    const row = i + 1;
    const estadoActual = String(dataGestion[i][colEstadoG] || '').trim();
    if (estadoActual === 'ELIMINADO_ERP') continue;
    const detalleItem = listaDetalles.find(function(d) { return d.idUnico === idUnico; });
    const comment = (detalleItem && detalleItem.detalle) ? detalleItem.detalle : 'Modificación en pedido (revisar ítems)';
    sheetGestion.getRange(row, colEstadoG + 1).setValue('PENDIENTE_Z000');
    sheetGestion.getRange(row, colAlerta + 1).setValue(true);
    columnasALimpiar.forEach(function(colName) {
      const ci = headersGestion.indexOf(colName);
      if (ci >= 0) sheetGestion.getRange(row, ci + 1).clearContent();
    });
    if (colTimelineG >= 0) {
      let timeline = [];
      try { timeline = JSON.parse(dataGestion[i][colTimelineG] || '[]'); } catch (e) { timeline = []; }
      timeline.push({
        fecha: ahora,
        user: 'Sistema (Sync)',
        accion: '⚠️ MODIFICACIÓN ERP DETECTADA (Vuelve a Z000)',
        comment: comment,
        status: 'warning'
      });
      sheetGestion.getRange(row, colTimelineG + 1).setValue(JSON.stringify(timeline));
    }
  }
}

function marcarEliminadoEnGestion(sheetGestion, idUnico) {
  if (!sheetGestion) return;
  try {
    const data = sheetGestion.getDataRange().getValues();
    const headers = data[0];
    const idIndex = headers.indexOf('id_unico');
    const colEstado = headers.indexOf('EstadoFlujo');
    const colTimeline = headers.indexOf('Timeline');
    if (idIndex < 0) return;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][idIndex]).trim() === String(idUnico).trim()) {
        const row = i + 1;
        if (colEstado >= 0) sheetGestion.getRange(row, colEstado + 1).setValue('ELIMINADO_ERP');
        if (colTimeline >= 0) {
          let timeline = [];
          try { timeline = JSON.parse(data[i][colTimeline] || '[]'); } catch (e) { timeline = []; }
          timeline.push({ fecha: new Date().toLocaleString('es-PE'), user: 'Sistema', accion: '🗑️ ELIMINADO - Item removido del ERP', status: 'error' });
          sheetGestion.getRange(row, colTimeline + 1).setValue(JSON.stringify(timeline));
        }
        break;
      }
    }
  } catch (e) { Logger.log(e); }
}

// =================================================================
// 🔗 GET PEDIDOS COMPLETOS (formato esperado por frontend)
// =================================================================
function getPedidosCompletos() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetMaestro = ss.getSheetByName(HOJAS.MAESTRO);
    const sheetGestion = ss.getSheetByName(HOJAS.GESTION);
    if (!sheetMaestro) return { success: false, error: "Hoja '" + HOJAS.MAESTRO + "' no existe" };
    if (sheetMaestro.getLastRow() < 2) return { success: true, pedidos: [], total: 0 };
    const dataMaestro = sheetMaestro.getDataRange().getDisplayValues();
    const headersMaestro = dataMaestro[0];
    const idxEstadoERP = headersMaestro.indexOf('EstadoERP');
    const idxOrdenModificada = Math.max(headersMaestro.indexOf('OrdenModificada'), headersMaestro.indexOf('OrdenModific'));
    const gestionMap = {};
    if (sheetGestion && sheetGestion.getLastRow() >= 2) {
      const dataGestion = sheetGestion.getDataRange().getDisplayValues();
      const headersGestion = dataGestion[0];
      const gestionIdIndex = headersGestion.indexOf('id_unico');
      for (let i = 1; i < dataGestion.length; i++) {
        const row = dataGestion[i];
        const id = String(row[gestionIdIndex] || '').trim();
        if (!id) continue;
        gestionMap[id] = {};
        headersGestion.forEach(function(h, idx) {
          if (h !== 'id_unico') {
            let val = row[idx];
            if (h === 'Timeline') { try { val = JSON.parse(val); } catch (e) { val = []; } }
            else if (h === 'ComentariosPCP' || h === 'EnlacesPCP') { if (!val || val.trim() === '') val = '[]'; }
            gestionMap[id][h] = val;
          }
        });
      }
    }
    const pedidos = [];
    for (let i = 1; i < dataMaestro.length; i++) {
      const row = dataMaestro[i];
      const obj = {};
      headersMaestro.forEach(function(h, idx) { obj[h] = row[idx]; });
      if (idxEstadoERP >= 0) {
        const estadoERP = String(row[idxEstadoERP] || '').trim().toUpperCase();
        if (estadoERP === 'ELIMINADO_ERP') continue;
        obj.EstadoERP = estadoERP || 'ACTIVO';
      }
      const gestion = gestionMap[obj.id_unico] || {};
      Object.keys(gestion).forEach(function(key) { obj[key] = gestion[key]; });
      if (!obj.EstadoFlujo) obj.EstadoFlujo = 'PENDIENTE_Z000';
      if (!obj.Timeline) obj.Timeline = [];
      if (!obj.ComentariosPCP) obj.ComentariosPCP = '[]';
      if (!obj.EnlacesPCP) obj.EnlacesPCP = '[]';
      if (!obj.DestinoArea) obj.DestinoArea = '';
      if (!obj.TipoPedidoPCP) obj.TipoPedidoPCP = '';
      if (!obj.SubEstadoTej) obj.SubEstadoTej = '';
      if (!obj.SubEstadoTint) obj.SubEstadoTint = '';
      if (idxOrdenModificada >= 0) {
        const valorModificada = String(row[idxOrdenModificada]).trim().toUpperCase();
        obj.OrdenModificada = (valorModificada === 'TRUE' || valorModificada === '1' || valorModificada === 'VERDADERO');
      } else {
        obj.OrdenModificada = false;
      }
      var ac = gestionMap[obj.id_unico] && gestionMap[obj.id_unico].AlertaCambio;
      obj.AlertaCambio = (ac === true || ac === 'TRUE' || ac === '1' || ac === 1);
      pedidos.push(obj);
    }
    return { success: true, pedidos: pedidos, total: pedidos.length, timestamp: new Date().toISOString() };
  } catch (error) {
    Logger.log(error);
    return { success: false, error: 'Error al obtener pedidos: ' + error.toString() };
  }
}

// =================================================================
// ✏️ UPDATE STATUS (frontend envía id_unico + updates; limpiar OrdenModificada al pasar Z001)
// =================================================================
function updateGestionStatus(id, updates) {
  if (!id) return { success: false, error: "Falta ID" };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(HOJAS.GESTION);
  const sheetMaestro = ss.getSheetByName(HOJAS.MAESTRO);
  if (!sheet) return { success: false, error: "No existe hoja Gestion" };
  const data = sheet.getDataRange().getValues();
  let headers = data[0];
  const idIndex = headers.indexOf('id_unico');
  if (idIndex < 0) return { success: false, error: "Falta columna id_unico" };
  let rowIndex = -1;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idIndex]).trim() === String(id).trim()) { rowIndex = i + 1; break; }
  }
  const blacklistColumnas = ['OrdenModificada', 'ordenModificada', 'OrdenModific', 'FechaUltimoSync', 'EstadoERP', 'Metros', 'Precio', 'CodArticulo', 'CodColorCorto'];
  Object.keys(updates).forEach(key => {
    if (blacklistColumnas.indexOf(key) >= 0) return;
    if (headers.indexOf(key) === -1) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(key);
      headers.push(key);
    }
  });
  if (rowIndex === -1) {
    const newRow = headers.map(h => {
      if (h === 'id_unico') return id;
      if (updates[h] !== undefined && blacklistColumnas.indexOf(h) === -1)
        return (h === 'Timeline' && typeof updates[h] !== 'string') ? JSON.stringify(updates[h]) : updates[h];
      return (h.includes('Comentarios') || h.includes('Enlaces')) ? '[]' : '';
    });
    sheet.appendRow(newRow);
    if (updates.EstadoFlujo === 'PENDIENTE_Z001') {
      limpiarBanderaOrdenModificada(sheetMaestro, id);
    }
    return { success: true, created: true, id: id };
  }
  Object.keys(updates).forEach(key => {
    if (blacklistColumnas.indexOf(key) >= 0) return;
    const colIndex = headers.indexOf(key);
    if (colIndex > -1) {
      let val = updates[key];
      if (key === 'Timeline' && typeof val !== 'string') val = JSON.stringify(val);
      sheet.getRange(rowIndex, colIndex + 1).setValue(val);
    }
  });
  if (updates.EstadoFlujo === 'PENDIENTE_Z001') {
    limpiarBanderaOrdenModificada(sheetMaestro, id);
    var colAlerta = headers.indexOf('AlertaCambio');
    if (colAlerta >= 0) sheet.getRange(rowIndex, colAlerta + 1).setValue(false);
  }
  return { success: true, updated: true, id: id };
}

function limpiarBanderaOrdenModificada(sheetMaestro, idUnico) {
  if (!sheetMaestro) return;
  const data = sheetMaestro.getDataRange().getValues();
  const headers = data[0];
  const idIndex = headers.indexOf('id_unico');
  const colOrdenModificada = Math.max(headers.indexOf('OrdenModificada'), headers.indexOf('OrdenModific'));
  if (colOrdenModificada < 0 || idIndex < 0) return;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idIndex]).trim() === String(idUnico).trim()) {
      sheetMaestro.getRange(i + 1, colOrdenModificada + 1).setValue('FALSE');
      break;
    }
  }
}

// =================================================================
// 👤 LOGIN
// =================================================================
function loginUsuario(username, password) {
  if (!username || !password) return { success: false, error: "Faltan credenciales" };
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJAS.USUARIOS);
    if (!sheet) return { success: false, error: "Hoja USUARIOS no existe" };
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      const user = {};
      headers.forEach((h, idx) => { user[h] = row[idx]; });
      if (user.username === username && user.password === password) {
        const activo = user.activo;
        if (activo === true || activo === 'TRUE' || activo === 'VERDADERO' || activo === 1) {
          delete user.password;
          return { success: true, user: user };
        }
        return { success: false, error: "Usuario inactivo" };
      }
    }
    return { success: false, error: "Credenciales incorrectas" };
  } catch (error) {
    return { success: false, error: 'Error auth: ' + error.toString() };
  }
}

// =================================================================
// ⏪ ROLLBACK PEDIDO (un paso atrás en el flujo)
// =================================================================
function rollbackPedido(id, motivo, usuario) {
  if (!id) return { success: false, error: "Se requiere el parámetro 'id'" };
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(HOJAS.GESTION);
    if (!sheet) return { success: false, error: "Hoja GESTION no existe" };
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    const idIndex = headers.indexOf('id_unico');
    if (idIndex < 0) return { success: false, error: "Columna 'id_unico' no encontrada" };
    const colEstado = headers.indexOf('EstadoFlujo');
    const colTimeline = headers.indexOf('Timeline');
    const colTej = headers.indexOf('Receptor_Z003_Tej');
    const colTint = headers.indexOf('Receptor_Z003_Tint');
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][idIndex]).trim() !== String(id).trim()) continue;
      const row = i + 1;
      const estadoActual = String(data[i][colEstado] || '').trim();
      const valorTej = colTej >= 0 ? String(data[i][colTej] || '').trim() : '';
      const valorTint = colTint >= 0 ? String(data[i][colTint] || '').trim() : '';
      const usuarioStr = String(usuario || '').trim();
      let nuevoEstado = '';
      let columnasABorrar = [];
      if (estadoActual === 'LIBERADO_TINT') {
        if (valorTint === usuarioStr || !usuarioStr) { nuevoEstado = 'LIBERADO_TEJ'; columnasABorrar = ['Receptor_Z003_Tint']; }
        else return { success: false, error: 'Solo ' + valorTint + ' puede revertir este estado' };
      } else if (estadoActual === 'LIBERADO_TEJ') {
        if (valorTej === usuarioStr || !usuarioStr) { nuevoEstado = valorTint ? 'LIBERADO_TINT' : 'PENDIENTE_Z003'; columnasABorrar = ['Receptor_Z003_Tej']; }
        else return { success: false, error: 'Solo ' + valorTej + ' puede revertir este estado' };
      } else if (estadoActual === 'LIBERADO') { nuevoEstado = 'PENDIENTE_Z003'; columnasABorrar = ['Receptor_Z003', 'Fecha_Z003', 'Comentario_Z003']; }
      else if (estadoActual === 'PENDIENTE_Z003') { nuevoEstado = 'PENDIENTE_Z002'; columnasABorrar = ['Aprobador_Z002', 'Fecha_Z002', 'Comentario_Z002']; }
      else if (estadoActual === 'PENDIENTE_Z002') { nuevoEstado = 'PENDIENTE_Z001'; columnasABorrar = ['Aprobador_Z001', 'Fecha_Z001', 'Comentario_Z001']; }
      else if (estadoActual === 'PENDIENTE_Z001') { nuevoEstado = 'PENDIENTE_Z000'; columnasABorrar = ['Aprobador_Z000', 'Fecha_Z000', 'Comentario_Z000']; }
      else if (estadoActual === 'PENDIENTE_Z000') return { success: false, error: 'El pedido ya está en el estado inicial (Z000)' };
      else return { success: false, error: 'No se puede revertir desde estado: ' + estadoActual };
      if (colEstado >= 0) sheet.getRange(row, colEstado + 1).setValue(nuevoEstado);
      columnasABorrar.forEach(function(colName) {
        const ci = headers.indexOf(colName);
        if (ci >= 0) sheet.getRange(row, ci + 1).clearContent();
      });
      if (colTimeline >= 0) {
        let timeline = [];
        try { timeline = JSON.parse(data[i][colTimeline] || '[]'); } catch (e) { timeline = []; }
        timeline.push({ fecha: new Date().toLocaleString('es-PE'), user: usuarioStr || 'Sistema', accion: '⏪ REVERTIDO de ' + estadoActual + ' a ' + nuevoEstado, comment: String(motivo || '').trim(), status: 'warning' });
        sheet.getRange(row, colTimeline + 1).setValue(JSON.stringify(timeline));
      }
      return { success: true, estadoAnterior: estadoActual, estadoNuevo: nuevoEstado, id: id };
    }
    return { success: false, error: 'Pedido no encontrado: ' + id };
  } catch (error) {
    Logger.log('Error en rollbackPedido: ' + error.toString());
    return { success: false, error: 'Error al revertir: ' + error.toString() };
  }
}

// =================================================================
// 🔄 RESTORE REJECTED (RECHAZADO → PENDIENTE_Z001)
// =================================================================
function restoreRejected(id, usuario) {
  if (!id) return { success: false, error: "Se requiere el parámetro 'id'" };
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(HOJAS.GESTION);
    if (!sheet) return { success: false, error: "Hoja GESTION no existe" };
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    const idIndex = headers.indexOf('id_unico');
    if (idIndex < 0) return { success: false, error: "Columna 'id_unico' no encontrada" };
    const colEstado = headers.indexOf('EstadoFlujo');
    const colAprobadorZ000 = headers.indexOf('Aprobador_Z000');
    const colFechaZ000 = headers.indexOf('Fecha_Z000');
    const colTimeline = headers.indexOf('Timeline');
    const colMotivoRechazo = headers.indexOf('Motivo_Rechazo');
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][idIndex]).trim() !== String(id).trim()) continue;
      const row = i + 1;
      const estadoActual = String(data[i][colEstado] || '').trim();
      const usuarioStr = String(usuario || '').trim();
      if (estadoActual !== 'RECHAZADO') return { success: false, error: 'Solo se puede restaurar RECHAZADO. Estado actual: ' + estadoActual };
      const nuevoEstado = 'PENDIENTE_Z001';
      if (colEstado >= 0) sheet.getRange(row, colEstado + 1).setValue(nuevoEstado);
      if (colAprobadorZ000 >= 0) sheet.getRange(row, colAprobadorZ000 + 1).setValue(usuarioStr);
      if (colFechaZ000 >= 0) sheet.getRange(row, colFechaZ000 + 1).setValue(new Date().toLocaleString('es-PE'));
      if (colMotivoRechazo >= 0) sheet.getRange(row, colMotivoRechazo + 1).clearContent();
      if (colTimeline >= 0) {
        let timeline = [];
        try { timeline = JSON.parse(data[i][colTimeline] || '[]'); } catch (e) { timeline = []; }
        timeline.push({ fecha: new Date().toLocaleString('es-PE'), user: usuarioStr || 'Sistema', accion: '🔄 RESTAURADO de RECHAZADO a Z001 por ' + usuarioStr, comment: 'Pedido reactivado', status: 'success' });
        sheet.getRange(row, colTimeline + 1).setValue(JSON.stringify(timeline));
      }
      return { success: true, estadoAnterior: estadoActual, estadoNuevo: nuevoEstado, id: id };
    }
    return { success: false, error: 'Pedido no encontrado: ' + id };
  } catch (error) {
    Logger.log('Error en restoreRejected: ' + error.toString());
    return { success: false, error: 'Error al restaurar: ' + error.toString() };
  }
}

// =================================================================
// 📋 HELPERS GENÉRICOS
// =================================================================
function getHojaData(nombreHoja) {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nombreHoja);
    if (!sheet) return { success: false, error: "Hoja '" + nombreHoja + "' no existe" };
    if (sheet.getLastRow() < 2) return { success: true, data: [], total: 0 };
    const data = sheet.getDataRange().getDisplayValues();
    const headers = data[0];
    const rows = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      const obj = {};
      headers.forEach((h, idx) => { obj[h.toLowerCase().replace(/\s/g, '_')] = row[idx]; });
      rows.push(obj);
    }
    return { success: true, data: rows, total: rows.length };
  } catch (error) {
    return { success: false, error: 'Error data: ' + error.toString() };
  }
}

function updateCelda(nombreHoja, id, field, value) {
  if (!nombreHoja || !id || !field) return { success: false, error: "Faltan datos" };
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nombreHoja);
    if (!sheet) return { success: false, error: "Hoja no existe" };
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    const fieldIndex = headers.findIndex(h => h.toLowerCase().replace(/\s/g, '_') === field.toLowerCase());
    if (fieldIndex === -1) return { success: false, error: "Campo no encontrado: " + field };
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(id)) {
        sheet.getRange(i + 1, fieldIndex + 1).setValue(value);
        return { success: true, id: id, field: field };
      }
    }
    return { success: false, error: "ID no encontrado" };
  } catch (error) {
    return { success: false, error: 'Error update: ' + error.toString() };
  }
}

function generarIdUnico(pedido) {
  const cod = String(pedido.CodPedido || '').replace(/[\/\\]/g, '-');
  const item = String(pedido.Item || '');
  const art = String(pedido.CodArticulo || '');
  const col = String(pedido.CodColorCorto || pedido.CodColorLargo || '');
  return cod + '-' + item + '-' + art + '-' + col;
}
