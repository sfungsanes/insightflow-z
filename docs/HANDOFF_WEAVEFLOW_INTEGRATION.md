# InsightFlow → Weaveflow: Handoff técnico completo

## 1. Arquitectura actual

```
ERP (SQL Server 10.9.1.250 / TEXCORP)
  ↓  PowerShell script (v6) — cada X minutos
  ↓  POST upsertMaestro (JSON array)
Google Apps Script (endpoint REST)
  ↓  Lee/escribe Google Sheets
  ↓  MaestroPedidos + GestionStatus
React App (Vite) — frontend
  ↓  POST al mismo endpoint
  ↓  getPedidosCompletos / updateStatus / rollback / etc.
```

**Apps Script URL (producción):**
```
https://script.google.com/macros/s/AKfycbwb7YwIbRWcqMHyQql2G1Qhb8_FG2uyxzmbH7cJnPlcSXmDXTM-1dTR-ak02FADsfM6fw/exec
```

**Protocolo:** `POST` con `Content-Type: text/plain;charset=utf-8`, body = JSON con campo `action`.

---

## 2. Columnas exactas de MaestroPedidos (Google Sheets)

Estas son las columnas tal como las escribe el PowerShell y las lee el frontend.

### Cabecera del pedido (1 valor por CodPedido)

| Columna           | Tipo     | Ejemplo                     | Descripción                    |
|-------------------|----------|-----------------------------|--------------------------------|
| CodPedido         | string   | AL-2602032/00               | Código del pedido ERP          |
| Fecha             | string   | 26/02/2026                  | Fecha del pedido (dd/MM/yyyy)  |
| Hora              | string   | 17:14:12                    | Hora del pedido                |
| CodCliente        | string   | 02652                       | Código del cliente             |
| NombreCliente     | string   | TEXCORP LINEA               | Nombre del cliente             |
| CodVendedor       | string   | V001                        | Código del vendedor            |
| NombreVendedor    | string   | OFICINA                     | Nombre del vendedor            |
| TipoTela          | string   | A / H                       | A = Tela Acabada, H = Hilo    |
| TipoMercado       | string   | L / E / F                   | L = Local, E = Export, F = Futura |
| EstadoPedido      | string   | 1                           | Estado en ERP (siempre "1" = activo) |
| ObservacionPedido | string   | LÍNEA MARZO                 | Observación general del pedido |

### Detalle del ítem (N por CodPedido)

| Columna           | Tipo     | Ejemplo                     | Descripción                    |
|-------------------|----------|-----------------------------|--------------------------------|
| Item              | string   | #003                        | Número de ítem dentro del pedido |
| NumeroArticulo    | string   | 1                           | Secuencial interno ERP         |
| CodArticulo       | string   | AP2507                      | Código del artículo            |
| DesArticulo       | string   | CAMISERO POLYGOLD           | Descripción del artículo       |
| DesComercial      | string   | CAMISERO POLYGOLD PREMIUM   | Nombre comercial               |
| CodColorCorto     | string   | 07102012                    | Código corto del color         |
| CodColorLargo     | string   | 07102012                    | Código largo del color         |
| NombreColor       | string   | CELESTE                     | Nombre del color               |
| Combinacion       | string   | 00/00                       | Código de combinación          |
| CodAcabado        | string   | 401310                      | Código de acabado              |
| CodUso            | string   | (vacío)                     | Código de uso                  |
| Ancho             | decimal  | 1.50                        | Ancho en metros                |
| Metros            | decimal  | 1000                        | Metros solicitados             |
| TipoTenido        | string   | (vacío)                     | Tipo de teñido                 |
| FechaSolicitud    | string   | 01/03/2026                  | Fecha solicitud (dd/MM/yyyy)   |
| FechaPrograma     | string   | 15/03/2026                  | Fecha programa (dd/MM/yyyy)    |
| FechaDespacho     | string   | 20/03/2026                  | Fecha despacho (dd/MM/yyyy)    |
| Precio            | decimal  | 0.00                        | Precio unitario                |
| Valor             | decimal  | 0.00                        | Metros * Precio                |
| EstadoItem        | string   | 1                           | Estado del ítem en ERP         |
| ObservacionItem   | string   | (vacío)                     | Observación del ítem           |

### Columnas gestionadas por la app (NO vienen del ERP)

| Columna           | Tipo     | Valores posibles            | Descripción                    |
|-------------------|----------|-----------------------------|--------------------------------|
| id_unico          | string   | AL-2602032-00-#003-AP2507-07102012 | CodPedido-Item-CodArticulo-CodColorCorto |
| FechaUltimoSync   | string   | 5/2/2026, 17:30:00          | Última sincronización          |
| EstadoERP         | string   | ACTIVO / ELIMINADO_ERP      | Estado de vida del item        |
| OrdenModificada   | boolean  | TRUE / FALSE                | Flag legacy: ERP cambió datos críticos |

---

## 3. Columnas exactas de GestionStatus (Google Sheets)

| Columna             | Tipo     | Valores posibles                        | Descripción                    |
|---------------------|----------|-----------------------------------------|--------------------------------|
| id_unico            | string   | (mismo que MaestroPedidos)              | Clave de unión                 |
| EstadoFlujo         | string   | PENDIENTE_Z000, PENDIENTE_Z001, PENDIENTE_Z002, PENDIENTE_Z003, LIBERADO, LIBERADO_TEJ, LIBERADO_TINT, RECHAZADO, ELIMINADO_ERP | Estado en el flujo de aprobación |
| AlertaCambio        | boolean  | TRUE / FALSE                            | ERP modificó datos críticos (v6+) |
| DestinoArea         | string   | TEJ / TINT / AMBOS / (vacío)           | Para qué área va el pedido     |
| TipoPedidoPCP       | string   | Jalar stock de crudo / Jalar stock de crudo y acabar / (vacío) | Clasificación PCP |
| Aprobador_Z000      | string   | Sol Fung                                | Quién aprobó en Z000           |
| Fecha_Z000          | string   | 5/2/2026, 10:00:00                      | Cuándo se aprobó Z000          |
| Comentario_Z000     | string   | (texto libre)                           | Comentario de aprobación       |
| Aprobador_Z001      | string   | Gustavo Gomez                           | Quién aprobó en Z001           |
| Fecha_Z001          | string   | (fecha)                                 |                                |
| Comentario_Z001     | string   | (texto)                                 |                                |
| Aprobador_Z002      | string   | Manuel Bello                            | Quién aprobó en Z002           |
| Fecha_Z002          | string   | (fecha)                                 |                                |
| Comentario_Z002     | string   | (texto)                                 |                                |
| Receptor_Z003       | string   | (nombre)                                | Receptor genérico Z003         |
| Receptor_Z003_Tej   | string   | José Dávila                             | Receptor Tejeduría             |
| Receptor_Z003_Tint  | string   | Maribel Flores                          | Receptor Tintorería            |
| SubEstadoTej        | string   | Programado / Inició / Finalizó / (vacío) | Seguimiento post-liberación TEJ |
| SubEstadoTint       | string   | Programado / Inició / Finalizó / (vacío) | Seguimiento post-liberación TINT |
| Timeline            | JSON str | [{"fecha":"...","user":"...","accion":"...","status":"info"}] | Array de eventos serializados |
| ComentariosPCP      | JSON str | [{"texto":"...","user":"...","fecha":"..."}] | Comentarios colaborativos     |
| EnlacesPCP          | JSON str | [{"tipo":"Ficha técnica (PDF)","url":"https://...","label":"..."}] | Enlaces a Drive/Dropbox |
| Motivo_Rechazo      | string   | (texto)                                 | Motivo si fue rechazado        |

---

## 4. Generación de id_unico

Tanto PowerShell como Apps Script generan el mismo identificador:

```
id_unico = CodPedido + "-" + Item + "-" + CodArticulo + "-" + CodColorCorto
```

Ejemplo: `AL-2602032/00-#003-AP2507-07102012`

Apps Script reemplaza `/` y `\` por `-` en CodPedido:
```javascript
function generarIdUnico(pedido) {
  const cod = String(pedido.CodPedido || '').replace(/[\/\\]/g, '-');
  const item = String(pedido.Item || '');
  const art = String(pedido.CodArticulo || '');
  const col = String(pedido.CodColorCorto || pedido.CodColorLargo || '');
  return cod + '-' + item + '-' + art + '-' + col;
}
```

---

## 5. Flujo de estados y reglas de aprobación

```
PENDIENTE_Z000  →  PENDIENTE_Z001  →  PENDIENTE_Z002  →  PENDIENTE_Z003  →  LIBERADO
     ↑                                                         ↓
     |                                              LIBERADO_TEJ + LIBERADO_TINT
     |                                                         ↓
     └─── (ERP cambia dato crítico) ──────────────── RECHAZADO (cualquier paso)
```

### Quién aprueba en cada nivel

| Nivel  | Rol                  | Personas                                     |
|--------|----------------------|----------------------------------------------|
| Z000   | PCP / Planeamiento   | Sol Fung, Jose Vives, Renzo Valdivia, Pedro Cornelio |
| Z001   | Gerencia Textil      | Gustavo Gomez                                |
| Z002   | Gerencia General     | Manuel Bello                                 |
| Z003   | Planta (TEJ/TINT)    | José Dávila (TEJ), Maribel Flores (TINT)    |
| ALL    | Super Admin          | admin                                        |

### Regla de DestinoArea en Z003

- Si `DestinoArea = TEJ`: solo José Dávila (TEJ) puede liberar → estado final `LIBERADO_TEJ`.
- Si `DestinoArea = TINT`: solo Maribel Flores (TINT) puede liberar → estado final `LIBERADO_TINT`.
- Si `DestinoArea = AMBOS`: primero libera uno (TEJ o TINT), queda parcialmente liberado, luego el otro.
  - Orden: `PENDIENTE_Z003` → `LIBERADO_TEJ` → `LIBERADO` (cuando TINT también confirma) o viceversa.
- Si `DestinoArea = (vacío)`: aún no asignado por PCP, TEJ/TINT no lo ve en "Mi Bandeja".

### Estado efectivo (frontend)

```javascript
const estadoEfectivo = (p) => {
  if (p.AlertaCambio || p.OrdenModificada) return 'PENDIENTE_Z000'; // fuerza re-aprobación
  return p.EstadoFlujo;
};
```

### Campos críticos (cambio → reset a Z000)

```javascript
const CAMPOS_CRITICOS = [
  'Metros', 'Precio', 'Valor',
  'CodArticulo', 'NumeroArticulo', 'DesArticulo',
  'CodColorCorto', 'CodColorLargo', 'NombreColor',
  'Combinacion', 'Combina',
  'CodAcabado', 'Ancho', 'CodUso', 'TipoTenido'
];
```

---

## 6. API del Apps Script (contratos)

### 6.1 getPedidosCompletos

```json
// REQUEST
{ "action": "getPedidosCompletos" }

// RESPONSE
{
  "success": true,
  "pedidos": [
    {
      "id_unico": "AL-2602032-00-#003-AP2507-07102012",
      "CodPedido": "AL-2602032/00",
      "Fecha": "26/02/2026",
      "Hora": "17:14:12",
      "CodCliente": "02652",
      "NombreCliente": "TEXCORP LINEA",
      "Item": "#003",
      "CodArticulo": "AP2507",
      "DesArticulo": "CAMISERO POLYGOLD",
      "NombreColor": "CELESTE",
      "Metros": "1000",
      "Precio": "0.00",
      "Valor": "0.00",
      "TipoTela": "A",
      "TipoMercado": "L",
      "EstadoFlujo": "PENDIENTE_Z001",
      "DestinoArea": "TINT",
      "OrdenModificada": "FALSE",
      "AlertaCambio": "",
      "Timeline": [{"fecha":"...","user":"Sol Fung","accion":"✅ Aprobado Z000 → Z001","status":"success"}],
      "ComentariosPCP": "[]",
      "EnlacesPCP": "[]",
      "Aprobador_Z000": "Sol Fung",
      "Fecha_Z000": "26/02/2026, 17:20:00"
    }
  ],
  "total": 150,
  "timestamp": "2026-02-26T22:14:12.000Z"
}
```

**Nota:** `getPedidosCompletos` devuelve items planos (1 fila por item). El frontend los agrupa por `CodPedido` con `groupByCodPedido()`.

### 6.2 updateStatus

```json
// REQUEST
{
  "action": "updateStatus",
  "id": "AL-2602032-00-#003-AP2507-07102012",
  "updates": {
    "EstadoFlujo": "PENDIENTE_Z001",
    "Aprobador_Z000": "Sol Fung",
    "Fecha_Z000": "26/02/2026, 17:20:00",
    "Comentario_Z000": "",
    "DestinoArea": "TINT",
    "TipoPedidoPCP": "Jalar stock de crudo",
    "Timeline": [/* array completo reescrito */]
  }
}

// RESPONSE
{ "success": true, "updated": true, "id": "..." }
```

### 6.3 rollbackPedido

```json
// REQUEST
{ "action": "rollbackPedido", "id": "...", "motivo": "Error en datos", "usuario": "Sol Fung" }

// RESPONSE
{ "success": true, "estadoAnterior": "PENDIENTE_Z001", "estadoNuevo": "PENDIENTE_Z000", "id": "..." }
```

### 6.4 restoreRejected

```json
// REQUEST
{ "action": "restoreRejected", "id": "...", "usuario": "Sol Fung" }

// RESPONSE
{ "success": true, "estadoAnterior": "RECHAZADO", "estadoNuevo": "PENDIENTE_Z001", "id": "..." }
```

---

## 7. Agrupación por CodPedido (frontend)

El frontend recibe items planos y los agrupa. Cada pedido agrupado tiene:

```typescript
interface PedidoAgrupado {
  CodPedido: string;           // "AL-2602032/00"
  Fecha: string;
  Hora: string;
  CodCliente: string;
  NombreCliente: string;
  NombreVendedor: string;
  TipoTela: string;            // "A" | "H"
  TipoMercado: string;         // "L" | "E" | "F"
  ObservacionPedido: string;
  EstadoFlujo: string;         // del primer item (todos comparten estado)
  DestinoArea: string;         // "TEJ" | "TINT" | "AMBOS" | ""
  TipoPedidoPCP: string;
  OrdenModificada: boolean;
  AlertaCambio: boolean;
  SubEstadoTej: string;
  SubEstadoTint: string;
  Timeline: TimelineEvent[];
  ComentariosPCP: Comentario[];
  EnlacesPCP: Enlace[];
  Aprobador_Z000: string;
  Aprobador_Z001: string;
  Aprobador_Z002: string;
  Receptor_Z003: string;
  Receptor_Z003_Tej: string;
  Receptor_Z003_Tint: string;
  totalMetros: number;
  totalValor: number;
  items: ItemDetalle[];
}

interface ItemDetalle {
  id_unico: string;
  Item: string;
  CodArticulo: string;
  DesArticulo: string;
  CodColorLargo: string;
  NombreColor: string;
  Combinacion: string;
  CodAcabado: string;
  Ancho: number;
  Metros: number;
  Precio: number;
  Valor: number;
}
```

---

## 8. Mapeo para Weaveflow SubOrden

Sugerencia de mapeo InsightFlow → Weaveflow:

| InsightFlow                    | Weaveflow SubOrden        |
|--------------------------------|---------------------------|
| CodPedido                      | orderReference            |
| id_unico                       | externalId                |
| CodArticulo                    | articleCode               |
| DesArticulo                    | articleDescription        |
| NombreColor                    | colorName                 |
| CodColorCorto                  | colorCode                 |
| CodAcabado                     | finishCode                |
| Metros                         | quantity (metros)         |
| Ancho                          | width                     |
| NombreCliente                  | customerName              |
| DestinoArea                    | targetArea (TEJ/TINT/AMBOS) |
| EstadoFlujo                    | approvalStatus            |
| FechaSolicitud                 | requestDate               |
| FechaPrograma                  | scheduledDate             |
| FechaDespacho                  | deliveryDate              |
| TipoTela                       | fabricType                |
| TipoMercado                    | market                    |

---

## 9. Variables de entorno para Weaveflow

```env
# URL del endpoint Apps Script (para leer/escribir datos en tiempo real)
INSIGHTFLOW_API_URL=https://script.google.com/macros/s/AKfycbwb7YwIbRWcqMHyQql2G1Qhb8_FG2uyxzmbH7cJnPlcSXmDXTM-1dTR-ak02FADsfM6fw/exec

# Alternativa: URLs de exportación CSV directa de Google Sheets
# (solo lectura, no requiere autenticación si la hoja es "anyone with link")
INSIGHTFLOW_MAESTRO_CSV_URL=https://docs.google.com/spreadsheets/d/SHEET_ID/gviz/tq?tqx=out:csv&sheet=MaestroPedidos
INSIGHTFLOW_GESTION_CSV_URL=https://docs.google.com/spreadsheets/d/SHEET_ID/gviz/tq?tqx=out:csv&sheet=GestionStatus
```

---

## 10. Checklist de pruebas

- [ ] Verificar que las columnas del Sheet real coinciden con las de este documento.
- [ ] Llamar `getPedidosCompletos` y confirmar que devuelve items con `id_unico`, `CodPedido`, `EstadoFlujo`, `DestinoArea`.
- [ ] Agrupar por `CodPedido` y validar que `totalMetros` y `totalValor` suman correctamente.
- [ ] Filtrar por `DestinoArea = TEJ` y confirmar que solo aparecen pedidos para Tejeduría (o AMBOS).
- [ ] Verificar que `AlertaCambio = true` muestra el pedido como `PENDIENTE_Z000` (estado efectivo).
- [ ] Convertir un ítem a SubOrden y verificar mapeo de campos.
- [ ] Confirmar que `Timeline` se parsea correctamente como JSON array.
- [ ] Probar con pedidos en cada estado (Z000, Z001, Z002, Z003, LIBERADO, RECHAZADO).
