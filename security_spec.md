# ShiftLog Web — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership Isolation (PII & Financial Records)**: Every `/users/{userId}`, `/locations/{locationId}`, and `/shifts/{shiftId}` document contains private user or financial compensation data. Read, list, create, update, and delete operations MUST be restricted solely to the authenticated, email-verified owner (`request.auth.uid == userId` or `resource.data.ownerId == request.auth.uid`).
2. **Relational Integrity for Locations**: When a `/shifts/{shiftId}` document specifies a non-empty `locationId`, that location document MUST exist in `/locations/{locationId}` and be owned by `request.auth.uid`.
3. **Immutable Identity & Audit Fields**: `uid` (on users), `ownerId` (on locations/shifts), `source` (on shifts), and `createdAt` MUST never change after creation.
4. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update MUST equal `request.time` (server timestamps).
5. **Terminal State Locking**: Once a shift's `paymentStatus` reaches `'cancelado'`, no subsequent updates are permitted.
6. **Strict Schema & Boundary Enforcement**: No unknown/shadow fields allowed (`keys().hasAll(...) && keys().hasOnly(...)` on create; `affectedKeys().hasOnly(...)` on update). All strings enforce explicit `.size()` bounds and regex patterns where applicable; all numeric values enforce realistic finite ranges (`durationHours > 0 && durationHours <= 48`, `value >= 0 && value <= 1000000`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Shift Create**: Anonymous caller tries to create `/shifts/s1` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Caller with `email_verified: false` tries to create `/shifts/s1` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: User A tries to create `/shifts/s1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Shadow / Ghost Field Injection**: User A creates `/users/userA` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Path ID Poisoning**: User A tries to write `/shifts/invalid$id!with*badchars` or a 200-char ID -> `PERMISSION_DENIED`.
6. **Orphaned Location Reference**: User A creates `/shifts/s1` referencing `locationId: "locOwnedByUserB"` -> `PERMISSION_DENIED`.
7. **Client-Forged Timestamp**: User A creates `/shifts/s1` with `createdAt: Timestamp(2020-01-01)` instead of `request.time` -> `PERMISSION_DENIED`.
8. **Cross-Tenant List Scraping**: User A runs an unscoped `list` query on `/shifts` (or queries `ownerId == "userB"`) -> `PERMISSION_DENIED`.
9. **Cross-Tenant PII Read**: User A attempts `get` on `/users/userB` -> `PERMISSION_DENIED`.
10. **Immutable Owner Mutation**: User A tries to update `/shifts/s1` to change `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
11. **Terminal State Bypass**: User A tries to update a shift whose `paymentStatus` is already `'cancelado'` -> `PERMISSION_DENIED`.
12. **Resource Exhaustion / Value Poisoning**: User A tries to update `/shifts/s1` `notes` with a 5,000-character string or negative `value: -500` -> `PERMISSION_DENIED`.
