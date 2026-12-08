import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CURRENCY_MAP, CurrencyCode, Shift } from '../types/shiftlog';
import { formatDateBR, formatDurationHM, formatMoney } from './dateUtils';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface ReportExportOptions {
  workerName: string;
  periodLabel: string;
  currency: CurrencyCode;
  filename: string;
}

export function exportShiftsToCSV(shifts: Shift[], options: ReportExportOptions): void {
  const sym = (CURRENCY_MAP[options.currency] ?? CURRENCY_MAP.EUR).symbol;
  const totalPaidMin = shifts.reduce((acc, s) => acc + s.paidMinutes, 0);
  const totalBreakMin = shifts.reduce((acc, s) => acc + s.breakMinutes, 0);
  const totalBase = shifts.reduce((acc, s) => acc + s.basePay, 0);
  const totalTips = shifts.reduce((acc, s) => acc + s.tips, 0);
  const totalPay = shifts.reduce((acc, s) => acc + s.totalPay, 0);

  const summaryHeader = [
    ['ShiftLog — Relatório de Turnos', options.periodLabel],
    ['Trabalhador', options.workerName || 'Não informado'],
    ['Moeda', `${options.currency} (${sym})`],
    [
      'Resumo',
      `${shifts.length} turnos`,
      `Horas Pagas: ${formatDurationHM(totalPaidMin)}`,
      `Base: ${formatMoney(totalBase, options.currency)}`,
      `Tips: ${formatMoney(totalTips, options.currency)}`,
      `Total: ${formatMoney(totalPay, options.currency)}`,
    ],
    [],
  ];

  const headers = [
    'Data',
    'Local',
    'Início',
    'Fim',
    'Pausa (min)',
    'Pausa Descontada',
    'Horas Pagas',
    `Valor/h (${sym})`,
    `Base (${sym})`,
    `Tips (${sym})`,
    `Total (${sym})`,
    'Origem',
    'Observações',
  ];

  const rows = shifts.map((s) => [
    formatDateBR(s.date),
    s.jobName,
    s.startTime,
    s.endTime,
    s.breakMinutes,
    s.unpaidBreak ? 'Sim' : 'Não',
    formatDurationHM(s.paidMinutes),
    `${sym}${s.hourlyRate.toFixed(2).replace('.', ',')}`,
    `${sym}${s.basePay.toFixed(2).replace('.', ',')}`,
    `${sym}${s.tips.toFixed(2).replace('.', ',')}`,
    `${sym}${s.totalPay.toFixed(2).replace('.', ',')}`,
    s.source === 'ocr' ? 'OCR' : s.source === 'clock' ? 'Clock' : 'Manual',
    s.notes,
  ]);

  const totalRow = [
    'TOTAL',
    `${shifts.length} turnos`,
    '',
    '',
    totalBreakMin,
    '',
    formatDurationHM(totalPaidMin),
    '',
    `${sym}${totalBase.toFixed(2).replace('.', ',')}`,
    `${sym}${totalTips.toFixed(2).replace('.', ',')}`,
    `${sym}${totalPay.toFixed(2).replace('.', ',')}`,
    '',
    '',
  ];

  const csvContent =
    '\uFEFF' +
    [...summaryHeader, headers, ...rows, totalRow]
      .map((row) => row.map(escapeCsvCell).join(';'))
      .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', options.filename.endsWith('.csv') ? options.filename : `${options.filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportShiftsToPDF(shifts: Shift[], options: ReportExportOptions): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Band
  doc.setFillColor(11, 14, 19);
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(243, 244, 246);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('ShiftLog', 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(156, 163, 175);
  doc.text(`Trabalhador: ${options.workerName || 'Não informado'}`, 14, 19.5);
  doc.text(`${options.periodLabel} · Moeda: ${options.currency}`, pageWidth - 14, 19.5, {
    align: 'right',
  });

  const totalPaidMin = shifts.reduce((acc, s) => acc + s.paidMinutes, 0);
  const totalBreakMin = shifts.reduce((acc, s) => acc + s.breakMinutes, 0);
  const totalBase = shifts.reduce((acc, s) => acc + s.basePay, 0);
  const totalTips = shifts.reduce((acc, s) => acc + s.tips, 0);
  const totalPay = shifts.reduce((acc, s) => acc + s.totalPay, 0);
  const realAvgHourly = totalPaidMin > 0 ? totalPay / (totalPaidMin / 60) : 0;

  // Executive Summary Box
  autoTable(doc, {
    startY: 34,
    head: [
      [
        'Total Recebido',
        'Salário Base',
        'Tips (Gorjetas)',
        'Horas Pagas',
        'Pausas',
        'Turnos',
        'Média Real/h',
      ],
    ],
    body: [
      [
        formatMoney(totalPay, options.currency),
        formatMoney(totalBase, options.currency),
        formatMoney(totalTips, options.currency),
        formatDurationHM(totalPaidMin),
        `${totalBreakMin}m`,
        String(shifts.length),
        formatMoney(realAvgHourly, options.currency),
      ],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: [41, 121, 255],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    bodyStyles: {
      fontSize: 9,
      fontStyle: 'bold',
      textColor: [15, 23, 42],
    },
    margin: { left: 14, right: 14 },
  });

  // By Job Breakdown
  const byJob = new Map<
    string,
    { count: number; paidMin: number; base: number; tips: number; total: number }
  >();
  for (const s of shifts) {
    const cur = byJob.get(s.jobName) ?? { count: 0, paidMin: 0, base: 0, tips: 0, total: 0 };
    cur.count += 1;
    cur.paidMin += s.paidMinutes;
    cur.base += s.basePay;
    cur.tips += s.tips;
    cur.total += s.totalPay;
    byJob.set(s.jobName, cur);
  }

  const afterSummaryY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 55;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Resumo por Local de Trabalho', 14, afterSummaryY + 8);

  autoTable(doc, {
    startY: afterSummaryY + 11,
    head: [['Local', 'Turnos', 'Horas Pagas', 'Base', 'Tips', 'Total']],
    body: Array.from(byJob.entries()).map(([jobName, st]) => [
      jobName,
      String(st.count),
      formatDurationHM(st.paidMin),
      formatMoney(st.base, options.currency),
      formatMoney(st.tips, options.currency),
      formatMoney(st.total, options.currency),
    ]),
    theme: 'striped',
    headStyles: {
      fillColor: [20, 25, 34],
      textColor: [243, 244, 246],
      fontStyle: 'bold',
      fontSize: 8,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [30, 41, 59],
    },
    margin: { left: 14, right: 14 },
  });

  const afterJobsY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 95;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Detalhamento de Turnos', 14, afterJobsY + 8);

  autoTable(doc, {
    startY: afterJobsY + 11,
    head: [['Data', 'Local', 'Horário', 'Pausa', 'Pagas', 'Base', 'Tips', 'Total']],
    body: shifts.map((s) => [
      formatDateBR(s.date),
      s.jobName,
      `${s.startTime} - ${s.endTime}`,
      `${s.breakMinutes}m`,
      formatDurationHM(s.paidMinutes),
      formatMoney(s.basePay, options.currency),
      formatMoney(s.tips, options.currency),
      formatMoney(s.totalPay, options.currency),
    ]),
    theme: 'striped',
    headStyles: {
      fillColor: [20, 25, 34],
      textColor: [243, 244, 246],
      fontStyle: 'bold',
      fontSize: 8,
    },
    bodyStyles: {
      fontSize: 8,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      5: { halign: 'right' },
      6: { halign: 'right' },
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
      `ShiftLog · Página ${i} de ${pageCount}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 8,
      { align: 'center' }
    );
  }

  doc.save(options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`);
}
