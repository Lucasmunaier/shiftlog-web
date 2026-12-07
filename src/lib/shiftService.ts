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
import {
  Location,
  LocationInput,
  PaymentStatus,
  SCHEMA_LIMITS,
  Shift,
  ShiftInput,
  UserProfile,
} from '../types/shiftlog';

function clampString(value: unknown, maxLen: number, fallback = ''): string {
  const str = typeof value === 'string' ? value.trim() : fallback;
  return str.slice(0, maxLen);
}

function clampNumber(value: unknown, min: number, max: number, fallback = 0): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num * 100) / 100));
}

function sanitizeShiftInput(input: ShiftInput): ShiftInput {
  const safeDate = SCHEMA_LIMITS.DATE_PATTERN.test(input.date)
    ? input.date
    : new Date().toISOString().slice(0, 10);
  const safeStart = SCHEMA_LIMITS.TIME_PATTERN.test(input.startTime) ? input.startTime : '07:00';
  const safeEnd = SCHEMA_LIMITS.TIME_PATTERN.test(input.endTime) ? input.endTime : '19:00';
  const safePaidAt =
    input.paymentStatus === 'pago'
      ? SCHEMA_LIMITS.DATE_PATTERN.test(input.paidAt)
        ? input.paidAt
        : safeDate
      : '';

  const safeLocationId =
    input.locationId && SCHEMA_LIMITS.ID_PATTERN.test(input.locationId)
      ? input.locationId.slice(0, 128)
      : '';

  return {
    title: clampString(input.title, SCHEMA_LIMITS.SHIFT_TITLE_MAX, 'Plantão') || 'Plantão',
    locationId: safeLocationId,
    locationName:
      clampString(input.locationName, SCHEMA_LIMITS.LOCATION_NAME_MAX, 'Hospital') || 'Hospital',
    date: safeDate,
    startTime: safeStart,
    endTime: safeEnd,
    durationHours: clampNumber(input.durationHours, 0.5, SCHEMA_LIMITS.MAX_DURATION_HOURS, 12),
    shiftType: input.shiftType,
    value: clampNumber(input.value, 0, SCHEMA_LIMITS.MAX_VALUE, 0),
    paymentStatus: input.paymentStatus,
    paidAt: safePaidAt,
    notes: clampString(input.notes, SCHEMA_LIMITS.SHIFT_NOTES_MAX, ''),
    source: input.source === 'ocr' ? 'ocr' : 'manual',
  };
}

function sanitizeLocationInput(input: LocationInput): LocationInput {
  const safeColor = SCHEMA_LIMITS.HEX_COLOR_PATTERN.test(input.color) ? input.color : '#2563EB';
  return {
    name: clampString(input.name, SCHEMA_LIMITS.LOCATION_NAME_MAX, 'Novo Local') || 'Novo Local',
    city: clampString(input.city, SCHEMA_LIMITS.LOCATION_CITY_MAX, ''),
    default12hRate: clampNumber(input.default12hRate, 0, SCHEMA_LIMITS.MAX_VALUE, 0),
    default24hRate: clampNumber(input.default24hRate, 0, SCHEMA_LIMITS.MAX_VALUE, 0),
    color: safeColor,
    notes: clampString(input.notes, SCHEMA_LIMITS.LOCATION_NOTES_MAX, ''),
  };
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const newProfile: UserProfile = {
      uid: user.uid,
      email: clampString(user.email, 254, ''),
      displayName: clampString(user.displayName, SCHEMA_LIMITS.USER_NAME_MAX, 'Profissional') || 'Profissional',
      photoURL: clampString(user.photoURL, 1000, ''),
      specialty: '',
      registryCode: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, newProfile);
    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Pick<UserProfile, 'displayName' | 'specialty' | 'registryCode' | 'photoURL'>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    await updateDoc(ref, {
      displayName: clampString(updates.displayName, SCHEMA_LIMITS.USER_NAME_MAX, 'Profissional') || 'Profissional',
      photoURL: clampString(updates.photoURL, 1000, ''),
      specialty: clampString(updates.specialty, SCHEMA_LIMITS.USER_SPECIALTY_MAX, ''),
      registryCode: clampString(updates.registryCode, SCHEMA_LIMITS.USER_REGISTRY_MAX, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeLocations(
  uid: string,
  onData: (locations: Location[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const path = 'locations';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Location[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Location, 'id'>),
      }));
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

export async function createLocation(uid: string, input: LocationInput): Promise<string> {
  const sanitized = sanitizeLocationInput(input);
  const newRef = doc(collection(db, 'locations'));
  const path = `locations/${newRef.id}`;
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

export async function updateLocation(id: string, input: LocationInput): Promise<void> {
  const sanitized = sanitizeLocationInput(input);
  const path = `locations/${id}`;
  try {
    await updateDoc(doc(db, 'locations', id), {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLocation(id: string): Promise<void> {
  const path = `locations/${id}`;
  try {
    await deleteDoc(doc(db, 'locations', id));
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
      const list: Shift[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Shift, 'id'>),
      }));
      list.sort((a, b) => {
        const dateCmp = a.date.localeCompare(b.date);
        if (dateCmp !== 0) return dateCmp;
        return a.startTime.localeCompare(b.startTime);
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

export async function updateShiftDetails(id: string, input: ShiftInput): Promise<void> {
  const sanitized = sanitizeShiftInput(input);
  const path = `shifts/${id}`;
  try {
    await updateDoc(doc(db, 'shifts', id), {
      title: sanitized.title,
      locationId: sanitized.locationId,
      locationName: sanitized.locationName,
      date: sanitized.date,
      startTime: sanitized.startTime,
      endTime: sanitized.endTime,
      durationHours: sanitized.durationHours,
      shiftType: sanitized.shiftType,
      value: sanitized.value,
      paymentStatus: sanitized.paymentStatus,
      paidAt: sanitized.paidAt,
      notes: sanitized.notes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleShiftPayment(
  id: string,
  paymentStatus: PaymentStatus,
  paidAt: string
): Promise<void> {
  const path = `shifts/${id}`;
  const safePaidAt =
    paymentStatus === 'pago'
      ? SCHEMA_LIMITS.DATE_PATTERN.test(paidAt)
        ? paidAt
        : new Date().toISOString().slice(0, 10)
      : '';
  try {
    await updateDoc(doc(db, 'shifts', id), {
      paymentStatus,
      paidAt: safePaidAt,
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
