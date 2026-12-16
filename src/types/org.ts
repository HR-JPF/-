export type EntityId = 'TRM' | 'WTH' | 'GRS';

export type EmploymentStatus =
  | 'active'
  | 'acting'
  | 'vacant'
  | 'unconfirmed'
  | 'temporarily_suspended';

export type AssignmentType = 'permanent' | 'acting' | 'delegated' | 'temporary';

export type SourceStatus = 'confirmed' | 'needs_confirmation' | 'not_provided';

export type RoleScope = 'ADMIN_ALL' | 'HR_TRM' | 'HR_WTH' | 'VIEWER';

export type DisplayMode =
  | 'full-chart'
  | 'department-focus'
  | 'employee-list'
  | 'levels-analytics';

export type StatusFilter = 'ACTIVE_ALL' | EmploymentStatus | 'ARCHIVED';

export type AffiliationFilter = 'ALL' | '__UNASSIGNED__' | string;

export type OrgLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type LevelFilter = 'ALL' | OrgLevel;

export type ConnectorSide = 'bottom' | 'right' | 'left';

export interface EntityDefinition {
  id: EntityId;
  name: string;
  description?: string;
}

export interface DepartmentRecord {
  id: string;
  entityId: EntityId;
  name: string;
  level: 'main' | 'sub';
  parentDepartmentId: string | null;
  headPositionId: string | null;
  sortOrder: number;
}

export interface JobTitleRecord {
  id: string;
  title: string;
}

export interface AffiliationRecord {
  id: string;
  name: string;
  sortOrder: number;
}

export interface PersonRecord {
  id: string;
  fullName: string;
}

export interface RawPositionSeed {
  id: string;
  employeeName: string | null;
  jobTitle: string;
  department: string;
  mainDepartment?: string;
  subDepartment?: string;
  employmentAffiliation?: string;
  orgLevel?: OrgLevel;
  connectorSide?: ConnectorSide;
  parentPositionId: string | null;
  employmentStatus: EmploymentStatus;
  assignmentType?: AssignmentType;
  sourceStatus: SourceStatus;
  notes?: string;
}

export interface PositionRecord extends RawPositionSeed {
  entityId: EntityId;
  personId: string | null;
  archived: boolean;
  assignmentType: AssignmentType;
  mainDepartment?: string;
  subDepartment?: string;
  employmentAffiliation?: string;
  orgLevel?: OrgLevel;
  connectorSide?: ConnectorSide;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  user: string;
  entityId: EntityId | 'ALL';
  operation: string;
  targetId: string;
  reason: string;
  before: unknown;
  after: unknown;
}

export interface CardOffset {
  x: number;
  y: number;
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'info' | 'error';
}
