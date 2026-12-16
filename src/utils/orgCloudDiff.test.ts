import test from 'node:test';
import assert from 'node:assert/strict';
import { DepartmentRecord, PositionRecord } from '../types/org';
import {
  computeTreeSaveDiff,
  serializeDepartmentForDiff,
  serializePositionForDiff,
} from './orgCloudDiff';

const basePos: PositionRecord = {
  id: 'TRM-CEO',
  entityId: 'TRM',
  personId: 'PER-001',
  employeeName: 'أحمد العلي',
  jobTitle: 'الرئيس التنفيذي',
  department: 'الإدارة التنفيذية',
  mainDepartment: 'الإدارة التنفيذية',
  subDepartment: '',
  employmentAffiliation: 'الجمعية',
  orgLevel: 1,
  connectorSide: 'bottom',
  parentPositionId: null,
  employmentStatus: 'active',
  assignmentType: 'permanent',
  sourceStatus: 'confirmed',
  notes: '',
  archived: false,
};

const childPos: PositionRecord = {
  ...basePos,
  id: 'TRM-SEC',
  jobTitle: 'أمين سر',
  parentPositionId: 'TRM-CEO',
  orgLevel: 2,
};

const deptA: DepartmentRecord = {
  id: 'TRM-DEPT-EXEC',
  entityId: 'TRM',
  name: 'الإدارة التنفيذية',
  level: 'main',
  parentDepartmentId: null,
  headPositionId: 'TRM-CEO',
  sortOrder: 0,
};

test('computeTreeSaveDiff only upserts the single changed position instead of all positions', () => {
  const cloudPosMap = new Map<string, string>([
    [basePos.id, serializePositionForDiff(basePos, undefined)],
    [childPos.id, serializePositionForDiff(childPos, undefined)],
  ]);
  const cloudDeptMap = new Map<string, string>([
    [deptA.id, serializeDepartmentForDiff(deptA)],
  ]);

  const modifiedChild: PositionRecord = {
    ...childPos,
    connectorSide: 'left',
  };

  const diff = computeTreeSaveDiff({
    positions: [basePos, modifiedChild],
    offsets: {},
    departments: [deptA],
    cloudPositionSignatures: cloudPosMap,
    cloudDepartmentSignatures: cloudDeptMap,
  });

  assert.equal(diff.positionsToUpsert.length, 1);
  assert.equal(diff.positionsToUpsert[0].id, 'TRM-SEC');
  assert.equal(diff.positionIdsToDelete.length, 0);
  assert.equal(diff.departmentsToUpsert.length, 0);
  assert.equal(diff.totalOperations, 1);
});

test('computeTreeSaveDiff detects offset moves and deletions cleanly', () => {
  const cloudPosMap = new Map<string, string>([
    [basePos.id, serializePositionForDiff(basePos, undefined)],
    [childPos.id, serializePositionForDiff(childPos, undefined)],
  ]);
  const cloudDeptMap = new Map<string, string>([
    [deptA.id, serializeDepartmentForDiff(deptA)],
  ]);

  const diff = computeTreeSaveDiff({
    positions: [basePos],
    offsets: { 'TRM-CEO': { x: 40, y: -12 } },
    departments: [deptA],
    cloudPositionSignatures: cloudPosMap,
    cloudDepartmentSignatures: cloudDeptMap,
  });

  assert.deepEqual(
    diff.positionsToUpsert.map((p) => p.id),
    ['TRM-CEO']
  );
  assert.deepEqual(diff.positionIdsToDelete, ['TRM-SEC']);
  assert.equal(diff.totalOperations, 2);
});

test('computeTreeSaveDiff seeds all records when cloud snapshot is empty', () => {
  const diff = computeTreeSaveDiff({
    positions: [basePos, childPos],
    offsets: {},
    departments: [deptA],
    cloudPositionSignatures: new Map(),
    cloudDepartmentSignatures: new Map(),
  });

  assert.equal(diff.positionsToUpsert.length, 2);
  assert.equal(diff.departmentsToUpsert.length, 1);
  assert.equal(diff.totalOperations, 3);
});
