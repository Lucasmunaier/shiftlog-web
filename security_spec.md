# ShiftLog — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership Isolation (PII, Jobs, Financial Shifts)**: All `/users/{userId}`, `/jobs/{jobId}`, and `/shifts/{shiftId}` documents belong exclusively to the verified authenticated owner (`request.auth.uid == userId` or `resource.data.ownerId == request.auth.uid`).
2. **Relational Integrity for Job References**: Any non-empty `jobId` on `/shifts/{shiftId}` or `activeClockJobId` on `/users/{userId}` MUST reference an existing `/jobs/{jobId}` document owned by `request.auth.uid`.
3. **Immutable Identity & Source Fields**: `uid`, `email`, `ownerId`, `source`, and `createdAt` cannot be modified after creation.
4. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update MUST equal `request.time`.
5. **Exact Schema & Boundary Enforcement**: `keys().hasAll(...) && keys().hasOnly(...)` on create; action-scoped `affectedKeys().hasOnly(...)` on update; strict string sizes, regexes, and finite numeric bounds (`rawMinutes <= 2880`, `paidMinutes <= rawMinutes`, `hourlyRate >= 0`, `tips >= 0`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Shift Create**: Anonymous caller writes `/shifts/s1` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Caller with `email_verified: false` writes `/jobs/j1` -> `PERMISSION_DENIED`.
3. **Identity Spoofing**: User A creates `/shifts/s1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: User A creates `/users/userA` with extra `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Path ID Poisoning**: User A writes `/jobs/bad$id!` -> `PERMISSION_DENIED`.
6. **Orphaned Cross-Tenant Job Reference**: User A creates `/shifts/s1` with `jobId: "jobOwnedByUserB"` -> `PERMISSION_DENIED`.
7. **Forged CreatedAt Timestamp**: User A creates `/shifts/s1` with client timestamp -> `PERMISSION_DENIED`.
8. **Cross-Tenant List Scraping**: User A lists `/shifts` without `ownerId == request.auth.uid` -> `PERMISSION_DENIED`.
9. **Cross-Tenant PII Read**: User A reads `/users/userB` -> `PERMISSION_DENIED`.
10. **Immutable Owner/Source Mutation**: User A updates `/shifts/s1` changing `ownerId` or `source` -> `PERMISSION_DENIED`.
11. **Invalid PaidMinutes Inflation**: User A writes `paidMinutes: 9999` exceeding `rawMinutes` -> `PERMISSION_DENIED`.
12. **Negative Compensation Poisoning**: User A updates `/shifts/s1` with `tips: -100` or `hourlyRate: -20` -> `PERMISSION_DENIED`.
