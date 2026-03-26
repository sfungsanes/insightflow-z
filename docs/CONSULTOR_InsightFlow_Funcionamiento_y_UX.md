# InsightFlow Z — Nota para consultor: funcionamiento y mejoras de experiencia

## 1. Qué es la aplicación

**InsightFlow Z** es una aplicación de **gestión y aprobación de pedidos** que conecta el ERP (datos maestros de pedidos desde SQL Server) con un flujo de trabajo en Google Sheets y una interfaz web (React). Los usuarios, según su rol (PCP, Tejeduría, Tintorería, Admin, etc.), ven pedidos en distintos estados, los aprueban o rechazan, y el sistema registra quién aprobó qué y cuándo.

- **Backend:** Google Apps Script (API REST, hojas de cálculo como base de datos).
- **Origen de datos:** Sincronización desde SQL Server vía script PowerShell que envía los pedidos al endpoint `upsertMaestro` de Apps Script.
- **Frontend:** React + Vite; usuarios acceden vía navegador (desktop y móvil).

---

## 2. Cómo funciona el flujo (en alto nivel)

### 2.1 Estados del pedido (flujo de aprobación)

Los pedidos pasan por una **cadena de estados**:

| Estado        | Significado breve                                      |
|---------------|--------------------------------------------------------|
| **Z000**      | Pendiente aprobación inicial (o “modificado por ERP” y debe re-aprobarse). |
| **Z001**      | Aprobado en primera etapa.                             |
| **Z002**      | Aprobado en segunda etapa.                             |
| **Z003**      | Aprobado en tercera etapa.                             |
| **Liberado**  | Liberado a producción (Tejeduría, Tintorería o ambos). |
| **Rechazado** | Rechazado por alguien en el flujo.                     |

Cada estado tiene **aprobadores permitidos** (por rol). Por ejemplo: Tejeduría puede aprobar en un paso, Tintorería en otro; PCP puede ver todo y en algunos casos hacer override.

### 2.2 Sincronización con el ERP

- Un **script PowerShell** (por ejemplo, programado en tareas o ejecutado manualmente) lee pedidos desde SQL Server, normaliza campos y genera un identificador único por línea (`id_unico`: CodPedido-Item-CodArticulo-CodColorCorto).
- Envía un JSON al endpoint **`upsertMaestro`** de Apps Script.
- Apps Script:
  - **Inserta** pedidos nuevos.
  - **Actualiza** los existentes comparando solo los campos que vienen del ERP (no pisa columnas gestionadas por la app, como `DestinoArea`, aprobadores, etc.).
  - **Detecta cambios críticos** (metros, precio, artículo, etc.): si algo crítico cambió, el pedido se marca para **re-aprobación** (vuelve a Z000) y se registra el detalle en el **Timeline** (historial de eventos).
- Así se evita que una sincronización masiva “borre” asignaciones o estados hechos en la app.

### 2.3 Destino de área (Tejeduría / Tintorería)

Cada pedido (o ítem) puede tener un **DestinoArea**: Tejeduría, Tintorería o Ambos. Esto determina:

- **Quién ve el pedido en “Mi Bandeja”:** los usuarios de Tejeduría ven solo pedidos destinados a Tejeduría (o Ambos); los de Tintorería, a Tintorería (o Ambos).
- **Quién puede aprobar/liberar:** según el rol y el estado, solo los aprobadores correspondientes pueden actuar.

### 2.4 Timeline y alerta de cambio

- En **GestionStatus** (hoja de gestión por ítem) se guarda un **Timeline** (JSON) con eventos: aprobaciones, rechazos, cambios del ERP, etc.
- Si el ERP modifica datos críticos, se marca **AlertaCambio** y se añade un evento al Timeline describiendo el cambio (ej. “Metros: 1000 → 1200”). La UI muestra estos pedidos como “Z000 MODIFICADA” (o similar) para que el usuario sepa que debe revisar y re-aprobar.

---

## 3. Estructura de la interfaz (antes de las mejoras)

- **Dashboard:** resumen por estados y KPIs.
- **Bandeja:** vista principal de trabajo:
  - Barra superior con KPIs (Mi Bandeja, metros por aprobar, aprobados, valor pendiente, liberados hoy).
  - Lista a la izquierda con pestañas: **Mi Bandeja**, **Pend. Todos**, **Aprob. mí**, **Histórico**.
  - Filtros por Tela, Mercado, ordenación por última modificación.
  - Buscador por orden, cliente o artículo.
  - Al seleccionar un pedido, el panel derecho muestra detalle completo: posiciones, técnico, historial (Timeline), comentarios, y acciones (Aprobar, Rechazar, etc.).

El problema que reportaron los usuarios (sobre todo **Tintorería** y **Tejeduría**) era que, aun con pestañas y filtros, la Bandeja se sentía como un **“mar de pedidos”**: costaba encontrar rápido un pedido concreto y entender de qué iba cada uno sin abrirlo.

---

## 4. Mejoras de experiencia implementadas

### 4.1 No más filtros adicionales

Se decidió **no añadir más filtros** (por mes, por proceso, etc.) para no saturar la barra de filtros y mantener la Bandeja como está para quien ya la usa.

### 4.2 Nueva vista: “Vista rápida”

Se creó una **vista adicional**, pensada para **encontrar pedidos rápido** y **saber de qué se trata** sin abrir cada uno:

- **Acceso:** nuevo ítem en el menú lateral, **“Vista rápida”** (icono rayo), entre Dashboard y Bandeja.
- **Búsqueda prominente:** un único campo grande arriba: “Buscar por orden, cliente o artículo…”. La búsqueda se aplica sobre el bloque activo.
- **Cuatro bloques (cubos)** en lugar de pestañas:
  1. **Lo que me toca** — pendientes que requieren mi acción (equivalente a “Mi Bandeja”).
  2. **Aprobados por mí** — los que ya aprobé.
  3. **Pendientes todos** — todos en flujo (Z000–Z003).
  4. **Histórico** — liberados o rechazados.

  Cada bloque muestra el **número** de pedidos y una descripción corta. Al hacer clic en un bloque, la lista inferior muestra **solo** esos pedidos (ordenados por última modificación).

- **Lista simplificada y escaneable:** cada fila muestra de un vistazo:
  - Código de pedido  
  - Cliente  
  - Metros totales  
  - Estado (badge)  
  - **Para:** Tejeduría / Tintorería / Ambos  

  Así el usuario de Tintorería o Tejeduría ve **rápido** qué pedidos le competen y de qué van.

- **Flujo hacia la Bandeja:** al hacer clic en un pedido en Vista rápida, se abre un resumen abajo con un botón **“Abrir en Bandeja”**. Al pulsarlo, se cambia a la vista **Bandeja** con ese pedido ya seleccionado, para ver detalle completo, posiciones, historial, comentarios y ejecutar acciones (aprobar, rechazar, etc.).

**Resumen del valor:** Vista rápida sirve para **orientarse y localizar**; Bandeja sigue siendo el lugar para **trabajar** cada pedido con toda la información y acciones.

### 4.3 Consistencia de estado y alertas en la UI

- Se unificó la lógica de **estado efectivo** en toda la app: si un pedido tiene `AlertaCambio` o `OrdenModificada` (por cambio del ERP), se muestra como Z000 (pendiente de re-aprobación) en listas, dashboard y PDF.
- Al aprobar desde Z000 o al hacer un cambio de estado (admin), se limpian correctamente en frontend las banderas `AlertaCambio` / `OrdenModificada`, de modo que la lista se actualiza de inmediato y no queda “pegado” en Z000.

---

## 5. Resumen para el consultor

| Aspecto | Descripción |
|---------|-------------|
| **App** | Gestión y aprobación de pedidos con datos del ERP, estados Z000→Z003→Liberado/Rechazado, por roles y por área (Tej/Tint). |
| **Backend** | Google Apps Script + Sheets; sincronización desde SQL Server vía PowerShell; lógica “timeline-centric” para cambios y re-aprobaciones. |
| **Problema de UX** | Bandeja muy útil pero densa; usuarios Tej/Tint sentían un “mar de pedidos” y tardaban en encontrar y contextualizar. |
| **Solución** | Nueva vista **Vista rápida**: búsqueda prominente + 4 bloques (Lo que me toca, Aprobados por mí, Pendientes todos, Histórico) + lista escaneable con “Para: Tej/Tint/Ambos” y enlace directo a Bandeja para trabajar el pedido. Sin añadir más filtros a la Bandeja. |
| **Resultado** | Dos caminos claros: **encontrar** (Vista rápida) y **trabajar** (Bandeja), con estado y alertas coherentes en toda la app. |

Si quieres profundizar en flujos por rol, permisos o en el modelo de datos (MaestroPedidos, GestionStatus, Timeline), se puede documentar en un anexo técnico a partir de este mismo marco.
