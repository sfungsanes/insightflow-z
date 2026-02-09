# Orden modificada → volver a Z000 para re-aprobación (Sol)

Cuando una orden **ya aprobada** o **en proceso de aprobación** es modificada (ej. en SAP o en la hoja), el sistema debe:
1. **Detectarla** como "Orden Modificada"
2. **Enviarla de nuevo a estado Z000** (PENDIENTE_Z000)
3. **Marcarla** para que en InsightFlow se muestre resaltada como "ORDEN MODIFICADA" y Sol (PCP) la re-apruebe.

El **frontend** ya está listo: muestra badge "ORDEN MODIFICADA" y mensaje cuando el pedido trae `OrdenModificada: true` y estado Z000.

Falta implementar en **Google Apps Script** una de las dos opciones siguientes.

---

## Opción A: Columna manual en la hoja (recomendada para empezar)

### 1. En tu hoja de pedidos (la que lee el script)

Añade una columna, por ejemplo **"OrdenModificada"** (o "Modificado").

- Cuando alguien modifique una orden que ya estaba aprobada o en proceso, pone **TRUE** o **1** en esa columna para esa orden (mismo CodPedido en todas las filas del pedido).
- Opcional: puedes usar una columna **"FechaModificacion"** y una regla: si FechaModificacion está llena y EstadoFlujo no es Z000, el script la trata como modificada.

### 2. En el script que arma los pedidos (getPedidosCompletos o donde leas las filas)

Al construir cada pedido (por CodPedido):

- Lee la columna **OrdenModificada** (o Modificado) de la hoja.
- Si **OrdenModificada = TRUE** (o "TRUE" o 1):
  - Fuerza **EstadoFlujo = "PENDIENTE_Z000"** en el objeto que devuelves (aunque en la hoja siga otro valor, para la app lo mandas como Z000).
  - Opcional pero recomendable: en la hoja **escribe** EstadoFlujo = PENDIENTE_Z000 y limpia Aprobador_Z000, Aprobador_Z001, etc., para esa orden (así la hoja queda consistente).
  - En el JSON que envías al frontend, incluye **OrdenModificada: true** en ese pedido.

Ejemplo de lógica al leer una fila (o al agrupar por CodPedido):

```javascript
// Supón que tienes: indiceColOrdenModificada, indiceColEstadoFlujo, etc.
var ordenModificada = (row[indiceColOrdenModificada] === true || row[indiceColOrdenModificada] === 'TRUE' || row[indiceColOrdenModificada] === 1);

if (ordenModificada) {
  // Enviar a la app como Z000 para que Sol re-apruebe
  pedido.EstadoFlujo = 'PENDIENTE_Z000';
  pedido.estadoFlujo = 'PENDIENTE_Z000';
  pedido.OrdenModificada = true;
  // Opcional: escribir en la hoja el nuevo estado y limpiar aprobadores
  // sheet.getRange(fila, colEstadoFlujo).setValue('PENDIENTE_Z000');
  // sheet.getRange(fila, colAprobadorZ000).clearContent();
  // ...
}
```

Así el frontend recibe el pedido en Z000 con `OrdenModificada: true`, lo resalta y Sol puede re-aprobarlo.

---

## Opción B: Detección automática con trigger onEdit

Si quieres que **cualquier cambio** en la orden (ej. metros, artículo, cliente) la mande a Z000 cuando ya estaba aprobada o en proceso:

### 1. Trigger onEdit

En el editor de Apps Script, crea un trigger para la función que se ejecute **Al editar la hoja** (onEdit o similar).

### 2. Lógica del trigger

- Al editar una celda, detecta la fila y la hoja.
- Si la edición es en columnas “de datos” (por ejemplo Metros, Artículo, Cliente, etc.) y **no** en columnas de control (EstadoFlujo, Aprobador_*, etc.):
  - Lee el **CodPedido** y el **EstadoFlujo** actual de esa fila (o de todas las filas de ese pedido).
  - Si **EstadoFlujo** no es `PENDIENTE_Z000` (es decir, ya fue aprobado o está en Z001/Z002/Z003):
    - Escribe en la hoja:
      - **EstadoFlujo** = `PENDIENTE_Z000`
      - **OrdenModificada** = TRUE (si tienes esa columna)
      - Opcional: limpia Aprobador_Z000, Aprobador_Z001, Aprobador_Z002, Receptor_Z003, etc., para todas las filas de ese CodPedido.
- La próxima vez que getPedidosCompletos lea la hoja, verá EstadoFlujo = Z000 y OrdenModificada = TRUE, y enviará eso al frontend.

Ejemplo muy resumido:

```javascript
function onEdit(e) {
  var sheet = e.source.getActiveSheet();
  if (sheet.getName() !== 'TuHojaPedidos') return;
  var row = e.range.getRow();
  var col = e.range.getColumn();
  // Si se editó una columna de datos (ej. metros, artículo)
  if (esColumnaDeDatos(col)) {
    var codPedido = sheet.getRange(row, colCodPedido).getValue();
    var estadoActual = sheet.getRange(row, colEstadoFlujo).getValue();
    if (estadoActual && estadoActual !== 'PENDIENTE_Z000') {
      // Marcar todas las filas de este pedido: EstadoFlujo = Z000, OrdenModificada = TRUE
      marcarPedidoComoModificado(sheet, codPedido);
    }
  }
}
```

---

## Resumen para el backend

- **Frontend**: ya muestra "ORDEN MODIFICADA" y el mensaje cuando el pedido tiene `OrdenModificada: true` y está en Z000.
- **Backend (Apps Script)** debe:
  1. **Detectar** la orden modificada (columna manual **OrdenModificada** o trigger onEdit).
  2. **Poner** (en hoja y/o en el JSON) **EstadoFlujo = PENDIENTE_Z000** para esa orden.
  3. **Incluir** en el JSON del pedido **OrdenModificada: true** para que la app la resalte.

Con eso, la orden modificada vuelve a Z000, se muestra como "ORDEN MODIFICADA" y Sol la puede re-aprobar para que vuelva a entrar al flujo.
