# Solución definitiva: "Acción no válida" en Deshacer

El frontend **ya envía** la acción como `rollback` (corta, sin mayúsculas).  
Solo falta que el **App Script** reconozca esa acción.

## En tu App Script (Google) – doPost

Dentro del `switch (action)`, **añade este case** (junto a los que ya tienes):

```javascript
case 'rollback':
  result = rollbackPedido(data.id, data.motivo, data.usuario);
  break;
```

Puedes ponerlo justo después de `case 'updatestatus':`, por ejemplo:

```javascript
switch (action) {
  case 'upsertmaestro':
    result = upsertMaestroPedidos(data.pedidos);
    break;
  case 'getpedidoscompletos':
    result = getPedidosCompletos();
    break;
  case 'updatestatus':
    result = updateGestionStatus(data.id, data.updates);
    break;
  case 'rollback':                    // ← AÑADE ESTAS 3 LÍNEAS
    result = rollbackPedido(data.id, data.motivo, data.usuario);
    break;
  case 'rollbackpedido':              // opcional: por si acaso
    result = rollbackPedido(data.id, data.motivo, data.usuario);
    break;
  case 'login':
    // ...
}
```

## Después de editar

1. **Guardar** (Ctrl+S).
2. **Deploy** → **Manage deployments** → **Edit** (lápiz) del deployment actual.
3. **Version** → **New version** → **Deploy**.
4. Probar de nuevo "Deshacer aprobación" en la app.

Con esto la reversa debería responder bien. Si el error fuera "Acción no válida: rollback", la URL seguiría usando una versión antigua del script: repite el paso de **New version** y **Deploy**.
