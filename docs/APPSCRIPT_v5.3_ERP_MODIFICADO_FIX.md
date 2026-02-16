# Apps Script v5.3 - Fix ERP Modificado → Reset Z000

Revisión completa del backend v5.2 con las correcciones para detectar modificaciones en el ERP y resetear a Z000.

---

## Resumen de cambios

| Componente | Cambio |
|------------|--------|
| **upsertMaestroPedidos** | Detecta modificaciones (ítems eliminados, actualizados, nuevos en pedido existente) y llama `marcarPedidoModificadoPorERP` |
| **marcarPedidoModificadoPorERP** | Nueva función: marca OrdenModificada, resetea EstadoFlujo a Z000, añade evento en Timeline |
| **getPedidosCompletos** | Soporta columna `OrdenModific` como alias de `OrdenModificada` |
| **limpiarBanderaOrdenModificada** | Soporta columna `OrdenModific` |
| **marcarEliminadoEnGestion** | Sin cambios (se mantiene para ítems ELIMINADO_ERP) |

---

## 1. Nueva función: marcarPedidoModificadoPorERP

Añade esta función **después de** `marcarEliminadoEnGestion` y **antes de** `getPedidosCompletos`:

```javascript
// =================================================================
// 🔄 MARCAR PEDIDO MODIFICADO POR ERP → RESET A Z000
// =================================================================
function marcarPedidoModificadoPorERP(codPedido) {
  if (!codPedido || String(codPedido).trim() === '') return { success: false, error: 'CodPedido vacío' };

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetMaestro = ss.getSheetByName(HOJAS.MAESTRO);
  const sheetGestion = ss.getSheetByName(HOJAS.GESTION);

  if (!sheetMaestro || !sheetGestion) {
    return { success: false, error: 'No se encontraron hojas MaestroPedidos o GestionStatus' };
  }

  const dataMaestro = sheetMaestro.getDataRange().getValues();
  const headersMaestro = dataMaestro[0];
  const colCodPedido = headersMaestro.indexOf('CodPedido');
  const colOrdenModificada = Math.max(
    headersMaestro.indexOf('OrdenModificada'),
    headersMaestro.indexOf('OrdenModific')
  );
  const colEstadoERP = headersMaestro.indexOf('EstadoERP');
  const colIdUnicoM = headersMaestro.indexOf('id_unico');

  if (colCodPedido < 0) return { success: false, error: 'Columna CodPedido no encontrada en Maestro' };

  const dataGestion = sheetGestion.getDataRange().getValues();
  const headersGestion = dataGestion[0];
  const idIndexG = headersGestion.indexOf('id_unico');
  const colEstadoG = headersGestion.indexOf('EstadoFlujo');
  const colTimelineG = headersGestion.indexOf('Timeline');

  if (idIndexG < 0 || colEstadoG < 0) {
    return { success: false, error: 'id_unico o EstadoFlujo no encontrados en GestionStatus' };
  }

  const codStr = String(codPedido).trim();
  const idsAfectados = [];

  // 1) Marcar OrdenModificada = TRUE en Maestro (solo si existe la columna)
  for (let i = 1; i < dataMaestro.length; i++) {
    const rowCod = (dataMaestro[i][colCodPedido] || '').toString().trim();
    if (rowCod !== codStr) continue;

    const rowNum = i + 1;
    const estadoERP = colEstadoERP >= 0 ? String(dataMaestro[i][colEstadoERP] || '').trim().toUpperCase() : '';
    if (estadoERP === 'ELIMINADO_ERP') continue; // No tocar ítems eliminados

    if (colOrdenModificada >= 0) {
      sheetMaestro.getRange(rowNum, colOrdenModificada + 1).setValue(true);
    }

    const idUnico = colIdUnicoM >= 0 ? (dataMaestro[i][colIdUnicoM] || '').toString().trim() : '';
    if (idUnico) idsAfectados.push(idUnico);
  }

  if (idsAfectados.length === 0) return { success: true, codPedido: codStr, idsActualizados: 0 };

  // 2) Actualizar GestionStatus: EstadoFlujo = PENDIENTE_Z000, Timeline, limpiar aprobadores
  const columnasALimpiar = [
    'Aprobador_Z000', 'Aprobador_Z001', 'Aprobador_Z002',
    'Receptor_Z003', 'Receptor_Z003_Tej', 'Receptor_Z003_Tint'
  ];

  const eventoAdmin = {
    fecha: new Date().toLocaleString('es-PE'),
    user: 'Sistema',
    accion: '⚠️ ADMIN: SE MODIFICÓ EL pedido en el legado por lo tanto vuelve a Z000',
    comment: 'Detección automática por sincronización ERP',
    status: 'warning'
  };

  for (let i = 1; i < dataGestion.length; i++) {
    const idUnico = (dataGestion[i][idIndexG] || '').toString().trim();
    if (idsAfectados.indexOf(idUnico) < 0) continue;

    const row = i + 1;
    const estadoActual = String(dataGestion[i][colEstadoG] || '').trim();
    if (estadoActual === 'ELIMINADO_ERP') continue; // No resetear ítems eliminados

    if (colEstadoG >= 0) sheetGestion.getRange(row, colEstadoG + 1).setValue('PENDIENTE_Z000');

    columnasALimpiar.forEach(function (colName) {
      const ci = headersGestion.indexOf(colName);
      if (ci >= 0) sheetGestion.getRange(row, ci + 1).clearContent();
    });

    if (colTimelineG >= 0) {
      let timeline = [];
      try { timeline = JSON.parse(dataGestion[i][colTimelineG] || '[]'); } catch (e) { timeline = []; }
      timeline.push(eventoAdmin);
      sheetGestion.getRange(row, colTimelineG + 1).setValue(JSON.stringify(timeline));
    }
  }

  return { success: true, codPedido: codStr, idsActualizados: idsAfectados.length };
}
```

---

## 2. Modificar upsertMaestroPedidos

Reemplaza la sección que procesa eliminados y actualizados por esta versión (añade la detección de CodPedidos modificados y la llamada a `marcarPedidoModificadoPorERP`):

```javascript
  // ... (mantener todo hasta idsAEliminar) ...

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

  // --- NUEVO: CodPedidos con ítems eliminados ---
  const codPedidosModificados = new Set();
  idsAEliminar.forEach(function(idUnico) {
    Object.keys(pedidosExistentes).forEach(function(cod) {
      if ((pedidosExistentes[cod] || []).indexOf(idUnico) >= 0) {
        codPedidosModificados.add(cod);
      }
    });
  });

  let insertados = 0;
  let actualizados = 0;
  const nuevosParaGestion = [];
  const ahora = new Date().toLocaleString('es-PE');

  pedidosNuevos.forEach(function(pedido) {
    pedido.FechaUltimoSync = ahora;
    pedido.EstadoERP = 'ACTIVO';

    const rowData = headers.map(function(h) {
      return pedido[h] !== undefined ? pedido[h] : '';
    });

    const existia = existingMap[pedido.id_unico];

    if (existia) {
      const rowNum = existingMap[pedido.id_unico];
      sheet.getRange(rowNum, 1, 1, headers.length).setValues([rowData]);
      actualizados++;
      codPedidosModificados.add(String(pedido.CodPedido || '').trim());
    } else {
      sheet.appendRow(rowData);
      insertados++;
      nuevosParaGestion.push(pedido.id_unico);
      const cod = String(pedido.CodPedido || '').trim();
      if (cod && pedidosExistentes[cod] && pedidosExistentes[cod].length > 0) {
        codPedidosModificados.add(cod);
      }
    }
  });

  // --- NUEVO: Marcar pedidos modificados y resetear a Z000 ---
  codPedidosModificados.forEach(function(cod) {
    if (cod) marcarPedidoModificadoPorERP(cod);
  });

  if (sheetGestion && nuevosParaGestion.length > 0) {
    // ... (resto igual: crear filas en Gestion para nuevos) ...
  }

  return {
    success: true,
    insertados: insertados,
    actualizados: actualizados,
    eliminados: eliminados,
    total: pedidosNuevos.length,
    itemsEliminados: idsAEliminar,
    pedidosReseteadosZ000: Array.from(codPedidosModificados)
  };
```

---

## 3. Modificar getPedidosCompletos - OrdenModificada

Busca esta línea:

```javascript
    const idxOrdenModificada = headersMaestro.indexOf('OrdenModificada');
```

Reemplázala por:

```javascript
    const idxOrdenModificada = Math.max(
      headersMaestro.indexOf('OrdenModificada'),
      headersMaestro.indexOf('OrdenModific')
    );
```

---

## 4. Modificar limpiarBanderaOrdenModificada

Busca esta línea:

```javascript
    const colOrdenModificada = headers.indexOf('OrdenModificada');
```

Reemplázala por:

```javascript
    const colOrdenModificada = Math.max(
      headers.indexOf('OrdenModificada'),
      headers.indexOf('OrdenModific')
    );
```

---

## 5. Columna OrdenModificada en MaestroPedidos

Si tu hoja tiene **OrdenModific** y no **OrdenModificada**, el script ahora soporta ambos. Si no existe ninguna, `marcarPedidoModificadoPorERP` no escribe en Maestro pero sí actualiza GestionStatus. Para que el frontend muestre "ORDEN MODIFICADA", conviene tener una de las dos columnas en MaestroPedidos.

**Recomendación:** Añade la columna **OrdenModificada** en MaestroPedidos (o renombra OrdenModific → OrdenModificada).

---

## 6. Flujo completo tras el fix

1. PowerShell ejecuta sync → envía pedidos a `upsertMaestro`.
2. `upsertMaestroPedidos` recibe el array y compara con Maestro existente.
3. **Ítems eliminados:** Se marca EstadoERP = ELIMINADO_ERP y se agrega su CodPedido a `codPedidosModificados`.
4. **Ítems actualizados:** Se sobrescribe la fila en Maestro y se agrega su CodPedido a `codPedidosModificados`.
5. **Ítems nuevos en pedido existente:** Se inserta en Maestro y, si el CodPedido ya existía, se agrega a `codPedidosModificados`.
6. Para cada CodPedido en `codPedidosModificados`: se llama `marcarPedidoModificadoPorERP(cod)`.
7. `marcarPedidoModificadoPorERP` pone OrdenModificada = TRUE en Maestro (ítems activos), resetea EstadoFlujo = PENDIENTE_Z000 en GestionStatus, limpia aprobadores y añade el evento en Timeline.
8. Al refrescar la app, `getPedidosCompletos` devuelve OrdenModificada = true y EstadoFlujo = PENDIENTE_Z000; el frontend muestra el badge "ORDEN MODIFICADA".

---

## 7. Checklist de implementación

- [ ] Añadir función `marcarPedidoModificadoPorERP`
- [ ] Modificar `upsertMaestroPedidos` para detectar y llamar a `marcarPedidoModificadoPorERP`
- [ ] Modificar `getPedidosCompletos` para soportar columna `OrdenModific`
- [ ] Modificar `limpiarBanderaOrdenModificada` para soportar columna `OrdenModific`
- [ ] Asegurar columna OrdenModificada (o OrdenModific) en MaestroPedidos
- [ ] Publicar nueva versión de la Web App
- [ ] Ejecutar sync desde PowerShell y verificar que los pedidos modificados vuelven a Z000 con el evento en Historial
