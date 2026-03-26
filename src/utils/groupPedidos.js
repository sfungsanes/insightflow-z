export function groupByCodPedido(pedidosFlat) {
  if (!Array.isArray(pedidosFlat) || pedidosFlat.length === 0) return [];
  const byCod = {};
  pedidosFlat.forEach((row) => {
    const cod = row.CodPedido ?? row.codPedido ?? row.id_unico;
    if (!cod) return;
    if (!byCod[cod]) {
      byCod[cod] = {
        CodPedido: row.CodPedido ?? row.codPedido,
        codPedido: row.CodPedido ?? row.codPedido,
        Fecha: row.Fecha ?? row.fechaProg ?? row.Fecha,
        Hora: row.Hora ?? row.hora,
        CodCliente: row.CodCliente ?? row.codCliente,
        NombreCliente: row.NombreCliente ?? row.cliente,
        cliente: row.NombreCliente ?? row.cliente,
        CodVendedor: row.CodVendedor ?? row.codVendedor,
        NombreVendedor: row.NombreVendedor ?? row.nombreVendedor,
        TipoTela: row.TipoTela ?? row.tipoTela,
        TipoMercado: row.TipoMercado ?? row.tipoMercado,
        ObservacionPedido: row.ObservacionPedido ?? row.observacionPedido,
        EstadoFlujo: row.EstadoFlujo ?? row.estadoFlujo,
        estadoFlujo: row.EstadoFlujo ?? row.estadoFlujo,
        Timeline: row.Timeline ?? row.timeline,
        timeline: row.Timeline ?? row.timeline,
        Aprobador_Z000: row.Aprobador_Z000 ?? row.aprobador_Z000,
        Aprobador_Z001: row.Aprobador_Z001 ?? row.aprobador_Z001,
        Aprobador_Z002: row.Aprobador_Z002 ?? row.aprobador_Z002,
        Receptor_Z003: row.Receptor_Z003 ?? row.receptor_Z003,
        Receptor_Z003_Tej: row.Receptor_Z003_Tej ?? row.receptor_Z003_Tej,
        Receptor_Z003_Tint: row.Receptor_Z003_Tint ?? row.receptor_Z003_Tint,
        OrdenModificada: row.OrdenModificada ?? row.ordenModificada,
        ordenModificada: row.OrdenModificada ?? row.ordenModificada,
        AlertaCambio: row.AlertaCambio ?? row.alertaCambio,
        DestinoArea: row.DestinoArea ?? row.destinoArea,
        TipoPedidoPCP: row.TipoPedidoPCP ?? row.tipoPedidoPCP,
        SubEstadoTej: row.SubEstadoTej ?? row.subEstadoTej,
        SubEstadoTint: row.SubEstadoTint ?? row.subEstadoTint,
        ComentariosPCP: row.ComentariosPCP ?? row.comentariosPCP ?? [],
        EnlacesPCP: row.EnlacesPCP ?? row.enlacesPCP ?? [],
        items: []
      };
    }
    if (row.OrdenModificada || row.ordenModificada) {
      byCod[cod].OrdenModificada = true;
      byCod[cod].ordenModificada = true;
    }
    if (row.AlertaCambio || row.alertaCambio) {
      byCod[cod].AlertaCambio = true;
    }
    if (row.DestinoArea ?? row.destinoArea) byCod[cod].DestinoArea = row.DestinoArea ?? row.destinoArea;
    if (row.TipoPedidoPCP ?? row.tipoPedidoPCP) byCod[cod].TipoPedidoPCP = row.TipoPedidoPCP ?? row.tipoPedidoPCP;
    if (row.SubEstadoTej ?? row.subEstadoTej) byCod[cod].SubEstadoTej = row.SubEstadoTej ?? row.subEstadoTej;
    if (row.SubEstadoTint ?? row.subEstadoTint) byCod[cod].SubEstadoTint = row.SubEstadoTint ?? row.subEstadoTint;
    const parseArr = (v) => { if (Array.isArray(v)) return v; if (typeof v === 'string' && v) { try { const q = JSON.parse(v); return Array.isArray(q) ? q : []; } catch (_) { return []; } } return []; };
    const c = row.ComentariosPCP ?? row.comentariosPCP;
    const e = row.EnlacesPCP ?? row.enlacesPCP;
    if (c != null && parseArr(c).length) byCod[cod].ComentariosPCP = parseArr(c);
    if (e != null && parseArr(e).length) byCod[cod].EnlacesPCP = parseArr(e);
    byCod[cod].items.push({
      id_unico: row.id_unico,
      Item: row.Item ?? row.item,
      CodArticulo: row.CodArticulo ?? row.articulo,
      DesArticulo: row.DesArticulo ?? row.desArticulo,
      CodColorLargo: row.CodColorLargo ?? row.codColorLargo,
      NombreColor: row.NombreColor ?? row.nombreColor,
      Combinacion: row.Combinacion ?? row.combinacion,
      CodAcabado: row.CodAcabado ?? row.codAcabado,
      Ancho: row.Ancho ?? row.ancho,
      Metros: parseFloat(row.Metros ?? row.metros) || 0,
      Precio: parseFloat(row.Precio ?? row.precio) || 0,
      Valor: parseFloat(row.Valor ?? row.valor) || 0
    });
  });
  return Object.values(byCod).map((g) => {
    const totalMetros = g.items.reduce((a, i) => a + i.Metros, 0);
    const totalValor = g.items.reduce((a, i) => a + i.Valor, 0);
    return { ...g, totalMetros, totalValor };
  });
}
