import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  PAYMENT_STATUS_LABELS,
  SHIFT_TYPE_LABELS,
  Shift,
  UserProfile,
} from '../types/shiftlog';
import { formatBRL, formatDateBR, getWeekdayNameBR } from './dateUtils';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportShiftsToCSV(shifts: Shift[], filename: string): void {
  const headers = [
    'Data',
    'Dia da Semana',
    'Início',
    'Fim',
    'Duração (h)',
    'Setor / Título',
    'Local / Hospital',
    'Tipo',
    'Valor (R$)',
    'Status',
    'Data Pagamento',
    'Origem',
    'Observações',
  ];

  const rows = shifts.map((s) => [
    formatDateBR(s.date),
    getWeekdayNameBR(s.date),
    s.startTime,
    s.endTime,
    s.durationHours.toFixed(1).replace('.', ','),
    s.title,
    s.locationName,
    SHIFT_TYPE_LABELS[s.shiftType] ?? s.shiftType,
    s.value.toFixed(2).replace('.', ','),
    PAYMENT_STATUS_LABELS[s.paymentStatus] ?? s.paymentStatus,
    s.paidAt ? formatDateBR(s.paidAt) : '',
    s.source === 'ocr' ? 'OCR' : 'Manual',
    s.notes,
  ]);

  const activeShifts = shifts.filter((s) => s.paymentStatus !== 'cancelado');
  const totalHours = activeShifts.reduce((acc, s) => acc + s.durationHours, 0);
  const totalValue = activeShifts.reduce((acc, s) => acc + s.value, 0);

  const summaryRow = [
    'TOTAL',
    `${activeShifts.length} plantões ativos`,
    '',
    '',
    totalHours.toFixed(1).replace('.', ','),
    '',
    '',
    '',
    totalValue.toFixed(2).replace('.', ','),
    '',
    '',
    '',
    '',
  ];

  const csvContent =
    '\uFEFF' +
    [headers, ...rows, summaryRow]
      .map((row) => row.map(escapeCsvCell).join(';'))
      .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface PdfReportOptions {
  periodLabel: string;
  userProfile: UserProfile | null;
  locationFilterLabel: string;
  filename: string;
}

export function exportShiftsToPDF(shifts: Shift[], options: PdfReportOptions): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('ShiftLog Web', 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text('Relatório Consolidado de Plantões e Honorários', 14, 18.5);
  doc.text(`Emitido em ${new Date().toLocaleDateString('pt-BR')}`, pageWidth - 14, 18.5, {
    align: 'right',
  });

  // Metadata block
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(10);
  const profName = options.userProfile?.displayName || 'Profissional';
  const profExtra = [options.userProfile?.specialty, options.userProfile?.registryCode]
    .filter(Boolean)
    .join(' · ');

  doc.setFont('helvetica', 'bold');
  doc.text(`Profissional: `, 14, 37);
  doc.setFont('helvetica', 'normal');
  doc.text(profExtra ? `${profName} (${profExtra})` : profName, 38, 37);

  doc.setFont('helvetica', 'bold');
  doc.text(`Período: `, 14, 43);
  doc.setFont('helvetica', 'normal');
  doc.text(`${options.periodLabel}   |   Local: ${options.locationFilterLabel}`, 31, 43);

  // Compute totals (excluding cancelled)
  const activeShifts = shifts.filter((s) => s.paymentStatus !== 'cancelado');
  const totalHours = activeShifts.reduce((acc, s) => acc + s.durationHours, 0);
  const totalGross = activeShifts.reduce((acc, s) => acc + s.value, 0);
  const totalPaid = activeShifts
    .filter((s) => s.paymentStatus === 'pago')
    .reduce((acc, s) => acc + s.value, 0);
  const totalPending = activeShifts
    .filter((s) => s.paymentStatus === 'pendente')
    .reduce((acc, s) => acc + s.value, 0);
  const avgHourly = totalHours > 0 ? totalGross / totalHours : 0;

  // Summary table
  autoTable(doc, {
    startY: 48,
    head: [['Plantões Ativos', 'Carga Horária', 'Valor Bruto', 'Recebido', 'A Receber', 'Média / Hora']],
    body: [
      [
        String(activeShifts.length),
        `${totalHours.toFixed(1)}h`,
        formatBRL(totalGross),
        formatBRL(totalPaid),
        formatBRL(totalPending),
        formatBRL(avgHourly),
      ],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    bodyStyles: {
      fontSize: 9.5,
      fontStyle: 'bold',
      textColor: [15, 23, 42],
    },
    margin: { left: 14, right: 14 },
  });

  // Location breakdown
  const byLocation = new Map<
    string,
    { count: number; hours: number; gross: number; paid: number; pending: number }
  >();
  for (const s of activeShifts) {
    const cur = byLocation.get(s.locationName) ?? {
      count: 0,
      hours: 0,
      gross: 0,
      paid: 0,
      pending: 0,
    };
    cur.count += 1;
    cur.hours += s.durationHours;
    cur.gross += s.value;
    if (s.paymentStatus === 'pago') cur.paid += s.value;
    if (s.paymentStatus === 'pendente') cur.pending += s.value;
    byLocation.set(s.locationName, cur);
  }

  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 68;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Resumo por Local / Hospital', 14, afterSummaryY + 8);

  autoTable(doc, {
    startY: afterSummaryY + 11,
    head: [['Local / Hospital', 'Qtd.', 'Horas', 'Bruto', 'Recebido', 'Pendente']],
    body: Array.from(byLocation.entries()).map(([locName, stats]) => [
      locName,
      String(stats.count),
      `${stats.hours.toFixed(1)}h`,
      formatBRL(stats.gross),
      formatBRL(stats.paid),
      formatBRL(stats.pending),
    ]),
    theme: 'striped',
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [30, 41, 59],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [30, 41, 59],
    },
    margin: { left: 14, right: 14 },
  });

  const afterLocY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 100;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Detalhamento de Plantões', 14, afterLocY + 8);

  autoTable(doc, {
    startY: afterLocY + 11,
    head: [['Data', 'Horário', 'Dur.', 'Local', 'Setor', 'Tipo', 'Status', 'Valor']],
    body: shifts.map((s) => [
      formatDateBR(s.date),
      `${s.startTime}–${s.endTime}`,
      `${s.durationHours}h`,
      s.locationName,
      s.title,
      SHIFT_TYPE_LABELS[s.shiftType] ?? s.shiftType,
      PAYMENT_STATUS_LABELS[s.paymentStatus] ?? s.paymentStatus,
      formatBRL(s.value),
    ]),
    theme: 'striped',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    bodyStyles: {
      fontSize: 8,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      7: { halign: 'right' },
    },
    margin: { left: 14, right: 14 },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `ShiftLog Web · Página ${i} de ${pageCount}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 8,
      { align: 'center' }
    );
  }

  doc.save(options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`);
}
