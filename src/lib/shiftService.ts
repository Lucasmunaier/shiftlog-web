import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { computeShiftMetrics, getFirstName, getJobInitials } from './dateUtils';
import {
  CURRENCY_MAP,
  CurrencyCode,
  Job,
  JobInput,
  LanguageCode,
  PayPeriodType,
  PayslipCheckDetail,
  TaxStatus,
  SCHEMA_LIMITS,
  Shift,
  ShiftInput,
  ThemeMode,
  UserProfile,
} from '../types/shiftlog';

const USER_PROFILE_KEYS = [
  'uid',
  'email',
  'displayName',
  'photoURL',
  'workerName',
  'currency',
  'language',
  'onboardingCompleted',
  'theme',
  'activeClockJobId',
  'activeClockStartMillis',
  'activeClockBreakMinutes',
  'activeBreakStartMillis',
  'weeklyHoursLimit',
  'payPeriodType',
  'payPeriodCloseDay',
  'paydayDay',
  'payslipChecks',
  'taxStatus',
  'annualTaxCredits',
  'emergencyTax',
  'otherDeductionsPercent',
  'otherDeductionsFixed',
  'createdAt',
  'updatedAt',
] as const;

const SHIFT_KEYS = [
  'ownerId',
  'jobId',
  'jobName',
  'jobInitials',
  'jobColor',
  'date',
  'startTime',
  'endTime',
  'startMillis',
  'endMillis',
  'breakMinutes',
  'unpaidBreak',
  'hourlyRate',
  'tips',
  'rawMinutes',
  'paidMinutes',
  'basePay',
  'totalPay',
  'notes',
  'source',
  'createdAt',
  'updatedAt',
] as const;

function sanitizeMoneyAmount(value: unknown): number | undefined {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.min(1000000, Math.round(num * 100) / 100);
}

function sanitizePayslipChecks(
  value: unknown
): Record<string, number | PayslipCheckDetail> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, number | PayslipCheckDetail> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[0-9_-]{4,25}$/.test(key)) continue;
    if (typeof entry === 'number') {
      const amount = sanitizeMoneyAmount(entry);
      if (amount !== undefined) out[key] = amount;
    } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const raw = entry as Record<string, unknown>;
      const detail: PayslipCheckDetail = {};
      for (const field of ['gross', 'paye', 'usc', 'prsi', 'net'] as const) {
        const amount = sanitizeMoneyAmount(raw[field]);
        if (amount !== undefined) detail[field] = amount;
      }
      if (Object.keys(detail).length > 0) out[key] = detail;
    }
    if (Object.keys(out).length >= 60) break;
  }
  return out;
}

function normalizeUserProfile(uid: string, raw: Record<string, unknown>, fallbackUser?: User): UserProfile {
  const rawCurrency = String(raw.currency ?? 'EUR') as CurrencyCode;
  const currency: CurrencyCode = rawCurrency in CURRENCY_MAP ? rawCurrency : 'EUR';
  const rawLang = String(raw.language ?? (typeof window !== 'undefined' ? localStorage.getItem('shiftlog_lang') : 'pt')) as LanguageCode;
  const language: LanguageCode = rawLang === 'en' || rawLang === 'es' ? rawLang : 'pt';
  const theme: ThemeMode = raw.theme === 'dark' ? 'dark' : 'light';
  const activeClockJobId =
    typeof raw.activeClockJobId === 'string' && SCHEMA_LIMITS.ID_PATTERN.test(raw.activeClockJobId)
      ? raw.activeClockJobId.slice(0, 128)
      : '';

  const googleFirstName = fallbackUser?.displayName
    ? getFirstName(fallbackUser.displayName)
    : '';
  return {
    uid,
    email: clampString(raw.email ?? fallbackUser?.email, 254, ''),
    displayName:
      clampString(raw.displayName ?? googleFirstName, SCHEMA_LIMITS.NAME_MAX, 'Trabalhador') ||
      'Trabalhador',
    photoURL: clampString(raw.photoURL ?? fallbackUser?.photoURL, 1000, ''),
    workerName: clampString(raw.workerName, SCHEMA_LIMITS.NAME_MAX, ''),
    currency,
    language,
    onboardingCompleted: Boolean(raw.onboardingCompleted),
    theme,
    activeClockJobId,
    activeClockStartMillis: Math.max(0, Math.round(Number(raw.activeClockStartMillis) || 0)),
    activeClockBreakMinutes: Math.max(
      0,
      Math.min(1440, Math.round(Number(raw.activeClockBreakMinutes) || 0))
    ),
    activeBreakStartMillis: Math.max(0, Math.round(Number(raw.activeBreakStartMillis) || 0)),
    weeklyHoursLimit:
      raw.weeklyHoursLimit === undefined
        ? 20
        : Math.min(168, Math.max(0, Number(raw.weeklyHoursLimit) || 0)),
    payPeriodType: (['weekly', 'biweekly', 'monthly'].includes(String(raw.payPeriodType))
      ? raw.payPeriodType
      : 'weekly') as PayPeriodType,
    payPeriodCloseDay:
      raw.payPeriodCloseDay === undefined
        ? 7
        : Math.min(31, Math.max(0, Math.round(Number(raw.payPeriodCloseDay) || 0))),
    paydayDay: Math.min(31, Math.max(1, Math.round(Number(raw.paydayDay) || 1))),
    payslipChecks: sanitizePayslipChecks(raw.payslipChecks),
    taxStatus: (raw.taxStatus === 'married_one_income'
      ? 'married_one_income'
      : 'single') as TaxStatus,
    annualTaxCredits:
      raw.annualTaxCredits === undefined
        ? 4000
        : Math.min(100000, Math.max(0, Number(raw.annualTaxCredits) || 0)),
    emergencyTax: Boolean(raw.emergencyTax),
    otherDeductionsPercent: Math.min(
      100,
      Math.max(0, Number(raw.otherDeductionsPercent) || 0)
    ),
    otherDeductionsFixed: Math.min(
      100000,
      Math.max(0, Number(raw.otherDeductionsFixed) || 0)
    ),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function clampString(value: unknown, maxLen: number, fallback = ''): string {
  const str = typeof value === 'string' ? value.trim() : fallback;
  return str.slice(0, maxLen);
}

function clampNumber(value: unknown, min: number, max: number, fallback = 0): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num * 100) / 100));
}

function sanitizeJobInput(input: JobInput): JobInput {
  const safeName = clampString(input.name, SCHEMA_LIMITS.NAME_MAX, 'Trabalho') || 'Trabalho';
  const safeInitials =
    clampString(input.initials, 3, '').toUpperCase() || getJobInitials(safeName);
  const safeColor = SCHEMA_LIMITS.HEX_COLOR_PATTERN.test(input.color) ? input.color : '#2979FF';
  const sundayRate =
    input.sundayRate !== undefined
      ? clampNumber(input.sundayRate, 0, SCHEMA_LIMITS.MAX_HOURLY_RATE, 0)
      : 0;

  return {
    name: safeName,
    initials: safeInitials.slice(0, 3),
    hourlyRate: clampNumber(input.hourlyRate, 0, SCHEMA_LIMITS.MAX_HOURLY_RATE, 14.15),
    sundayRate: Math.max(0, sundayRate),
    defaultBreakMinutes: Math.round(
      clampNumber(input.defaultBreakMinutes, 0, SCHEMA_LIMITS.MAX_BREAK_MINUTES, 30)
    ),
    unpaidBreak: Boolean(input.unpaidBreak),
    color: safeColor,
  };
}

function sanitizeShiftInput(input: ShiftInput): ShiftInput {
  const safeDate = SCHEMA_LIMITS.DATE_PATTERN.test(input.date)
    ? input.date
    : new Date().toISOString().slice(0, 10);
  const safeStart = SCHEMA_LIMITS.TIME_PATTERN.test(input.startTime) ? input.startTime : '09:00';
  const safeEnd = SCHEMA_LIMITS.TIME_PATTERN.test(input.endTime) ? input.endTime : '17:30';
  const safeJobId =
    input.jobId && SCHEMA_LIMITS.ID_PATTERN.test(input.jobId) ? input.jobId.slice(0, 128) : '';
  const safeJobName = clampString(input.jobName, SCHEMA_LIMITS.NAME_MAX, 'Trabalho') || 'Trabalho';
  const safeInitials =
    clampString(input.jobInitials, 3, '').toUpperCase() || getJobInitials(safeJobName);
  const safeColor = SCHEMA_LIMITS.HEX_COLOR_PATTERN.test(input.jobColor)
    ? input.jobColor
    : '#2979FF';

  const startMs = Math.max(1, Math.round(Number(input.startMillis) || Date.now()));
  const endMs = Math.max(startMs, Math.round(Number(input.endMillis) || startMs));
  const rawMin = Math.round(
    clampNumber(input.rawMinutes, 0, SCHEMA_LIMITS.MAX_RAW_MINUTES, 0)
  );
  const paidMin = Math.round(clampNumber(input.paidMinutes, 0, rawMin, rawMin));

  return {
    jobId: safeJobId,
    jobName: safeJobName,
    jobInitials: safeInitials.slice(0, 3),
    jobColor: safeColor,
    date: safeDate,
    startTime: safeStart,
    endTime: safeEnd,
    startMillis: startMs,
    endMillis: endMs,
    breakMinutes: Math.round(
      clampNumber(input.breakMinutes, 0, SCHEMA_LIMITS.MAX_BREAK_MINUTES, 0)
    ),
    unpaidBreak: Boolean(input.unpaidBreak),
    hourlyRate: clampNumber(input.hourlyRate, 0, SCHEMA_LIMITS.MAX_HOURLY_RATE, 0),
    tips: clampNumber(input.tips, 0, SCHEMA_LIMITS.MAX_TIPS, 0),
    rawMinutes: rawMin,
    paidMinutes: paidMin,
    basePay: clampNumber(input.basePay, 0, 1000000, 0),
    totalPay: clampNumber(input.totalPay, 0, 1000000, 0),
    notes: clampString(input.notes, SCHEMA_LIMITS.NOTES_MAX, ''),
    source: input.source === 'ocr' || input.source === 'clock' ? input.source : 'manual',
  };
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const raw = snap.data() as Record<string, unknown>;
      const keys = Object.keys(raw);
      const needsMigration =
        USER_PROFILE_KEYS.some((k) => !(k in raw)) ||
        keys.some((k) => !(USER_PROFILE_KEYS as readonly string[]).includes(k));

      const normalized = normalizeUserProfile(user.uid, raw, user);

      if (needsMigration) {
        const migratedPayload: UserProfile = {
          ...normalized,
          createdAt: raw.createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        // Optional Phase 1 fields: only persist if already stored, so profiles
        // created before these fields existed keep working with older rules.
        if (!('weeklyHoursLimit' in raw)) delete migratedPayload.weeklyHoursLimit;
        if (!('payPeriodType' in raw)) delete migratedPayload.payPeriodType;
        if (!('payPeriodCloseDay' in raw)) delete migratedPayload.payPeriodCloseDay;
        if (!('paydayDay' in raw)) delete migratedPayload.paydayDay;
        if (!('payslipChecks' in raw)) delete migratedPayload.payslipChecks;
        if (!('taxStatus' in raw)) delete migratedPayload.taxStatus;
        if (!('annualTaxCredits' in raw)) delete migratedPayload.annualTaxCredits;
        if (!('emergencyTax' in raw)) delete migratedPayload.emergencyTax;
        if (!('otherDeductionsPercent' in raw)) delete migratedPayload.otherDeductionsPercent;
        if (!('otherDeductionsFixed' in raw)) delete migratedPayload.otherDeductionsFixed;
        await setDoc(ref, migratedPayload);
        return migratedPayload;
      }

      return normalized;
    }

    const firstName = getFirstName(user.displayName ?? '');
    const localLang = (typeof window !== 'undefined' ? localStorage.getItem('shiftlog_lang') : 'pt') as LanguageCode;
    const lang: LanguageCode = localLang === 'en' || localLang === 'es' ? localLang : 'pt';
    const newProfile: UserProfile = {
      uid: user.uid,
      email: clampString(user.email, 254, ''),
      displayName: clampString(firstName, SCHEMA_LIMITS.NAME_MAX, 'Trabalhador') || 'Trabalhador',
      photoURL: clampString(user.photoURL, 1000, ''),
      workerName: '',
      currency: 'EUR',
      language: lang,
      onboardingCompleted: false,
      theme: 'light',
      activeClockJobId: '',
      activeClockStartMillis: 0,
      activeClockBreakMinutes: 0,
      activeBreakStartMillis: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, newProfile);
    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(normalizeUserProfile(uid, snap.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'workerName'
      | 'currency'
      | 'language'
      | 'onboardingCompleted'
      | 'theme'
      | 'displayName'
      | 'weeklyHoursLimit'
      | 'payPeriodType'
      | 'payPeriodCloseDay'
      | 'paydayDay'
      | 'payslipChecks'
      | 'taxStatus'
      | 'annualTaxCredits'
      | 'emergencyTax'
      | 'otherDeductionsPercent'
      | 'otherDeductionsFixed'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.workerName !== undefined) {
    payload.workerName = clampString(updates.workerName, SCHEMA_LIMITS.NAME_MAX, '');
  }
  if (updates.currency !== undefined) {
    payload.currency = updates.currency;
  }
  if (updates.language !== undefined) {
    payload.language = updates.language;
    if (typeof window !== 'undefined') {
      localStorage.setItem('shiftlog_lang', updates.language);
    }
  }
  if (updates.onboardingCompleted !== undefined) {
    payload.onboardingCompleted = Boolean(updates.onboardingCompleted);
  }
  if (updates.theme !== undefined) {
    payload.theme = updates.theme;
  }
  if (updates.displayName !== undefined) {
    payload.displayName =
      clampString(updates.displayName, SCHEMA_LIMITS.NAME_MAX, 'Trabalhador') || 'Trabalhador';
  }
  if (updates.weeklyHoursLimit !== undefined) {
    payload.weeklyHoursLimit = Math.min(168, Math.max(0, Number(updates.weeklyHoursLimit) || 0));
  }
  if (updates.payPeriodType !== undefined) {
    payload.payPeriodType = ['weekly', 'biweekly', 'monthly'].includes(updates.payPeriodType)
      ? updates.payPeriodType
      : 'weekly';
  }
  if (updates.payPeriodCloseDay !== undefined) {
    payload.payPeriodCloseDay = Math.min(31, Math.max(0, Math.round(Number(updates.payPeriodCloseDay) || 0)));
  }
  if (updates.paydayDay !== undefined) {
    payload.paydayDay = Math.min(31, Math.max(1, Math.round(Number(updates.paydayDay) || 1)));
  }
  if (updates.payslipChecks !== undefined) {
    payload.payslipChecks = sanitizePayslipChecks(updates.payslipChecks);
  }
  if (updates.taxStatus !== undefined) {
    payload.taxStatus =
      updates.taxStatus === 'married_one_income' ? 'married_one_income' : 'single';
  }
  if (updates.annualTaxCredits !== undefined) {
    payload.annualTaxCredits = Math.min(
      100000,
      Math.max(0, Number(updates.annualTaxCredits) || 0)
    );
  }
  if (updates.emergencyTax !== undefined) {
    payload.emergencyTax = Boolean(updates.emergencyTax);
  }
  if (updates.otherDeductionsPercent !== undefined) {
    payload.otherDeductionsPercent = Math.min(
      100,
      Math.max(0, Number(updates.otherDeductionsPercent) || 0)
    );
  }
  if (updates.otherDeductionsFixed !== undefined) {
    payload.otherDeductionsFixed = Math.min(
      100000,
      Math.max(0, Number(updates.otherDeductionsFixed) || 0)
    );
  }
  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateActiveClockState(
  uid: string,
  state: {
    activeClockJobId: string;
    activeClockStartMillis: number;
    activeClockBreakMinutes: number;
    activeBreakStartMillis: number;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeClockJobId:
        state.activeClockJobId && SCHEMA_LIMITS.ID_PATTERN.test(state.activeClockJobId)
          ? state.activeClockJobId
          : '',
      activeClockStartMillis: Math.max(0, Math.round(state.activeClockStartMillis)),
      activeClockBreakMinutes: Math.max(
        0,
        Math.min(1440, Math.round(state.activeClockBreakMinutes))
      ),
      activeBreakStartMillis: Math.max(0, Math.round(state.activeBreakStartMillis)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeJobs(
  uid: string,
  onData: (jobs: Job[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const path = 'jobs';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Job[] = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          ownerId: String(raw.ownerId ?? uid),
          name: String(raw.name ?? 'Trabalho'),
          initials: String(raw.initials ?? 'JB'),
          hourlyRate: Number(raw.hourlyRate) >= 0 ? Number(raw.hourlyRate) : 14.15,
          sundayRate: Number(raw.sundayRate) > 0 ? Number(raw.sundayRate) : 0,
          defaultBreakMinutes: Math.max(0, Number(raw.defaultBreakMinutes) || 0),
          unpaidBreak: raw.unpaidBreak !== undefined ? Boolean(raw.unpaidBreak) : true,
          color: String(raw.color ?? '#2979FF'),
          createdAt: raw.createdAt,
          updatedAt: raw.updatedAt,
        };
      });
      list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createJob(uid: string, input: JobInput): Promise<string> {
  const sanitized = sanitizeJobInput(input);
  const newRef = doc(collection(db, 'jobs'));
  const path = `jobs/${newRef.id}`;
  try {
    await setDoc(newRef, {
      ownerId: uid,
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateJob(id: string, input: JobInput): Promise<void> {
  const sanitized = sanitizeJobInput(input);
  const path = `jobs/${id}`;
  try {
    await updateDoc(doc(db, 'jobs', id), {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteJob(id: string): Promise<void> {
  const path = `jobs/${id}`;
  try {
    await deleteDoc(doc(db, 'jobs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeShifts(
  uid: string,
  onData: (shifts: Shift[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const path = 'shifts';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(500));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Shift[] = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const jobName =
          clampString(raw.jobName ?? raw.locationName, SCHEMA_LIMITS.NAME_MAX, 'Trabalho') ||
          'Trabalho';
        const date = SCHEMA_LIMITS.DATE_PATTERN.test(String(raw.date ?? ''))
          ? String(raw.date)
          : new Date().toISOString().slice(0, 10);
        const startTime = SCHEMA_LIMITS.TIME_PATTERN.test(String(raw.startTime ?? ''))
          ? String(raw.startTime)
          : '09:00';
        const endTime = SCHEMA_LIMITS.TIME_PATTERN.test(String(raw.endTime ?? ''))
          ? String(raw.endTime)
          : '17:30';
        const breakMinutes = Math.max(0, Math.round(Number(raw.breakMinutes) || 0));
        const unpaidBreak = raw.unpaidBreak !== undefined ? Boolean(raw.unpaidBreak) : true;
        const hasHourlyRate = raw.hourlyRate !== undefined;
        const legacyTotal = !hasHourlyRate && raw.totalPay === undefined && raw.value !== undefined
          ? Math.max(0, Number(raw.value) || 0)
          : null;
        const tips = Math.max(0, Number(raw.tips) || 0);

        const baseComputed = computeShiftMetrics({
          date,
          startTime,
          endTime,
          breakMinutes,
          unpaidBreak,
          hourlyRate: hasHourlyRate ? Math.max(0, Number(raw.hourlyRate) || 0) : 0,
          tips,
        });

        const derivedHourlyRate =
          legacyTotal !== null
            ? baseComputed.paidMinutes > 0
              ? Math.round((legacyTotal / (baseComputed.paidMinutes / 60)) * 100) / 100
              : 0
            : Math.max(0, Number(raw.hourlyRate) || 0);

        const rawSource = String(raw.source ?? 'manual');
        const source =
          rawSource === 'ocr' || rawSource === 'clock' ? rawSource : 'manual';

        return {
          id: d.id,
          ownerId: String(raw.ownerId ?? uid),
          jobId: typeof raw.jobId === 'string' ? raw.jobId : '',
          jobName,
          jobInitials:
            clampString(raw.jobInitials, 3, '').toUpperCase() || getJobInitials(jobName),
          jobColor: SCHEMA_LIMITS.HEX_COLOR_PATTERN.test(String(raw.jobColor ?? ''))
            ? String(raw.jobColor)
            : '#2979FF',
          date,
          startTime,
          endTime,
          startMillis: Number(raw.startMillis) || baseComputed.startMillis,
          endMillis: Number(raw.endMillis) || baseComputed.endMillis,
          breakMinutes,
          unpaidBreak,
          hourlyRate: derivedHourlyRate,
          tips,
          rawMinutes: Number.isFinite(Number(raw.rawMinutes))
            ? Number(raw.rawMinutes)
            : baseComputed.rawMinutes,
          paidMinutes: Number.isFinite(Number(raw.paidMinutes))
            ? Number(raw.paidMinutes)
            : baseComputed.paidMinutes,
          basePay: Number.isFinite(Number(raw.basePay))
            ? Number(raw.basePay)
            : legacyTotal !== null
            ? legacyTotal
            : baseComputed.basePay,
          totalPay: Number.isFinite(Number(raw.totalPay))
            ? Number(raw.totalPay)
            : legacyTotal !== null
            ? Math.round((legacyTotal + tips) * 100) / 100
            : baseComputed.totalPay,
          notes: clampString(raw.notes, SCHEMA_LIMITS.NOTES_MAX, ''),
          source,
          createdAt: raw.createdAt,
          updatedAt: raw.updatedAt,
        };
      });
      list.sort((a, b) => {
        const dateCmp = b.date.localeCompare(a.date);
        if (dateCmp !== 0) return dateCmp;
        return b.startMillis - a.startMillis;
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createShift(uid: string, input: ShiftInput): Promise<string> {
  const sanitized = sanitizeShiftInput(input);
  const newRef = doc(collection(db, 'shifts'));
  const path = `shifts/${newRef.id}`;
  try {
    await setDoc(newRef, {
      ownerId: uid,
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createShiftsBatch(uid: string, inputs: ShiftInput[]): Promise<number> {
  if (inputs.length === 0) return 0;
  const path = 'shifts';
  const chunkSize = 400;
  let totalCreated = 0;

  try {
    for (let i = 0; i < inputs.length; i += chunkSize) {
      const chunk = inputs.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const rawInput of chunk) {
        const sanitized = sanitizeShiftInput(rawInput);
        const ref = doc(collection(db, 'shifts'));
        batch.set(ref, {
          ownerId: uid,
          ...sanitized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        totalCreated += 1;
      }
      await batch.commit();
    }
    return totalCreated;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateShift(id: string, input: ShiftInput): Promise<void> {
  const sanitized = sanitizeShiftInput(input);
  const path = `shifts/${id}`;
  const ref = doc(db, 'shifts', id);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const raw = snap.data() as Record<string, unknown>;
      const keys = Object.keys(raw);
      const isLegacy =
        SHIFT_KEYS.some((k) => !(k in raw)) ||
        keys.some((k) => !(SHIFT_KEYS as readonly string[]).includes(k));
      if (isLegacy) {
        await setDoc(ref, {
          ownerId: String(raw.ownerId ?? ''),
          ...sanitized,
          source:
            raw.source === 'ocr' || raw.source === 'clock' || raw.source === 'manual'
              ? raw.source
              : sanitized.source,
          createdAt: raw.createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return;
      }
    }

    await updateDoc(ref, {
      jobId: sanitized.jobId,
      jobName: sanitized.jobName,
      jobInitials: sanitized.jobInitials,
      jobColor: sanitized.jobColor,
      date: sanitized.date,
      startTime: sanitized.startTime,
      endTime: sanitized.endTime,
      startMillis: sanitized.startMillis,
      endMillis: sanitized.endMillis,
      breakMinutes: sanitized.breakMinutes,
      unpaidBreak: sanitized.unpaidBreak,
      hourlyRate: sanitized.hourlyRate,
      tips: sanitized.tips,
      rawMinutes: sanitized.rawMinutes,
      paidMinutes: sanitized.paidMinutes,
      basePay: sanitized.basePay,
      totalPay: sanitized.totalPay,
      notes: sanitized.notes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteShift(id: string): Promise<void> {
  const path = `shifts/${id}`;
  try {
    await deleteDoc(doc(db, 'shifts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
