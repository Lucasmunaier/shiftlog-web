/**
 * Security Rules Specification & Verification Matrix for ShiftLog Web
 * Covers all 12 "Dirty Dozen" adversarial payloads against firestore.rules.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const dirtyDozenPayloads: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Shift Create',
    operation: 'create',
    path: '/shifts/shift_001',
    auth: null,
    payload: { ownerId: 'user_a', title: 'UTI' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser() requires request.auth != null',
  },
  {
    id: 2,
    name: 'Unverified Email Write',
    operation: 'create',
    path: '/shifts/shift_002',
    auth: { uid: 'user_a', email_verified: false },
    payload: { ownerId: 'user_a', title: 'UTI' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser() mandates request.auth.token.email_verified == true',
  },
  {
    id: 3,
    name: 'Identity Spoofing on Create',
    operation: 'create',
    path: '/shifts/shift_003',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_b', title: 'Pronto-Socorro' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidShift() enforces data.ownerId == request.auth.uid',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on User Profile',
    operation: 'create',
    path: '/users/user_a',
    auth: { uid: 'user_a', email_verified: true },
    payload: {
      uid: 'user_a',
      email: 'a@test.com',
      displayName: 'Dra. Ana',
      photoURL: '',
      specialty: 'Clínica Médica',
      registryCode: 'CRM-SP 12345',
      isAdmin: true,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidUserProfile() checks data.keys().hasOnly([...])',
  },
  {
    id: 5,
    name: 'Path ID Poisoning',
    operation: 'create',
    path: '/shifts/invalid$id!with*chars',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', title: 'Plantão' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(shiftId) requires ^[a-zA-Z0-9_\\-]+$ and size <= 128',
  },
  {
    id: 6,
    name: 'Orphaned or Cross-Tenant Location Reference',
    operation: 'create',
    path: '/shifts/shift_006',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', locationId: 'loc_owned_by_user_b' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'shift create checks exists(/locations/locationId) and ownerId == request.auth.uid',
  },
  {
    id: 7,
    name: 'Client-Forged CreatedAt Timestamp',
    operation: 'create',
    path: '/shifts/shift_007',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().createdAt == request.time && incoming().updatedAt == request.time',
  },
  {
    id: 8,
    name: 'Cross-Tenant List Scraping',
    operation: 'list',
    path: '/shifts',
    auth: { uid: 'user_a', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'allow list enforces existing().ownerId == request.auth.uid',
  },
  {
    id: 9,
    name: 'Cross-Tenant PII Read',
    operation: 'get',
    path: '/users/user_b',
    auth: { uid: 'user_a', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'allow get on /users/{userId} requires request.auth.uid == userId',
  },
  {
    id: 10,
    name: 'Immutable Owner Mutation',
    operation: 'update',
    path: '/shifts/shift_010',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_b' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'affectedKeys().hasOnly(...) excludes ownerId and createdAt, plus immutability check',
  },
  {
    id: 11,
    name: 'Terminal State Bypass (Cancelled Shift)',
    operation: 'update',
    path: '/shifts/shift_011',
    auth: { uid: 'user_a', email_verified: true },
    payload: { paymentStatus: 'pago' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "update gate requires existing().paymentStatus != 'cancelado'",
  },
  {
    id: 12,
    name: 'Value Poisoning & Oversized Notes',
    operation: 'update',
    path: '/shifts/shift_012',
    auth: { uid: 'user_a', email_verified: true },
    payload: { value: -500, notes: 'x'.repeat(5000) },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidShift(incoming()) enforces value >= 0 and notes.size() <= 1000',
  },
];
