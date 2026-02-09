// =================================================================
// FIX OPCIONAL: updateGestionStatus - usar índice de columna id_unico
// =================================================================
// Reemplaza el bloque que busca la fila del pedido por este (más robusto):

  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idIndex = headers.indexOf('id_unico');

  if (idIndex < 0) {
    throw new Error('Columna id_unico no encontrada en GestionStatus');
  }

  let rowIndex = -1;

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idIndex]).trim() === String(id).trim()) {
      rowIndex = i + 1;
      break;
    }
  }

// El resto de updateGestionStatus sigue igual (crear fila, actualizar campos, limpiar bandera).
