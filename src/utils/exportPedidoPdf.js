import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

const TIPO_TELA_LABEL = { A: 'A - TELA ACABADA', H: 'H - HILO', default: 'C - TELA CRUDA' };
const TIPO_MERCADO_LABEL = { L: 'L - LOCAL', E: 'E - EXPORT', F: 'F - FUTURA', default: 'L - LOCAL' };

function getTipoTela(t) {
  return TIPO_TELA_LABEL[t] || TIPO_TELA_LABEL.default;
}
function getTipoMercado(m) {
  return TIPO_MERCADO_LABEL[m] || TIPO_MERCADO_LABEL.default;
}

/**
 * Genera un PDF del pedido comercial estilo TexCorp con bloque de aprobaciones/firmas.
 * @param {Object} pedido - Pedido agrupado (CodPedido, NombreCliente, items, Aprobador_Z000, etc.)
 */
export function exportPedidoPdf(pedido) {
  if (!pedido) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  let y = 14;

  const cod = pedido.CodPedido || pedido.codPedido || '—';
  const cliente = pedido.NombreCliente || pedido.cliente || '—';
  const codCliente = pedido.CodCliente || pedido.codCliente || '';
  const vendedor = pedido.NombreVendedor || pedido.nombreVendedor || '—';
  const totalMetros = pedido.totalMetros ?? pedido.items?.reduce((a, i) => a + (i.Metros || 0), 0) ?? 0;
  const totalValor = pedido.totalValor ?? pedido.items?.reduce((a, i) => a + (i.Valor || 0), 0) ?? 0;
  const tipoTela = getTipoTela(pedido.TipoTela || pedido.tipoTela);
  const tipoMercado = getTipoMercado(pedido.TipoMercado || pedido.tipoMercado);
  const observaciones = pedido.ObservacionPedido || pedido.observacionPedido || '';
  const now = new Date();
  const fechaHora = now.toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  // Logo / Empresa
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('TexCorp s.a.c.', 14, y);
  y += 10;

  // Título
  doc.setFontSize(16);
  doc.text(`PEDIDO COMERCIAL N° ${cod}`, pageW / 2, y, { align: 'center' });
  y += 7;

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`${tipoTela} / ${tipoMercado}`, pageW / 2, y, { align: 'center' });
  y += 6;

  // Emitido / Impreso / Página (derecha)
  doc.setFontSize(8);
  doc.text(`Emitido: ${fechaHora}`, pageW - 14, 14, { align: 'right' });
  doc.text(`Impreso: ${fechaHora}`, pageW - 14, 19, { align: 'right' });
  doc.text('Página: 1/1', pageW - 14, 24, { align: 'right' });

  // Datos generales
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Cliente: ${codCliente ? codCliente + ' ' : ''}${cliente}`, 14, y);
  y += 6;
  doc.text(`Metros: ${Number(totalMetros).toLocaleString('es-PE')}`, 14, y);
  doc.text(`Vendedor: ${vendedor}`, 80, y);
  y += 6;
  doc.text(`Pedido Cliente:`, 14, y);
  doc.text(`Metros:`, 80, y);
  y += 8;

  // Tabla de ítems (con Combinación C/B)
  const items = pedido.items || [];
  const tableData = items.map((it, idx) => [
    String(it.Item ?? idx + 1),
    (it.CodArticulo || it.codArticulo || '') + ' ' + (it.DesArticulo || it.desArticulo || ''),
    (it.CodColorLargo || '') + ' ' + (it.NombreColor || it.nombreColor || ''),
    it.Combinacion || it.combinacion || '—',
    it.CodAcabado || it.codAcabado || '—',
    it.Ancho || '—',
    Number(it.Metros || 0).toLocaleString('es-PE'),
    it.Precio ? Number(it.Precio).toFixed(2) : '—',
    it.Valor ? Number(it.Valor).toLocaleString('es-PE', { minimumFractionDigits: 2 }) : '—'
  ]);

  autoTable(doc, {
    startY: y,
    head: [['ITM', 'ARTÍCULO', 'COLOR', 'C/B', 'ACAB.', 'ANCH.', 'METROS', 'PRECIO', 'VALOR']],
    body: tableData,
    theme: 'grid',
    headStyles: { fillColor: [80, 80, 80], textColor: 255, fontStyle: 'bold', fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    columnStyles: {
      0: { cellWidth: 10 },
      1: { cellWidth: 40 },
      2: { cellWidth: 24 },
      3: { cellWidth: 14 },
      4: { cellWidth: 16 },
      5: { cellWidth: 14 },
      6: { cellWidth: 20 },
      7: { cellWidth: 16 },
      8: { cellWidth: 20 }
    },
    margin: { left: 14 }
  });

  y = doc.lastAutoTable.finalY + 6;

  // Totales
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Total Artículo ${Number(totalMetros).toLocaleString('es-PE')}`, pageW - 14, y, { align: 'right' });
  y += 5;
  doc.text(`Total Pedido ${Number(totalMetros).toLocaleString('es-PE')}`, pageW - 14, y, { align: 'right' });
  if (totalValor > 0) {
    y += 5;
    doc.text(`Valor total S/ ${Number(totalValor).toLocaleString('es-PE', { minimumFractionDigits: 2 })}`, pageW - 14, y, { align: 'right' });
  }
  y += 8;

  // Observaciones
  if (observaciones) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Observaciones:', 14, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    const obsLines = doc.splitTextToSize(observaciones, pageW - 28);
    doc.text(obsLines, 14, y);
    y += obsLines.length * 5 + 8;
  } else {
    y += 4;
  }

  // Bloque de aprobaciones / Firmas
  // Solo mostrar firmas que son válidas según el estado actual (rollback/admin borra las posteriores)
  const necesitaReaprobacion = pedido.AlertaCambio || pedido.OrdenModificada || pedido.ordenModificada;
  const estadoEfectivo = necesitaReaprobacion ? 'PENDIENTE_Z000' : (pedido.estadoFlujo || pedido.EstadoFlujo || '');
  const estado = String(estadoEfectivo).trim().toUpperCase();
  const esZ000 = estado === 'PENDIENTE_Z000' || estado === 'Z000';
  const esZ001 = estado === 'PENDIENTE_Z001' || estado === 'Z001';
  const esZ002 = estado === 'PENDIENTE_Z002' || estado === 'Z002';
  const esZ003 = estado === 'PENDIENTE_Z003' || estado === 'Z003';
  const esLibTej = estado === 'LIBERADO_TEJ';
  const esLibTint = estado === 'LIBERADO_TINT';
  const esLib = estado === 'LIBERADO';

  const mostrarZ000 = !esZ000;
  const mostrarZ001 = !esZ000 && !esZ001;
  const mostrarZ002 = !esZ000 && !esZ001 && !esZ002;
  const mostrarReceptorTej = esLibTej || esLibTint || esLib;
  const mostrarReceptorTint = esLibTint || esLib;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.line(14, y, pageW - 14, y);
  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Aprobaciones y liberaciones', 14, y);
  y += 8;

  const aprobadorZ000 = mostrarZ000 ? (pedido.Aprobador_Z000 || pedido.aprobador_Z000 || '') : '';
  const aprobadorZ001 = mostrarZ001 ? (pedido.Aprobador_Z001 || pedido.aprobador_Z001 || '') : '';
  const aprobadorZ002 = mostrarZ002 ? (pedido.Aprobador_Z002 || pedido.aprobador_Z002 || '') : '';
  const receptorTej = mostrarReceptorTej ? (pedido.Receptor_Z003_Tej || pedido.receptor_Z003_Tej || '') : '';
  const receptorTint = mostrarReceptorTint ? (pedido.Receptor_Z003_Tint || pedido.receptor_Z003_Tint || '') : '';
  const receptorZ003 = esLib ? (pedido.Receptor_Z003 || pedido.receptor_Z003 || '') : '';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  if (aprobadorZ000) {
    doc.text(`Z000 (PCP) Aprobado por: ${aprobadorZ000}`, 14, y);
    y += 6;
  }
  if (aprobadorZ001) {
    doc.text(`Z001 (GERENCIA DE UNIDAD TEXTIL) Aprobado por: ${aprobadorZ001}`, 14, y);
    y += 6;
  }
  if (aprobadorZ002) {
    doc.text(`Z002 (GERENCIA GENERAL) Aprobado por: ${aprobadorZ002}`, 14, y);
    y += 6;
  }
  if (receptorTej) {
    doc.text(`LIB Tejeduría firmado por: ${receptorTej}`, 14, y);
    y += 6;
  }
  if (receptorTint) {
    doc.text(`Liberado Tintorería: ${receptorTint}`, 14, y);
    y += 6;
  }
  if (receptorZ003 && !receptorTej && !receptorTint) {
    doc.text(`Recepción Planta: ${receptorZ003}`, 14, y);
    y += 6;
  }
  if (!aprobadorZ000 && !aprobadorZ001 && !aprobadorZ002 && !receptorTej && !receptorTint && !receptorZ003) {
    doc.text(esZ000 ? 'Pendiente de aprobación (estado Z000).' : 'Sin aprobaciones registradas aún.', 14, y);
  }

  doc.save(`Pedido_${cod.replace(/\//g, '-')}.pdf`);
}
