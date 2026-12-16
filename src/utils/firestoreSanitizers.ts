import {
  AffiliationRecord,
  AssignmentType,
  AuditLogEntry,
  CardOffset,
  ConnectorSide,
  DepartmentRecord,
  EmploymentStatus,
  EntityDefinition,
  EntityId,
  JobTitleRecord,
  OrgLevel,
  PersonRecord,
  PositionRecord,
  SourceStatus,
} from '../types/org';
import { normalizeConnectorSide } from './orgConnectors';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const KNOWN_ENTITIES: ReadonlySet<string> = new Set(['TRM', 'WTH', 'GRS']);
const VALID_EMPLOYMENT_STATUSES: ReadonlySet<string> = new Set([
  'active',
  'acting',
  'vacant',
  'unconfirmed',
  'temporarily_suspended',
]);
const VALID_ASSIGNMENT_TYPES: ReadonlySet<string> = new Set([
  'permanent',
  'acting',
  'delegated',
  'temporary',
]);
const VALID_SOURCE_STATUSES: ReadonlySet<string> = new Set([
  'confirmed',
  'needs_confirmation',
  'not_provided',
]);

export function clampOffset(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(-10000, Math.min(10000, Math.round(value)));
}

export function clampSortOrder(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(10000, Math.round(value)));
}

export function truncateString(value: string | null | undefined, maxLen: number): string {
  if (!value) return '';
  const trimmed = String(value).trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

export function isValidDocumentId(id: string, maxLen = 64): boolean {
  return (
    typeof id === 'string' &&
    id.length >= 2 &&
    id.length <= maxLen &&
    SAFE_ID_REGEX.test(id)
  );
}

export function sanitizeDocumentId(raw: string, prefix: string, maxLen = 64): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, maxLen);
  if (cleaned.length >= 2 && SAFE_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${suffix}`.slice(0, maxLen);
}

export function serializeSummary(value: unknown, maxLen = 2000): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return truncateString(value, maxLen);
  try {
    const json = JSON.stringify(value);
    return json.length > maxLen ? json.slice(0, maxLen) : json;
  } catch {
    return '';
  }
}

export function parseSummary(raw: unknown): unknown {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export interface FirestoreEntityPayload {
  id: EntityId;
  name: string;
  description: string;
  collapsedIds: string[];
  isPublic: true;
  updatedAt: unknown;
  updatedBy: string;
}

export function buildEntityPayload(
  entity: EntityDefinition,
  collapsedIds: string[],
  uid: string,
  timestampSentinel: unknown
): FirestoreEntityPayload {
  if (!KNOWN_ENTITIES.has(entity.id)) {
    throw new Error(`Invalid entity ID: ${entity.id}`);
  }
  const cleanName = truncateString(entity.name, 120);
  if (!cleanName) {
    throw new Error('Entity name is required');
  }
  const boundedCollapsed = Array.from(
    new Set(
      (collapsedIds || [])
        .filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 64)
    )
  ).slice(0, 100);

  return {
    id: entity.id,
    name: cleanName,
    description: truncateString(entity.description || '', 500),
    collapsedIds: boundedCollapsed,
    isPublic: true,
    updatedAt: timestampSentinel,
    updatedBy: truncateString(uid, 128) || 'ADMIN_ALL',
  };
}

export interface FirestoreDepartmentPayload {
  id: string;
  entityId: EntityId;
  name: string;
  level: 'main' | 'sub';
  parentDepartmentId: string;
  headPositionId: string;
  sortOrder: number;
  isPublic: true;
  updatedAt: unknown;
  updatedBy: string;
}

export function buildDepartmentPayload(
  dept: DepartmentRecord,
  entityId: EntityId,
  uid: string,
  timestampSentinel: unknown
): FirestoreDepartmentPayload {
  if (!KNOWN_ENTITIES.has(entityId)) {
    throw new Error(`Invalid entity ID: ${entityId}`);
  }
  const cleanId = sanitizeDocumentId(dept.id, `${entityId}-DEPT`, 64);
  const cleanName = truncateString(dept.name, 120);
  if (!cleanName) {
    throw new Error('Department name is required');
  }
  const level: 'main' | 'sub' = dept.level === 'sub' ? 'sub' : 'main';
  const cleanParentDeptId =
    level === 'sub' && dept.parentDepartmentId && isValidDocumentId(dept.parentDepartmentId, 64)
      ? dept.parentDepartmentId
      : '';
  const cleanHeadPosId =
    dept.headPositionId && isValidDocumentId(dept.headPositionId, 64)
      ? dept.headPositionId
      : '';

  return {
    id: cleanId,
    entityId,
    name: cleanName,
    level,
    parentDepartmentId: cleanParentDeptId,
    headPositionId: cleanHeadPosId,
    sortOrder: clampSortOrder(dept.sortOrder),
    isPublic: true,
    updatedAt: timestampSentinel,
    updatedBy: truncateString(uid, 128) || 'ADMIN_ALL',
  };
}

export function hydrateDepartmentFromFirestore(
  data: Record<string, unknown>,
  fallbackEntityId: EntityId
): DepartmentRecord | null {
  const id = typeof data.id === 'string' ? data.id.trim() : '';
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (!id || !name) return null;

  const entityId = (
    typeof data.entityId === 'string' && KNOWN_ENTITIES.has(data.entityId)
      ? data.entityId
      : fallbackEntityId
  ) as EntityId;

  const level: 'main' | 'sub' = data.level === 'sub' ? 'sub' : 'main';
  const parentDepartmentId =
    level === 'sub' &&
    typeof data.parentDepartmentId === 'string' &&
    data.parentDepartmentId.trim()
      ? data.parentDepartmentId.trim()
      : null;
  const headPositionId =
    typeof data.headPositionId === 'string' && data.headPositionId.trim()
      ? data.headPositionId.trim()
      : null;
  const sortOrder =
    typeof data.sortOrder === 'number' && Number.isFinite(data.sortOrder)
      ? data.sortOrder
      : 0;

  return {
    id,
    entityId,
    name,
    level,
    parentDepartmentId,
    headPositionId,
    sortOrder,
  };
}

export interface FirestoreJobTitlePayload {
  id: string;
  title: string;
  isPublic: true;
  createdAt: unknown;
  createdBy: string;
}

export function buildJobTitlePayload(
  jobTitle: JobTitleRecord,
  uid: string,
  timestampSentinel: unknown
): FirestoreJobTitlePayload {
  const cleanId = sanitizeDocumentId(jobTitle.id, 'JT', 64);
  const cleanTitle = truncateString(jobTitle.title, 160);
  if (!cleanTitle) {
    throw new Error('Job title is required');
  }
  return {
    id: cleanId,
    title: cleanTitle,
    isPublic: true,
    createdAt: timestampSentinel,
    createdBy: truncateString(uid, 128) || 'ADMIN_ALL',
  };
}

export function hydrateJobTitleFromFirestore(
  data: Record<string, unknown>,
  docId?: string
): JobTitleRecord | null {
  const id = typeof data.id === 'string' && data.id.trim() ? data.id.trim() : (docId || '').trim();
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  if (!id || !title) return null;
  return { id, title };
}

export interface FirestoreAffiliationPayload {
  id: string;
  name: string;
  sortOrder: number;
  isPublic: true;
  createdAt: unknown;
  createdBy: string;
}

export function buildAffiliationPayload(
  affiliation: AffiliationRecord,
  uid: string,
  timestampSentinel: unknown
): FirestoreAffiliationPayload {
  const cleanId = sanitizeDocumentId(affiliation.id, 'AFF', 64);
  const cleanName = truncateString(affiliation.name, 80);
  if (!cleanName) {
    throw new Error('Affiliation name is required');
  }
  return {
    id: cleanId,
    name: cleanName,
    sortOrder: clampSortOrder(affiliation.sortOrder),
    isPublic: true,
    createdAt: timestampSentinel,
    createdBy: truncateString(uid, 128) || 'ADMIN_ALL',
  };
}

export function hydrateAffiliationFromFirestore(
  data: Record<string, unknown>,
  docId?: string
): AffiliationRecord | null {
  const id = typeof data.id === 'string' && data.id.trim() ? data.id.trim() : (docId || '').trim();
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (!id || !name) return null;
  const sortOrder =
    typeof data.sortOrder === 'number' && Number.isFinite(data.sortOrder) ? data.sortOrder : 0;
  return { id, name, sortOrder };
}

export interface FirestorePositionPayload {
  id: string;
  entityId: EntityId;
  personId: string;
  employeeName: string;
  jobTitle: string;
  department: string;
  mainDepartment: string;
  subDepartment: string;
  employmentAffiliation: string;
  orgLevel: number;
  connectorSide: ConnectorSide;
  parentPositionId: string;
  employmentStatus: EmploymentStatus;
  assignmentType: AssignmentType;
  sourceStatus: SourceStatus;
  notes: string;
  archived: boolean;
  offsetX: number;
  offsetY: number;
  isPublic: true;
  updatedAt: unknown;
  updatedBy: string;
}

export function buildPositionPayload(
  pos: PositionRecord,
  entityId: EntityId,
  offset: CardOffset | undefined,
  uid: string,
  timestampSentinel: unknown
): FirestorePositionPayload {
  if (!KNOWN_ENTITIES.has(entityId)) {
    throw new Error(`Invalid entity ID: ${entityId}`);
  }
  const cleanId = sanitizeDocumentId(pos.id, entityId, 64);
  const cleanPersonId =
    pos.personId && isValidDocumentId(pos.personId, 64) ? pos.personId : '';
  const cleanParentId =
    pos.parentPositionId && isValidDocumentId(pos.parentPositionId, 64)
      ? pos.parentPositionId
      : '';

  const employmentStatus: EmploymentStatus = VALID_EMPLOYMENT_STATUSES.has(
    pos.employmentStatus
  )
    ? pos.employmentStatus
    : 'unconfirmed';

  const assignmentType: AssignmentType = VALID_ASSIGNMENT_TYPES.has(pos.assignmentType)
    ? pos.assignmentType
    : 'permanent';

  const sourceStatus: SourceStatus = VALID_SOURCE_STATUSES.has(pos.sourceStatus)
    ? pos.sourceStatus
    : 'needs_confirmation';

  const cleanMain = truncateString(pos.mainDepartment || pos.department || '', 120);
  const cleanSub = truncateString(pos.subDepartment || '', 120);
  const cleanDept =
    truncateString(pos.department || cleanSub || cleanMain || 'الإدارة العامة', 120) ||
    'الإدارة العامة';

  const normalizedOrgLevel =
    typeof pos.orgLevel === 'number' &&
    Number.isFinite(pos.orgLevel) &&
    pos.orgLevel >= 1 &&
    pos.orgLevel <= 6
      ? Math.round(pos.orgLevel)
      : 0;

  return {
    id: cleanId,
    entityId,
    personId: cleanPersonId,
    employeeName: truncateString(pos.employeeName || '', 120),
    jobTitle: truncateString(pos.jobTitle || 'منصب وظيفي', 160) || 'منصب وظيفي',
    department: cleanDept,
    mainDepartment: cleanMain,
    subDepartment: cleanSub,
    employmentAffiliation: truncateString(pos.employmentAffiliation || '', 80),
    orgLevel: normalizedOrgLevel,
    connectorSide: normalizeConnectorSide(pos.connectorSide),
    parentPositionId: cleanParentId,
    employmentStatus,
    assignmentType,
    sourceStatus,
    notes: truncateString(pos.notes || '', 600),
    archived: Boolean(pos.archived),
    offsetX: clampOffset(offset?.x),
    offsetY: clampOffset(offset?.y),
    isPublic: true,
    updatedAt: timestampSentinel,
    updatedBy: truncateString(uid, 128) || 'ADMIN_ALL',
  };
}

export interface FirestorePersonPayload {
  id: string;
  fullName: string;
  isPublic: true;
  createdAt: unknown;
  createdBy: string;
}

export function buildPersonPayload(
  person: PersonRecord,
  uid: string,
  timestampSentinel: unknown
): FirestorePersonPayload {
  const cleanId = sanitizeDocumentId(person.id, 'PER', 64);
  const cleanName = truncateString(person.fullName, 120);
  if (!cleanName) {
    throw new Error('Person fullName is required');
  }
  return {
    id: cleanId,
    fullName: cleanName,
    isPublic: true,
    createdAt: timestampSentinel,
    createdBy: truncateString(uid, 128) || 'ADMIN_ALL',
  };
}

export interface FirestoreAuditLogPayload {
  id: string;
  timestamp: string;
  createdAt: unknown;
  user: string;
  actorUid: string;
  entityId: EntityId | 'ALL';
  operation: string;
  targetId: string;
  reason: string;
  beforeSummary: string;
  afterSummary: string;
  isPublic: true;
}

export function buildAuditLogPayload(
  entry: AuditLogEntry,
  uid: string,
  timestampSentinel: unknown
): FirestoreAuditLogPayload {
  const cleanId = sanitizeDocumentId(entry.id, 'AUD', 64);
  const entityId: EntityId | 'ALL' =
    entry.entityId === 'ALL' || KNOWN_ENTITIES.has(entry.entityId)
      ? entry.entityId
      : 'TRM';

  return {
    id: cleanId,
    timestamp:
      truncateString(
        entry.timestamp || new Date().toISOString().slice(0, 16).replace('T', ' '),
        40
      ) || '2026-01-01 00:00',
    createdAt: timestampSentinel,
    user: truncateString(entry.user || 'مدير النظام', 120) || 'مدير النظام',
    actorUid: truncateString(uid, 128) || 'ADMIN_ALL',
    entityId,
    operation: truncateString(entry.operation || 'تحديث الهيكل', 160) || 'تحديث الهيكل',
    targetId: truncateString(entry.targetId || entityId, 128) || entityId,
    reason: truncateString(entry.reason || 'تعديل إداري', 300) || 'تعديل إداري',
    beforeSummary: serializeSummary(entry.before, 2000),
    afterSummary: serializeSummary(entry.after, 2000),
    isPublic: true,
  };
}

export function hydratePositionFromFirestore(
  data: Record<string, unknown>,
  fallbackEntityId: EntityId
): { position: PositionRecord; offset: CardOffset | null } {
  const entityId = (
    typeof data.entityId === 'string' && KNOWN_ENTITIES.has(data.entityId)
      ? data.entityId
      : fallbackEntityId
  ) as EntityId;

  const offsetX =
    typeof data.offsetX === 'number' && Number.isFinite(data.offsetX) ? data.offsetX : 0;
  const offsetY =
    typeof data.offsetY === 'number' && Number.isFinite(data.offsetY) ? data.offsetY : 0;
  const hasOffset = offsetX !== 0 || offsetY !== 0;

  const mainDepartment =
    typeof data.mainDepartment === 'string' ? data.mainDepartment.trim() : '';
  const subDepartment =
    typeof data.subDepartment === 'string' ? data.subDepartment.trim() : '';
  const employmentAffiliation =
    typeof data.employmentAffiliation === 'string' ? data.employmentAffiliation.trim() : '';
  const rawOrgLevel =
    typeof data.orgLevel === 'number' && Number.isFinite(data.orgLevel)
      ? Math.round(data.orgLevel)
      : 0;
  const orgLevel: OrgLevel | undefined =
    rawOrgLevel >= 1 && rawOrgLevel <= 6 ? (rawOrgLevel as OrgLevel) : undefined;

  const position: PositionRecord = {
    id: String(data.id || ''),
    entityId,
    personId:
      typeof data.personId === 'string' && data.personId.trim() ? data.personId : null,
    employeeName:
      typeof data.employeeName === 'string' && data.employeeName.trim()
        ? data.employeeName
        : null,
    jobTitle: String(data.jobTitle || ''),
    department: String(data.department || ''),
    mainDepartment: mainDepartment || undefined,
    subDepartment: subDepartment || undefined,
    employmentAffiliation: employmentAffiliation || undefined,
    orgLevel,
    connectorSide: normalizeConnectorSide(data.connectorSide),
    parentPositionId:
      typeof data.parentPositionId === 'string' && data.parentPositionId.trim()
        ? data.parentPositionId
        : null,
    employmentStatus: (VALID_EMPLOYMENT_STATUSES.has(String(data.employmentStatus))
      ? data.employmentStatus
      : 'unconfirmed') as EmploymentStatus,
    assignmentType: (VALID_ASSIGNMENT_TYPES.has(String(data.assignmentType))
      ? data.assignmentType
      : 'permanent') as AssignmentType,
    sourceStatus: (VALID_SOURCE_STATUSES.has(String(data.sourceStatus))
      ? data.sourceStatus
      : 'needs_confirmation') as SourceStatus,
    notes: typeof data.notes === 'string' ? data.notes : '',
    archived: Boolean(data.archived),
  };

  return {
    position,
    offset: hasOffset ? { x: offsetX, y: offsetY } : null,
  };
}

export function hydrateAuditLogFromFirestore(
  data: Record<string, unknown>
): AuditLogEntry {
  const entityId = (
    data.entityId === 'ALL' ||
    (typeof data.entityId === 'string' && KNOWN_ENTITIES.has(data.entityId))
      ? data.entityId
      : 'ALL'
  ) as EntityId | 'ALL';

  return {
    id: String(data.id || ''),
    timestamp: String(data.timestamp || ''),
    user: String(data.user || ''),
    entityId,
    operation: String(data.operation || ''),
    targetId: String(data.targetId || ''),
    reason: String(data.reason || ''),
    before: parseSummary(data.beforeSummary),
    after: parseSummary(data.afterSummary),
  };
}
