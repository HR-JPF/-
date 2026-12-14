import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  buildAuditLogPayload,
  buildDepartmentPayload,
  buildEntityPayload,
  buildJobTitlePayload,
  buildPersonPayload,
  buildPositionPayload,
  clampOffset,
  hydrateDepartmentFromFirestore,
  hydrateJobTitleFromFirestore,
  hydratePositionFromFirestore,
  isValidDocumentId,
} from './src/utils/firestoreSanitizers.ts';

const rulesSource = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('firestore.rules enforces all mandatory schema and integrity pillars', () => {
  // Pillar 0: Default Deny
  assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  // Pillar 1: Known entity whitelist & locked admins table
  assert.match(rulesSource, /entityId in \['TRM', 'WTH', 'GRS'\]/);
  assert.match(rulesSource, /match \/admins\/\{uid\}\s*\{\s*allow read, write: if false;/);
  // Pillar 2: Strict hasAll / hasOnly schema enforcement + departments & jobTitles tables
  assert.match(rulesSource, /data\.keys\(\)\.hasAll/);
  assert.match(rulesSource, /data\.keys\(\)\.hasOnly/);
  assert.match(rulesSource, /match \/departments\/\{deptId\}/);
  assert.match(rulesSource, /match \/jobTitles\/\{titleId\}/);
  // Pillar 3: Immutable auditLogs & append-only persons
  assert.match(rulesSource, /match \/auditLogs\/\{logId\}[\s\S]*allow update: if false;\s*allow delete: if false;/);
  // Pillar 4: Master Gate with existsAfter on create and exists on update/delete
  assert.match(rulesSource, /existsAfter\(\/databases\/\$\(database\)\/documents\/entities\/\$\(entityId\)\)/);
  assert.match(rulesSource, /exists\(\/databases\/\$\(database\)\/documents\/entities\/\$\(entityId\)\)/);
  // Pillar 5: Public query trust via existing().isPublic == true
  assert.match(rulesSource, /allow list: if existing\(\)\.isPublic == true;/);
  // Pillar 6: Temporal integrity via request.time
  assert.match(rulesSource, /data\.updatedAt == request\.time/);
  assert.match(rulesSource, /data\.createdAt == request\.time/);
});

test('Dirty Dozen payload sanitizers reject/normalize adversarial inputs', () => {
  const sentinel = { __type: 'serverTimestamp' };

  // 1. Offset poisoning (NaN / Infinity / >10000 / <-10000)
  assert.equal(clampOffset(Number.NaN), 0);
  assert.equal(clampOffset(Number.POSITIVE_INFINITY), 0);
  assert.equal(clampOffset(999999), 10000);
  assert.equal(clampOffset(-999999), -10000);

  // 2. Oversized fields & invalid enums on Position (including mainDepartment & subDepartment)
  const posPayload = buildPositionPayload(
    {
      id: 'TRM-NEW-1',
      entityId: 'TRM',
      personId: '../evil-id',
      employeeName: 'أ'.repeat(250),
      jobTitle: 'م'.repeat(300),
      department: 'إ'.repeat(200),
      mainDepartment: 'ر'.repeat(200),
      subDepartment: 'ف'.repeat(200),
      parentPositionId: 'bad/path',
      employmentStatus: 'hacked' as never,
      assignmentType: 'invalid' as never,
      sourceStatus: 'fake' as never,
      notes: 'ن'.repeat(1000),
      archived: false,
    },
    'TRM',
    { x: 50000, y: -25000 },
    'uid-123',
    sentinel
  );

  assert.equal(posPayload.personId, '');
  assert.equal(posPayload.parentPositionId, '');
  assert.equal(posPayload.employeeName.length, 120);
  assert.equal(posPayload.jobTitle.length, 160);
  assert.equal(posPayload.department.length, 120);
  assert.equal(posPayload.mainDepartment.length, 120);
  assert.equal(posPayload.subDepartment.length, 120);
  assert.equal(posPayload.notes.length, 600);
  assert.equal(posPayload.employmentStatus, 'unconfirmed');
  assert.equal(posPayload.assignmentType, 'permanent');
  assert.equal(posPayload.sourceStatus, 'needs_confirmation');
  assert.equal(posPayload.offsetX, 10000);
  assert.equal(posPayload.offsetY, -10000);
  assert.equal(posPayload.isPublic, true);

  // 3. Path traversal ID validation
  assert.equal(isValidDocumentId('../admin'), false);
  assert.equal(isValidDocumentId('TRM-CEO'), true);

  // 4. Entity collapsedIds bounded to <= 100 unique IDs & rogue entity rejected
  const manyIds = Array.from({ length: 150 }, (_, i) => `TRM-${i}`);
  const entityPayload = buildEntityPayload(
    { id: 'TRM', name: 'جمعية ترميم للتنمية', description: 'وصف'.repeat(300) },
    manyIds,
    'uid-123',
    sentinel
  );
  assert.equal(entityPayload.collapsedIds.length, 100);
  assert.equal(entityPayload.description.length, 500);
  assert.throws(() =>
    buildEntityPayload({ id: 'ROGUE' as never, name: 'Test' }, [], 'uid-123', sentinel)
  );

  // 5. Department & JobTitle payload sanitizers + hydration
  const deptPayload = buildDepartmentPayload(
    {
      id: 'TRM-SUB-NEW',
      entityId: 'TRM',
      name: '  قسم المشتريات  ',
      level: 'sub',
      parentDepartmentId: 'TRM-DEPT-FINANCE',
      headPositionId: '../bad',
      sortOrder: 999999,
    },
    'TRM',
    'uid-123',
    sentinel
  );
  assert.equal(deptPayload.name, 'قسم المشتريات');
  assert.equal(deptPayload.headPositionId, '');
  assert.equal(deptPayload.sortOrder, 10000);
  assert.equal(deptPayload.isPublic, true);

  const hydratedDept = hydrateDepartmentFromFirestore(
    deptPayload as unknown as Record<string, unknown>,
    'TRM'
  );
  assert.ok(hydratedDept);
  assert.equal(hydratedDept?.parentDepartmentId, 'TRM-DEPT-FINANCE');
  assert.equal(hydratedDept?.headPositionId, null);

  const jtPayload = buildJobTitlePayload(
    { id: 'JT-001', title: '  مدير مشاريع  ' },
    'uid-123',
    sentinel
  );
  assert.equal(jtPayload.title, 'مدير مشاريع');
  assert.equal(jtPayload.isPublic, true);
  const hydratedJt = hydrateJobTitleFromFirestore(
    jtPayload as unknown as Record<string, unknown>
  );
  assert.deepEqual(hydratedJt, { id: 'JT-001', title: 'مدير مشاريع' });

  // 6. Person & AuditLog payload limits
  const personPayload = buildPersonPayload(
    { id: 'PER-001', fullName: '  أحمد محمد  ' },
    'uid-123',
    sentinel
  );
  assert.equal(personPayload.fullName, 'أحمد محمد');
  assert.equal(personPayload.isPublic, true);

  const auditPayload = buildAuditLogPayload(
    {
      id: 'AUD-100',
      timestamp: '2026-12-13 10:00',
      user: 'مدير النظام',
      entityId: 'TRM',
      operation: 'حفظ تعديلات الشجرة',
      targetId: 'TRM',
      reason: 'اعتماد الهيكل',
      before: { huge: 'x'.repeat(5000) },
      after: { ok: true },
    },
    'uid-123',
    sentinel
  );
  assert.ok(auditPayload.beforeSummary.length <= 2000);
  assert.equal(auditPayload.actorUid, 'uid-123');
  assert.equal(auditPayload.isPublic, true);

  // 7. Hydration round-trip preserves empty strings as null & extracts non-zero offsets + main/sub dept
  const hydrated = hydratePositionFromFirestore(
    {
      ...posPayload,
      personId: '',
      parentPositionId: '',
      mainDepartment: 'الإدارة المالية',
      subDepartment: 'الحسابات',
      offsetX: 120,
      offsetY: -40,
    },
    'TRM'
  );
  assert.equal(hydrated.position.personId, null);
  assert.equal(hydrated.position.parentPositionId, null);
  assert.equal(hydrated.position.mainDepartment, 'الإدارة المالية');
  assert.equal(hydrated.position.subDepartment, 'الحسابات');
  assert.deepEqual(hydrated.offset, { x: 120, y: -40 });
});
