# PROMPT DETALLADO: Replicar InsightFlow Z (App de Aprobación de Pedidos)

Este documento sirve como prompt completo para replicar la aplicación InsightFlow Z desde cero. Incluye arquitectura, base de datos, backend, frontend, sincronización y todas las funcionalidades.

---

## 1. DESCRIPCIÓN GENERAL DE LA APLICACIÓN

**InsightFlow Z** es una aplicación web para gestionar el flujo de aprobación de pedidos comerciales en una empresa textil. Los pedidos pasan por varios niveles (PCP → Gerencia Textil → Gerencia General → Planta) y pueden ser liberados por área (Tejeduría / Tintorería). Incluye etiquetado PCP, comentarios colaborativos, enlaces a documentos (Drive/Dropbox), sub-estados de seguimiento y exportación a PDF.

**Stack tecnológico:**
- **Frontend:** React 19, Vite 7, Tailwind CSS 4, Lucide React, jsPDF + jspdf-autotable
- **Backend:** Google Apps Script (Web App deployada como aplicación web)
- **Base de datos:** Google Sheets (2 hojas principales: MaestroPedidos, GestionStatus)
- **Deploy frontend:** Vercel (o similar) con variable de entorno para la URL del Apps Script

---

## 2. ARQUITECTURA Y CONEXIÓN BACKEND–FRONTEND

### 2.1 Cómo se conectan

El frontend **no** usa Google Drive API ni Google Sheets API directamente. La conexión es:

1. **Google Apps Script** se despliega como **Web App** (Ejecutar como: yo, Quién tiene acceso: cualquiera con la cuenta o cualquiera).
2. La Web App expone un único endpoint **doPost** que recibe JSON por POST.
3. El frontend hace `fetch(POST, url, body: JSON.stringify({ action: 'nombreAccion', ...datos }))`.
4. El script interpreta `action`, ejecuta la función correspondiente y devuelve `ContentService.createTextOutput(JSON.stringify(result)).setMimeType(JSON)`.

### 2.2 URL y variable de entorno

- **Desarrollo:** En `src/config/api.js` se usa `import.meta.env.VITE_API_URL` con fallback a una URL fija.
- **Producción (Vercel):** Configurar `VITE_API_URL` en Environment Variables con la URL de la Web App, ej: `https://script.google.com/macros/s/XXXXX/exec`
- **Formato del request:** `Content-Type: text/plain;charset=utf-8`, body: JSON string.

---

## 3. ESTRUCTURA DE BASE DE DATOS (GOOGLE SHEETS)

### 3.1 Hojas utilizadas

| Hoja | Propósito |
|------|-----------|
| **MaestroPedidos** | Datos maestros de cada ítem del pedido (una fila por ítem). Viene del ERP o de una sync externa. |
| **GestionStatus** | Estado de flujo, aprobadores, timeline y campos PCP por ítem. Se relaciona por `id_unico`. |
| **Usuarios** | Usuarios y contraseñas para login (opcional; la app también puede usar usuarios hardcodeados). |
| **Planificacion** | Datos para la vista Plan. |
| **Agenda** | Datos para la vista Agenda. |

### 3.2 MaestroPedidos (una fila por ítem)

Columnas típicas (los nombres deben coincidir con lo que espera el script):

- `id_unico` – Identificador único del ítem (ej: `CL-2602001-2-AP1007-BLANCO`).
- `CodPedido` – Código del pedido (ej: `CL-2602001/00`).
- `Item` – Número de ítem.
- `CodArticulo`, `DesArticulo` – Código y descripción del artículo.
- `CodColorLargo`, `NombreColor` – Color.
- `Combinacion` – Combinación (ej: `00/00`).
- `CodAcabado`, `Ancho` – Acabado y ancho.
- `Metros`, `Precio`, `Valor` – Metros, precio unitario y valor.
- `CodCliente`, `NombreCliente` – Cliente.
- `NombreVendedor` – Vendedor.
- `TipoTela`, `TipoMercado` – Tipo tela (A/H) y mercado (L/E/F).
- `ObservacionPedido` – Observaciones.
- `Fecha`, `Hora` – Fecha y hora.
- `OrdenModificada` – TRUE/FALSE si la orden fue modificada y debe volver a Z000.
- `EstadoERP` – Estado en ERP (ACTIVO, ELIMINADO_ERP, etc.).

### 3.3 GestionStatus (una fila por ítem, misma `id_unico` que Maestro)

Columnas:

- `id_unico` – Mismo que en Maestro (clave de relación).
- `EstadoFlujo` – Estado actual: `PENDIENTE_Z000`, `PENDIENTE_Z001`, `PENDIENTE_Z002`, `PENDIENTE_Z003`, `LIBERADO_TEJ`, `LIBERADO_TINT`, `LIBERADO`, `RECHAZADO`, `ELIMINADO_ERP`.
- `Aprobador_Z000`, `Aprobador_Z001`, `Aprobador_Z002` – Nombres de quien aprobó cada nivel.
- `Receptor_Z003`, `Receptor_Z003_Tej`, `Receptor_Z003_Tint` – Quién liberó (general, Tejeduría, Tintorería).
- `Timeline` – JSON string: array de eventos `[{ fecha, hora, user, accion, comment }]`.
- `Motivo_Rechazo` – Motivo si está rechazado.
- `DestinoArea` – Etiqueta PCP: `TEJ`, `TINT`, `AMBOS`.
- `TipoPedidoPCP` – Tipo opcional (ej: "Jalar stock de crudo").
- `SubEstadoTej`, `SubEstadoTint` – Seguimiento por área: `Programado`, `Inició`, `Finalizó`.
- `ComentariosPCP` – JSON string: `[{ texto, user, fecha, hora, enRespuestaA? }]`.
- `EnlacesPCP` – JSON string: `[{ tipo, url, label }]` (URLs a Drive, Dropbox, etc.).

**Importante:** Las columnas `ComentariosPCP` y `EnlacesPCP` deben existir en la hoja. Si no existen, el script no las escribe y los comentarios/enlaces no se guardan.

---

## 4. RELACIÓN MAESTRO–GESTION Y MODELO DE DATOS

- **MaestroPedidos:** datos comerciales (artículo, metros, cliente, etc.). Una fila por ítem.
- **GestionStatus:** estado de flujo y datos de aprobación. Una fila por ítem, ligada por `id_unico`.
- **JOIN:** Para cada fila de Maestro, se busca en Gestion la fila con el mismo `id_unico` y se hace merge de campos. Si no hay fila en Gestion, se usan valores por defecto (ej: EstadoFlujo = PENDIENTE_Z000).
- **Pedido agrupado:** En el frontend, las filas se agrupan por `CodPedido` en un objeto con `items[]`. Los campos de Gestion se propagan al grupo (estado, timeline, aprobadores, ComentariosPCP, EnlacesPCP, etc.). Se toma el valor de la primera fila del grupo para campos como EstadoFlujo, DestinoArea, etc.

---

## 5. ENLACES A DRIVE / DROPBOX (CÓMO SE “LINKEA”)

**No hay integración con Google Drive API.** La app permite guardar **URLs** (links) a archivos en Drive o Dropbox:

1. El usuario pega una URL (ej: `https://drive.google.com/file/d/xxx/view`) en un campo.
2. Elige tipo: "Ficha técnica (PDF)", "CAD tela" u "Otro (Drive/Dropbox)".
3. Opcionalmente una etiqueta (ej: "Ficha art. 123").
4. El frontend envía `EnlacesPCP: JSON.stringify([{ tipo, url, label }])` al backend.
5. El backend guarda ese string en la columna `EnlacesPCP` de GestionStatus.
6. Al cargar, el frontend parsea el JSON y muestra los enlaces como links clicables.

Es decir: son solo URLs guardadas como texto; no se accede al contenido de Drive/Dropbox desde la app.

---

## 6. GOOGLE APPS SCRIPT – ENDPOINTS Y ACCIONES

### 6.1 Formato del request

```json
{
  "action": "nombreAccion",
  "id": "id_unico",
  "updates": { ... },
  "username": "...",
  "password": "...",
  ...
}
```

`action` se normaliza a minúsculas y trim.

### 6.2 Acciones soportadas

| action | Descripción | Parámetros |
|--------|-------------|------------|
| `getPedidosCompletos` | Devuelve todos los pedidos (Maestro + Gestion) | - |
| `updateStatus` | Actualiza una fila en GestionStatus | `id`, `updates` |
| `rollbackPedido` | Revierte un paso de aprobación | `id`, `motivo`, `usuario` |
| `restoreRejected` | Restaura un pedido RECHAZADO a Z001 | `id`, `usuario` |
| `login` | Login de usuario | `username`, `password` |
| `getUsuarios` | Lista usuarios | - |
| `getPlanificacion` | Datos de planificación | - |
| `getAgenda` | Datos de agenda | - |
| `upsertMaestro` | Sincroniza pedidos desde ERP | `pedidos` (array) |
| `ping` | Health check | - |

### 6.3 getPedidosCompletos

- Lee MaestroPedidos y GestionStatus.
- Para cada fila de Maestro: hace JOIN con Gestion por `id_unico`, merge de campos, defaults (EstadoFlujo, Timeline, ComentariosPCP, EnlacesPCP, etc.).
- Si `OrdenModificada` es TRUE, fuerza `EstadoFlujo = PENDIENTE_Z000` y `OrdenModificada: true` en la respuesta.
- Excluye filas con `EstadoERP = ELIMINADO_ERP`.
- Devuelve `{ success: true, pedidos: [...], total }`. Cada elemento es una fila (ítem) con todos los campos fusionados.

### 6.4 updateStatus

- Recibe `id` (id_unico) y `updates` (objeto).
- Busca la fila en GestionStatus por `id_unico`.
- Si no existe: crea fila nueva con valores de `updates` y defaults.
- Si existe: para cada clave en `updates`, si la columna existe en la hoja, escribe el valor. Timeline se guarda como JSON string. ComentariosPCP y EnlacesPCP se guardan tal cual (ya vienen como JSON string).
- **Crítico:** Solo escribe en columnas que existen. Si ComentariosPCP/EnlacesPCP no existen como columnas, no se guarda nada.

### 6.5 Lock y CORS

- `LockService.getScriptLock().tryLock(30000)` para evitar condiciones de carrera.
- `ContentService.MimeType.JSON` para la respuesta.
- La Web App debe estar desplegada con acceso "cualquiera" (o "cualquiera con cuenta") para que el frontend en otro dominio pueda llamarla.

---

## 7. FRONTEND – FLUJO DE DATOS Y SINCRONIZACIÓN

### 7.1 Carga inicial

- Al hacer login, se llama `loadData()` que ejecuta `api.getPedidosCompletos()` y `api.getPlanificacion()` en paralelo.
- La respuesta `pedidos` es un array de filas (una por ítem).
- Se aplica `groupByCodPedido(pedidos)` para agrupar por `CodPedido` en objetos con `items[]`, `totalMetros`, `totalValor` y campos de cabecera propagados desde la primera fila.

### 7.2 Patrón “optimistic update + sync en segundo plano”

Cuando el usuario aprueba, rechaza, cambia sub-estado, comentarios o enlaces:

1. **Optimistic update:** Se actualiza el estado en React (`setPedidos`, `setSelectedPedido`) de inmediato para que la UI responda al instante.
2. **Sync en background:** Se muestra "Sincronizando en segundo plano..." y se llama `api.updateStatus(id_unico, updates)` **por cada ítem** del pedido (porque cada ítem tiene su fila en GestionStatus).
3. Si hay error: se revierte el estado en React (`setPedidos(pedidosAnteriores)`) y se muestra alerta.
4. No se vuelve a llamar a `getPedidosCompletos` tras la sync; los datos ya están actualizados en memoria.

### 7.3 Por qué updateStatus por ítem

Cada ítem tiene su propia fila en GestionStatus con su `id_unico`. Un pedido con 4 ítems tiene 4 filas. Para que todo el pedido refleje el mismo estado/comentarios/enlaces, se envía el mismo `updates` a las 4 filas (una llamada por `id_unico`). El frontend usa `Promise.all(items.map(it => api.updateStatus(it.id_unico, updates)))`.

---

## 8. FLUJO DE APROBACIÓN (WORKFLOW Z)

### 8.1 Estados y transiciones

- **Z000** → PCP aprueba → **Z001**
- **Z001** → Gerencia Textil aprueba → **Z002**
- **Z002** → Gerencia General aprueba → **Z003**
- **Z003** → Planta libera (Tej y/o Tint) → **LIBERADO_TEJ** → **LIBERADO_TINT** → **LIBERADO**
- Cualquier nivel puede **RECHAZAR** → RECHAZADO.

### 8.2 Roles y quién aprueba

- **PCP (nivel Z000):** Sol, Jose Vives, Renzo.
- **Gerencia Textil (Z001):** Gustavo.
- **Gerencia General (Z002):** Manuel.
- **Planta (Z003):** José Dávila (TEJ), Maribel (TINT). Tienen `liberacionTipo: 'TEJ'` o `'TINT'`.
- **ADMIN:** Puede aprobar en nombre de cualquiera y establecer cualquier estado directamente.

### 8.3 Etiqueta PCP (DestinoArea)

- Al aprobar desde Z000, PCP elige destino: Tejeduría, Tintorería o Ambos.
- Solo el área etiquetada puede liberar: si es TEJ, solo Tejeduría; si es TINT, solo Tintorería; si es AMBOS, ambos.
- Si no hay etiqueta, se trata como AMBOS (compatibilidad).

### 8.4 Mi Bandeja filtrada por área

- Usuarios con `liberacionTipo === 'TEJ'` solo ven en Mi Bandeja pedidos con DestinoArea = TEJ o AMBOS.
- Usuarios con `liberacionTipo === 'TINT'` solo ven DestinoArea = TINT o AMBOS.
- Pedidos sin DestinoArea no aparecen en Mi Bandeja para TEJ/TINT; solo para PCP y Admin (para que puedan etiquetarlos).

### 8.5 Orden modificada

- Si `OrdenModificada = TRUE` en Maestro, el pedido se trata como Z000 para el flujo (para que PCP lo re-apruebe).
- El backend puede forzar EstadoFlujo = PENDIENTE_Z000 al leer.

---

## 9. FUNCIONALIDADES ESPECÍFICAS

### 9.1 Comentarios y enlaces (todos los usuarios)

- Tab "Comentarios" con lista de comentarios, botón "Responder" y campo para nuevo comentario.
- Cada comentario: `{ texto, user, fecha, hora, enRespuestaA? }`.
- Enlaces: `{ tipo, url, label }` con tipos: Ficha técnica (PDF), CAD tela, Otro (Drive/Dropbox).
- Se guardan como JSON string en ComentariosPCP y EnlacesPCP. El frontend hace `JSON.stringify` al enviar y `JSON.parse` (o helper) al leer.

### 9.2 Sub-estados por área

- En pedidos LIBERADO_TEJ, LIBERADO_TINT o LIBERADO: selectores para SubEstadoTej y SubEstadoTint (Programado, Inició, Finalizó).
- Se envía `{ SubEstadoTej: value }` o `{ SubEstadoTint: value }` en updateStatus por cada ítem.

### 9.3 Admin: establecer cualquier estado

- Solo ADMIN puede elegir un estado destino (Z000, Z001, Z002, Z003, LIB TEJ, LIB TINT, LIBERADO, RECHAZADO) y aplicarlo directamente.
- Se envía EstadoFlujo, AdminSetStatusUser, AdminSetStatusMotivo y se actualiza Timeline.

### 9.4 Exportar PDF

- Usando jsPDF y jspdf-autotable.
- Genera un PDF tipo "Pedido Comercial" con: empresa, número de pedido, tipo tela/mercado, cliente, tabla de ítems (ITM, Artículo, Color, C/B, ACAB., ANCH., METROS, PRECIO, VALOR), totales, observaciones y bloque de aprobaciones (Z000, Z001, Z002, LIB Tej, LIB Tint con nombres).

### 9.5 Buscador

- Filtra por: número de orden (CodPedido), cliente (NombreCliente), artículo (CodArticulo, DesArticulo, NombreColor en items). Búsqueda case-insensitive y por substring.

### 9.6 Rollback (deshacer)

- Solo quien aprobó el último paso puede deshacer. Se compara el nombre del usuario con Aprobador_Z000, Aprobador_Z001, etc.
- El backend implementa la lógica de reversa (ej: LIBERADO_TINT → LIBERADO_TEJ, borrando Receptor_Z003_Tint).

### 9.7 Restaurar rechazado

- Solo PCP y Admin pueden restaurar un pedido RECHAZADO a Z001.

---

## 10. ESTRUCTURA DE CARPETAS FRONTEND

```
src/
  App.jsx           # Estado global, login, loadData, canApprove, executeAction, handlers
  main.jsx
  index.css
  config/
    api.js          # fetch a Web App, normalizePedido, getPedidosCompletos, updateStatus, etc.
    constants.js    # ESTADOS, ROLES, USERS, DESTINO_AREA, SUB_ESTADOS, APPROVERS_BY_ESTADO
  utils/
    groupPedidos.js # groupByCodPedido: agrupa filas por CodPedido en objetos con items[]
    exportPedidoPdf.js # Genera PDF con jsPDF
  views/
    LoginScreen.jsx
    DashboardView.jsx
    BandejaView.jsx  # Lista, detalle, tabs, acciones, comentarios, enlaces, sub-estados
    PlanView.jsx
    CascadeView.jsx
    AgendaView.jsx
  components/
    Badge.jsx
    Card.jsx
    CascadeNode.jsx
```

---

## 11. LOGIN

- Opción A: Usuarios hardcodeados en `constants.js` (USERS). La contraseña se valida en el frontend (ej: `Texcorp2026`, `Admin2026`).
- Opción B: Llamar `api.login(username, password)` y usar la respuesta del backend (hoja Usuarios).
- La app actual puede usar ambos: si USERS[username] existe y la contraseña coincide, hace login sin llamar al backend.

---

## 12. DEPLOY

- **Frontend:** `npm run build` → carpeta `dist/`. Subir a Vercel, Netlify, etc.
- **Variable de entorno:** `VITE_API_URL` = URL de la Web App de Apps Script.
- **Backend:** En el proyecto de Apps Script, Publicar → Implementar como aplicación web. Copiar la URL al `.env` o a Vercel.

---

## 13. CHECKLIST PARA REPLICAR

- [ ] Crear Google Sheet con hojas MaestroPedidos, GestionStatus, Usuarios (y las que uses).
- [ ] Añadir columnas ComentariosPCP, EnlacesPCP, DestinoArea, TipoPedidoPCP, SubEstadoTej, SubEstadoTint en GestionStatus.
- [ ] Crear proyecto Apps Script vinculado al Sheet, implementar doPost y todas las acciones.
- [ ] Desplegar Web App, copiar URL.
- [ ] Crear proyecto React+Vite, configurar Tailwind, dependencias (lucide-react, jspdf, jspdf-autotable).
- [ ] Implementar api.js con fetch a la URL del script.
- [ ] Implementar groupByCodPedido, constants (ESTADOS, ROLES, USERS).
- [ ] Implementar App.jsx con loadData, canApprove, executeAction, updateSubEstado, updateComentariosPCP, updateEnlacesPCP, updateDestinoArea, executeSetStatus.
- [ ] Implementar BandejaView con lista, detalle, tabs (Posiciones, Técnico, Historial, Comentarios), acciones (Aprobar, Rechazar, Liberar, etc.), modal PCP etiqueta, filtro Mi Bandeja por área.
- [ ] Implementar exportPedidoPdf, buscador por orden/cliente/artículo.
- [ ] Configurar VITE_API_URL en producción.
- [ ] Desplegar frontend en Vercel u otro host.

---

## 14. NOTAS SOBRE COMENTARIOS Y ENLACES

Si los comentarios/enlaces no se guardan, suele ser porque las columnas **ComentariosPCP** y **EnlacesPCP** no existen en GestionStatus. El script solo escribe en columnas que existen. Soluciones:

1. Añadir las columnas manualmente en la hoja.
2. Modificar updateGestionStatus para crear la columna si no existe (append columna con el header y escribir el valor).

Ver `docs/APPSCRIPT_fix_ComentariosPCP_EnlacesPCP.md` para el detalle del fix.
