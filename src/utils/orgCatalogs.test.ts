import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialStoreState } from '../data/initialSpec.ts';
import {
  buildClonedPositionDraft,
  computeAffiliationBreakdown,
  createDefaultAffiliations,
  createDefaultDepartmentsByEntity,
  createDefaultJobTitles,
  getDepartmentReportingOptions,
  matchesAffiliationFilter,
  resolveAutoParentPositionId,
  resolvePositionDepartments,
  UNASSIGNED_AFFILIATION,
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

test('buildClonedPositionDraft copies department, parent, title, and affiliation with a new ID and vacant employee', () => {
  const initial = createInitialStoreState();
  const trmPositions = initial.positionsByEntity.TRM;
  const trmDepts = createDefaultDepartmentsByEntity().TRM;
  const source = { ...trmPositions.find((p) => p.id === 'TRM-HR')!, employmentAffiliation: 'تمهير' };

  const draft = buildClonedPositionDraft(source, trmPositions, trmDepts, 'TRM');
  assert.notEqual(draft.id, source.id);
  assert.ok(draft.id.startsWith('TRM-POS-'));
  assert.equal(draft.mainDepartment, 'الخدمات المشتركة');
  assert.equal(draft.jobTitle, source.jobTitle);
  assert.equal(draft.parentPositionId, source.parentPositionId);
  assert.equal(draft.employmentAffiliation, 'تمهير');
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

test('computeAffiliationBreakdown counts active positions across all 6 affiliations and preserves total sum invariant', () => {
  const affiliations = createDefaultAffiliations();
  assert.deepEqual(
    affiliations.map((a) => a.name),
    ['الجمعية', 'وثر', 'غراس', 'تمهير', 'تضافر', 'تدريب تعاوني']
  );

  const samplePositions = [
    { archived: false, employmentAffiliation: 'الجمعية' },
    { archived: false, employmentAffiliation: 'الجمعية' },
    { archived: false, employmentAffiliation: 'وثر' },
    { archived: false, employmentAffiliation: 'تمهير' },
    { archived: false, employmentAffiliation: 'تدريب تعاوني' },
    { archived: false, employmentAffiliation: '' },
    { archived: false, employmentAffiliation: undefined },
    { archived: true, employmentAffiliation: 'تمهير' }, // archived must be excluded
  ];

  const breakdown = computeAffiliationBreakdown(samplePositions, affiliations);
  assert.equal(breakdown.totalScoped, 7);
  assert.equal(breakdown.assignedCount, 5);
  assert.equal(breakdown.unassignedCount, 2);

  const byKey = Object.fromEntries(breakdown.items.map((item) => [item.key, item.count]));
  assert.equal(byKey['الجمعية'], 2);
  assert.equal(byKey['وثر'], 1);
  assert.equal(byKey['غراس'], 0);
  assert.equal(byKey['تمهير'], 1);
  assert.equal(byKey['تضافر'], 0);
  assert.equal(byKey['تدريب تعاوني'], 1);
  assert.equal(byKey[UNASSIGNED_AFFILIATION], 2);

  const sumOfItems = breakdown.items.reduce((acc, item) => acc + item.count, 0);
  assert.equal(sumOfItems, breakdown.totalScoped);
});

test('matchesAffiliationFilter filters by ALL, specific affiliation, or UNASSIGNED_AFFILIATION', () => {
  const tamheer = { employmentAffiliation: 'تمهير' };
  const unassigned = { employmentAffiliation: '' };

  assert.equal(matchesAffiliationFilter(tamheer, 'ALL'), true);
  assert.equal(matchesAffiliationFilter(unassigned, 'ALL'), true);
  assert.equal(matchesAffiliationFilter(tamheer, 'تمهير'), true);
  assert.equal(matchesAffiliationFilter(tamheer, 'الجمعية'), false);
  assert.equal(matchesAffiliationFilter(unassigned, 'تمهير'), false);
  assert.equal(matchesAffiliationFilter(unassigned, UNASSIGNED_AFFILIATION), true);
  assert.equal(matchesAffiliationFilter(tamheer, UNASSIGNED_AFFILIATION), false);
});
