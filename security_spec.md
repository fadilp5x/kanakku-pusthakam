# SiteKhata Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every site document (`/sites/{siteOwnerUid}`) and every subcollection document (`workers`, `attendance`, `payments`) can only be read, listed, created, updated, or deleted by an authenticated, email-verified user whose `request.auth.uid == siteOwnerUid` AND whose document `ownerId == request.auth.uid`.
2. **Master Gate Relational Integrity**: No `worker`, `attendance`, or `payment` document may be created unless the parent `/sites/{siteOwnerUid}` document exists (`existsAfter(...)` to support atomic initial sync batches). No `attendance` or `payment` document may be created unless its referenced `workerId` exists in `/sites/{siteOwnerUid}/workers/{workerId}` (`existsAfter(...)`).
3. **Zero Duplicate Attendance Per Day**: Attendance document IDs must strictly equal `workerId + '_' + date`.
4. **Immutable Historical Fields**: `ownerId`, `id`, `workerId`, `date`, `wageSnapshot` (on attendance updates), `createdAt`, and `serverCreatedAt` cannot be modified after creation.
5. **Server Timestamp Integrity**: `serverCreatedAt` / `createdAt` must equal `request.time` on creation, and `serverUpdatedAt` / `updatedAt` must equal `request.time` on update.
6. **Whole-Integer Financial Constraints**: `dailyWage`, `wageSnapshot`, `extraAmount`, `earnedAmount`, and `amount` must be integers within safe bounds, with `amount > 0` for payments.
7. **Zero Shadow Fields & Bounded Strings**: All writes enforce `keys().hasAll(...) && keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on named action updates; every string has explicit `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: `auth = null` attempting `get` or `create` on `/sites/uid1/workers/w1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: `auth = { uid: 'uid1', token: { email_verified: false } }` writing to `/sites/uid1/workers/w1` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Identity Spoofing**: `uid2` creating a worker under `/sites/uid1/workers/w1` or setting `ownerId: 'uid1'` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: `uid1` creating a worker with an undeclared ghost field `{ isAdmin: true }` -> `PERMISSION_DENIED`.
5. **Path ID Poisoning**: `uid1` creating a worker with a 1.5KB junk document ID or invalid characters (`w1/../../etc`) -> `PERMISSION_DENIED`.
6. **Orphaned Attendance Write**: `uid1` creating an attendance record referencing a non-existent `workerId: 'w_ghost'` -> `PERMISSION_DENIED`.
7. **Duplicate-Bypass Attendance ID**: `uid1` creating an attendance doc at ID `arbitrary_id` instead of `w_raju_2026-12-03` -> `PERMISSION_DENIED`.
8. **Historical Wage Snapshot Tampering**: `uid1` updating an attendance doc to change `wageSnapshot` or `serverCreatedAt` -> `PERMISSION_DENIED`.
9. **Negative / Zero Payment Injection**: `uid1` creating a payment with `amount: -500` or `amount: 0` or `amount: 100.5` -> `PERMISSION_DENIED`.
10. **Client-Spoofed Timestamp**: `uid1` creating a payment with `serverCreatedAt` set to a forged past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: `uid1` updating worker `name` to a 5,000-character string or non-string boolean -> `PERMISSION_DENIED`.
12. **Blanket Cross-Tenant List Scraping**: `uid2` listing `/sites/uid1/payments` or `/sites` -> `PERMISSION_DENIED`.
