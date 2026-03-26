# Backend v6.4: Lógica centrada en GestionStatus (Timeline + AlertaCambio)

## Idea (Gemini + ajustes)

- **MaestroPedidos** = espejo del ERP. No se escribe ninguna bandera de "modificado" ahí.
- **GestionStatus** = ciclo de vida y alertas:
  - **AlertaCambio**: `TRUE` cuando el sync detecta un cambio crítico y resetea a Z000.
  - **Timeline**: se añade un evento con el detalle, ej. `"Metros: 1000 → 1200 | Precio: 5 → 5.5"`.

Así el historial queda en un solo sitio y Maestro queda solo con datos del ERP.

## Cambios en el App Script (v6.4)

1. **`obtenerDetalleCambios(headers, filaActual, pedido)`**  
   Genera el texto para el Timeline con los campos críticos que cambiaron (`Campo: valorHoja → valorERP`).

2. **`marcarPedidoModificadoPorERP(codPedido, listaDetalles)`**  
   - **No** escribe en Maestro (se deja de usar `OrdenModificada` en Maestro).
   - En GestionStatus: crea la columna **AlertaCambio** si no existe, pone `AlertaCambio = true`, resetea a `PENDIENTE_Z000`, limpia aprobadores y añade al **Timeline** un evento con el detalle por ítem (o "Modificación en pedido (revisar ítems)" si no hay detalle para ese id).

3. **`upsertMaestroPedidos`**  
   Cuando hay cambio crítico, construye `detallesPorCod[cod]` con `{ idUnico, detalle }` y se lo pasa a `marcarPedidoModificadoPorERP`.

4. **`getPedidosCompletos`**  
   Devuelve **AlertaCambio** (boolean) desde GestionStatus para cada ítem.

5. **`updateGestionStatus`**  
   Si `EstadoFlujo === 'PENDIENTE_Z001'`, pone **AlertaCambio = false** (y sigue limpiando `OrdenModificada` en Maestro por compatibilidad).

## Cambios en el frontend

- **estado(p)** y badges "MODIFICADA" / "Z000 Modificada" usan **AlertaCambio u OrdenModificada** (retrocompatibilidad).
- **groupPedidos**: propaga **AlertaCambio** al grupo (si algún ítem tiene AlertaCambio, el grupo se considera modificado).
- Al aprobar Z000→Z001 o al establecer estado (admin), se envía **AlertaCambio: false** en los updates para que la UI se actualice.

## Migración

- Si en Maestro ya tienes columna **OrdenModificada**, puedes dejarla; el backend ya no la escribe en el sync, pero `limpiarBanderaOrdenModificada` sigue limpiándola al pasar a Z001.
- Opcional: borrar la columna **OrdenModificada** de Maestro y dejar solo **AlertaCambio** en GestionStatus. El frontend sigue leyendo ambas mientras existan.

## Resumen

| Antes | Ahora (v6.4) |
|-------|----------------|
| OrdenModificada en Maestro | AlertaCambio en GestionStatus |
| Timeline genérico "INTEGRIDAD MODIFICADA" | Timeline con detalle "Metros: 1000 → 1200 \| Precio: 5 → 5.5" |
| Bandera en hoja de datos | Bandera en hoja de flujo |

El script completo está en **docs/APPSCRIPT_MASTER_v6.3_COMPLETO.js** (cabecera actualizada a v6.4).
