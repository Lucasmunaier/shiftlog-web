import { addDaysIso, getMonSunWeekRange, toIsoDate } from './dateUtils';

/**
 * Leitura de payslip irlandês (formato Laser/Thesaurus e similares).
 *
 * O PDF costuma vir protegido por senha e com texto extraível:
 * campos Date, Period (semana do ano), Payments Basic/Sunday/Sunday
 * Premium (Units/Rate/Value), Deductions PAYE/PRSI/USC (colunas
 * Employee TP = período e TY = acumulado no ano), Gross Pay,
 * Total Tax & PRSI e NETT PAY. O PAYE pode vir NEGATIVO (reembolso
 * de tax credits acumulados), deixando o líquido maior que o bruto.
 *
 * A senha é usada só em memória para abrir o PDF no aparelho —
 * nunca é salva nem enviada a servidor.
 */

export interface ParsedPayslip {
  /** Semana do ano indicada no payslip (ex.: Period 51). */
  periodWeek?: number;
  /** Data de pagamento em ISO (yyyy-mm-dd), quando encontrada. */
  payDateIso?: string;
  gross?: number;
  /** Pode ser negativo (reembolso de tax credit). */
  paye?: number;
  usc?: number;
  prsi?: number;
  totalDeductions?: number;
  net?: number;
  basicHours?: number;
  sundayHours?: number;
}

// Valor monetário: aceita €, separador de milhar, sinal e parênteses
// como negativo, ex.: "1,234.56", "-50.00", "(50.00)".
const AMOUNT = String.raw`\(?\s*-?\s*€?\s*\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})\)?|\(?\s*-?\s*€?\s*\d+(?:[.,]\d{2})\)?`;

function parseAmountToken(raw: string): number | null {
  let s = raw.replace(/[€\s]/g, '');
  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1);
  }
  // "1,234.56" (milhar com vírgula) vs "1234,56" (decimal com vírgula)
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
    s = s.replace(/,/g, '');
  } else if (/^\d+,\d{1,2}$/.test(s)) {
    s = s.replace(',', '.');
  } else {
    s = s.replace(/,/g, '');
  }
  const value = Number(s);
  if (!Number.isFinite(value)) return null;
  return Math.round((negative ? -value : value) * 100) / 100;
}

/** Primeiro valor monetário depois do rótulo, na mesma linha. */
function amountAfterLabel(text: string, label: RegExp): number | undefined {
  const re = new RegExp(`${label.source}[^\\n0-9€(-]*(${AMOUNT})`, 'i');
  const match = text.match(re);
  if (!match) return undefined;
  const value = parseAmountToken(match[1]);
  return value === null ? undefined : value;
}

/**
 * Linha de desconto (PAYE/USC/PRSI): o primeiro valor após o rótulo é o
 * do período (Employee TP); o acumulado do ano (TY) vem depois e é
 * ignorado. Exige o rótulo no início da linha para não confundir com
 * "Total Tax & PRSI".
 */
function deductionAmount(text: string, label: string): number | undefined {
  const re = new RegExp(`^\\s*${label}\\b[^\\n0-9€(-]*(${AMOUNT})`, 'im');
  const match = text.match(re);
  if (!match) return undefined;
  const value = parseAmountToken(match[1]);
  return value === null ? undefined : value;
}

/** Horas (Units) de uma linha de pagamento: "Basic 37.50 14.15 530.63". */
function paymentHours(text: string, label: RegExp): number | undefined {
  const re = new RegExp(`${label.source}\\s+(\\d+(?:[.,]\\d+)?)\\s+\\d`, 'im');
  const match = text.match(re);
  if (!match) return undefined;
  const value = Number(match[1].replace(',', '.'));
  return Number.isFinite(value) && value > 0 && value <= 168 ? value : undefined;
}

function parsePayDate(text: string): string | undefined {
  const labelled = text.match(
    /\bDate\b[^\n0-9]*(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/i
  );
  const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  let y: number, m: number, d: number;
  if (labelled) {
    d = Number(labelled[1]);
    m = Number(labelled[2]);
    y = Number(labelled[3]);
    if (y < 100) y += 2000;
  } else if (iso) {
    y = Number(iso[1]);
    m = Number(iso[2]);
    d = Number(iso[3]);
  } else {
    return undefined;
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
    return undefined;
  }
  return toIsoDate(dt);
}

/** Extrai os campos do payslip a partir do texto (PDF ou OCR). */
export function parsePayslipText(rawText: string): ParsedPayslip {
  const text = rawText.replace(/\r\n?/g, '\n');
  const result: ParsedPayslip = {};

  const period = text.match(/\bPeriod\b[^\n0-9]*(\d{1,2})\b/i);
  if (period) {
    const week = Number(period[1]);
    if (week >= 1 && week <= 53) result.periodWeek = week;
  }

  result.payDateIso = parsePayDate(text);
  result.gross = amountAfterLabel(text, /\bGross\s+Pay\b/);
  result.net =
    amountAfterLabel(text, /\bNETT?\s+PAY\b/) ??
    amountAfterLabel(text, /\bNet\s+Pay\b/);
  result.totalDeductions = amountAfterLabel(text, /\bTotal\s+Tax\s*(?:&|and)\s*PRSI\b/);
  result.paye = deductionAmount(text, 'PAYE');
  result.usc = deductionAmount(text, 'USC');
  result.prsi = deductionAmount(text, 'PRSI');
  result.basicHours = paymentHours(text, /^\s*Basic\b/m);
  result.sundayHours = paymentHours(text, /^\s*Sunday(?!\s+Premium)\b/m);

  // Descarta chaves indefinidas para facilitar o uso na tela.
  (Object.keys(result) as Array<keyof ParsedPayslip>).forEach((key) => {
    if (result[key] === undefined) delete result[key];
  });
  return result;
}

/** Segunda-feira da semana ISO `week` do ano `year`. */
export function mondayOfIsoWeek(year: number, week: number): string {
  // 4 de janeiro está sempre na semana ISO 1.
  const jan4 = new Date(year, 0, 4);
  const mondayWeek1 = getMonSunWeekRange(toIsoDate(jan4)).startIso;
  return addDaysIso(mondayWeek1, (week - 1) * 7);
}

/**
 * Descobre a segunda-feira da semana (seg–dom) a que o payslip se refere.
 * Prefere o Period (semana do ano); sem ele, usa a data de pagamento —
 * pago na segunda, refere-se à semana anterior.
 */
export function resolvePayslipWeekMonday(
  parsed: ParsedPayslip,
  todayIso: string
): string | undefined {
  const refIso = parsed.payDateIso ?? todayIso;
  const refYear = Number(refIso.slice(0, 4));

  if (parsed.periodWeek) {
    let monday = mondayOfIsoWeek(refYear, parsed.periodWeek);
    // Payslip de janeiro com Period 52/53 é do ano anterior; e um Period
    // cuja semana ainda não terminou na data de pagamento também recua.
    if (addDaysIso(monday, 6) > refIso && monday > refIso) {
      monday = mondayOfIsoWeek(refYear - 1, parsed.periodWeek);
    } else if (parsed.payDateIso && monday > parsed.payDateIso) {
      monday = mondayOfIsoWeek(refYear - 1, parsed.periodWeek);
    }
    return monday;
  }

  if (parsed.payDateIso) {
    const { startIso } = getMonSunWeekRange(parsed.payDateIso);
    // Pago na segunda-feira = semana seg–dom anterior.
    return startIso === parsed.payDateIso ? addDaysIso(startIso, -7) : startIso;
  }

  return undefined;
}

export type PayslipPdfResult =
  | { status: 'ok'; parsed: ParsedPayslip; text: string }
  | { status: 'need-password' }
  | { status: 'wrong-password' }
  | { status: 'error' };

/**
 * Abre o PDF no cliente (pdfjs) e extrai o texto. A senha, quando
 * informada, é usada só nesta chamada e nunca persistida.
 */
export async function extractPayslipPdf(
  file: File,
  password?: string
): Promise<PayslipPdfResult> {
  try {
    const pdfjs = await import('pdfjs-dist');
    const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url'))
      .default as string;
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

    const data = new Uint8Array(await file.arrayBuffer());
    const loadingTask = pdfjs.getDocument({
      data,
      password: password || undefined,
    });
    const pdf = await loadingTask.promise;

    const pages: string[] = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      // Reconstrói linhas pela coordenada Y para o parser enxergar
      // "PAYE -50.00 123.45" como uma linha só.
      let line = '';
      let lastY: number | null = null;
      for (const item of content.items) {
        if (!('str' in item)) continue;
        const y = Math.round(item.transform[5]);
        if (lastY !== null && Math.abs(y - lastY) > 2) {
          pages.push(line.trim());
          line = '';
        }
        line += `${item.str} `;
        lastY = y;
        if (item.hasEOL) {
          pages.push(line.trim());
          line = '';
          lastY = null;
        }
      }
      if (line.trim()) pages.push(line.trim());
    }
    await loadingTask.destroy();

    const text = pages.filter(Boolean).join('\n');
    return { status: 'ok', parsed: parsePayslipText(text), text };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    const code = (err as { code?: number })?.code;
    // PasswordResponses: NEED_PASSWORD = 1, INCORRECT_PASSWORD = 2
    if (name === 'PasswordException' && code === 2) {
      return { status: 'wrong-password' };
    }
    if (name === 'PasswordException') {
      return { status: password ? 'wrong-password' : 'need-password' };
    }
    return { status: 'error' };
  }
}
