import { CurrencyCode, LanguageCode, Shift } from '../types/shiftlog';
import { addDaysIso, formatDurationHM, formatMoney } from './dateUtils';

const TIMEZONE = 'Europe/Dublin';

const VTIMEZONE_LINES = [
  'BEGIN:VTIMEZONE',
  `TZID:${TIMEZONE}`,
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0000',
  'TZOFFSETTO:+0100',
  'TZNAME:IST',
  'DTSTART:19700329T010000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0000',
  'TZNAME:GMT',
  'DTSTART:19701025T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

const LABELS: Record<
  LanguageCode,
  {
    shiftTitle: string;
    paidHours: string;
    breakLabel: string;
    hourlyRate: string;
    expectedPay: string;
    tips: string;
    notes: string;
    unpaid: string;
  }
> = {
  pt: {
    shiftTitle: 'Turno',
    paidHours: 'Horas pagas',
    breakLabel: 'Pausa',
    hourlyRate: 'Valor/hora',
    expectedPay: 'Ganho esperado',
    tips: 'Gorjetas',
    notes: 'Notas',
    unpaid: 'descontada',
  },
  en: {
    shiftTitle: 'Shift',
    paidHours: 'Paid hours',
    breakLabel: 'Break',
    hourlyRate: 'Hourly rate',
    expectedPay: 'Expected pay',
    tips: 'Tips',
    notes: 'Notes',
    unpaid: 'unpaid',
  },
  es: {
    shiftTitle: 'Turno',
    paidHours: 'Horas pagadas',
    breakLabel: 'Pausa',
    hourlyRate: 'Valor/hora',
    expectedPay: 'Ganancia esperada',
    tips: 'Propinas',
    notes: 'Notas',
    unpaid: 'descontada',
  },
};

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Fold long lines to <=75 octets per RFC 5545 (simple, UTF-8 safe enough). */
function foldLine(line: string): string {
  if (line.length <= 75) return line;
  const parts: string[] = [];
  let rest = line;
  parts.push(rest.slice(0, 75));
  rest = rest.slice(75);
  while (rest.length > 74) {
    parts.push(` ${rest.slice(0, 74)}`);
    rest = rest.slice(74);
  }
  if (rest.length > 0) parts.push(` ${rest}`);
  return parts.join('\r\n');
}

function localDateTime(isoDate: string, time: string): string {
  return `${isoDate.replace(/-/g, '')}T${time.replace(':', '')}00`;
}

function shiftEndIsoDate(shift: Shift): string {
  return shift.endTime < shift.startTime ? addDaysIso(shift.date, 1) : shift.date;
}

function shiftDescription(shift: Shift, currency: CurrencyCode, lang: LanguageCode): string {
  const l = LABELS[lang] ?? LABELS.pt;
  const lines = [
    `${l.paidHours}: ${formatDurationHM(shift.paidMinutes)}`,
    `${l.breakLabel}: ${shift.breakMinutes} min${shift.unpaidBreak ? ` (${l.unpaid})` : ''}`,
    `${l.hourlyRate}: ${formatMoney(shift.hourlyRate, currency)}`,
    `${l.expectedPay}: ${formatMoney(shift.totalPay, currency)}`,
  ];
  if (shift.tips > 0) lines.push(`${l.tips}: ${formatMoney(shift.tips, currency)}`);
  if (shift.notes.trim()) lines.push(`${l.notes}: ${shift.notes.trim()}`);
  return lines.join('\n');
}

export function buildShiftsIcs(
  shifts: Shift[],
  currency: CurrencyCode,
  lang: LanguageCode = 'pt'
): string {
  const l = LABELS[lang] ?? LABELS.pt;
  const dtstamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ShiftLog//ShiftLog Web//PT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...VTIMEZONE_LINES,
  ];
  const sorted = shifts
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  for (const shift of sorted) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:shiftlog-${shift.id}@shiftlog`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;TZID=${TIMEZONE}:${localDateTime(shift.date, shift.startTime)}`,
      `DTEND;TZID=${TIMEZONE}:${localDateTime(shiftEndIsoDate(shift), shift.endTime)}`,
      `SUMMARY:${escapeIcsText(`${l.shiftTitle} – ${shift.jobName}`)}`,
      `LOCATION:${escapeIcsText(shift.jobName)}`,
      `DESCRIPTION:${escapeIcsText(shiftDescription(shift, currency, lang))}`,
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

export function downloadShiftsIcs(
  shifts: Shift[],
  currency: CurrencyCode,
  lang: LanguageCode = 'pt',
  filename = 'shiftlog-turnos.ics'
): void {
  const blob = new Blob([buildShiftsIcs(shifts, currency, lang)], {
    type: 'text/calendar;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function googleCalendarUrlForShift(
  shift: Shift,
  currency: CurrencyCode,
  lang: LanguageCode = 'pt'
): string {
  const l = LABELS[lang] ?? LABELS.pt;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${l.shiftTitle} – ${shift.jobName}`,
    dates: `${localDateTime(shift.date, shift.startTime)}/${localDateTime(
      shiftEndIsoDate(shift),
      shift.endTime
    )}`,
    ctz: TIMEZONE,
    details: shiftDescription(shift, currency, lang),
    location: shift.jobName,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
