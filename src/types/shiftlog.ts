export type ShiftType = 'diurno' | 'noturno' | '24h' | 'sobreaviso' | 'extra';
export type PaymentStatus = 'pendente' | 'pago' | 'cancelado';
export type ShiftSource = 'manual' | 'ocr';
export type AppTab = 'calendar' | 'ocr' | 'reports' | 'locations';

export const SHIFT_TYPE_LABELS: Record<ShiftType, string> = {
  diurno: 'Diurno',
  noturno: 'Noturno',
  '24h': '24 Horas',
  sobreaviso: 'Sobreaviso',
  extra: 'Extra',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pendente: 'Pendente',
  pago: 'Pago',
  cancelado: 'Cancelado',
};

export const SCHEMA_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  TIME_PATTERN: /^\d{2}:\d{2}$/,
  HEX_COLOR_PATTERN: /^#[0-9a-fA-F]{6}$/,
  USER_NAME_MAX: 120,
  USER_SPECIALTY_MAX: 100,
  USER_REGISTRY_MAX: 40,
  LOCATION_NAME_MAX: 120,
  LOCATION_CITY_MAX: 80,
  LOCATION_NOTES_MAX: 500,
  SHIFT_TITLE_MAX: 120,
  SHIFT_NOTES_MAX: 1000,
  MAX_VALUE: 1000000,
  MAX_DURATION_HOURS: 48,
} as const;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  specialty: string;
  registryCode: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Location {
  id: string;
  ownerId: string;
  name: string;
  city: string;
  default12hRate: number;
  default24hRate: number;
  color: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Shift {
  id: string;
  ownerId: string;
  title: string;
  locationId: string;
  locationName: string;
  date: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  shiftType: ShiftType;
  value: number;
  paymentStatus: PaymentStatus;
  paidAt: string;
  notes: string;
  source: ShiftSource;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShiftInput {
  title: string;
  locationId: string;
  locationName: string;
  date: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  shiftType: ShiftType;
  value: number;
  paymentStatus: PaymentStatus;
  paidAt: string;
  notes: string;
  source: ShiftSource;
}

export interface LocationInput {
  name: string;
  city: string;
  default12hRate: number;
  default24hRate: number;
  color: string;
  notes: string;
}

export interface OcrExtractedShift {
  tempId: string;
  selected: boolean;
  date: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  title: string;
  locationName: string;
  shiftType: ShiftType;
  value: number;
  professionalName: string;
  notes: string;
  confidence: 'alta' | 'media' | 'baixa';
}

export interface OcrScheduleResponse {
  detectedLocation: string;
  detectedMonth: string;
  warnings: string[];
  shifts: Array<Omit<OcrExtractedShift, 'tempId' | 'selected'>>;
}
