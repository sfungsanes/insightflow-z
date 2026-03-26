# Fix: Sync marca TODOS los pedidos como Z000 MODIFICADA (v6.2)

## Problema

Al ejecutar el sync (PowerShell → upsertMaestro), **todas** las órdenes pasan a:
- "MODIFICADA" / "Z000 MODIFICADA"
- Aunque en el ERP no haya cambiado nada crítico (Metros, Precio, Artículo, Color, etc.)

## Causa raíz

**Columnas de fecha/hora**: Google Sheets `getValues()` devuelve **objetos Date** para celdas con formato fecha. El ERP envía **strings** como `"03/02/2026"` o `"12:05:40"`.

Al comparar:
- Hoja: `Date` → `normalizarValor()` → `"Wed Feb 03 2026 00:00:00 GMT-0500..."`
- ERP: `"03/02/2026"`
- Siempre son distintos → `hayDiferencia = true` para **cada fila**
- Si además hay cualquier detalle en campos críticos (espacios, formato decimal) → `cambioCritico = true`
- Resultado: todo el mundo va a `codPedidosParaResetear` → `marcarPedidoModificadoPorERP` → Z000 MODIFICADA

## Solución

Añadir las columnas de fecha/hora a `ignorarSiempre` en `filasSonDiferentesCualquiera` para que **no** se consideren en la comparación. El valor real de la fecha no suele cambiar en cada sync; la diferencia suele ser solo de formato.

### Cambio en el App Script v6.2

Busca la función `filasSonDiferentesCualquiera` y **reemplaza** la línea de `ignorarSiempre` por:

```javascript
function filasSonDiferentesCualquiera(headers, filaActual, pedidoNuevo) {
  const ignorarSiempre = [
    'FechaUltimoSync', 'OrdenModificada', 'OrdenModific', 'EstadoERP', 'id_unico',
    'DestinoArea', 'TipoPedidoPCP', 'SubEstadoTej', 'SubEstadoTint',
    // CRÍTICO: Sheets devuelve Date, ERP envía string → siempre "diferentes"
    'Fecha', 'Hora', 'FechaSolicitud', 'FechaPrograma', 'FechaDespacho',
    'ObservacionPedido', 'ObservacionItem'  // textos largos con posibles espacios/saltos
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
```

### ¿Qué hace esto?

- **Fecha, Hora, FechaSolicitud, FechaPrograma, FechaDespacho**: evitan falsos positivos por formato Date vs string.
- **ObservacionPedido, ObservacionItem**: evitan diferencias por espacios o saltos de línea que no cambian el contenido real.

Cuando sí haya un cambio real (Metros, Precio, Artículo, Color, etc.), la fila se actualizará y, si es cambio crítico, se reseteará a Z000. Solo se resetea cuando hay cambios de verdad en datos críticos.

## Resumen

1. Copia el bloque anterior en tu App Script (función `filasSonDiferentesCualquiera`).
2. Guarda y despliega una nueva versión.
3. Ejecuta de nuevo el sync: los pedidos que no tengan cambios reales ya no deberían pasar a Z000 MODIFICADA.
