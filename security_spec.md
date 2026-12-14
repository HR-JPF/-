# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Default Deny**: All unspecified paths under `/databases/{database}/documents` are denied for both reads and writes.
2. **Entity Isolation & RBAC**:
   - Only verified authenticated editors (`isBootstrapAdmin()` for `noor1saleh1@gmail.com` with `email_verified == true`, or a user registered in `/admins/{uid}`) may create, update, or delete organizational records.
   - `HR_TRM` admins may write only inside entity `TRM`; `HR_WTH` admins may write only inside entity `WTH`; `ADMIN_ALL` and the bootstrap admin may write across all entities.
   - Only the bootstrap admin may manage `/admins/{uid}` documents; self-assignment of roles is strictly forbidden.
3. **Master Gate**: A `/entities/{entityId}/positions/{positionId}` document cannot be created or updated unless the parent `/entities/{entityId}` document exists (`exists(...)` or `existsAfter(...)` for atomic batch creation).
4. **Immutable Audit Trail**: `/auditLogs/{logId}` documents are append-only (`allow update, delete: if false;`), require `actorUid == request.auth.uid`, and enforce `createdAt == request.time`.
5. **Temporal & Identity Integrity**: Every write enforces `updatedAt == request.time` (or `createdAt == request.time`) and `updatedBy == request.auth.uid` (or `createdBy`/`actorUid == request.auth.uid`).
6. **Strict Schema & Bounds**: Every document enforces `hasAll` + `hasOnly`, string `.size()` bounds, numeric range bounds on offsets, bounded `collapsedIds` array (`size() <= 100`), and regex `isValidId()` on all document IDs.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Anonymous user attempts `setDoc(/entities/TRM, ...)`.
2. **Email Spoofing**: Signed-in user with `email: "noor1saleh1@gmail.com"` and `email_verified: false` attempts to write `/entities/TRM`.
3. **Self-Assigned Admin Role**: Regular authenticated user attempts `setDoc(/admins/{theirUid}, { role: "ADMIN_ALL", ... })`.
4. **Cross-Entity HR Escalation**: `HR_TRM` user attempts to create/update a position under `/entities/WTH/positions/WTH-FAKE`.
5. **Shadow / Ghost Field Injection**: Admin attempts to write `/entities/TRM` with extra undeclared field `isSuperVerified: true`.
6. **ID Poisoning**: Admin attempts to create `/entities/TRM/positions/../../etc` or a 200-char ID.
7. **Orphaned Position Write**: Admin attempts to create `/entities/NONEXISTENT/positions/POS-1` without an existing parent entity.
8. **Actor UID Spoofing**: Admin attempts to write `/auditLogs/AUD-9999` with `actorUid: "another-uid"`.
9. **Audit Trail Tampering**: Admin attempts `updateDoc` or `deleteDoc` on `/auditLogs/AUD-0001`.
10. **Client Timestamp Forgery**: Admin attempts to write `/entities/TRM` with a backdated `updatedAt` != `request.time`.
11. **Denial-of-Wallet Oversized String**: Admin attempts to write a 5,000-character `jobTitle` into `/entities/TRM/positions/TRM-CEO`.
12. **Unbounded Array / Invalid Element Type**: Admin attempts to write `collapsedIds` with 150 items or `collapsedIds: [12345]`.
