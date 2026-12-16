import test from 'node:test';
import assert from 'node:assert/strict';
import { DepartmentRecord, PositionRecord } from '../types/org';
import {
  buildSubordinateDraft,
  computeHierarchyMap,
  getPositionsAtLevel,
  isDescendantOrSelf,
  matchesLevelFilter,
  ORG_LEVELS,
  ORG_LEVEL_META,
  sortPositionsTopDown,
} from './orgHierarchy';

const sampleDepts: DepartmentRecord[] = [
  {
    id: 'TRM-DEPT-EXEC',
    entityId: 'TRM',
    name: 'الإدارة التنفيذية',
    level: 'main',
    parentDepartmentId: null,
    headPositionId: 'TRM-CEO',
    sortOrder: 0,
  },
  {
    id: 'TRM-DEPT-BENEFICIARY',
    entityId: 'TRM',
    name: 'تجربة المستفيدين',
    level: 'main',
    parentDepartmentId: null,
    headPositionId: 'TRM-BENEFICIARY',
    sortOrder: 1,
  },
];

function makePos(partial: Partial<PositionRecord> & { id: string; jobTitle: string }): PositionRecord {
  return {
    entityId: 'TRM',
    personId: null,
    employeeName: null,
    department: 'الإدارة التنفيذية',
    parentPositionId: null,
    employmentStatus: 'active',
    assignmentType: 'permanent',
    sourceStatus: 'confirmed',
    archived: false,
    ...partial,
  };
}

test('computeHierarchyMap computes depths 1 through 6 and preserves top-down DFS sort order', () => {
  // Deliberately scrambled input order (L6 first, L1 last)
  const positions: PositionRecord[] = [
    makePos({ id: 'L6-NODE', jobTitle: 'مساعد ميداني', parentPositionId: 'L5-NODE' }),
    makePos({ id: 'L4-NODE', jobTitle: 'أخصائي بحث اجتماعي', parentPositionId: 'L3-NODE' }),
    makePos({ id: 'L2-B', jobTitle: 'المدير المالي', parentPositionId: 'L1-CEO' }),
    makePos({ id: 'L5-NODE', jobTitle: 'منسق وحدة البحث', parentPositionId: 'L4-NODE' }),
    makePos({ id: 'L3-NODE', jobTitle: 'مدير تجربة المستفيدين', parentPositionId: 'L2-A' }),
    makePos({ id: 'L2-A', jobTitle: 'مساعد الرئيس التنفيذي', parentPositionId: 'L1-CEO' }),
    makePos({ id: 'L1-CEO', jobTitle: 'الرئيس التنفيذي', parentPositionId: null }),
  ];

  const map = computeHierarchyMap(positions);

  assert.equal(map.get('L1-CEO')?.effectiveLevel, 1);
  assert.equal(map.get('L2-A')?.effectiveLevel, 2);
  assert.equal(map.get('L2-B')?.effectiveLevel, 2);
  assert.equal(map.get('L3-NODE')?.effectiveLevel, 3);
  assert.equal(map.get('L4-NODE')?.effectiveLevel, 4);
  assert.equal(map.get('L5-NODE')?.effectiveLevel, 5);
  assert.equal(map.get('L6-NODE')?.effectiveLevel, 6);

  assert.deepEqual(map.get('L6-NODE')?.ancestorIds, [
    'L1-CEO',
    'L2-A',
    'L3-NODE',
    'L4-NODE',
    'L5-NODE',
  ]);

  const sorted = sortPositionsTopDown(positions, map);
  assert.equal(sorted[0].id, 'L1-CEO');
  // L3-NODE must appear right after its parent L2-A and before L4->L5->L6
  const idxL2A = sorted.findIndex((p) => p.id === 'L2-A');
  const idxL3 = sorted.findIndex((p) => p.id === 'L3-NODE');
  const idxL4 = sorted.findIndex((p) => p.id === 'L4-NODE');
  const idxL5 = sorted.findIndex((p) => p.id === 'L5-NODE');
  const idxL6 = sorted.findIndex((p) => p.id === 'L6-NODE');
  assert.ok(idxL2A < idxL3 && idxL3 < idxL4 && idxL4 < idxL5 && idxL5 < idxL6);
});

test('isDescendantOrSelf and getPositionsAtLevel scope cascading drill-down accurately', () => {
  const positions: PositionRecord[] = [
    makePos({ id: 'CEO', jobTitle: 'الرئيس التنفيذي', parentPositionId: null }),
    makePos({ id: 'ASST', jobTitle: 'مساعد الرئيس التنفيذي', parentPositionId: 'CEO' }),
    makePos({ id: 'TRANS', jobTitle: 'مكتب التحول المؤسسي', parentPositionId: 'CEO' }),
    makePos({ id: 'BEN', jobTitle: 'تجربة المستفيدين', parentPositionId: 'ASST' }),
    makePos({ id: 'COMM', jobTitle: 'التواصل المؤسسي', parentPositionId: 'TRANS' }),
    makePos({ id: 'SOC', jobTitle: 'البحث الاجتماعي', parentPositionId: 'BEN' }),
  ];

  const map = computeHierarchyMap(positions);

  assert.equal(isDescendantOrSelf('SOC', 'ASST', map), true);
  assert.equal(isDescendantOrSelf('SOC', 'TRANS', map), false);
  assert.equal(isDescendantOrSelf('ASST', 'ASST', map), true);

  const l3UnderAsst = getPositionsAtLevel(positions, map, 3, 'ASST');
  assert.deepEqual(
    l3UnderAsst.map((p) => p.id),
    ['BEN']
  );

  const l3UnderTrans = getPositionsAtLevel(positions, map, 3, 'TRANS');
  assert.deepEqual(
    l3UnderTrans.map((p) => p.id),
    ['COMM']
  );

  assert.equal(matchesLevelFilter('SOC', 4, map), true);
  assert.equal(matchesLevelFilter('SOC', 3, map), false);
  assert.equal(matchesLevelFilter('SOC', 'ALL', map), true);
});

test('buildSubordinateDraft links directly under clicked card and increments orgLevel up to 6', () => {
  const positions: PositionRecord[] = [
    makePos({ id: 'CEO', jobTitle: 'الرئيس التنفيذي', parentPositionId: null }),
    makePos({
      id: 'L5',
      jobTitle: 'منسق وحدة',
      department: 'تجربة المستفيدين',
      mainDepartment: 'تجربة المستفيدين',
      parentPositionId: 'CEO',
      orgLevel: 5,
    }),
  ];
  const map = computeHierarchyMap(positions);

  const draft = buildSubordinateDraft({
    parent: positions[1],
    allEntityPositions: positions,
    entityDepartments: sampleDepts,
    entityId: 'TRM',
    hierarchyMap: map,
  });

  assert.equal(draft.parentPositionId, 'L5');
  assert.equal(draft.orgLevel, 6);
  assert.equal(draft.mainDepartment, 'تجربة المستفيدين');
  assert.equal(draft.personId, null);
  assert.equal(draft.employmentStatus, 'vacant');
  assert.equal(ORG_LEVELS.length, 6);
  assert.equal(ORG_LEVEL_META[2].colorName, 'موف');
  assert.equal(ORG_LEVEL_META[3].colorName, 'زيتي');
  assert.equal(ORG_LEVEL_META[4].colorName, 'أبيض');
});
