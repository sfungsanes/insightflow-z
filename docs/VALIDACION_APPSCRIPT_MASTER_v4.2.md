# Validación: InsightFlow Z Backend Master v4.2 FINAL

## Resumen

El script está **bien estructurado** y la lógica de **Orden Modificada → Z000** está correctamente implementada. Solo se sugiere una mejora de robustez en `updateGestionStatus`.

---

## Lo que está correcto

### 1. doPost y acciones
- Normalización `action.trim().toLowerCase()` coincide con lo que envía el frontend (`getPedidosCompletos`, `updateStatus`, `rollbackPedido`, `restoreRejected`, etc.).
- Lock evita condiciones de carrera.
- Respuesta siempre JSON.

### 2. getPedidosCompletos y Orden Modificada
- Lectura de columna `OrdenModificada` en Maestro (si existe).
- Valores aceptados: `TRUE`, `1`, `VERDADERO`.
- Si `OrdenModificada = true` y estado no es Z000:
  - Se llama a `resetearPedidoModificado` (persiste en GestionStatus).
  - Se fuerza `obj.EstadoFlujo = 'PENDIENTE_Z000'` en la respuesta.
- Se envían `OrdenModificada` y `ordenModificada` para compatibilidad con el frontend.
- Si no existe la columna, se devuelve `false` y no se rompe nada.

### 3. resetearPedidoModificado
- Localiza la fila en Gestion por `id_unico`.
- Pone estado a `PENDIENTE_Z000`.
- Limpia aprobadores/receptores y fechas/comentarios (columnas que existan).
- Añade evento al Timeline con mensaje claro.
- Correcto que solo actualice una fila por llamada: en `getPedidosCompletos` se itera cada fila de Maestro (cada ítem), y por cada una se llama con su `id_unico`, así que todos los ítems del mismo pedido quedan reseteados.

### 4. updateGestionStatus y limpiarBanderaOrdenModificada
- Al pasar a `PENDIENTE_Z001` se llama a `limpiarBanderaOrdenModificada(sheetMaestro, id)`.
- El frontend hace `updateStatus` **por cada ítem** del pedido (`id_unico`), así que se limpia la bandera en Maestro para cada fila (cada ítem). Cuando se aprueban todos los ítems, todas las filas del mismo pedido quedan con `OrdenModificada = FALSE`. Coherente con el modelo “una fila en Maestro por ítem”.

### 5. upsertMaestroPedidos
- `getRange(rowNum, 1, 1, headers.length)` en Apps Script es `getRange(row, column, numRows, numColumns)`, es decir 1 fila y `headers.length` columnas: **correcto**.
- Alta por `id_unico`, creación en GestionStatus para nuevos con estado Z000 y Timeline inicial: correcto.

### 6. rollbackPedido y restoreRejected
- Lógica de reversa por estado y usuario correcta.
- Timeline y limpieza de columnas coherentes con el flujo.

### 7. loginUsuario, getHojaData, updateCelda, generarIdUnico
- Sin errores evidentes; nombres y uso acordes al resto del script.

### 8. Tests
- `testOrdenModificada` y el resto de tests son útiles para validar el flujo.

---

## Mejora recomendada (robustez)

En **updateGestionStatus**, la búsqueda de la fila asume que `id_unico` está en la columna **0**:

```javascript
for (let i = 1; i < data.length; i++) {
  if (String(data[i][0]).trim() === String(id).trim()) {
```

Si en el futuro cambias el orden de columnas en GestionStatus, dejaría de encontrar la fila. Es más seguro usar el índice por nombre:

```javascript
const idIndex = headers.indexOf('id_unico');
if (idIndex < 0) {
  return { success: false, error: 'Columna id_unico no encontrada en GestionStatus' };
}

for (let i = 1; i < data.length; i++) {
  if (String(data[i][idIndex]).trim() === String(id).trim()) {
```

Y al crear la fila nueva, seguir usando `headers.map(...)` como ya lo haces (por nombre), que está bien.

---

## Requisito en la hoja

- **MaestroPedidos**: debe tener una columna **OrdenModificada** (o añadirla cuando quieras usar la funcionalidad). Valores que se consideran “modificada”: `TRUE`, `1`, `VERDADERO` (sin importar mayúsculas/minúsculas en el script actual).
- **GestionStatus**: columnas que usa el script (`EstadoFlujo`, `Timeline`, `Aprobador_Z000`, etc.) deben existir; los nombres en `resetearPedidoModificado` y `rollbackPedido` están alineados.

---

## Conclusión

- El flujo **Orden Modificada → detectar → resetear a Z000 → devolver OrdenModificada: true** está bien implementado y es coherente con el frontend.
- La única mejora sugerida es usar `headers.indexOf('id_unico')` en `updateGestionStatus` para no depender de que la primera columna sea `id_unico`.
- Con la columna `OrdenModificada` en Maestro y las hojas correctas, el backend v4.2 está listo para usar.
