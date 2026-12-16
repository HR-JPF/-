import {
  DepartmentRecord,
  EntityId,
  LevelFilter,
  OrgLevel,
  PositionRecord,
} from '../types/org';
import {
  generateUniquePositionId,
  PositionDraft,
  resolvePositionDepartments,
} from './orgCatalogs';

export interface OrgLevelVisualMeta {
  level: OrgLevel;
  shortLabel: string;
  label: string;
  colorName: string;
  topBarClass: string;
  badgeClass: string;
  cardTintClass: string;
  cardBorderClass: string;
  dotColorHex: string;
}

export const ORG_LEVELS: readonly OrgLevel[] = [1, 2, 3, 4, 5, 6] as const;

export const ORG_LEVEL_META: Record<OrgLevel, OrgLevelVisualMeta> = {
  1: {
    level: 1,
    shortLabel: 'م1',
    label: 'المستوى 1 — رأس الهرم (الرئيس التنفيذي)',
    colorName: 'موف داكن',
    topBarClass: 'bg-[#361D5C]',
    badgeClass: 'bg-[#361D5C] text-white border border-[#361D5C]',
    cardTintClass: 'bg-[#F5F1FA]',
    cardBorderClass: 'border-[#361D5C] border-2',
    dotColorHex: '#361D5C',
  },
  2: {
    level: 2,
    shortLabel: 'م2',
    label: 'المستوى 2 — القيادات والقطاعات (الموف)',
    colorName: 'موف',
    topBarClass: 'bg-[#4C2A85]',
    badgeClass: 'bg-[#4C2A85] text-white border border-[#4C2A85]',
    cardTintClass: 'bg-[#F7F3FC]',
    cardBorderClass: 'border-[#4C2A85]/55',
    dotColorHex: '#4C2A85',
  },
  3: {
    level: 3,
    shortLabel: 'م3',
    label: 'المستوى 3 — الإدارات (الزيتي)',
    colorName: 'زيتي',
    topBarClass: 'bg-[#0E6B74]',
    badgeClass: 'bg-[#0E6B74] text-white border border-[#0E6B74]',
    cardTintClass: 'bg-[#EEF8F8]',
    cardBorderClass: 'border-[#0E6B74]/55',
    dotColorHex: '#0E6B74',
  },
  4: {
    level: 4,
    shortLabel: 'م4',
    label: 'المستوى 4 — الأقسام والوحدات (الأبيض)',
    colorName: 'أبيض',
    topBarClass: 'bg-[#CBD5E1]',
    badgeClass: 'bg-white text-[#1E293B] border border-[#94A3B8]',
    cardTintClass: 'bg-white',
    cardBorderClass: 'border-[#94A3B8]/80',
    dotColorHex: '#FFFFFF',
  },
  5: {
    level: 5,
    shortLabel: 'م5',
    label: 'المستوى 5 — الفرق والتخصصات',
    colorName: 'رمادي صخري',
    topBarClass: 'bg-[#475569]',
    badgeClass: 'bg-[#475569] text-white border border-[#475569]',
    cardTintClass: 'bg-[#F8FAFC]',
    cardBorderClass: 'border-[#64748B]/50',
    dotColorHex: '#475569',
  },
  6: {
    level: 6,
    shortLabel: 'م6',
    label: 'المستوى 6 — المناصب التنفيذية الفرعية',
    colorName: 'رمادي أزرق',
    topBarClass: 'bg-[#64748B]',
    badgeClass: 'bg-[#E2E8F0] text-[#334155] border border-[#94A3B8]',
    cardTintClass: 'bg-[#F1F5F9]',
    cardBorderClass: 'border-[#94A3B8]/70',
    dotColorHex: '#64748B',
  },
};

export function clampOrgLevel(value: number): OrgLevel {
  if (!Number.isFinite(value) || value <= 1) return 1;
  if (value >= 6) return 6;
  return Math.round(value) as OrgLevel;
}

export function normalizeOptionalOrgLevel(value: unknown): OrgLevel | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const rounded = Math.round(value);
  if (rounded >= 1 && rounded <= 6) return rounded as OrgLevel;
  return undefined;
}

export interface PositionHierarchyInfo {
  positionId: string;
  depth: OrgLevel;
  effectiveLevel: OrgLevel;
  ancestorIds: string[];
  pathTitles: string[];
  sortRank: number;
  directChildrenCount: number;
  subtreeCount: number;
}

export function computeHierarchyMap(
  positions: PositionRecord[]
): Map<string, PositionHierarchyInfo> {
  const byId = new Map<string, PositionRecord>();
  const originalIndex = new Map<string, number>();

  positions.forEach((p, idx) => {
    byId.set(p.id, p);
    originalIndex.set(p.id, idx);
  });

  // Compute ancestor chain and tree depth (1..6) safely even if cycles exist
  const depthMap = new Map<string, OrgLevel>();
  const ancestorIdsMap = new Map<string, string[]>();
  const pathTitlesMap = new Map<string, string[]>();

  positions.forEach((pos) => {
    const ancestors: string[] = [];
    const titles: string[] = [];
    const visited = new Set<string>([pos.id]);
    let cursor = pos.parentPositionId ? byId.get(pos.parentPositionId) : undefined;
    let steps = 0;

    while (cursor && !visited.has(cursor.id) && steps < 20) {
      visited.add(cursor.id);
      ancestors.unshift(cursor.id);
      titles.unshift(cursor.jobTitle);
      cursor = cursor.parentPositionId ? byId.get(cursor.parentPositionId) : undefined;
      steps += 1;
    }

    titles.push(pos.jobTitle);
    const depth = clampOrgLevel(ancestors.length + 1);
    depthMap.set(pos.id, depth);
    ancestorIdsMap.set(pos.id, ancestors);
    pathTitlesMap.set(pos.id, titles);
  });

  // Build parent -> children map for top-down traversal
  const childrenMap = new Map<string, PositionRecord[]>();
  const roots: PositionRecord[] = [];

  positions.forEach((pos) => {
    const pid = pos.parentPositionId;
    if (pid && byId.has(pid) && pid !== pos.id) {
      const list = childrenMap.get(pid) || [];
      list.push(pos);
      childrenMap.set(pid, list);
    } else {
      roots.push(pos);
    }
  });

  const getEffectiveLevel = (pos: PositionRecord): OrgLevel => {
    const explicit = normalizeOptionalOrgLevel(pos.orgLevel);
    if (explicit) return explicit;
    return depthMap.get(pos.id) ?? 1;
  };

  // Sort children cleanly: lower effective level first, then original order
  const sortSiblings = (list: PositionRecord[]) =>
    [...list].sort((a, b) => {
      const levelDiff = getEffectiveLevel(a) - getEffectiveLevel(b);
      if (levelDiff !== 0) return levelDiff;
      return (originalIndex.get(a.id) ?? 0) - (originalIndex.get(b.id) ?? 0);
    });

  // Compute DFS top-down sortRank and subtree counts
  const sortRankMap = new Map<string, number>();
  const subtreeCountMap = new Map<string, number>();
  const visitedDfs = new Set<string>();
  let nextRank = 0;

  const visit = (pos: PositionRecord): number => {
    if (visitedDfs.has(pos.id)) return 0;
    visitedDfs.add(pos.id);
    sortRankMap.set(pos.id, nextRank++);
    const children = sortSiblings(childrenMap.get(pos.id) || []);
    let descendants = 0;
    children.forEach((child) => {
      descendants += 1 + visit(child);
    });
    subtreeCountMap.set(pos.id, descendants);
    return descendants;
  };

  sortSiblings(roots).forEach((root) => {
    visit(root);
  });

  // Fallback for any disconnected cycle nodes
  positions.forEach((pos) => {
    if (!visitedDfs.has(pos.id)) {
      visit(pos);
    }
  });

  const result = new Map<string, PositionHierarchyInfo>();
  positions.forEach((pos) => {
    result.set(pos.id, {
      positionId: pos.id,
      depth: depthMap.get(pos.id) ?? 1,
      effectiveLevel: getEffectiveLevel(pos),
      ancestorIds: ancestorIdsMap.get(pos.id) ?? [],
      pathTitles: pathTitlesMap.get(pos.id) ?? [pos.jobTitle],
      sortRank: sortRankMap.get(pos.id) ?? 999999,
      directChildrenCount: (childrenMap.get(pos.id) || []).length,
      subtreeCount: subtreeCountMap.get(pos.id) ?? 0,
    });
  });

  return result;
}

export function sortPositionsTopDown(
  positions: PositionRecord[],
  hierarchyMap: Map<string, PositionHierarchyInfo>
): PositionRecord[] {
  return [...positions].sort((a, b) => {
    const infoA = hierarchyMap.get(a.id);
    const infoB = hierarchyMap.get(b.id);
    const rankA = infoA ? infoA.sortRank : 999999;
    const rankB = infoB ? infoB.sortRank : 999999;
    if (rankA !== rankB) return rankA - rankB;
    return a.id.localeCompare(b.id);
  });
}

export function isDescendantOrSelf(
  positionId: string,
  branchRootId: string,
  hierarchyMap: Map<string, PositionHierarchyInfo>
): boolean {
  if (positionId === branchRootId) return true;
  const info = hierarchyMap.get(positionId);
  return Boolean(info && info.ancestorIds.includes(branchRootId));
}

export function matchesLevelFilter(
  positionId: string,
  levelFilter: LevelFilter,
  hierarchyMap: Map<string, PositionHierarchyInfo>
): boolean {
  if (levelFilter === 'ALL') return true;
  const info = hierarchyMap.get(positionId);
  if (!info) return false;
  return info.effectiveLevel === levelFilter;
}

export function getPositionsAtLevel(
  positions: PositionRecord[],
  hierarchyMap: Map<string, PositionHierarchyInfo>,
  targetLevel: OrgLevel,
  parentBranchId?: string | null
): PositionRecord[] {
  const active = positions.filter((p) => !p.archived);
  const matched = active.filter((p) => {
    const info = hierarchyMap.get(p.id);
    if (!info || info.effectiveLevel !== targetLevel) return false;
    if (parentBranchId && parentBranchId !== 'ALL') {
      return isDescendantOrSelf(p.id, parentBranchId, hierarchyMap) && p.id !== parentBranchId;
    }
    return true;
  });
  return sortPositionsTopDown(matched, hierarchyMap);
}

export function buildSubordinateDraft(params: {
  parent: PositionRecord;
  allEntityPositions: PositionRecord[];
  entityDepartments: DepartmentRecord[];
  entityId: EntityId;
  hierarchyMap: Map<string, PositionHierarchyInfo>;
}): PositionDraft {
  const { parent, allEntityPositions, entityDepartments, entityId, hierarchyMap } = params;
  const resolved = resolvePositionDepartments(parent, entityDepartments);
  const parentLevel = hierarchyMap.get(parent.id)?.effectiveLevel ?? 1;
  const nextLevel = clampOrgLevel(parentLevel + 1);

  return {
    id: generateUniquePositionId(entityId, allEntityPositions),
    mainDepartment: resolved.mainDepartment,
    subDepartment: resolved.subDepartment,
    jobTitle: '',
    parentPositionId: parent.id,
    personId: null,
    employmentStatus: 'vacant',
    assignmentType: 'permanent',
    employmentAffiliation: '',
    orgLevel: nextLevel,
    connectorSide: 'bottom',
    notes: '',
  };
}

export interface LevelAnalyticsMember {
  position: PositionRecord;
  employeeName: string | null;
  effectiveLevel: OrgLevel;
  parentJobTitle: string | null;
  directChildrenCount: number;
  subtreeCount: number;
  isActing: boolean;
  isVacant: boolean;
}

export interface LevelAnalyticsBucket {
  level: OrgLevel;
  meta: OrgLevelVisualMeta;
  totalCount: number;
  filledCount: number;
  actingCount: number;
  vacantCount: number;
  percentage: number;
  members: LevelAnalyticsMember[];
}

export interface LevelAnalyticsSummary {
  totalActive: number;
  filledCount: number;
  actingCount: number;
  vacantCount: number;
  occupancyRate: number;
  managersCount: number;
  avgSpanOfControl: number;
  buckets: LevelAnalyticsBucket[];
}

/**
 * Computes real-time executive analytics across all 6 organizational levels:
 * occupancy rate, acting/vacant breakdown, span of control, and top-down ordered
 * member rosters for "Who is in each level".
 */
export function computeLevelAnalytics(
  positions: PositionRecord[],
  hierarchyMap: Map<string, PositionHierarchyInfo>,
  getPersonName: (personId: string | null) => string | null
): LevelAnalyticsSummary {
  const activePositions = sortPositionsTopDown(
    positions.filter((p) => !p.archived),
    hierarchyMap
  );
  const posById = new Map(activePositions.map((p) => [p.id, p]));

  const membersByLevel = new Map<OrgLevel, LevelAnalyticsMember[]>();
  ORG_LEVELS.forEach((lvl) => membersByLevel.set(lvl, []));

  let totalFilled = 0;
  let totalActing = 0;
  let totalVacant = 0;
  let managersCount = 0;
  let totalDirectReports = 0;

  activePositions.forEach((pos) => {
    const info = hierarchyMap.get(pos.id);
    const effectiveLevel = info?.effectiveLevel ?? 1;
    const isActing = pos.employmentStatus === 'acting' || pos.assignmentType === 'acting';
    const isVacant = pos.employmentStatus === 'vacant';
    const directChildrenCount = info?.directChildrenCount ?? 0;
    const subtreeCount = info?.subtreeCount ?? 0;

    if (isVacant) {
      totalVacant += 1;
    } else {
      totalFilled += 1;
    }
    if (isActing) {
      totalActing += 1;
    }
    if (directChildrenCount > 0) {
      managersCount += 1;
      totalDirectReports += directChildrenCount;
    }

    const parentPos = pos.parentPositionId ? posById.get(pos.parentPositionId) : undefined;
    const list = membersByLevel.get(effectiveLevel) || [];
    list.push({
      position: pos,
      employeeName: getPersonName(pos.personId) || pos.employeeName || null,
      effectiveLevel,
      parentJobTitle: parentPos ? parentPos.jobTitle : null,
      directChildrenCount,
      subtreeCount,
      isActing,
      isVacant,
    });
    membersByLevel.set(effectiveLevel, list);
  });

  const totalActive = activePositions.length;
  const occupancyRate = totalActive > 0 ? Math.round((totalFilled / totalActive) * 100) : 0;
  const avgSpanOfControl =
    managersCount > 0 ? Number((totalDirectReports / managersCount).toFixed(1)) : 0;

  const buckets: LevelAnalyticsBucket[] = ORG_LEVELS.map((level) => {
    const members = membersByLevel.get(level) || [];
    const vacantCount = members.filter((m) => m.isVacant).length;
    const actingCount = members.filter((m) => m.isActing).length;
    const filledCount = members.length - vacantCount;
    const percentage = totalActive > 0 ? Math.round((members.length / totalActive) * 100) : 0;
    return {
      level,
      meta: ORG_LEVEL_META[level],
      totalCount: members.length,
      filledCount,
      actingCount,
      vacantCount,
      percentage,
      members,
    };
  });

  return {
    totalActive,
    filledCount: totalFilled,
    actingCount: totalActing,
    vacantCount: totalVacant,
    occupancyRate,
    managersCount,
    avgSpanOfControl,
    buckets,
  };
}

/**
 * Orders department names strictly top-down from the pyramid apex (lowest effective level,
 * then lowest DFS sortRank of its head or highest-ranking member, then catalog sortOrder).
 */
export function sortDepartmentNamesTopDown(params: {
  names: string[];
  level: 'main' | 'sub';
  entityDepartments: DepartmentRecord[];
  positions: PositionRecord[];
  hierarchyMap: Map<string, PositionHierarchyInfo>;
}): string[] {
  const { names, level, entityDepartments, positions, hierarchyMap } = params;
  const uniqueNames = Array.from(new Set(names.map((n) => n.trim()).filter(Boolean)));
  const activePositions = positions.filter((p) => !p.archived);

  const metricsByName = new Map<
    string,
    { minLevel: number; minSortRank: number; catalogOrder: number }
  >();

  uniqueNames.forEach((name) => {
    const catalogDept = entityDepartments.find((d) => d.level === level && d.name === name);
    const catalogOrder = catalogDept ? catalogDept.sortOrder : 9999;

    let minLevel = 99;
    let minSortRank = 999999;

    if (catalogDept?.headPositionId) {
      const headInfo = hierarchyMap.get(catalogDept.headPositionId);
      if (headInfo) {
        minLevel = Math.min(minLevel, headInfo.effectiveLevel);
        minSortRank = Math.min(minSortRank, headInfo.sortRank);
      }
    }

    activePositions.forEach((pos) => {
      const resolved = resolvePositionDepartments(pos, entityDepartments);
      const matches =
        level === 'main' ? resolved.mainDepartment === name : resolved.subDepartment === name;
      if (!matches) return;
      const info = hierarchyMap.get(pos.id);
      if (info) {
        minLevel = Math.min(minLevel, info.effectiveLevel);
        minSortRank = Math.min(minSortRank, info.sortRank);
      }
    });

    metricsByName.set(name, { minLevel, minSortRank, catalogOrder });
  });

  return uniqueNames.sort((a, b) => {
    const mA = metricsByName.get(a)!;
    const mB = metricsByName.get(b)!;
    if (mA.minLevel !== mB.minLevel) return mA.minLevel - mB.minLevel;
    if (mA.minSortRank !== mB.minSortRank) return mA.minSortRank - mB.minSortRank;
    if (mA.catalogOrder !== mB.catalogOrder) return mA.catalogOrder - mB.catalogOrder;
    return a.localeCompare(b, 'ar');
  });
}
