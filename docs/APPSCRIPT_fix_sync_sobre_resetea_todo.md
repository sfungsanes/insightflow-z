# Fix: Sync resetea TODOS los pedidos a Z000 / "Sin asignar"

## Problema

Después de ejecutar el sync (PowerShell → upsertMaestro), **todas** las órdenes aparecen como:
- "MODIFICADA" / "Z000 MODIFICADA"
- "Para: Sin asignar" (cuando antes tenías Tejeduría/Tintorería)
- Volvieron a Z000 aunque ya estaban aprobadas

## Causa

El sync compara cada fila del ERP con la hoja para detectar cambios. Si la hoja tiene columnas que **el ERP no envía** (DestinoArea, OrdenModificada, etc.), la comparación ve diferencia (valor existente vs vacío) y marca el pedido como "modificado" → llama `marcarPedidoModificadoPorERP` → resetea todo.

Además, al **sobrescribir** la fila en Maestro con `rowData`, se escriben vacíos en columnas que el ERP no envía, borrando lo que la app había guardado (si esas columnas están en Maestro).

## Solución

### 1. En `filasSonDiferentes` – ignorar columnas que el ERP no envía

Añade a `columnasIgnorar` todas las columnas que la app gestiona y el ERP nunca manda:

```javascript
const columnasIgnorar = [
  'FechaUltimoSync', 'OrdenModificada', 'OrdenModific', 'EstadoERP', 'id_unico',
  'DestinoArea', 'TipoPedidoPCP', 'SubEstadoTej', 'SubEstadoTint'
];
```

Así no se considera "cambio" cuando la única diferencia es que la hoja tiene valores que el payload no trae.

### 2. En `upsertMaestroPedidos` – no sobrescribir columnas protegidas al actualizar

Al actualizar una fila existente, **conserva** el valor actual de las columnas que el ERP no envía, en lugar de escribir vacío.

Sustituye el bloque de actualización por:

```javascript
if (existia) {
  const rowNum = existingMap[pedido.id_unico];
  const filaActual = data[rowNum - 1];

  const COLUMNAS_PROTEGIDAS = [
    'DestinoArea', 'OrdenModificada', 'OrdenModific', 'TipoPedidoPCP',
    'SubEstadoTej', 'SubEstadoTint'
  ];

  const rowData = headers.map(function(h, idx) {
    if (COLUMNAS_PROTEGIDAS.indexOf(h) >= 0) {
      const valorPayload = pedido[h];
      if (valorPayload === undefined || valorPayload === null || valorPayload === '') {
        return filaActual[idx]; // Conservar valor existente
      }
    }
    return pedido[h] !== undefined ? pedido[h] : (filaActual[idx] ?? '');
  });

  const hayCambios = filasSonDiferentes(headers, filaActual, pedido);
  if (hayCambios) {
    sheet.getRange(rowNum, 1, 1, headers.length).setValues([rowData]);
    if (pedido.CodPedido) codPedidosParaResetear.add(pedido.CodPedido);
    actualizados++;
  } else {
    const idxFecha = headers.indexOf('FechaUltimoSync');
    if (idxFecha >= 0) {
      sheet.getRange(rowNum, idxFecha + 1).setValue(ahora);
    }
  }
}
```

**Nota:** Si DestinoArea está en **GestionStatus** (no en Maestro), el sync no la toca; el problema vendría solo de `filasSonDiferentes` marcando cambios de más. En ese caso basta con el punto 1.

### 3. Revisar la estructura de tus hojas

- **MaestroPedidos:** ¿tiene DestinoArea u otras columnas que solo usa la app? Si sí, hay que protegerlas al actualizar.
- **GestionStatus:** DestinoArea vive aquí. El sync solo modifica Gestion al crear filas nuevas o al llamar `marcarPedidoModificadoPorERP`. Esta función **no** borra DestinoArea, pero conviene confirmar que `columnasALimpiar` no incluye DestinoArea.

---

## Resumen

1. Añadir a `columnasIgnorar` en `filasSonDiferentes`: DestinoArea, TipoPedidoPCP, SubEstadoTej, SubEstadoTint.
2. Al actualizar filas, conservar valores existentes en columnas protegidas si el payload no las envía.
3. Verificar que `marcarPedidoModificadoPorERP` no borre DestinoArea.

Con esto el sync deja de resetear pedidos que no han cambiado realmente en el ERP.
