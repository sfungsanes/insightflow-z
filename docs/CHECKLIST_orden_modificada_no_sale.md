# El pedido modificado sale como aprobado – qué revisar

Si el pedido **no muestra** el aviso naranja "ORDEN MODIFICADA" y aparece como aprobado (Z001, Z002, etc.), es porque el backend está enviando `OrdenModificada: false` o no envía el campo. Revisa esto en orden:

---

## 1. Columna en la hoja MaestroPedidos

- En la hoja **MaestroPedidos** (la que usa el script) debe existir una columna llamada exactamente **`OrdenModificada`** (sin espacio, O y M mayúsculas).
- Si no existe: añádela (por ejemplo al final). El nombre del encabezado debe ser **OrdenModificada**.

---

## 2. Valor en las filas del pedido modificado

- Un mismo pedido tiene **varias filas** (una por ítem). Todas comparten el mismo **CodPedido**.
- Para el pedido que quieres marcar como modificado, en **todas** las filas de ese CodPedido pon en la columna **OrdenModificada** uno de estos valores:
  - **TRUE**
  - **1**
  - **VERDADERO**
- No dejes la celda vacía ni pongas "FALSO" en ese pedido.

---

## 3. Script (backend) v5.0

- En **getPedidosCompletos** el script debe:
  - Leer la columna `OrdenModificada` de MaestroPedidos (índice según el nombre del encabezado).
  - Para cada fila, asignar algo como:  
    `obj.OrdenModificada = (valor === 'TRUE' || valor === '1' || valor === 'VERDADERO');`
  - Incluir **OrdenModificada** en el objeto que devuelve para cada pedido/ítem (el frontend espera recibirlo en cada elemento del array de pedidos).

Si tu versión del script no hace esto, hay que añadir esta lógica en la parte donde se construye cada `obj` a partir de la fila de MaestroPedidos.

---

## 4. Probar en vivo

1. En MaestroPedidos, elige **un** pedido (un CodPedido).
2. Pon **TRUE** en la columna **OrdenModificada** en **todas** las filas de ese CodPedido.
3. Guarda la hoja.
4. En la app (InsightFlow), pulsa **Refrescar** (icono de actualizar).
5. Ese pedido debería:
   - Verse con borde/fondo naranja y badge **"MODIFICADA"** / **"ORDEN MODIFICADA"**.
   - Aparecer como **Z000** (para que Sol lo re-apruebe), no como Z001/Z002/Liberado.

---

## 5. Si sigue saliendo como aprobado

- Revisa en el navegador (F12 → pestaña **Red** / Network):
  - Llamada a tu Web App (getPedidosCompletos).
  - En la respuesta, busca ese pedido (o sus ítems) y comprueba si trae **OrdenModificada: true**.
- Si en la respuesta viene **OrdenModificada: false** o no existe el campo → el fallo está en la hoja (nombre de columna o valor) o en el script que no lee/escribe ese campo.
- Si en la respuesta sí viene **OrdenModificada: true** y en la app no se muestra → entonces sería un tema del frontend (avísame y lo revisamos).

Resumen: en el 99% de los casos el pedido “sale como aprobado” porque en **MaestroPedidos** no existe la columna **OrdenModificada** o no está en **TRUE** en todas las filas de ese pedido.
