# Por qué no se guardan comentarios ni enlaces (y cómo arreglarlo)

## Causa

En tu `updateGestionStatus` actual haces:

```js
Object.keys(updates).forEach(function(key) {
  const colIndex = headers.indexOf(key);
  if (colIndex > -1) {
    // ... setValue(value);
  }
});
```

**Si la hoja GestionStatus no tiene columnas llamadas exactamente `ComentariosPCP` y `EnlacesPCP`, entonces `headers.indexOf('ComentariosPCP')` devuelve `-1` y ese campo nunca se escribe.** No hay error; simplemente se ignora.

---

## Solución 1: Añadir las columnas en la hoja (rápido)

1. Abre la hoja **GestionStatus** en tu Google Sheet.
2. En la **primera fila (headers)**, añade dos columnas nuevas con estos nombres exactos:
   - **ComentariosPCP**
   - **EnlacesPCP**
3. Puedes ponerlas al final (después de la última columna que tengas).
4. Guarda. Vuelve a probar en la app: agrega un comentario o un enlace y recarga; deberían persistir.

---

## Solución 2: Que el script cree las columnas si no existen (recomendado)

Así no dependes de tocar la hoja a mano. Sustituye tu bloque **"SI EXISTE, ACTUALIZAR COLUMNAS"** dentro de `updateGestionStatus` por el siguiente (incluye una función helper que añade la columna si falta):

### 1) Añade esta función helper **antes** de `updateGestionStatus`:

```js
// Asegura que la columna exista en GestionStatus; si no, la crea y devuelve el índice (0-based).
function asegurarColumnaGestion(sheet, headers, key) {
  var colIndex = headers.indexOf(key);
  if (colIndex >= 0) return colIndex;
  var lastCol = sheet.getLastColumn();
  var newCol = lastCol + 1;
  sheet.getRange(1, newCol).setValue(key);
  return newCol - 1; // índice 0-based para getRange(fila, colIndex + 1)
}
```

### 2) Dentro de `updateGestionStatus`, reemplaza el bloque que actualiza columnas existentes por este:

```js
// SI EXISTE, ACTUALIZAR COLUMNAS (y crear ComentariosPCP/EnlacesPCP si no existen)
var headersActualizados = data[0].slice(); // copia para no mutar el array original al añadir columnas

Object.keys(updates).forEach(function(key) {
  var colIndex = headersActualizados.indexOf(key);
  if (colIndex < 0 && (key === 'ComentariosPCP' || key === 'EnlacesPCP' || key === 'DestinoArea' || key === 'TipoPedidoPCP' || key === 'SubEstadoTej' || key === 'SubEstadoTint')) {
    colIndex = asegurarColumnaGestion(sheet, headersActualizados, key);
    headersActualizados.push(key);
  }
  if (colIndex < 0) colIndex = headersActualizados.indexOf(key);

  if (colIndex >= 0) {
    var value = updates[key];
    if (key === 'Timeline') {
      value = JSON.stringify(value);
    }
    sheet.getRange(rowIndex, colIndex + 1).setValue(value);
  }
});
```

(La línea `if (colIndex < 0) colIndex = headersActualizados.indexOf(key);` cubre el caso en que `asegurarColumnaGestion` añadió la columna y el índice es el que devolvió; si ya existía, `colIndex` ya era >= 0.)

**Versión más simple** (solo asegurar columnas PCP): si prefieres no tocar tanto el resto del código, justo **antes** del `Object.keys(updates).forEach` puedes asegurar las dos columnas así:

```js
['ComentariosPCP', 'EnlacesPCP'].forEach(function(key) {
  if (updates[key] !== undefined && headers.indexOf(key) < 0) {
    var newCol = sheet.getLastColumn() + 1;
    sheet.getRange(1, newCol).setValue(key);
    headers.push(key);
  }
});
```

Y luego mantienes tu `Object.keys(updates).forEach` tal como está (así que `headers` debe ser un array al que se pueda hacer push; si es de `data[0]` es un array normal). **Ojo:** si usas `data[0]` directamente, al hacer `headers.push(key)` estarías modificando el array de la fila 0; mejor usar una copia: `var headers = data[0].slice();` al inicio del bloque "SI EXISTE, ACTUALIZAR".

---

## Resumen

| Qué | Estado en tu v5.1 |
|-----|--------------------|
| Frontend envía ComentariosPCP / EnlacesPCP | ✅ Correcto (JSON string) |
| doPost → updateStatus | ✅ Correcto |
| updateGestionStatus escribe en la hoja | ⚠️ Solo si la columna existe |
| getPedidosCompletos devuelve ComentariosPCP/EnlacesPCP | ✅ Correcto (con default `[]`) |

**Conclusión:** La estructura del script está bien. Lo que falta es que la hoja **tenga** las columnas `ComentariosPCP` y `EnlacesPCP`, o que el script las cree como en la Solución 2. Después de eso, los comentarios y enlaces se guardarán bien.

---

## Fix mínimo para pegar en tu v5.1 (updateGestionStatus)

Justo **después** de encontrar `rowIndex` y **antes** del bloque `Object.keys(updates).forEach`, añade esto para crear las columnas si no existen:

```js
// Crear columnas PCP si no existen (para que comentarios/enlaces se guarden)
var headersRef = data[0];
['ComentariosPCP', 'EnlacesPCP', 'DestinoArea', 'TipoPedidoPCP', 'SubEstadoTej', 'SubEstadoTint'].forEach(function(key) {
  if (updates[key] !== undefined && headersRef.indexOf(key) < 0) {
    var newCol = sheet.getLastColumn() + 1;
    sheet.getRange(1, newCol).setValue(key);
    headersRef.push(key);
  }
});
```

**Importante:** En tu script usas `const headers = data[0];`. Si `data[0]` es constante, no podrás hacer `headers.push(key)`. En ese caso, al inicio de `updateGestionStatus` (donde haces `const headers = data[0];`) cámbialo a:

```js
var headers = data[0].slice(); // copia para poder añadir nombres de columnas nuevas
```

y luego el snippet de arriba funcionará (usa `headersRef = headers` o directamente `headers` en el forEach). Así, cuando el script busque `headers.indexOf('ComentariosPCP')` en el `Object.keys(updates).forEach`, la columna ya existirá en la hoja y el índice será válido.
