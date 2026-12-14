import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialStoreState } from '../data/initialSpec.ts';
import {
  buildClonedPositionDraft,
  createDefaultDepartmentsByEntity,
  createDefaultJobTitles,
  getDepartmentReportingOptions,
  resolveAutoParentPositionId,
  resolvePositionDepartments,
} from './orgCatalogs.ts';

test('resolveAutoParentPositionId links to sub-department head, main department head, or CEO', () => {
  const initial = createInitialStoreState();
  const trmPositions = initial.positionsByEntity.TRM;
  const trmDepts = createDefaultDepartmentsByEntity().TRM;

  // Sub-department selected -> resolves to sub-department head (TRM-ACCOUNTING-HEAD)
  const subParent = resolveAutoParentPositionId({
    entityDepartments: trmDepts,
    positions: trmPositions,
    mainDepartment: 'الإدارة المالية',
    subDepartment: 'الحسابات',
  });
  assert.equal(subParent, 'TRM-ACCOUNTING-HEAD');

  // Main department selected (no sub) -> resolves to main department head (TRM-FINANCE)
  const mainParent = resolveAutoParentPositionId({
    entityDepartments: trmDepts,
    positions: trmPositions,
    mainDepartment: 'الإدارة المالية',
    subDepartment: '',
  });
  assert.equal(mainParent, 'TRM-FINANCE');

  // When editing the head of the main department itself -> resolves to executive CEO (not self)
  const headParent = resolveAutoParentPositionId({
    entityDepartments: trmDepts,
    positions: trmPositions,
    mainDepartment: 'الإدارة المالية',
    subDepartment: '',
    currentPositionId: 'TRM-FINANCE',
  });
  assert.equal(headParent, 'TRM-CEO');
});

test('getDepartmentReportingOptions shows department/leadership options only, excluding individual specialists', () => {
  const initial = createInitialStoreState();
  const trmPositions = initial.positionsByEntity.TRM;
  const trmDepts = createDefaultDepartmentsByEntity().TRM;

  const options = getDepartmentReportingOptions({
    entityDepartments: trmDepts,
    positions: trmPositions,
  });

  const ids = options.map((o) => o.positionId);
  assert.ok(ids.includes('TRM-CEO'));
  assert.ok(ids.includes('TRM-TRANSFORMATION'));
  assert.ok(ids.includes('TRM-FINANCE'));
  assert.ok(ids.includes('TRM-ACCOUNTING-HEAD'));
  // Individual leaf specialists must NOT clutter the reporting list
  assert.equal(ids.includes('TRM-ACCOUNTANT'), false);
  assert.equal(ids.includes('TRM-VOLUNTEER'), false);
  assert.equal(ids.includes('TRM-SUPPORT-1'), false);
});

test('buildClonedPositionDraft copies department, parent, and title with a new ID and vacant employee', () => {
  const initial = createInitialStoreState();
  const trmPositions = initial.positionsByEntity.TRM;
  const trmDepts = createDefaultDepartmentsByEntity().TRM;
  const source = trmPositions.find((p) => p.id === 'TRM-HR')!;

  const draft = buildClonedPositionDraft(source, trmPositions, trmDepts, 'TRM');
  assert.notEqual(draft.id, source.id);
  assert.ok(draft.id.startsWith('TRM-POS-'));
  assert.equal(draft.mainDepartment, 'الخدمات المشتركة');
  assert.equal(draft.jobTitle, source.jobTitle);
  assert.equal(draft.parentPositionId, source.parentPositionId);
  assert.equal(draft.personId, null);
  assert.equal(draft.employmentStatus, 'vacant');
});

test('resolvePositionDepartments maps legacy sub-department strings under their main parent', () => {
  const trmDepts = createDefaultDepartmentsByEntity().TRM;
  const resolved = resolvePositionDepartments(
    { department: 'مكتب الرئيس التنفيذي' },
    trmDepts
  );
  assert.equal(resolved.mainDepartment, 'الإدارة التنفيذية');
  assert.equal(resolved.subDepartment, 'مكتب الرئيس التنفيذي');

  const initial = createInitialStoreState();
  const titles = createDefaultJobTitles(initial.positionsByEntity);
  assert.ok(titles.length >= 20);
  assert.ok(titles.some((t) => t.title === 'الرئيس التنفيذي'));
});
