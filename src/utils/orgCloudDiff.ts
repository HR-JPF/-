import { CardOffset, DepartmentRecord, PositionRecord } from '../types/org';
import { clampOffset, clampSortOrder } from './firestoreSanitizers';
import { normalizeConnectorSide } from './orgConnectors';

export interface CloudPositionSignature {
  id: string;
  signature: string;
}

/**
 * Produces a stable comparison key for a position + its canvas offset so cloud saves
 * only transmit documents that actually changed instead of rewriting the entire org chart.
 */
export function serializePositionForDiff(
  pos: PositionRecord,
  offset: CardOffset | undefined
): string {
  return JSON.stringify({
    id: pos.id,
    entityId: pos.entityId,
    personId: pos.personId || '',
    employeeName: (pos.employeeName || '').trim(),
    jobTitle: (pos.jobTitle || '').trim(),
    department: (pos.department || '').trim(),
    mainDepartment: (pos.mainDepartment || '').trim(),
    subDepartment: (pos.subDepartment || '').trim(),
    employmentAffiliation: (pos.employmentAffiliation || '').trim(),
    orgLevel: typeof pos.orgLevel === 'number' ? Math.round(pos.orgLevel) : 0,
    connectorSide: normalizeConnectorSide(pos.connectorSide),
    parentPositionId: pos.parentPositionId || '',
    employmentStatus: pos.employmentStatus,
    assignmentType: pos.assignmentType || 'permanent',
    sourceStatus: pos.sourceStatus || 'needs_confirmation',
    notes: (pos.notes || '').trim(),
    archived: Boolean(pos.archived),
    offsetX: clampOffset(offset?.x),
    offsetY: clampOffset(offset?.y),
  });
}

export function serializeDepartmentForDiff(dept: DepartmentRecord): string {
  return JSON.stringify({
    id: dept.id,
    entityId: dept.entityId,
    name: (dept.name || '').trim(),
    level: dept.level === 'sub' ? 'sub' : 'main',
    parentDepartmentId: dept.parentDepartmentId || '',
    headPositionId: dept.headPositionId || '',
    sortOrder: clampSortOrder(dept.sortOrder),
  });
}

export interface TreeSaveDiffResult {
  positionsToUpsert: PositionRecord[];
  positionIdsToDelete: string[];
  departmentsToUpsert: DepartmentRecord[];
  departmentIdsToDelete: string[];
  totalOperations: number;
}

/**
 * Computes the minimal delta between local entity state and the last synced cloud snapshot.
 * If the cloud snapshot is empty (first-time seed), all current items are included.
 */
export function computeTreeSaveDiff(params: {
  positions: PositionRecord[];
  offsets: Record<string, CardOffset>;
  departments: DepartmentRecord[];
  cloudPositionSignatures: Map<string, string>;
  cloudDepartmentSignatures: Map<string, string>;
}): TreeSaveDiffResult {
  const {
    positions,
    offsets,
    departments,
    cloudPositionSignatures,
    cloudDepartmentSignatures,
  } = params;

  const isFirstPosSeed = cloudPositionSignatures.size === 0;
  const isFirstDeptSeed = cloudDepartmentSignatures.size === 0;

  const currentPosIds = new Set<string>();
  const positionsToUpsert: PositionRecord[] = [];
  positions.forEach((pos) => {
    currentPosIds.add(pos.id);
    const nextSig = serializePositionForDiff(pos, offsets[pos.id]);
    const prevSig = cloudPositionSignatures.get(pos.id);
    if (isFirstPosSeed || prevSig !== nextSig) {
      positionsToUpsert.push(pos);
    }
  });

  const positionIdsToDelete: string[] = [];
  cloudPositionSignatures.forEach((_sig, oldId) => {
    if (!currentPosIds.has(oldId)) {
      positionIdsToDelete.push(oldId);
    }
  });

  const currentDeptIds = new Set<string>();
  const departmentsToUpsert: DepartmentRecord[] = [];
  departments.forEach((dept) => {
    currentDeptIds.add(dept.id);
    const nextSig = serializeDepartmentForDiff(dept);
    const prevSig = cloudDepartmentSignatures.get(dept.id);
    if (isFirstDeptSeed || prevSig !== nextSig) {
      departmentsToUpsert.push(dept);
    }
  });

  const departmentIdsToDelete: string[] = [];
  cloudDepartmentSignatures.forEach((_sig, oldId) => {
    if (!currentDeptIds.has(oldId)) {
      departmentIdsToDelete.push(oldId);
    }
  });

  return {
    positionsToUpsert,
    positionIdsToDelete,
    departmentsToUpsert,
    departmentIdsToDelete,
    totalOperations:
      positionsToUpsert.length +
      positionIdsToDelete.length +
      departmentsToUpsert.length +
      departmentIdsToDelete.length,
  };
}
