# Etiquetas PCP (Z000) y sub-estados por área

El frontend ya implementa:

1. **Etiquetas PCP en Z000**: al aprobar desde Z000, PCP elige **destino** (Tejeduría / Tintorería / Ambos) y opcionalmente **tipo** (Jalar stock de crudo / Jalar stock de crudo y acabar). Solo el área etiquetada puede liberar.
2. **Sub-estados por área**: en pedidos liberados (LIBERADO_TEJ, LIBERADO_TINT, LIBERADO), los jefes pueden marcar seguimiento: **Programado** → **Inició** → **Finalizó**.

Para que todo funcione, el **backend (Google Apps Script)** debe:

---

## 1. Columnas en la hoja de gestión (GestionStatus o donde guardes estado por ítem)

Añade estas columnas (o equivalentes) y **léelas/escríbalas** en `getPedidosCompletos` y `updateStatus`:

| Columna        | Descripción                                                                 | Valores ejemplo |
|----------------|-----------------------------------------------------------------------------|-----------------|
| **DestinoArea**| Etiqueta PCP: para qué área va el pedido                                   | `TEJ`, `TINT`, `AMBOS` |
| **TipoPedidoPCP** | Tipo opcional que PCP puede elegir al aprobar Z000                     | `Jalar stock de crudo`, `Jalar stock de crudo y acabar` |
| **SubEstadoTej**  | Seguimiento en Tejeduría (Programado / Inició / Finalizó)               | `Programado`, `Inició`, `Finalizó` |
| **SubEstadoTint** | Seguimiento en Tintorería (Programado / Inició / Finalizó)             | `Programado`, `Inició`, `Finalizó` |
| **ComentariosPCP** | Comentarios de **todos** los usuarios; pueden responder entre sí en cualquier estado | JSON string: `[{"texto":"...","user":"...","fecha":"...","hora":"...","enRespuestaA":"Juan: texto del comentario anterior"}]` (enRespuestaA opcional para respuestas) |
| **EnlacesPCP**     | Enlaces a Drive/Dropbox (ficha técnica PDF, CAD tela)                  | JSON string: `[{"tipo":"Ficha técnica (PDF)","url":"https://...","label":"Ficha art. 123"}]` |

---

## 2. getPedidosCompletos

Al armar cada fila (o cada pedido) que devuelves al frontend:

- Incluir en el objeto: `DestinoArea`, `TipoPedidoPCP`, `SubEstadoTej`, `SubEstadoTint`, `ComentariosPCP`, `EnlacesPCP` (leyendo de las columnas de la hoja).
- `ComentariosPCP` y `EnlacesPCP`: si en la hoja están como texto JSON, devolverlos tal cual (el frontend los parsea); o ya parseados como array.
- Si una columna no existe aún, puedes omitirla o devolver `''`; el frontend normaliza y muestra solo cuando hay valor.

---

## 3. updateStatus

Cuando el frontend llama `updateStatus(id_unico, updates)`:

- `updates` puede traer: `DestinoArea`, `TipoPedidoPCP`, `SubEstadoTej`, `SubEstadoTint`, `ComentariosPCP`, `EnlacesPCP` (además de EstadoFlujo, Aprobador_Z000, etc.).
- `ComentariosPCP` y `EnlacesPCP` llegan como **string JSON** (el frontend hace `JSON.stringify` del array). Guardar ese string en la columna correspondiente.
- Escribir en la fila correspondiente a `id_unico` cada una de estas columnas si vienen en `updates`.

Ejemplo (pseudocódigo):

```js
// En updateStatus, al escribir en la hoja:
if (updates.DestinoArea !== undefined) row.DestinoArea = updates.DestinoArea;
if (updates.TipoPedidoPCP !== undefined) row.TipoPedidoPCP = updates.TipoPedidoPCP;
if (updates.SubEstadoTej !== undefined) row.SubEstadoTej = updates.SubEstadoTej;
if (updates.SubEstadoTint !== undefined) row.SubEstadoTint = updates.SubEstadoTint;
if (updates.ComentariosPCP !== undefined) row.ComentariosPCP = updates.ComentariosPCP;  // string JSON
if (updates.EnlacesPCP !== undefined) row.EnlacesPCP = updates.EnlacesPCP;              // string JSON
```

---

## 4. Resumen flujo

- **Z000 → Z001**: PCP aprueba y el frontend envía `DestinoArea` (y opcionalmente `TipoPedidoPCP`). El script debe guardarlos.
- **Z003 / Liberados**: El frontend solo muestra "Liberar Tejeduría" o "Liberar Tintorería" si el pedido tiene etiqueta que incluye ese área (TEJ, TINT o AMBOS).
- **Pedidos liberados**: El frontend envía `SubEstadoTej` o `SubEstadoTint` cuando el jefe cambia el seguimiento (Programado / Inició / Finalizó). El script debe persistirlos en la hoja.
- **Comentarios y enlaces**: **Todos** los usuarios pueden ver y agregar comentarios/preguntas en cualquier estado, y **responder entre ellos** (cada comentario puede tener `enRespuestaA` con "Usuario: texto" del comentario al que responde). Todos pueden agregar enlaces (Drive/Dropbox) a ficha técnica o CAD. El frontend envía `ComentariosPCP` y `EnlacesPCP` como JSON string. El script debe guardarlos en las columnas correspondientes.

Con esto, etiquetas PCP, sub-estados, comentarios y enlaces quedan guardados y sincronizados con la app.
