# Restaurar pedido rechazado a Z001 (Sol Fung / PCP)

Permite que **Sol Fung** (u otros PCP) vuelvan a poner un pedido **RECHAZADO** en flujo, pasándolo a **Z001**.

## 1. En doPost – agregar el case

En el `switch (action)` de tu función `doPost`, agrega:

```javascript
      case 'rollbackpedido':
        result = rollbackPedido(data.id, data.motivo, data.usuario);
        break;
      case 'restorerejected':
        result = restoreRejected(data.id, data.usuario);
        break;
```

## 2. Nueva función restoreRejected

Pega esta función en tu App Script (junto a `rollbackPedido`):

```javascript
function restoreRejected(id, usuario) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(HOJAS.GESTION);
  if (!sheet) return { success: false, error: 'Hoja GestionStatus no existe' };

  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idIndex = headers.indexOf('id_unico');
  if (idIndex < 0) return { success: false, error: 'Columna id_unico no encontrada' };

  const colEstado = headers.indexOf('EstadoFlujo');
  const colAprobadorZ000 = headers.indexOf('Aprobador_Z000');
  const colTimeline = headers.indexOf('Timeline');

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idIndex]).trim() !== String(id).trim()) continue;

    const row = i + 1;
    const estadoActual = (data[i][colEstado] || '').toString().trim();
    const usuarioStr = (usuario || '').toString().trim();

    if (estadoActual !== 'RECHAZADO') {
      return { success: false, error: 'Solo se puede restaurar un pedido RECHAZADO. Estado actual: ' + estadoActual };
    }

    const nuevoEstado = 'PENDIENTE_Z001';

    if (colEstado >= 0) sheet.getRange(row, colEstado + 1).setValue(nuevoEstado);
    if (colAprobadorZ000 >= 0) sheet.getRange(row, colAprobadorZ000 + 1).setValue(usuarioStr);

    if (colTimeline >= 0) {
      var timeline = [];
      try { timeline = JSON.parse(data[i][colTimeline] || '[]'); } catch (e) { timeline = []; }
      timeline.push({
        fecha: new Date().toLocaleString('es-PE'),
        user: usuarioStr || 'Sistema',
        accion: 'Restaurado por ' + usuarioStr + ': de RECHAZADO a Z001',
        comment: '',
        status: 'success'
      });
      sheet.getRange(row, colTimeline + 1).setValue(JSON.stringify(timeline));
    }

    return { success: true, estadoAnterior: estadoActual, estadoNuevo: nuevoEstado };
  }

  return { success: false, error: 'Pedido no encontrado: ' + id };
}
```

## 3. Desplegar

- **Deploy > Manage deployments > Edit (lápiz) > Version: New version > Deploy**
- Así la URL ejecutará el código actualizado.

## Comportamiento en la app

- **Quién puede:** usuarios con rol PCP (Sol Fung, Jose Vives, Renzo) o ADMIN.
- **Cuándo:** el pedido debe estar en estado RECHAZADO.
- **Dónde:** pestaña **Histórico** de la Bandeja; al seleccionar un pedido rechazado aparece el botón **"Volver a Z001"** (verde).
- **Resultado:** el pedido pasa a `PENDIENTE_Z001` con `Aprobador_Z000` = usuario que restaura (ej. Sol Fung).
