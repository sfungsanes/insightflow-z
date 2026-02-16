# Fix: Pedido modificado en ERP no vuelve a Z000

## Problema detectado

Cuando el ERP modifica o elimina ítems de un pedido:
- El sheet **sí detecta** el cambio (columna `EstadoERP`, eventos "Pedido Sincronizado desde ERP" en Timeline)
- Pero **no** ocurre:
  1. `OrdenModificada` sigue en FALSE en Maestro
  2. `EstadoFlujo` no se resetea a `PENDIENTE_Z000` en GestionStatus
  3. No se añade el comentario de ADMIN en el historial
  4. La app sigue mostrando Z002 (o el estado anterior) y la versión antigua del pedido

## Solución

El proceso que **sincroniza desde el ERP** (trigger, `upsertMaestroPedidos`, o similar) debe detectar la modificación y ejecutar la lógica de “pedido modificado → vuelve a Z000”.

---

## 1. Nombre de columnas

En las capturas aparece **`OrdenModific`**. El script suele buscar **`OrdenModificada`**. Hay que soportar ambos:

- **MaestroPedidos:** usar `OrdenModificada` o `OrdenModific`.
- **GestionStatus:** `EstadoFlujo`, `Timeline`, etc.

Si tu hoja usa `OrdenModific`, añade en Maestro una columna **`OrdenModificada`** (o cambia el script para leer ambas). Lo más limpio: renombrar la columna a `OrdenModificada` en la hoja.

---

## 2. Función para marcar pedido modificado y resetear a Z000

Añade esta función en tu Apps Script. Se llama cuando el sync detecta que un pedido fue modificado en el ERP:

```javascript
/**
 * Marca un pedido como modificado en el legado (ERP) y lo resetea a Z000.
 * Escribe en MaestroPedidos (OrdenModificada = TRUE) y en GestionStatus (EstadoFlujo, Timeline, limpieza de aprobadores).
 *
 * @param {string} codPedido - Código del pedido (ej: "AL-2602019/00")
 */
function marcarPedidoModificadoPorERP(codPedido) {
  if (!codPedido || String(codPedido).trim() === '') return { success: false, error: 'CodPedido vacío' };

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetMaestro = ss.getSheetByName('MaestroPedidos');  // o el nombre de tu hoja
  const sheetGestion = ss.getSheetByName('GestionStatus');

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

  if (colCodPedido < 0) return { success: false, error: 'Columna CodPedido no encontrada en Maestro' };

  const dataGestion = sheetGestion.getDataRange().getValues();
  const headersGestion = dataGestion[0];
  const idIndexG = headersGestion.indexOf('id_unico');
  const colEstadoG = headersGestion.indexOf('EstadoFlujo');
  const colTimelineG = headersGestion.indexOf('Timeline');
  const colCodPedidoG = headersGestion.indexOf('CodPedido'); // opcional, si existe en Gestion

  if (idIndexG < 0 || colEstadoG < 0) {
    return { success: false, error: 'id_unico o EstadoFlujo no encontrados en GestionStatus' };
  }

  const codStr = String(codPedido).trim();
  const idsAfectados = [];

  // 1) Marcar OrdenModificada = TRUE en Maestro para todas las filas de este CodPedido
  for (let i = 1; i < dataMaestro.length; i++) {
    const rowCod = (dataMaestro[i][colCodPedido] || '').toString().trim();
    if (rowCod !== codStr) continue;

    const rowNum = i + 1;
    if (colOrdenModificada >= 0) {
      sheetMaestro.getRange(rowNum, colOrdenModificada + 1).setValue(true);
    }
  }

  // 2) Obtener id_unico de los ítems de este pedido (desde Maestro)
  const colIdUnicoM = headersMaestro.indexOf('id_unico');
  if (colIdUnicoM >= 0) {
    for (let i = 1; i < dataMaestro.length; i++) {
      const rowCod = (dataMaestro[i][colCodPedido] || '').toString().trim();
      if (rowCod === codStr) {
        const idUnico = (dataMaestro[i][colIdUnicoM] || '').toString().trim();
        if (idUnico) idsAfectados.push(idUnico);
      }
    }
  }

  // Si no hay id_unico en Maestro, buscar por CodPedido en Gestion (si existe)
  if (idsAfectados.length === 0 && colCodPedidoG >= 0) {
    for (let i = 1; i < dataGestion.length; i++) {
      const rowCod = (dataGestion[i][colCodPedidoG] || '').toString().trim();
      if (rowCod === codStr) {
        const idUnico = (dataGestion[i][idIndexG] || '').toString().trim();
        if (idUnico) idsAfectados.push(idUnico);
      }
    }
  }

  // 3) Actualizar GestionStatus: EstadoFlujo = PENDIENTE_Z000, Timeline con comentario ADMIN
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
    if (idsAfectados.length > 0 && idsAfectados.indexOf(idUnico) < 0) continue;
    if (idsAfectados.length === 0) {
      // Fallback: buscar por CodPedido en Gestion si no encontramos ids en Maestro
      const rowCod = colCodPedidoG >= 0 ? (dataGestion[i][colCodPedidoG] || '').toString().trim() : '';
      if (rowCod !== codStr) continue;
    }

    const row = i + 1;

    if (colEstadoG >= 0) {
      sheetGestion.getRange(row, colEstadoG + 1).setValue('PENDIENTE_Z000');
    }

    columnasALimpiar.forEach(function (colName) {
      const ci = headersGestion.indexOf(colName);
      if (ci >= 0) sheetGestion.getRange(row, ci + 1).clearContent();
    });

    if (colTimelineG >= 0) {
      let timeline = [];
      try {
        timeline = JSON.parse(dataGestion[i][colTimelineG] || '[]');
      } catch (e) {
        timeline = [];
      }
      timeline.push(eventoAdmin);
      sheetGestion.getRange(row, colTimelineG + 1).setValue(JSON.stringify(timeline));
    }
  }

  return { success: true, codPedido: codStr, idsActualizados: idsAfectados.length };
}
```

---

## 3. Cómo detectar que hubo modificación (para el sync)

El proceso de sync debe considerar como “modificado” un pedido cuando:

| Caso | Criterio |
|------|----------|
| Ítem eliminado en ERP | `EstadoERP === 'ELIMINADO_ERP'` |
| Ítem modificado | Cambio en Metros, CodArticulo, DesArticulo, Color, etc. (comparando antes/después) |
| Ítem nuevo en pedido existente | Nuevo `id_unico` para un `CodPedido` que ya estaba en Gestion |
| Evento de sync | Si tu sync escribe "Pedido Sincronizado desde ERP" en Timeline, en ese mismo momento ya sabes qué `CodPedido` fue sincronizado; puedes marcar ese pedido como modificado |

**Importante:** Si hoy el sync **solo** actualiza Maestro (EstadoERP, FechaUltimoSync) y no toca GestionStatus, tienes que extender el sync para que también llame a `marcarPedidoModificadoPorERP` cuando detecte cualquiera de los casos anteriores. En muchos sistemas basta con que, por cada ítem con `EstadoERP = ELIMINADO_ERP` o con `FechaUltimoSync` reciente que indica cambio, obtengas su `CodPedido` y llames a `marcarPedidoModificadoPorERP(codPedido)` (sin duplicar llamadas para el mismo `CodPedido`).

---

## 4. Cuándo llamar a `marcarPedidoModificadoPorERP`

Debe ejecutarse **dentro del proceso que sincroniza desde el ERP**, cada vez que detecte que un pedido fue modificado. Ejemplos:

### A) Dentro de `upsertMaestroPedidos`

Si ya tienes `upsertMaestroPedidos(data.pedidos)`, después de procesar cada pedido (o cada ítem):

- Si detectas **ítem eliminado** (`EstadoERP = ELIMINADO_ERP`): obtén el `CodPedido` de ese ítem y llama `marcarPedidoModificadoPorERP(codPedido)`.
- Si detectas **ítem modificado** (metros, artículo, color, etc.): mismo tratamiento.
- Si detectas **ítem nuevo** en un pedido ya existente: mismo tratamiento.

Ejemplo de integración:

```javascript
// Dentro de upsertMaestroPedidos, después de actualizar cada fila o cada pedido:
function upsertMaestroPedidos(pedidos) {
  // ... tu lógica actual de sync ...
  const codPedidosModificados = new Set();

  pedidos.forEach(function (p) {
    // Si el ítem fue modificado o eliminado en ERP
    const modificado = p.EstadoERP === 'ELIMINADO_ERP' || p.modificado === true || /* tu criterio */;
    if (modificado && p.CodPedido) {
      codPedidosModificados.add(p.CodPedido);
    }
  });

  codPedidosModificados.forEach(function (cod) {
    marcarPedidoModificadoPorERP(cod);
  });

  return { success: true, /* ... */ };
}
```

### B) Trigger de sincronización

Si usas un trigger (por tiempo o manual) que compara datos antes/después y detecta cambios, en el mismo script:

```javascript
// Cuando detectes que el pedido X fue modificado:
marcarPedidoModificadoPorERP('AL-2602019/00');
```

### C) Detección por `EstadoERP` o `FechaUltimoSync`

Si al hacer el sync detectas que algún ítem tiene `EstadoERP = ELIMINADO_ERP` o una `FechaUltimoSync` reciente que indica cambio:

1. Agrupa los ítems por `CodPedido`.
2. Para cada `CodPedido` afectado: `marcarPedidoModificadoPorERP(codPedido)`.

---

## 5. getPedidosCompletos: soportar `OrdenModific` y `OrdenModificada`

En `getPedidosCompletos`, al leer Maestro, usa una lógica que soporte ambos nombres de columna:

```javascript
const colOrdenModificada = Math.max(
  headers.indexOf('OrdenModificada'),
  headers.indexOf('OrdenModific')
);
// ...
const raw = colOrdenModificada >= 0 ? row[colOrdenModificada] : false;
const ordenModificada = raw === true || raw === 'true' || raw === 'TRUE' ||
  raw === 1 || raw === '1' || String(raw).trim().toUpperCase() === 'VERDADERO';
obj.OrdenModificada = ordenModificada;
obj.ordenModificada = ordenModificada;
```

---

## 6. Comentario en el historial

El evento que se añade al Timeline es:

```
⚠️ ADMIN: SE MODIFICÓ EL pedido en el legado por lo tanto vuelve a Z000
```

- **user:** `Sistema`
- **fecha:** fecha/hora actual
- **status:** `warning`

Con esto el mensaje aparece en la pestaña **Historial** del pedido.

---

## 7. App “congelada” en versión antigua

Si la app sigue mostrando datos antiguos:

1. **Refrescar:** Usar el botón de actualizar (icono recarga) para llamar de nuevo a `getPedidosCompletos`.
2. **Caché:** Evitar caché del navegador (Ctrl+F5) o probar en incógnito.
3. **Datos correctos:** Confirmar que `getPedidosCompletos` devuelve los datos actuales de Maestro (incluyendo ítems con `EstadoERP = ACTIVO` o los que apliquen) y que `OrdenModificada` está en `true` cuando corresponde.
4. **Exclusión de ELIMINADO_ERP:** Los ítems con `EstadoERP = ELIMINADO_ERP` se suelen excluir de la respuesta. Los ítems activos del pedido deben reflejar las modificaciones del ERP.

---

## 8. Resumen de pasos

1. Asegurar que Maestro tiene columna `OrdenModificada` (o adaptar el script a `OrdenModific`).
2. Añadir `marcarPedidoModificadoPorERP` al Apps Script.
3. Llamar a `marcarPedidoModificadoPorERP(codPedido)` en el proceso de sync cuando se detecte modificación.
4. Ajustar `getPedidosCompletos` para leer `OrdenModificada` o `OrdenModific`.
5. Publicar nueva versión de la Web App (Deploy > Manage deployments > Edit > New version).
6. Refrescar la app y comprobar que el pedido modificado aparece como Z000 con el mensaje en Historial.
