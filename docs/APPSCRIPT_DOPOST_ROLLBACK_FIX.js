// =================================================================
// PEGA ESTO EN TU APP SCRIPT - REEMPLAZA doPost Y rollbackPedido
// =================================================================
// Error "Acción no válida: rollbackPedido" se soluciona:
// 1) Normalizando data.action (trim + toLowerCase) para que el switch reconozca la acción
// 2) rollbackPedido con lógica por usuario (LIBERADO_TINT → LIBERADO_TEJ cuando deshace TINT)
//
// IMPORTANTE: Después de pegar el código en Apps Script:
//   Deploy > Manage deployments > Edit (lápiz) > Version: New version > Deploy
//   Así la URL ejecuta el código nuevo.
// =================================================================

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: "Servidor ocupado" }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  try {
    const data = JSON.parse(e.postData.contents);
    // NORMALIZAR acción: trim + minúsculas para que el switch siempre reconozca rollbackPedido
    const action = String(data.action || '').trim().toLowerCase();
    let result = { success: false, error: 'Acción no válida: ' + (data.action || action) };

    switch (action) {
      case 'upsertmaestro':
        result = upsertMaestroPedidos(data.pedidos);
        break;
      case 'getpedidoscompletos':
        result = getPedidosCompletos();
        break;
      case 'updatestatus':
        result = updateGestionStatus(data.id, data.updates);
        break;
      case 'rollbackpedido':
        result = rollbackPedido(data.id, data.motivo, data.usuario);
        break;
      case 'restorerejected':
        result = restoreRejected(data.id, data.usuario);
        break;
      case 'login':
        result = loginUsuario(data.username, data.password);
        break;
      case 'getusuarios':
        result = getHojaData(HOJAS.USUARIOS);
        break;
      case 'getplanificacion':
        result = getHojaData(HOJAS.PLANIFICACION);
        break;
      case 'updateplanificacion':
        result = updateCelda(HOJAS.PLANIFICACION, data.id, data.field, data.value);
        break;
      case 'getagenda':
        result = getHojaData(HOJAS.AGENDA);
        break;
      case 'updateagenda':
        result = updateCelda(HOJAS.AGENDA, data.id, data.field, data.value);
        break;
    }

    return ContentService.createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: error.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function rollbackPedido(id, motivo, usuario) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(HOJAS.GESTION);
  if (!sheet) return { success: false, error: 'Hoja GestionStatus no existe' };

  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idIndex = headers.indexOf('id_unico');
  if (idIndex < 0) return { success: false, error: 'Columna id_unico no encontrada' };

  const colEstado = headers.indexOf('EstadoFlujo');
  const colTej = headers.indexOf('Receptor_Z003_Tej');
  const colTint = headers.indexOf('Receptor_Z003_Tint');
  const colTimeline = headers.indexOf('Timeline');
  const colReceptorZ003 = headers.indexOf('Receptor_Z003');
  const colAprobadorZ002 = headers.indexOf('Aprobador_Z002');
  const colAprobadorZ001 = headers.indexOf('Aprobador_Z001');
  const colAprobadorZ000 = headers.indexOf('Aprobador_Z000');

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idIndex]).trim() !== String(id).trim()) continue;

    const row = i + 1;
    const estadoActual = (data[i][colEstado] || '').toString().trim();
    const valorTej = colTej >= 0 ? (data[i][colTej] || '').toString().trim() : '';
    const valorTint = colTint >= 0 ? (data[i][colTint] || '').toString().trim() : '';
    const usuarioStr = (usuario || '').toString().trim();

    var nuevoEstado = '';
    var columnasABorrar = [];

    if (estadoActual === 'LIBERADO_TINT' && valorTint === usuarioStr) {
      nuevoEstado = 'LIBERADO_TEJ';
      columnasABorrar = ['Receptor_Z003_Tint'];
    } else if (estadoActual === 'LIBERADO_TEJ' && valorTej === usuarioStr) {
      nuevoEstado = valorTint ? 'LIBERADO_TINT' : 'PENDIENTE_Z003';
      columnasABorrar = ['Receptor_Z003_Tej'];
    } else if (estadoActual === 'LIBERADO' && colReceptorZ003 >= 0 && data[i][colReceptorZ003] === usuarioStr) {
      nuevoEstado = 'PENDIENTE_Z003';
      columnasABorrar = ['Receptor_Z003'];
    } else if (estadoActual === 'PENDIENTE_Z003') {
      nuevoEstado = 'PENDIENTE_Z002';
      columnasABorrar = ['Aprobador_Z002', 'Fecha_Z002', 'Comentario_Z002'];
    } else if (estadoActual === 'PENDIENTE_Z002') {
      nuevoEstado = 'PENDIENTE_Z001';
      columnasABorrar = ['Aprobador_Z001', 'Fecha_Z001', 'Comentario_Z001'];
    } else if (estadoActual === 'PENDIENTE_Z001') {
      nuevoEstado = 'PENDIENTE_Z000';
      columnasABorrar = ['Aprobador_Z000', 'Fecha_Z000', 'Comentario_Z000'];
    } else {
      return { success: false, error: 'No se puede revertir estado: ' + estadoActual + ' (o usuario no es el aprobador)' };
    }

    if (colEstado >= 0) sheet.getRange(row, colEstado + 1).setValue(nuevoEstado);

    columnasABorrar.forEach(function (colName) {
      var ci = headers.indexOf(colName);
      if (ci >= 0) sheet.getRange(row, ci + 1).clearContent();
    });

    if (colTimeline >= 0) {
      var timeline = [];
      try { timeline = JSON.parse(data[i][colTimeline] || '[]'); } catch (e) { timeline = []; }
      timeline.push({
        fecha: new Date().toLocaleString('es-PE'),
        user: usuarioStr || 'Sistema',
        accion: '⏪ REVERTIDO de ' + estadoActual + ' a ' + nuevoEstado,
        comment: (motivo || '').toString().trim(),
        status: 'warning'
      });
      sheet.getRange(row, colTimeline + 1).setValue(JSON.stringify(timeline));
    }

    return { success: true, estadoAnterior: estadoActual, estadoNuevo: nuevoEstado };
  }

  return { success: false, error: 'Pedido no encontrado: ' + id };
}

function restoreRejected(id, usuario) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(HOJAS.GESTION);
  if (!sheet) return { success: false, error: 'Hoja GestionStatus no existe' };

  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idIndex = headers.indexOf('id_unico');
  if (idIndex < 0) return { success: false, error: 'Columna id_unico no encontrada' };

  const colEstado = headers.indexOf('EstadoFlujo');
  const colAprobadorZ000 = headers.indexOf('Aprobador_Z000');
  const colTimeline = headers.indexOf('Timeline');

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idIndex]).trim() !== String(id).trim()) continue;

    const row = i + 1;
    const estadoActual = (data[i][colEstado] || '').toString().trim();
    const usuarioStr = (usuario || '').toString().trim();

    if (estadoActual !== 'RECHAZADO') {
      return { success: false, error: 'Solo se puede restaurar un pedido RECHAZADO. Estado actual: ' + estadoActual };
    }

    const nuevoEstado = 'PENDIENTE_Z001';

    if (colEstado >= 0) sheet.getRange(row, colEstado + 1).setValue(nuevoEstado);
    if (colAprobadorZ000 >= 0) sheet.getRange(row, colAprobadorZ000 + 1).setValue(usuarioStr);

    if (colTimeline >= 0) {
      var timeline = [];
      try { timeline = JSON.parse(data[i][colTimeline] || '[]'); } catch (e) { timeline = []; }
      timeline.push({
        fecha: new Date().toLocaleString('es-PE'),
        user: usuarioStr || 'Sistema',
        accion: 'Restaurado por ' + usuarioStr + ': de RECHAZADO a Z001',
        comment: '',
        status: 'success'
      });
      sheet.getRange(row, colTimeline + 1).setValue(JSON.stringify(timeline));
    }

    return { success: true, estadoAnterior: estadoActual, estadoNuevo: nuevoEstado };
  }

  return { success: false, error: 'Pedido no encontrado: ' + id };
}
