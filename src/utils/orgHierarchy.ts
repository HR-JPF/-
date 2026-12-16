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
    notes: '',
  };
}
