import {
  AffiliationFilter,
  AffiliationRecord,
  DepartmentRecord,
  EntityId,
  JobTitleRecord,
  PositionRecord,
} from '../types/org';

export const UNASSIGNED_AFFILIATION = '__UNASSIGNED__';

export const DEFAULT_AFFILIATION_NAMES = [
  'الجمعية',
  'وثر',
  'غراس',
  'تمهير',
  'تضافر',
  'تدريب تعاوني',
] as const;

export interface ReportingOption {
  positionId: string;
  label: string;
  departmentName: string;
  level: 'executive' | 'main' | 'sub' | 'custom';
}

export interface AffiliationStatItem {
  key: string;
  label: string;
  count: number;
  isUnassigned?: boolean;
}

export interface AffiliationBreakdown {
  totalScoped: number;
  assignedCount: number;
  unassignedCount: number;
  actingCount: number;
  items: AffiliationStatItem[];
}

export function isActingPosition(
  pos: Partial<Pick<PositionRecord, 'employmentStatus' | 'assignmentType'>>
): boolean {
  return pos.employmentStatus === 'acting' || pos.assignmentType === 'acting';
}

export function createDefaultAffiliations(): AffiliationRecord[] {
  return DEFAULT_AFFILIATION_NAMES.map((name, index) => ({
    id: `AFF-${String(index + 1).padStart(3, '0')}`,
    name,
    sortOrder: index,
  }));
}

export function matchesAffiliationFilter(
  pos: Pick<PositionRecord, 'employmentAffiliation'>,
  filter: AffiliationFilter
): boolean {
  if (!filter || filter === 'ALL') return true;
  const assigned = (pos.employmentAffiliation || '').trim();
  if (filter === UNASSIGNED_AFFILIATION) {
    return assigned.length === 0;
  }
  return assigned === filter;
}

export function computeAffiliationBreakdown(
  positions: (Pick<PositionRecord, 'archived' | 'employmentAffiliation'> &
    Partial<Pick<PositionRecord, 'employmentStatus' | 'assignmentType'>>)[],
  affiliations: AffiliationRecord[]
): AffiliationBreakdown {
  const activePositions = positions.filter((p) => !p.archived);
  const counts = new Map<string, number>();
  let unassignedCount = 0;
  let actingCount = 0;

  activePositions.forEach((pos) => {
    if (isActingPosition(pos)) {
      actingCount += 1;
    }
    const clean = (pos.employmentAffiliation || '').trim();
    if (!clean) {
      unassignedCount += 1;
      return;
    }
    counts.set(clean, (counts.get(clean) || 0) + 1);
  });

  const sortedCatalog = [...affiliations].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ar')
  );
  const catalogNames = new Set<string>();
  const items: AffiliationStatItem[] = [];

  sortedCatalog.forEach((aff) => {
    const clean = aff.name.trim();
    if (!clean || catalogNames.has(clean)) return;
    catalogNames.add(clean);
    items.push({
      key: clean,
      label: clean,
      count: counts.get(clean) || 0,
    });
  });

  // Preserve any custom affiliation values present on positions but removed from catalog
  Array.from(counts.keys())
    .filter((name) => !catalogNames.has(name))
    .sort((a, b) => a.localeCompare(b, 'ar'))
    .forEach((extraName) => {
      items.push({
        key: extraName,
        label: extraName,
        count: counts.get(extraName) || 0,
      });
    });

  if (unassignedCount > 0) {
    items.push({
      key: UNASSIGNED_AFFILIATION,
      label: 'غير محدد',
      count: unassignedCount,
      isUnassigned: true,
    });
  }

  return {
    totalScoped: activePositions.length,
    assignedCount: activePositions.length - unassignedCount,
    unassignedCount,
    actingCount,
    items,
  };
}

export function createDefaultDepartmentsByEntity(): Record<EntityId, DepartmentRecord[]> {
  return {
    TRM: [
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
        id: 'TRM-SUB-CEO-OFFICE',
        entityId: 'TRM',
        name: 'مكتب الرئيس التنفيذي',
        level: 'sub',
        parentDepartmentId: 'TRM-DEPT-EXEC',
        headPositionId: 'TRM-CEO-OFFICE',
        sortOrder: 1,
      },
      {
        id: 'TRM-DEPT-TRANSFORMATION',
        entityId: 'TRM',
        name: 'التحول المؤسسي',
        level: 'main',
        parentDepartmentId: null,
        headPositionId: 'TRM-TRANSFORMATION',
        sortOrder: 2,
      },
      {
        id: 'TRM-SUB-STRATEGY',
        entityId: 'TRM',
        name: 'الاستراتيجية وإدارة المشاريع',
        level: 'sub',
        parentDepartmentId: 'TRM-DEPT-TRANSFORMATION',
        headPositionId: 'TRM-STRATEGY',
        sortOrder: 3,
      },
      {
        id: 'TRM-SUB-EXCELLENCE',
        entityId: 'TRM',
        name: 'التميز المؤسسي',
        level: 'sub',
        parentDepartmentId: 'TRM-DEPT-TRANSFORMATION',
        headPositionId: 'TRM-EXCELLENCE',
        sortOrder: 4,
      },
      {
        id: 'TRM-SUB-COMMUNICATION',
        entityId: 'TRM',
        name: 'التواصل المؤسسي',
        level: 'sub',
        parentDepartmentId: 'TRM-DEPT-TRANSFORMATION',
        headPositionId: 'TRM-COMMUNICATION',
        sortOrder: 5,
      },
      {
        id: 'TRM-DEPT-FINANCE',
        entityId: 'TRM',
        name: 'الإدارة المالية',
        level: 'main',
        parentDepartmentId: null,
        headPositionId: 'TRM-FINANCE',
        sortOrder: 6,
      },
      {
        id: 'TRM-SUB-ACCOUNTING',
        entityId: 'TRM',
        name: 'الحسابات',
        level: 'sub',
        parentDepartmentId: 'TRM-DEPT-FINANCE',
        headPositionId: 'TRM-ACCOUNTING-HEAD',
        sortOrder: 7,
      },
      {
        id: 'TRM-DEPT-BENEFICIARY',
        entityId: 'TRM',
        name: 'تجربة المستفيدين',
        level: 'main',
        parentDepartmentId: null,
        headPositionId: 'TRM-BENEFICIARY',
        sortOrder: 8,
      },
      {
        id: 'TRM-DEPT-SHARED',
        entityId: 'TRM',
        name: 'الخدمات المشتركة',
        level: 'main',
        parentDepartmentId: null,
        headPositionId: 'TRM-SHARED-SERVICES',
        sortOrder: 9,
      },
      {
        id: 'TRM-DEPT-SUSTAINABILITY',
        entityId: 'TRM',
        name: 'الاستدامة والتطوع',
        level: 'main',
        parentDepartmentId: null,
        headPositionId: 'TRM-SUSTAINABILITY',
        sortOrder: 10,
      },
      {
        id: 'TRM-SUB-INVESTMENT',
        entityId: 'TRM',
        name: 'المشاريع الاستثمارية',
        level: 'sub',
        parentDepartmentId: 'TRM-DEPT-SUSTAINABILITY',
        headPositionId: 'TRM-INVESTMENT-PROJECTS',
        sortOrder: 11,
      },
    ],
    WTH: [
      {
        id: 'WTH-DEPT-EXEC',
        entityId: 'WTH',
        name: 'الإدارة التنفيذية',
        level: 'main',
        parentDepartmentId: null,
        headPositionId: 'WTH-MANAGING-DIRECTOR',
        sortOrder: 0,
      },
      {
        id: 'WTH-DEPT-PROJECTS',
        entityId: 'WTH',
        name: 'إدارة المشاريع',
        level: 'main',
        parentDepartmentId: null,
        headPositionId: 'WTH-PROJECTS',
        sortOrder: 1,
      },
      {
        id: 'WTH-DEPT-PROCUREMENT',
        entityId: 'WTH',
        name: 'العقود والمشتريات',
        level: 'main',
        parentDepartmentId: null,
        headPositionId: 'WTH-PROCUREMENT',
        sortOrder: 2,
      },
      {
        id: 'WTH-DEPT-FINANCE',
        entityId: 'WTH',
        name: 'الإدارة المالية',
        level: 'main',
        parentDepartmentId: null,
        headPositionId: 'WTH-FINANCE',
        sortOrder: 3,
      },
    ],
    GRS: [
      {
        id: 'GRS-DEPT-ENDOWMENT',
        entityId: 'GRS',
        name: 'تطوير الأوقاف',
        level: 'main',
        parentDepartmentId: null,
        headPositionId: 'GRS-ENDOWMENT-DEVELOPMENT',
        sortOrder: 0,
      },
    ],
  };
}

export function createDefaultJobTitles(
  positionsByEntity: Record<EntityId, PositionRecord[]>
): JobTitleRecord[] {
  const unique = new Set<string>();
  (Object.keys(positionsByEntity) as EntityId[]).forEach((eid) => {
    positionsByEntity[eid].forEach((pos) => {
      const clean = pos.jobTitle.trim();
      if (clean) unique.add(clean);
    });
  });

  return Array.from(unique).map((title, idx) => ({
    id: `JT-${String(idx + 1).padStart(3, '0')}`,
    title,
  }));
}

export function resolvePositionDepartments(
  pos: Pick<PositionRecord, 'department' | 'mainDepartment' | 'subDepartment'>,
  entityDepartments: DepartmentRecord[]
): { mainDepartment: string; subDepartment: string } {
  const explicitMain = (pos.mainDepartment || '').trim();
  const explicitSub = (pos.subDepartment || '').trim();
  if (explicitMain) {
    return { mainDepartment: explicitMain, subDepartment: explicitSub };
  }

  const rawDept = (pos.department || '').trim();
  if (!rawDept) {
    return { mainDepartment: '', subDepartment: '' };
  }

  const exactMain = entityDepartments.find(
    (d) => d.level === 'main' && d.name === rawDept
  );
  if (exactMain) {
    return { mainDepartment: exactMain.name, subDepartment: '' };
  }

  const exactSub = entityDepartments.find(
    (d) => d.level === 'sub' && d.name === rawDept
  );
  if (exactSub) {
    const parentMain = entityDepartments.find(
      (d) => d.id === exactSub.parentDepartmentId
    );
    return {
      mainDepartment: parentMain ? parentMain.name : rawDept,
      subDepartment: exactSub.name,
    };
  }

  return { mainDepartment: rawDept, subDepartment: '' };
}

export function resolveAutoParentPositionId(params: {
  entityDepartments: DepartmentRecord[];
  positions: PositionRecord[];
  mainDepartment: string;
  subDepartment: string;
  currentPositionId?: string | null;
}): string | null {
  const {
    entityDepartments,
    positions,
    mainDepartment,
    subDepartment,
    currentPositionId,
  } = params;

  const activePositions = positions.filter((p) => !p.archived);
  const existsAndNotSelf = (pid: string | null | undefined): string | null => {
    if (!pid || pid === currentPositionId) return null;
    return activePositions.some((p) => p.id === pid) ? pid : null;
  };

  const mainDeptObj = entityDepartments.find(
    (d) => d.level === 'main' && d.name === mainDepartment.trim()
  );

  // 1. If a sub-department is chosen, link to its head position (if not self)
  if (subDepartment.trim()) {
    const subDeptObj = entityDepartments.find(
      (d) =>
        d.level === 'sub' &&
        d.name === subDepartment.trim() &&
        (!mainDeptObj || d.parentDepartmentId === mainDeptObj.id)
    );
    const subHead = existsAndNotSelf(subDeptObj?.headPositionId);
    if (subHead) return subHead;
  }

  // 2. Link to the main department's head position (if not self)
  const mainHead = existsAndNotSelf(mainDeptObj?.headPositionId);
  if (mainHead) return mainHead;

  // 3. Fallback: if this position IS the head of its main department (or no head is linked), link to top executive root
  const executiveRoot = activePositions.find(
    (p) => p.parentPositionId === null && p.id !== currentPositionId
  );
  if (executiveRoot) return executiveRoot.id;

  return null;
}

export function getDepartmentReportingOptions(params: {
  entityDepartments: DepartmentRecord[];
  positions: PositionRecord[];
  excludePositionId?: string | null;
  currentParentId?: string | null;
}): ReportingOption[] {
  const { entityDepartments, positions, excludePositionId, currentParentId } = params;
  const activePositions = positions.filter((p) => !p.archived);
  const posById = new Map(activePositions.map((p) => [p.id, p]));
  const options: ReportingOption[] = [];
  const addedPositionIds = new Set<string>();

  // 1. Top executive roots (e.g. CEO / Managing Director)
  activePositions
    .filter((p) => p.parentPositionId === null && p.id !== excludePositionId)
    .forEach((root) => {
      if (addedPositionIds.has(root.id)) return;
      addedPositionIds.add(root.id);
      options.push({
        positionId: root.id,
        departmentName: root.department || 'الإدارة العليا',
        label: `${root.department || 'الإدارة العليا'} — ${root.jobTitle}`,
        level: 'executive',
      });
    });

  // 2. Main departments and their linked head positions (in sortOrder)
  const mainDepts = entityDepartments
    .filter((d) => d.level === 'main')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  mainDepts.forEach((mainDept) => {
    if (
      mainDept.headPositionId &&
      mainDept.headPositionId !== excludePositionId &&
      !addedPositionIds.has(mainDept.headPositionId)
    ) {
      const headPos = posById.get(mainDept.headPositionId);
      if (headPos) {
        addedPositionIds.add(headPos.id);
        options.push({
          positionId: headPos.id,
          departmentName: mainDept.name,
          label: `إدارة: ${mainDept.name} — ${headPos.jobTitle}`,
          level: 'main',
        });
      }
    }

    // 3. Sub-departments under this main department
    const subDepts = entityDepartments
      .filter((d) => d.level === 'sub' && d.parentDepartmentId === mainDept.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    subDepts.forEach((subDept) => {
      if (
        subDept.headPositionId &&
        subDept.headPositionId !== excludePositionId &&
        !addedPositionIds.has(subDept.headPositionId)
      ) {
        const headPos = posById.get(subDept.headPositionId);
        if (headPos) {
          addedPositionIds.add(headPos.id);
          options.push({
            positionId: headPos.id,
            departmentName: `${mainDept.name} / ${subDept.name}`,
            label: `فرع: ${mainDept.name} / ${subDept.name} — ${headPos.jobTitle}`,
            level: 'sub',
          });
        }
      }
    });
  });

  // 4. Preserve assistant/deputy leadership nodes or an existing custom parent so nothing is hidden
  activePositions.forEach((pos) => {
    if (pos.id === excludePositionId || addedPositionIds.has(pos.id)) return;
    const isDirectExecutiveDeputy =
      pos.parentPositionId !== null &&
      activePositions.some(
        (root) => root.id === pos.parentPositionId && root.parentPositionId === null
      ) &&
      activePositions.some((child) => child.parentPositionId === pos.id);

    if (isDirectExecutiveDeputy || pos.id === currentParentId) {
      addedPositionIds.add(pos.id);
      options.push({
        positionId: pos.id,
        departmentName: pos.department,
        label: `${pos.department} — ${pos.jobTitle}`,
        level: 'custom',
      });
    }
  });

  return options;
}

export function generateUniquePositionId(
  entityId: EntityId,
  existingPositions: PositionRecord[]
): string {
  const existingIds = new Set(existingPositions.map((p) => p.id));
  let counter = existingPositions.length + 1;
  let candidate = `${entityId}-POS-${counter}`;
  while (existingIds.has(candidate)) {
    counter += 1;
    candidate = `${entityId}-POS-${counter}`;
  }
  return candidate;
}

export interface PositionDraft {
  id: string;
  mainDepartment: string;
  subDepartment: string;
  jobTitle: string;
  parentPositionId: string | null;
  personId: string | null;
  employmentStatus: PositionRecord['employmentStatus'];
  assignmentType: PositionRecord['assignmentType'];
  employmentAffiliation: string;
  orgLevel?: PositionRecord['orgLevel'];
  connectorSide?: PositionRecord['connectorSide'];
  notes: string;
}

export function buildClonedPositionDraft(
  source: PositionRecord,
  allEntityPositions: PositionRecord[],
  entityDepartments: DepartmentRecord[],
  entityId: EntityId
): PositionDraft {
  const { mainDepartment, subDepartment } = resolvePositionDepartments(
    source,
    entityDepartments
  );
  return {
    id: generateUniquePositionId(entityId, allEntityPositions),
    mainDepartment,
    subDepartment,
    jobTitle: source.jobTitle,
    parentPositionId: source.parentPositionId,
    personId: null,
    employmentStatus: 'vacant',
    assignmentType: source.assignmentType || 'permanent',
    employmentAffiliation: (source.employmentAffiliation || '').trim(),
    orgLevel: source.orgLevel,
    connectorSide: source.connectorSide || 'bottom',
    notes: source.notes || '',
  };
}
