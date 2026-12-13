import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CURRENCY_MAP, CurrencyCode, LanguageCode, Shift } from '../types/shiftlog';
import { formatDateWithWeekday, formatDurationHM, formatMoney } from './dateUtils';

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
  lang?: LanguageCode;
}

export function generateCSVContent(shifts: Shift[], options: ReportExportOptions): string {
  const sym = (CURRENCY_MAP[options.currency] ?? CURRENCY_MAP.EUR).symbol;
  const lang = options.lang || 'pt';
  const totalPaidMin = shifts.reduce((acc, s) => acc + s.paidMinutes, 0);
  const totalBreakMin = shifts.reduce((acc, s) => acc + s.breakMinutes, 0);
  const totalBase = shifts.reduce((acc, s) => acc + s.basePay, 0);
  const totalTips = shifts.reduce((acc, s) => acc + s.tips, 0);
  const totalPay = shifts.reduce((acc, s) => acc + s.totalPay, 0);

  const titleText =
    lang === 'en'
      ? 'ShiftLog — Shifts & Earnings Report'
      : lang === 'es'
      ? 'ShiftLog — Informe de Turnos y Ganancias'
      : 'ShiftLog — Relatório de Turnos e Ganhos';

  const workerLabel = lang === 'en' ? 'Worker' : lang === 'es' ? 'Trabajador' : 'Trabalhador';
  const currencyLabel = lang === 'en' ? 'Currency' : lang === 'es' ? 'Moneda' : 'Moeda';

  const summaryHeader = [
    [titleText, options.periodLabel],
    [workerLabel, options.workerName || (lang === 'en' ? 'Not informed' : 'Não informado')],
    [currencyLabel, `${options.currency} (${sym})`],
    [
      lang === 'en' ? 'Summary' : 'Resumo',
      `${shifts.length} ${lang === 'en' ? 'shifts' : 'turnos'}`,
      `${lang === 'en' ? 'Paid Hours' : 'Horas Pagas'}: ${formatDurationHM(totalPaidMin)}`,
      `Base: ${formatMoney(totalBase, options.currency)}`,
      `Tips: ${formatMoney(totalTips, options.currency)}`,
      `Total: ${formatMoney(totalPay, options.currency)}`,
    ],
    [],
  ];

  const headers =
    lang === 'en'
      ? [
          'Date (Weekday)',
          'Workplace',
          'Start',
          'End',
          'Break (min)',
          'Unpaid Break',
          'Paid Hours',
          `Hourly Rate (${sym})`,
          `Base Pay (${sym})`,
          `Tips (${sym})`,
          `Total Pay (${sym})`,
          'Source',
          'Notes',
        ]
      : lang === 'es'
      ? [
          'Fecha (Día)',
          'Local',
          'Inicio',
          'Fin',
          'Pausa (min)',
          'Descontar Pausa',
          'Horas Pagadas',
          `Tarifa/h (${sym})`,
          `Base (${sym})`,
          `Propinas (${sym})`,
          `Total (${sym})`,
          'Origen',
          'Notas',
        ]
      : [
          'Data (Dia da Semana)',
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
    formatDateWithWeekday(s.date, lang),
    s.jobName,
    s.startTime,
    s.endTime,
    s.breakMinutes,
    s.unpaidBreak ? (lang === 'en' ? 'Yes' : 'Sim') : (lang === 'en' ? 'No' : 'Não'),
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
    `${shifts.length} ${lang === 'en' ? 'shifts' : 'turnos'}`,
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

  return (
    '\uFEFF' +
    [...summaryHeader, headers, ...rows, totalRow]
      .map((row) => row.map(escapeCsvCell).join(';'))
      .join('\r\n')
  );
}

export function exportShiftsToCSV(shifts: Shift[], options: ReportExportOptions): void {
  const csvContent = generateCSVContent(shifts, options);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const fileName = options.filename.endsWith('.csv') ? options.filename : `${options.filename}.csv`;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function generatePDFDocument(shifts: Shift[], options: ReportExportOptions): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const lang = options.lang || 'pt';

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
  const workerText = lang === 'en' ? 'Worker' : 'Trabalhador';
  doc.text(`${workerText}: ${options.workerName || (lang === 'en' ? 'Not informed' : 'Não informado')}`, 14, 19.5);
  doc.text(`${options.periodLabel} · ${options.currency}`, pageWidth - 14, 19.5, {
    align: 'right',
  });

  const totalPaidMin = shifts.reduce((acc, s) => acc + s.paidMinutes, 0);
  const totalBreakMin = shifts.reduce((acc, s) => acc + s.breakMinutes, 0);
  const totalBase = shifts.reduce((acc, s) => acc + s.basePay, 0);
  const totalTips = shifts.reduce((acc, s) => acc + s.tips, 0);
  const totalPay = shifts.reduce((acc, s) => acc + s.totalPay, 0);
  const realAvgHourly = totalPaidMin > 0 ? totalPay / (totalPaidMin / 60) : 0;

  // Executive Summary Box
  const summaryHeaders =
    lang === 'en'
      ? ['Total Pay', 'Base Pay', 'Tips', 'Paid Hours', 'Breaks', 'Shifts', 'Real Avg/h']
      : ['Total Recebido', 'Salário Base', 'Tips (Gorjetas)', 'Horas Pagas', 'Pausas', 'Turnos', 'Média Real/h'];

  autoTable(doc, {
    startY: 34,
    head: [summaryHeaders],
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
  const workplaceTitle =
    lang === 'en' ? 'Summary by Workplace' : lang === 'es' ? 'Resumen por Local' : 'Resumo por Local de Trabalho';
  doc.text(workplaceTitle, 14, afterSummaryY + 8);

  const jobHead =
    lang === 'en'
      ? [['Workplace', 'Shifts', 'Paid Hours', 'Base', 'Tips', 'Total']]
      : [['Local', 'Turnos', 'Horas Pagas', 'Base', 'Tips', 'Total']];

  autoTable(doc, {
    startY: afterSummaryY + 11,
    head: jobHead,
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
  const detailTitle =
    lang === 'en' ? 'Detailed Shift Log' : lang === 'es' ? 'Detalle de Turnos' : 'Detalhamento de Turnos';
  doc.text(detailTitle, 14, afterJobsY + 8);

  const shiftsHead =
    lang === 'en'
      ? [['Date', 'Workplace', 'Hours', 'Break', 'Paid', 'Base', 'Tips', 'Total']]
      : [['Data', 'Local', 'Horário', 'Pausa', 'Pagas', 'Base', 'Tips', 'Total']];

  autoTable(doc, {
    startY: afterJobsY + 11,
    head: shiftsHead,
    body: shifts.map((s) => [
      formatDateWithWeekday(s.date, lang),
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

  return doc;
}

export function exportShiftsToPDF(shifts: Shift[], options: ReportExportOptions): void {
  const doc = generatePDFDocument(shifts, options);
  const fileName = options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`;
  doc.save(fileName);
}

export async function shareOrDownloadFile(
  blob: Blob,
  fileName: string,
  title: string
): Promise<boolean> {
  const file = new File([blob], fileName, { type: blob.type });

  if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title,
        text: `Relatório de Turnos - ${title}`,
      });
      return true;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return false;
      }
    }
  }

  // Fallback to direct download
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}
