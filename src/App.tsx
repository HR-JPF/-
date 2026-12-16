import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuditModal } from './components/AuditModal';
import { CatalogsModal } from './components/CatalogsModal';
import { EmployeeListView } from './components/EmployeeListView';
import { EntityEditModal } from './components/EntityEditModal';
import { Header } from './components/Header';
import { JsonModal } from './components/JsonModal';
import { LevelsAnalyticsView } from './components/LevelsAnalyticsView';
import { OrgChartCanvas } from './components/OrgChartCanvas';
import { PersonsModal } from './components/PersonsModal';
import { PositionModal } from './components/PositionModal';
import { Toolbar } from './components/Toolbar';
import { createInitialStoreState, INITIAL_SPEC, ROLE_SCOPE_OPTIONS } from './data/initialSpec';
import {
  addPersonToCloud,
  deleteAffiliationFromCloud,
  deleteDepartmentFromCloud,
  deleteJobTitleFromCloud,
  deletePersonFromCloud,
  saveAffiliationToCloud,
  saveDepartmentToCloud,
  saveEntityMetadataToCloud,
  saveEntityTreeToCloud,
  saveJobTitleToCloud,
  saveSinglePositionToCloud,
  subscribeOrgCloudData,
  updatePersonInCloud,
} from './services/orgFirestore';
import {
  AffiliationFilter,
  AffiliationRecord,
  AssignmentType,
  AuditLogEntry,
  CardOffset,
  ConnectorSide,
  DepartmentRecord,
  DisplayMode,
  EmploymentStatus,
  EntityDefinition,
  EntityId,
  JobTitleRecord,
  LevelFilter,
  OrgLevel,
  PersonRecord,
  PositionRecord,
  RoleScope,
  StatusFilter,
  ToastItem,
} from './types/org';
import {
  buildClonedPositionDraft,
  computeAffiliationBreakdown,
  createDefaultAffiliations,
  createDefaultDepartmentsByEntity,
  createDefaultJobTitles,
  isActingPosition,
  matchesAffiliationFilter,
  PositionDraft,
  resolvePositionDepartments,
} from './utils/orgCatalogs';
import {
  serializeDepartmentForDiff,
  serializePositionForDiff,
} from './utils/orgCloudDiff';
import { CONNECTOR_SIDE_SHORT_LABELS } from './utils/orgConnectors';
import {
  buildSubordinateDraft,
  computeHierarchyMap,
  computeLevelAnalytics,
  matchesLevelFilter,
  sortDepartmentNamesTopDown,
  sortPositionsTopDown,
} from './utils/orgHierarchy';
import {
  canEditEntity,
  clearEntityDirty,
  markEntityDirty,
  updateEntityMetadata,
} from './utils/orgGovernance';

const STORAGE_KEY = 'org_platform_governance_v1';

interface PersistedStore {
  entities: EntityDefinition[];
  departmentsByEntity: Record<EntityId, DepartmentRecord[]>;
  jobTitles: JobTitleRecord[];
  affiliations: AffiliationRecord[];
  persons: PersonRecord[];
  positionsByEntity: Record<EntityId, PositionRecord[]>;
  cardOffsetsByEntity: Record<EntityId, Record<string, CardOffset>>;
  collapsedIdsByEntity: Record<EntityId, string[]>;
  auditLogs: AuditLogEntry[];
  lastUpdated: string;
}

function loadInitialStore(): PersistedStore {
  const fallback = createInitialStoreState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedStore>;
      if (
        parsed &&
        parsed.positionsByEntity &&
        Array.isArray(parsed.persons) &&
        Array.isArray(parsed.auditLogs)
      ) {
        const defaultDepts = createDefaultDepartmentsByEntity();
        const departmentsByEntity: Record<EntityId, DepartmentRecord[]> = {
          TRM:
            Array.isArray(parsed.departmentsByEntity?.TRM) &&
            parsed.departmentsByEntity.TRM.length > 0
              ? parsed.departmentsByEntity.TRM
              : defaultDepts.TRM,
          WTH:
            Array.isArray(parsed.departmentsByEntity?.WTH) &&
            parsed.departmentsByEntity.WTH.length > 0
              ? parsed.departmentsByEntity.WTH
              : defaultDepts.WTH,
          GRS:
            Array.isArray(parsed.departmentsByEntity?.GRS) &&
            parsed.departmentsByEntity.GRS.length > 0
              ? parsed.departmentsByEntity.GRS
              : defaultDepts.GRS,
        };
        const jobTitles =
          Array.isArray(parsed.jobTitles) && parsed.jobTitles.length > 0
            ? parsed.jobTitles
            : createDefaultJobTitles(parsed.positionsByEntity);
        const affiliations =
          Array.isArray(parsed.affiliations) && parsed.affiliations.length > 0
            ? parsed.affiliations
            : createDefaultAffiliations();

        return {
          entities:
            Array.isArray(parsed.entities) && parsed.entities.length > 0
              ? parsed.entities
              : INITIAL_SPEC.entities.map((e) => ({ ...e })),
          departmentsByEntity,
          jobTitles,
          affiliations,
          persons: parsed.persons,
          positionsByEntity: parsed.positionsByEntity,
          cardOffsetsByEntity: parsed.cardOffsetsByEntity || { TRM: {}, WTH: {}, GRS: {} },
          collapsedIdsByEntity: parsed.collapsedIdsByEntity || { TRM: [], WTH: [], GRS: [] },
          auditLogs: parsed.auditLogs,
          lastUpdated: parsed.lastUpdated || fallback.lastUpdated,
        };
      }
    }
  } catch {
    // Fallback to initial seed data
  }
  return fallback;
}

function persistStore(nextStore: PersistedStore): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextStore));
    return true;
  } catch {
    return false;
  }
}

export default function App() {
  const [store, setStore] = useState<PersistedStore>(() => loadInitialStore());
  const [dirtyEntities, setDirtyEntities] = useState<Set<EntityId>>(() => new Set());
  const dirtyEntitiesRef = useRef<Set<EntityId>>(dirtyEntities);
  dirtyEntitiesRef.current = dirtyEntities;

  const [roleScope, setRoleScope] = useState<RoleScope>('ADMIN_ALL');
  const [isSaving, setIsSaving] = useState(false);

  // Track cloud document IDs & content signatures so saves only transmit modified documents
  const cloudPositionIdsRef = useRef<Record<EntityId, Set<string>>>({
    TRM: new Set(),
    WTH: new Set(),
    GRS: new Set(),
  });
  const cloudPositionSignaturesRef = useRef<Record<EntityId, Map<string, string>>>({
    TRM: new Map(),
    WTH: new Map(),
    GRS: new Map(),
  });
  const cloudDepartmentIdsRef = useRef<Record<EntityId, Set<string>>>({
    TRM: new Set(),
    WTH: new Set(),
    GRS: new Set(),
  });
  const cloudDepartmentSignaturesRef = useRef<Record<EntityId, Map<string, string>>>({
    TRM: new Map(),
    WTH: new Map(),
    GRS: new Map(),
  });
  const cloudJobTitleIdsRef = useRef<Set<string>>(new Set());
  const cloudAffiliationIdsRef = useRef<Set<string>>(new Set());
  const cloudPersonIdsRef = useRef<Set<string>>(new Set());

  const [activeEntityId, setActiveEntityId] = useState<EntityId>('TRM');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('full-chart');
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('ALL');
  const [mainDepartmentFilter, setMainDepartmentFilter] = useState('ALL');
  const [subDepartmentFilter, setSubDepartmentFilter] = useState('ALL');
  const [affiliationFilter, setAffiliationFilter] = useState<AffiliationFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ACTIVE_ALL');
  const [focusDepartment, setFocusDepartment] = useState('');
  const [resetSignal, setResetSignal] = useState(0);

  // Modals
  const [positionModalState, setPositionModalState] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    draftKind: 'new' | 'clone' | 'subordinate';
    posId: string | null;
    cloneDraft: PositionDraft | null;
  }>({ open: false, mode: 'add', draftKind: 'new', posId: null, cloneDraft: null });
  const [entityEditModalOpen, setEntityEditModalOpen] = useState(false);
  const [catalogsModalOpen, setCatalogsModalOpen] = useState(false);
  const [personsModalOpen, setPersonsModalOpen] = useState(false);
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [jsonModalState, setJsonModalState] = useState<{
    open: boolean;
    mode: 'export' | 'import';
  }>({ open: false, mode: 'export' });

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, type: 'info' | 'error' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  // Real-time Firestore cloud sync (open live updates across all visitors and devices)
  useEffect(() => {
    const unsubscribe = subscribeOrgCloudData({
      onEntities: ({ entities, collapsedByEntity, savedEntityIds, latestUpdatedAt }) => {
        if (savedEntityIds.size === 0) return;
        setStore((prev) => {
          const nextEntities = prev.entities.map((existing) => {
            if (dirtyEntitiesRef.current.has(existing.id)) return existing;
            const cloudMatch = entities.find((e) => e.id === existing.id);
            return cloudMatch ? { ...existing, ...cloudMatch } : existing;
          });
          const nextCollapsed = { ...prev.collapsedIdsByEntity };
          (Object.keys(collapsedByEntity) as EntityId[]).forEach((eid) => {
            if (!dirtyEntitiesRef.current.has(eid) && collapsedByEntity[eid]) {
              nextCollapsed[eid] = collapsedByEntity[eid]!;
            }
          });
          const nextStore: PersistedStore = {
            ...prev,
            entities: nextEntities,
            collapsedIdsByEntity: nextCollapsed,
            lastUpdated: latestUpdatedAt || prev.lastUpdated,
          };
          persistStore(nextStore);
          return nextStore;
        });
      },
      onEntityDepartments: ({ entityId, departments, departmentIds }) => {
        cloudDepartmentIdsRef.current[entityId] = departmentIds;
        const deptSigMap = new Map<string, string>();
        departments.forEach((d) => deptSigMap.set(d.id, serializeDepartmentForDiff(d)));
        cloudDepartmentSignaturesRef.current[entityId] = deptSigMap;
        if (departmentIds.size === 0) return;
        setStore((prev) => {
          const nextStore: PersistedStore = {
            ...prev,
            departmentsByEntity: {
              ...prev.departmentsByEntity,
              [entityId]: departments,
            },
          };
          persistStore(nextStore);
          return nextStore;
        });
      },
      onEntityPositions: ({ entityId, positions, offsets, positionIds }) => {
        cloudPositionIdsRef.current[entityId] = positionIds;
        const posSigMap = new Map<string, string>();
        positions.forEach((p) => posSigMap.set(p.id, serializePositionForDiff(p, offsets[p.id])));
        cloudPositionSignaturesRef.current[entityId] = posSigMap;
        if (positionIds.size === 0) return;
        if (dirtyEntitiesRef.current.has(entityId)) return;
        setStore((prev) => {
          const nextStore: PersistedStore = {
            ...prev,
            positionsByEntity: {
              ...prev.positionsByEntity,
              [entityId]: positions,
            },
            cardOffsetsByEntity: {
              ...prev.cardOffsetsByEntity,
              [entityId]: offsets,
            },
          };
          persistStore(nextStore);
          return nextStore;
        });
      },
      onJobTitles: ({ jobTitles, jobTitleIds }) => {
        cloudJobTitleIdsRef.current = jobTitleIds;
        if (jobTitleIds.size === 0) return;
        setStore((prev) => {
          const nextStore: PersistedStore = {
            ...prev,
            jobTitles,
          };
          persistStore(nextStore);
          return nextStore;
        });
      },
      onAffiliations: ({ affiliations, affiliationIds }) => {
        cloudAffiliationIdsRef.current = affiliationIds;
        if (affiliationIds.size === 0) return;
        setStore((prev) => {
          const nextStore: PersistedStore = {
            ...prev,
            affiliations,
          };
          persistStore(nextStore);
          return nextStore;
        });
      },
      onPersons: ({ persons, personIds }) => {
        cloudPersonIdsRef.current = personIds;
        if (persons.length === 0) return;
        setStore((prev) => {
          const byId = new Map<string, PersonRecord>();
          prev.persons.forEach((p) => byId.set(p.id, p));
          persons.forEach((p) => byId.set(p.id, p));
          const merged = Array.from(byId.values()).sort((a, b) =>
            a.id.localeCompare(b.id)
          );
          const nextStore: PersistedStore = { ...prev, persons: merged };
          persistStore(nextStore);
          return nextStore;
        });
      },
      onAuditLogs: ({ logs }) => {
        if (logs.length === 0) return;
        setStore((prev) => {
          const nextStore: PersistedStore = {
            ...prev,
            auditLogs: logs,
            lastUpdated: logs[0]?.timestamp || prev.lastUpdated,
          };
          persistStore(nextStore);
          return nextStore;
        });
      },
      onError: () => {
        showToast('تعذر مزامنة التحديثات الحية من قاعدة البيانات السحابية.', 'error');
      },
    });

    return () => {
      unsubscribe();
    };
  }, [showToast]);

  const canEditActiveEntity = useCallback(
    () => canEditEntity(roleScope, activeEntityId),
    [roleScope, activeEntityId]
  );

  const notifyEditBlocked = useCallback(() => {
    showToast('صلاحيتك الحالية لا تسمح بتعديل بيانات هذا الكيان (عزل الكيانات مفعل).', 'error');
  }, [showToast]);

  const activeEntity = useMemo(
    () => store.entities.find((e) => e.id === activeEntityId) || store.entities[0],
    [store.entities, activeEntityId]
  );

  const activeEntityDepartments = useMemo(
    () => store.departmentsByEntity[activeEntityId] || [],
    [store.departmentsByEntity, activeEntityId]
  );

  const activeCardOffsets = useMemo(
    () => store.cardOffsetsByEntity[activeEntityId] || {},
    [store.cardOffsetsByEntity, activeEntityId]
  );

  const activeCollapsedIds = useMemo(
    () => new Set(store.collapsedIdsByEntity[activeEntityId] || []),
    [store.collapsedIdsByEntity, activeEntityId]
  );

  const getRoleLabel = useCallback(
    (scope: RoleScope = roleScope) => {
      const found = ROLE_SCOPE_OPTIONS.find((opt) => opt.value === scope);
      return found ? found.label.replace('صلاحية: ', '') : 'مدير النظام';
    },
    [roleScope]
  );

  const getPersonName = useCallback(
    (personId: string | null) => {
      if (!personId) return null;
      const p = store.persons.find((item) => item.id === personId);
      return p ? p.fullName : null;
    },
    [store.persons]
  );

  const getPersonPositions = useCallback(
    (personId: string) => {
      const result: PositionRecord[] = [];
      (Object.keys(store.positionsByEntity) as EntityId[]).forEach((eid) => {
        store.positionsByEntity[eid].forEach((pos) => {
          if (!pos.archived && pos.personId === personId) {
            result.push(pos);
          }
        });
      });
      return result;
    },
    [store.positionsByEntity]
  );

  const activeEntityPositions = useMemo(
    () => store.positionsByEntity[activeEntityId] || [],
    [store.positionsByEntity, activeEntityId]
  );

  // Compute strict 6-level hierarchy metadata & top-down sort order for active entity
  const activeHierarchyMap = useMemo(
    () => computeHierarchyMap(activeEntityPositions.filter((p) => !p.archived)),
    [activeEntityPositions]
  );

  // Ordered Main Departments strictly top-down from pyramid apex (Executive -> 5 main depts -> rest)
  const activeMainDepartments = useMemo(() => {
    const rawNames: string[] = [];
    activeEntityDepartments
      .filter((d) => d.level === 'main')
      .forEach((d) => rawNames.push(d.name));
    activeEntityPositions
      .filter((p) => !p.archived)
      .forEach((p) => {
        const resolved = resolvePositionDepartments(p, activeEntityDepartments);
        if (resolved.mainDepartment) rawNames.push(resolved.mainDepartment);
      });
    return sortDepartmentNamesTopDown({
      names: rawNames,
      level: 'main',
      entityDepartments: activeEntityDepartments,
      positions: activeEntityPositions,
      hierarchyMap: activeHierarchyMap,
    });
  }, [activeEntityDepartments, activeEntityPositions, activeHierarchyMap]);

  // Sub-Departments cascading from mainDepartmentFilter, strictly ordered top-down
  const activeSubDepartments = useMemo(() => {
    const selectedMain =
      mainDepartmentFilter !== 'ALL'
        ? activeEntityDepartments.find(
            (d) => d.level === 'main' && d.name === mainDepartmentFilter
          )
        : null;

    const rawNames: string[] = [];
    activeEntityDepartments
      .filter((d) => {
        if (d.level !== 'sub') return false;
        if (mainDepartmentFilter === 'ALL') return true;
        return selectedMain ? d.parentDepartmentId === selectedMain.id : false;
      })
      .forEach((d) => rawNames.push(d.name));

    activeEntityPositions
      .filter((p) => !p.archived)
      .forEach((p) => {
        const resolved = resolvePositionDepartments(p, activeEntityDepartments);
        if (!resolved.subDepartment) return;
        if (
          mainDepartmentFilter !== 'ALL' &&
          resolved.mainDepartment !== mainDepartmentFilter
        ) {
          return;
        }
        rawNames.push(resolved.subDepartment);
      });

    return sortDepartmentNamesTopDown({
      names: rawNames,
      level: 'sub',
      entityDepartments: activeEntityDepartments,
      positions: activeEntityPositions,
      hierarchyMap: activeHierarchyMap,
    });
  }, [activeEntityDepartments, activeEntityPositions, activeHierarchyMap, mainDepartmentFilter]);

  const resolvedFocusDepartment = useMemo(() => {
    if (focusDepartment && activeMainDepartments.includes(focusDepartment)) {
      return focusDepartment;
    }
    return activeMainDepartments[0] || '';
  }, [focusDepartment, activeMainDepartments]);

  // Scoped positions for Header affiliation analytics (respects department scope, ignores affiliation filter itself so user sees all counts)
  const { scopedPositionsForAffiliation, affiliationScopeLabel } = useMemo(() => {
    const activeOnly = activeEntityPositions.filter((p) => !p.archived);
    const activeMain =
      displayMode === 'department-focus' && resolvedFocusDepartment
        ? resolvedFocusDepartment
        : mainDepartmentFilter !== 'ALL'
        ? mainDepartmentFilter
        : null;
    const activeSub = subDepartmentFilter !== 'ALL' ? subDepartmentFilter : null;

    if (!activeMain && !activeSub) {
      return { scopedPositionsForAffiliation: activeOnly, affiliationScopeLabel: null };
    }

    const scoped = activeOnly.filter((pos) => {
      const resolved = resolvePositionDepartments(pos, activeEntityDepartments);
      if (activeMain && resolved.mainDepartment !== activeMain) return false;
      if (activeSub && resolved.subDepartment !== activeSub) return false;
      return true;
    });

    const label = activeSub
      ? activeMain
        ? `${activeMain} / ${activeSub}`
        : activeSub
      : activeMain;

    return { scopedPositionsForAffiliation: scoped, affiliationScopeLabel: label };
  }, [
    activeEntityPositions,
    activeEntityDepartments,
    displayMode,
    resolvedFocusDepartment,
    mainDepartmentFilter,
    subDepartmentFilter,
  ]);

  const affiliationBreakdown = useMemo(
    () => computeAffiliationBreakdown(scopedPositionsForAffiliation, store.affiliations),
    [scopedPositionsForAffiliation, store.affiliations]
  );

  // Real-time 6-Level Executive Analytics (respects active department/affiliation/status/search filters except levelFilter itself)
  const levelAnalytics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const scopedForLevels = activeEntityPositions.filter((pos) => {
      if (pos.archived) return false;
      if (statusFilter === 'acting') {
        if (!isActingPosition(pos)) return false;
      } else if (statusFilter !== 'ACTIVE_ALL' && statusFilter !== 'ARCHIVED' && pos.employmentStatus !== statusFilter) {
        return false;
      }
      const resolved = resolvePositionDepartments(pos, activeEntityDepartments);
      if (mainDepartmentFilter !== 'ALL' && resolved.mainDepartment !== mainDepartmentFilter) {
        return false;
      }
      if (subDepartmentFilter !== 'ALL' && resolved.subDepartment !== subDepartmentFilter) {
        return false;
      }
      if (!matchesAffiliationFilter(pos, affiliationFilter)) {
        return false;
      }
      if (q) {
        const pName = (getPersonName(pos.personId) || '').toLowerCase();
        const affName = (pos.employmentAffiliation || '').toLowerCase();
        const match =
          pos.id.toLowerCase().includes(q) ||
          pos.jobTitle.toLowerCase().includes(q) ||
          pos.department.toLowerCase().includes(q) ||
          resolved.mainDepartment.toLowerCase().includes(q) ||
          resolved.subDepartment.toLowerCase().includes(q) ||
          affName.includes(q) ||
          pName.includes(q);
        if (!match) return false;
      }
      return true;
    });
    return computeLevelAnalytics(scopedForLevels, activeHierarchyMap, getPersonName);
  }, [
    activeEntityPositions,
    activeEntityDepartments,
    activeHierarchyMap,
    statusFilter,
    mainDepartmentFilter,
    subDepartmentFilter,
    affiliationFilter,
    searchQuery,
    getPersonName,
  ]);

  const activeAffiliationOptions = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();
    [...store.affiliations]
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ar'))
      .forEach((aff) => {
        const clean = aff.name.trim();
        if (clean && !seen.has(clean)) {
          seen.add(clean);
          ordered.push(clean);
        }
      });
    activeEntityPositions
      .filter((p) => !p.archived)
      .forEach((p) => {
        const clean = (p.employmentAffiliation || '').trim();
        if (clean && !seen.has(clean)) {
          seen.add(clean);
          ordered.push(clean);
        }
      });
    return ordered;
  }, [store.affiliations, activeEntityPositions]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    levelFilter !== 'ALL' ||
    mainDepartmentFilter !== 'ALL' ||
    subDepartmentFilter !== 'ALL' ||
    affiliationFilter !== 'ALL' ||
    statusFilter !== 'ACTIVE_ALL';

  const handleClearAllFilters = useCallback(() => {
    setSearchQuery('');
    setLevelFilter('ALL');
    setMainDepartmentFilter('ALL');
    setSubDepartmentFilter('ALL');
    setAffiliationFilter('ALL');
    setStatusFilter('ACTIVE_ALL');
    if (displayMode === 'department-focus') {
      setDisplayMode('full-chart');
    }
    setResetSignal((s) => s + 1);
  }, [displayMode]);

  const filteredPositions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = activeEntityPositions.filter((pos) => {
      if (statusFilter === 'ARCHIVED') {
        if (!pos.archived) return false;
      } else {
        if (pos.archived) return false;
        if (statusFilter === 'acting') {
          if (!isActingPosition(pos)) return false;
        } else if (statusFilter !== 'ACTIVE_ALL' && pos.employmentStatus !== statusFilter) {
          return false;
        }
      }

      if (statusFilter !== 'ARCHIVED' && !matchesLevelFilter(pos.id, levelFilter, activeHierarchyMap)) {
        return false;
      }

      const resolved = resolvePositionDepartments(pos, activeEntityDepartments);

      if (displayMode === 'department-focus' && resolvedFocusDepartment) {
        if (resolved.mainDepartment !== resolvedFocusDepartment) return false;
        if (subDepartmentFilter !== 'ALL' && resolved.subDepartment !== subDepartmentFilter) {
          return false;
        }
      } else {
        if (
          mainDepartmentFilter !== 'ALL' &&
          resolved.mainDepartment !== mainDepartmentFilter
        ) {
          return false;
        }
        if (
          subDepartmentFilter !== 'ALL' &&
          resolved.subDepartment !== subDepartmentFilter
        ) {
          return false;
        }
      }

      if (!matchesAffiliationFilter(pos, affiliationFilter)) {
        return false;
      }

      if (q) {
        const pName = (getPersonName(pos.personId) || '').toLowerCase();
        const affName = (pos.employmentAffiliation || '').toLowerCase();
        const match =
          pos.id.toLowerCase().includes(q) ||
          pos.jobTitle.toLowerCase().includes(q) ||
          pos.department.toLowerCase().includes(q) ||
          resolved.mainDepartment.toLowerCase().includes(q) ||
          resolved.subDepartment.toLowerCase().includes(q) ||
          affName.includes(q) ||
          pName.includes(q);
        if (!match) return false;
      }
      return true;
    });
    return sortPositionsTopDown(matched, activeHierarchyMap);
  }, [
    activeEntityPositions,
    activeEntityDepartments,
    activeHierarchyMap,
    statusFilter,
    levelFilter,
    displayMode,
    resolvedFocusDepartment,
    mainDepartmentFilter,
    subDepartmentFilter,
    affiliationFilter,
    searchQuery,
    getPersonName,
  ]);

  const createAuditEntry = useCallback(
    (
      prevLogs: AuditLogEntry[],
      operation: string,
      targetId: string,
      before: unknown,
      after: unknown,
      reason: string,
      entityId: EntityId | 'ALL' = activeEntityId
    ): { entry: AuditLogEntry; logs: AuditLogEntry[]; timestamp: string } => {
      const ts = new Date().toISOString().slice(0, 16).replace('T', ' ');
      const uniqueSuffix = `${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`.toUpperCase();
      const actorName = getRoleLabel();
      const entry: AuditLogEntry = {
        id: `AUD-${uniqueSuffix}`,
        timestamp: ts,
        user: actorName,
        entityId,
        operation,
        targetId,
        reason: reason || 'تعديل إداري',
        before,
        after,
      };
      return { entry, logs: [entry, ...prevLogs], timestamp: ts };
    },
    [activeEntityId, getRoleLabel]
  );

  // Handlers
  const handleSelectEntity = (eid: EntityId) => {
    setActiveEntityId(eid);
    setLevelFilter('ALL');
    setMainDepartmentFilter('ALL');
    setSubDepartmentFilter('ALL');
    setAffiliationFilter('ALL');
    setFocusDepartment('');
    setResetSignal((s) => s + 1);
  };

  const handleOpenDepartmentTree = (deptName: string) => {
    if (!deptName) return;
    setFocusDepartment(deptName);
    setMainDepartmentFilter(deptName);
    setSubDepartmentFilter('ALL');
    setStore((prev) => ({
      ...prev,
      collapsedIdsByEntity: { ...prev.collapsedIdsByEntity, [activeEntityId]: [] },
    }));
    setDisplayMode('department-focus');
    setResetSignal((s) => s + 1);
  };

  const handleSaveTreeChanges = async () => {
    if (!canEditActiveEntity()) {
      notifyEditBlocked();
      return;
    }
    if (isSaving) return;

    const entityPositions = store.positionsByEntity[activeEntityId] || [];
    const entityDepartments = store.departmentsByEntity[activeEntityId] || [];
    const entityOffsets = store.cardOffsetsByEntity[activeEntityId] || {};
    const entityCollapsed = store.collapsedIdsByEntity[activeEntityId] || [];
    const offsetsCount = Object.keys(entityOffsets).length;

    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      'حفظ تعديلات الشجرة والهيكل',
      activeEntityId,
      null,
      {
        entityName: activeEntity.name,
        activePositionsCount: entityPositions.filter((p) => !p.archived).length,
        departmentsCount: entityDepartments.length,
        customPositionedCards: offsetsCount,
      },
      `حفظ واعتماد تعديلات شجرة ${activeEntity.name}`
    );

    setIsSaving(true);
    try {
      const saveResult = await saveEntityTreeToCloud({
        entity: activeEntity,
        positions: entityPositions,
        departments: entityDepartments,
        jobTitles: store.jobTitles,
        affiliations: store.affiliations,
        offsets: entityOffsets,
        collapsedIds: entityCollapsed,
        persons: store.persons,
        existingCloudPositionIds: cloudPositionIdsRef.current[activeEntityId],
        existingCloudDepartmentIds: cloudDepartmentIdsRef.current[activeEntityId],
        existingCloudJobTitleIds: cloudJobTitleIdsRef.current,
        existingCloudAffiliationIds: cloudAffiliationIdsRef.current,
        existingCloudPersonIds: cloudPersonIdsRef.current,
        cloudPositionSignatures: cloudPositionSignaturesRef.current[activeEntityId],
        cloudDepartmentSignatures: cloudDepartmentSignaturesRef.current[activeEntityId],
        auditEntry: entry,
        uid: roleScope,
      });

      // Refresh cached cloud signatures immediately after differential commit
      const nextPosSigMap = new Map<string, string>();
      entityPositions.forEach((p) =>
        nextPosSigMap.set(p.id, serializePositionForDiff(p, entityOffsets[p.id]))
      );
      cloudPositionSignaturesRef.current[activeEntityId] = nextPosSigMap;
      const nextDeptSigMap = new Map<string, string>();
      entityDepartments.forEach((d) => nextDeptSigMap.set(d.id, serializeDepartmentForDiff(d)));
      cloudDepartmentSignaturesRef.current[activeEntityId] = nextDeptSigMap;

      const nextStore: PersistedStore = {
        ...store,
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      persistStore(nextStore);
      setStore(nextStore);
      setDirtyEntities((prev) => clearEntityDirty(prev, activeEntityId));
      const changedCount =
        saveResult.writtenPositions +
        saveResult.deletedPositions +
        saveResult.writtenDepartments;
      showToast(
        changedCount > 0
          ? `تم حفظ ${changedCount} تعديل في "${activeEntity.name}" بسرعة فائقة.`
          : `تم اعتماد حالة "${activeEntity.name}" في قاعدة البيانات السحابية بنجاح.`
      );
    } catch {
      showToast('تعذر حفظ التعديلات في قاعدة البيانات السحابية. تحقق من اتصال الإنترنت.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenEditActiveEntity = () => {
    if (!canEditActiveEntity()) {
      notifyEditBlocked();
      return;
    }
    setEntityEditModalOpen(true);
  };

  const handleSaveEntityDetails = async (updates: {
    name: string;
    description: string;
    reason: string;
  }) => {
    if (!canEditActiveEntity()) {
      notifyEditBlocked();
      return;
    }

    const before = { name: activeEntity.name, description: activeEntity.description || '' };
    let nextEntities: EntityDefinition[];
    try {
      nextEntities = updateEntityMetadata(store.entities, activeEntityId, updates);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'يرجى إدخال اسم صالح.', 'error');
      return;
    }

    const updatedEntity = nextEntities.find((e) => e.id === activeEntityId) || activeEntity;
    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      'تعديل بيانات الشركة / الكيان',
      activeEntityId,
      before,
      { name: updatedEntity.name, description: updatedEntity.description || '' },
      updates.reason || 'تحديث بيانات الكيان'
    );

    setIsSaving(true);
    try {
      await saveEntityMetadataToCloud({
        entity: updatedEntity,
        collapsedIds: store.collapsedIdsByEntity[activeEntityId] || [],
        auditEntry: entry,
        uid: roleScope,
      });

      const nextStore: PersistedStore = {
        ...store,
        entities: nextEntities,
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      setEntityEditModalOpen(false);
      showToast(`تم حفظ تعديل بيانات "${updatedEntity.name}" بنجاح.`);
    } catch {
      showToast('تعذر حفظ تعديل بيانات الشركة في قاعدة البيانات السحابية.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleMainDepartmentFilterChange = (dept: string) => {
    setMainDepartmentFilter(dept);
    setSubDepartmentFilter('ALL');
    if (displayMode !== 'employee-list') {
      if (dept === 'ALL') {
        setDisplayMode('full-chart');
        setResetSignal((s) => s + 1);
      } else {
        setFocusDepartment(dept);
        setStore((prev) => ({
          ...prev,
          collapsedIdsByEntity: { ...prev.collapsedIdsByEntity, [activeEntityId]: [] },
        }));
        setDisplayMode('department-focus');
        setResetSignal((s) => s + 1);
      }
    }
  };

  const handleSubDepartmentFilterChange = (subDept: string) => {
    setSubDepartmentFilter(subDept);
    if (displayMode !== 'employee-list') {
      setResetSignal((s) => s + 1);
    }
  };

  const handleAffiliationFilterChange = (nextAff: AffiliationFilter) => {
    setAffiliationFilter(nextAff);
    if (displayMode !== 'employee-list') {
      setResetSignal((s) => s + 1);
    }
  };

  const handleStatusFilterChange = (status: StatusFilter) => {
    setStatusFilter(status);
    if (status === 'ARCHIVED') {
      setDisplayMode('employee-list');
    }
  };

  const handleDisplayModeChange = (mode: DisplayMode) => {
    setDisplayMode(mode);
    if (mode !== 'employee-list') {
      setResetSignal((s) => s + 1);
    }
  };

  const handleLevelFilterChange = (nextLevel: LevelFilter) => {
    setLevelFilter(nextLevel);
    if (displayMode !== 'employee-list') {
      setResetSignal((s) => s + 1);
    }
  };

  const handleOpenAddPosition = () => {
    if (!canEditActiveEntity()) {
      notifyEditBlocked();
      return;
    }
    setPositionModalState({
      open: true,
      mode: 'add',
      draftKind: 'new',
      posId: null,
      cloneDraft: null,
    });
  };

  const handleOpenEditPosition = (posId: string) => {
    if (!canEditActiveEntity()) {
      notifyEditBlocked();
      return;
    }
    setPositionModalState({
      open: true,
      mode: 'edit',
      draftKind: 'new',
      posId,
      cloneDraft: null,
    });
  };

  const handleClonePosition = (posId: string) => {
    if (!canEditActiveEntity()) {
      notifyEditBlocked();
      return;
    }
    const source = activeEntityPositions.find((p) => p.id === posId);
    if (!source) return;
    const draft = buildClonedPositionDraft(
      source,
      activeEntityPositions,
      activeEntityDepartments,
      activeEntityId
    );
    setPositionModalState({
      open: true,
      mode: 'add',
      draftKind: 'clone',
      posId: null,
      cloneDraft: draft,
    });
  };

  const handleAddSubordinate = (parentPosId: string) => {
    if (!canEditActiveEntity()) {
      notifyEditBlocked();
      return;
    }
    const parent = activeEntityPositions.find((p) => p.id === parentPosId);
    if (!parent) return;
    const draft = buildSubordinateDraft({
      parent,
      allEntityPositions: activeEntityPositions,
      entityDepartments: activeEntityDepartments,
      entityId: activeEntityId,
      hierarchyMap: activeHierarchyMap,
    });
    setPositionModalState({
      open: true,
      mode: 'add',
      draftKind: 'subordinate',
      posId: null,
      cloneDraft: draft,
    });
  };

  const handleChangeConnectorSide = (posId: string, side: ConnectorSide) => {
    if (!canEditActiveEntity()) {
      notifyEditBlocked();
      return;
    }
    const existing = activeEntityPositions.find((p) => p.id === posId);
    if (!existing) return;
    const beforeSide = existing.connectorSide || 'bottom';
    if (beforeSide === side) return;

    setStore((prev) => {
      const nextOffsets = { ...(prev.cardOffsetsByEntity[activeEntityId] || {}) };
      delete nextOffsets[posId];
      return {
        ...prev,
        positionsByEntity: {
          ...prev.positionsByEntity,
          [activeEntityId]: prev.positionsByEntity[activeEntityId].map((p) =>
            p.id === posId ? { ...p, connectorSide: side } : p
          ),
        },
        cardOffsetsByEntity: {
          ...prev.cardOffsetsByEntity,
          [activeEntityId]: nextOffsets,
        },
      };
    });
    setDirtyEntities((prev) => markEntityDirty(prev, activeEntityId));
    showToast(
      `تم تغيير مخرج السلك إلى "${CONNECTOR_SIDE_SHORT_LABELS[side]}" — اضغط "حفظ تعديلات الشجرة" لاعتماد الحفظ.`
    );
  };

  const handleQuickUpdatePosition = async (updatedPos: PositionRecord): Promise<void> => {
    if (!canEditActiveEntity()) {
      notifyEditBlocked();
      return;
    }
    const before = activeEntityPositions.find((p) => p.id === updatedPos.id) || null;
    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      'تحديث سريع لمنصب من جدول قاعدة البيانات',
      updatedPos.id,
      before,
      updatedPos,
      'تعديل مباشر من إدارة الجداول'
    );
    try {
      const offset = (store.cardOffsetsByEntity[activeEntityId] || {})[updatedPos.id];
      await saveSinglePositionToCloud({
        entity: activeEntity,
        collapsedIds: store.collapsedIdsByEntity[activeEntityId] || [],
        position: updatedPos,
        offset,
        auditEntry: entry,
        uid: roleScope,
      });
      cloudPositionSignaturesRef.current[activeEntityId].set(
        updatedPos.id,
        serializePositionForDiff(updatedPos, offset)
      );
      const nextStore: PersistedStore = {
        ...store,
        positionsByEntity: {
          ...store.positionsByEntity,
          [activeEntityId]: activeEntityPositions.map((p) =>
            p.id === updatedPos.id ? updatedPos : p
          ),
        },
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      showToast(`تم حفظ تعديل "${updatedPos.jobTitle}" فورياً.`);
    } catch {
      showToast('تعذر حفظ تعديل المنصب في قاعدة البيانات السحابية.', 'error');
    }
  };

  const handleSavePosition = (data: {
    mode: 'add' | 'edit';
    id: string;
    mainDepartment: string;
    subDepartment: string;
    department: string;
    jobTitle: string;
    parentPositionId: string | null;
    personId: string | null;
    employmentStatus: EmploymentStatus;
    assignmentType: AssignmentType;
    employmentAffiliation: string;
    orgLevel?: OrgLevel;
    connectorSide: ConnectorSide;
    notes: string;
    reason: string;
  }) => {
    if (data.mode === 'add') {
      if (activeEntityPositions.some((p) => p.id === data.id)) {
        showToast('معرف المنصب موجود مسبقاً في هذا الكيان.', 'error');
        return;
      }
      const newPos: PositionRecord = {
        id: data.id,
        entityId: activeEntityId,
        personId: data.personId,
        employeeName: getPersonName(data.personId),
        jobTitle: data.jobTitle,
        department: data.department,
        mainDepartment: data.mainDepartment,
        subDepartment: data.subDepartment,
        employmentAffiliation: data.employmentAffiliation || undefined,
        orgLevel: data.orgLevel,
        connectorSide: data.connectorSide,
        parentPositionId: data.parentPositionId,
        employmentStatus: data.employmentStatus,
        assignmentType: data.assignmentType,
        notes: data.notes,
        sourceStatus: 'confirmed',
        archived: false,
      };
      const opLabel =
        positionModalState.draftKind === 'subordinate'
          ? 'إضافة منصب تابع في التسلسل الهرمي'
          : positionModalState.draftKind === 'clone'
          ? 'نسخ وإضافة بطاقة وظيفية'
          : 'إضافة منصب';
      setStore((prev) => {
        const { logs, timestamp } = createAuditEntry(
          prev.auditLogs,
          opLabel,
          data.id,
          null,
          newPos,
          data.reason || 'تعديل إداري'
        );
        return {
          ...prev,
          positionsByEntity: {
            ...prev.positionsByEntity,
            [activeEntityId]: [...prev.positionsByEntity[activeEntityId], newPos],
          },
          auditLogs: logs,
          lastUpdated: timestamp,
        };
      });
      setDirtyEntities((prev) => markEntityDirty(prev, activeEntityId));
      showToast('تمت إضافة البطاقة — اضغط "حفظ تعديلات الشجرة" لاعتماد الحفظ.');
    } else {
      const existing = activeEntityPositions.find((p) => p.id === data.id);
      if (!existing) return;
      const before = { ...existing };
      const updated: PositionRecord = {
        ...existing,
        department: data.department,
        mainDepartment: data.mainDepartment,
        subDepartment: data.subDepartment,
        employmentAffiliation: data.employmentAffiliation || undefined,
        orgLevel: data.orgLevel,
        connectorSide: data.connectorSide,
        jobTitle: data.jobTitle,
        parentPositionId: data.parentPositionId,
        personId: data.personId,
        employeeName: getPersonName(data.personId),
        employmentStatus: data.employmentStatus,
        assignmentType: data.assignmentType,
        notes: data.notes,
      };
      setStore((prev) => {
        const { logs, timestamp } = createAuditEntry(
          prev.auditLogs,
          'تعديل منصب / تبعية',
          data.id,
          before,
          updated,
          data.reason || 'تعديل إداري'
        );
        return {
          ...prev,
          positionsByEntity: {
            ...prev.positionsByEntity,
            [activeEntityId]: prev.positionsByEntity[activeEntityId].map((p) =>
              p.id === data.id ? updated : p
            ),
          },
          auditLogs: logs,
          lastUpdated: timestamp,
        };
      });
      setDirtyEntities((prev) => markEntityDirty(prev, activeEntityId));
      showToast('تم تحديث المنصب — اضغط "حفظ تعديلات الشجرة" لاعتماد الحفظ.');
    }
    setPositionModalState({
      open: false,
      mode: 'add',
      draftKind: 'new',
      posId: null,
      cloneDraft: null,
    });
  };

  const handleDetachEmployee = (posId: string, reason: string) => {
    const pos = activeEntityPositions.find((p) => p.id === posId);
    if (!pos) return;
    const before = {
      personId: pos.personId,
      employeeName: getPersonName(pos.personId),
      employmentStatus: pos.employmentStatus,
    };
    setStore((prev) => {
      const { logs, timestamp } = createAuditEntry(
        prev.auditLogs,
        'فصل موظف عن المنصب (مع بقاء ملف الشخص)',
        posId,
        before,
        { personId: null, employmentStatus: 'vacant' },
        reason || 'فصل الارتباط الوظيفي'
      );
      return {
        ...prev,
        positionsByEntity: {
          ...prev.positionsByEntity,
          [activeEntityId]: prev.positionsByEntity[activeEntityId].map((p) =>
            p.id === posId
              ? { ...p, personId: null, employeeName: null, employmentStatus: 'vacant' }
              : p
          ),
        },
        auditLogs: logs,
        lastUpdated: timestamp,
      };
    });
    setPositionModalState({
      open: false,
      mode: 'add',
      draftKind: 'new',
      posId: null,
      cloneDraft: null,
    });
    setDirtyEntities((prev) => markEntityDirty(prev, activeEntityId));
    showToast('تم فصل الموظف عن المنصب دون حذف ملفه الشخصي.');
  };

  const handleArchivePosition = (posId: string, reason: string) => {
    const pos = activeEntityPositions.find((p) => p.id === posId);
    if (!pos) return;
    setStore((prev) => {
      const { logs, timestamp } = createAuditEntry(
        prev.auditLogs,
        'أرشفة منصب',
        posId,
        { archived: false },
        { archived: true },
        reason || 'أرشفة المنصب'
      );
      return {
        ...prev,
        positionsByEntity: {
          ...prev.positionsByEntity,
          [activeEntityId]: prev.positionsByEntity[activeEntityId].map((p) =>
            p.id === posId ? { ...p, archived: true } : p
          ),
        },
        auditLogs: logs,
        lastUpdated: timestamp,
      };
    });
    setPositionModalState({
      open: false,
      mode: 'add',
      draftKind: 'new',
      posId: null,
      cloneDraft: null,
    });
    setDirtyEntities((prev) => markEntityDirty(prev, activeEntityId));
    showToast('تمت أرشفة المنصب ويمكن استعادته من تصفية المؤرشف.');
  };

  const handleDeletePosition = (posId: string, reason: string) => {
    const hasChildren = activeEntityPositions.some(
      (p) => !p.archived && p.parentPositionId === posId
    );
    if (hasChildren) {
      showToast('لا يمكن حذف منصب لديه مناصب تابعة نشطة. قم بتغيير التبعية أولاً.', 'error');
      return;
    }
    const removed = activeEntityPositions.find((p) => p.id === posId);
    if (!removed) return;
    setStore((prev) => {
      const { logs, timestamp } = createAuditEntry(
        prev.auditLogs,
        'حذف منصب بضوابط',
        posId,
        removed,
        null,
        reason || 'حذف معتمد'
      );
      return {
        ...prev,
        positionsByEntity: {
          ...prev.positionsByEntity,
          [activeEntityId]: prev.positionsByEntity[activeEntityId].filter(
            (p) => p.id !== posId
          ),
        },
        auditLogs: logs,
        lastUpdated: timestamp,
      };
    });
    setPositionModalState({
      open: false,
      mode: 'add',
      draftKind: 'new',
      posId: null,
      cloneDraft: null,
    });
    setDirtyEntities((prev) => markEntityDirty(prev, activeEntityId));
    showToast('تم حذف المنصب مع الاحتفاظ بملفات الأشخاص وسجل التدقيق.');
  };

  const handleRestorePosition = (posId: string) => {
    if (!canEditActiveEntity()) {
      showToast('صلاحيتك لا تسمح باستعادة سجلات هذا الكيان.', 'error');
      return;
    }
    setStore((prev) => {
      const { logs, timestamp } = createAuditEntry(
        prev.auditLogs,
        'استعادة منصب مؤرشف',
        posId,
        { archived: true },
        { archived: false },
        'استعادة من الأرشيف'
      );
      return {
        ...prev,
        positionsByEntity: {
          ...prev.positionsByEntity,
          [activeEntityId]: prev.positionsByEntity[activeEntityId].map((p) =>
            p.id === posId ? { ...p, archived: false } : p
          ),
        },
        auditLogs: logs,
        lastUpdated: timestamp,
      };
    });
    setDirtyEntities((prev) => markEntityDirty(prev, activeEntityId));
    showToast('تمت استعادة المنصب بنجاح وتسجيله في التدقيق.');
  };

  const handleDropReparent = (draggedId: string, targetId: string) => {
    if (!canEditActiveEntity()) {
      showToast('صلاحيتك لا تسمح بتغيير التبعية الإدارية لهذا الكيان.', 'error');
      return;
    }
    const draggedPos = activeEntityPositions.find((p) => p.id === draggedId);
    if (!draggedPos) return;

    // Prevent circular hierarchy
    let cursor = activeEntityPositions.find((p) => p.id === targetId);
    let isDescendant = false;
    while (cursor && cursor.parentPositionId) {
      if (cursor.parentPositionId === draggedId) {
        isDescendant = true;
        break;
      }
      cursor = activeEntityPositions.find((p) => p.id === cursor?.parentPositionId);
    }
    if (isDescendant) {
      showToast('لا يمكن ربط منصب بأحد المناصب التابعة له.', 'error');
      return;
    }

    const beforeParent = draggedPos.parentPositionId;
    setStore((prev) => {
      const { logs, timestamp } = createAuditEntry(
        prev.auditLogs,
        'تغيير التبعية بالسحب والإفلات',
        draggedId,
        { parentPositionId: beforeParent },
        { parentPositionId: targetId },
        'إعادة ربط تبعية المنصب عبر المخطط الهرمي'
      );
      const nextOffsets = { ...(prev.cardOffsetsByEntity[activeEntityId] || {}) };
      delete nextOffsets[draggedId];
      return {
        ...prev,
        positionsByEntity: {
          ...prev.positionsByEntity,
          [activeEntityId]: prev.positionsByEntity[activeEntityId].map((p) =>
            p.id === draggedId ? { ...p, parentPositionId: targetId } : p
          ),
        },
        cardOffsetsByEntity: {
          ...prev.cardOffsetsByEntity,
          [activeEntityId]: nextOffsets,
        },
        auditLogs: logs,
        lastUpdated: timestamp,
      };
    });
    setDirtyEntities((prev) => markEntityDirty(prev, activeEntityId));
    showToast('تم نقل تبعية المنصب — اضغط "حفظ تعديلات الشجرة" لاعتماد الحفظ.');
  };

  // Catalog CRUD handlers (live cloud sync)
  const handleAddDepartment = async (input: {
    name: string;
    level: 'main' | 'sub';
    parentDepartmentId: string | null;
    headPositionId: string | null;
  }): Promise<DepartmentRecord | null> => {
    if (!canEditActiveEntity()) {
      notifyEditBlocked();
      return null;
    }
    const cleanName = input.name.trim();
    if (!cleanName) return null;

    const existing = activeEntityDepartments.find(
      (d) =>
        d.level === input.level &&
        d.name === cleanName &&
        (input.level === 'main' || d.parentDepartmentId === input.parentDepartmentId)
    );
    if (existing) {
      showToast(`الإدارة "${cleanName}" مسجلة مسبقاً.`, 'error');
      return existing;
    }

    const prefix = input.level === 'main' ? `${activeEntityId}-DEPT` : `${activeEntityId}-SUB`;
    const uniqueSuffix = `${Date.now().toString(36).slice(-4)}-${Math.random()
      .toString(36)
      .slice(2, 5)}`.toUpperCase();
    const newDept: DepartmentRecord = {
      id: `${prefix}-${uniqueSuffix}`,
      entityId: activeEntityId,
      name: cleanName,
      level: input.level,
      parentDepartmentId: input.level === 'sub' ? input.parentDepartmentId : null,
      headPositionId: input.headPositionId || null,
      sortOrder: activeEntityDepartments.length + 1,
    };

    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      input.level === 'main' ? 'إضافة إدارة رئيسية' : 'إضافة إدارة فرعية / قسم',
      newDept.id,
      null,
      newDept,
      'تحديث جدول الإدارات المرجعي'
    );

    try {
      await saveDepartmentToCloud({
        entity: activeEntity,
        collapsedIds: store.collapsedIdsByEntity[activeEntityId] || [],
        department: newDept,
        allEntityDepartments: activeEntityDepartments,
        existingCloudDepartmentIds: cloudDepartmentIdsRef.current[activeEntityId],
        auditEntry: entry,
        uid: roleScope,
      });

      const nextDepts = [...activeEntityDepartments, newDept];
      const nextStore: PersistedStore = {
        ...store,
        departmentsByEntity: {
          ...store.departmentsByEntity,
          [activeEntityId]: nextDepts,
        },
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      showToast(`تمت إضافة "${cleanName}" وحفظها في قاعدة البيانات.`);
      return newDept;
    } catch {
      showToast('تعذر حفظ الإدارة في قاعدة البيانات السحابية.', 'error');
      return null;
    }
  };

  const handleUpdateDepartment = async (updatedDept: DepartmentRecord): Promise<void> => {
    if (!canEditActiveEntity()) {
      notifyEditBlocked();
      return;
    }
    const before = activeEntityDepartments.find((d) => d.id === updatedDept.id) || null;
    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      'تحديث بيانات إدارة / ربط مدير الإدارة',
      updatedDept.id,
      before,
      updatedDept,
      'تحديث جدول الإدارات المرجعي'
    );
    try {
      await saveDepartmentToCloud({
        entity: activeEntity,
        collapsedIds: store.collapsedIdsByEntity[activeEntityId] || [],
        department: updatedDept,
        allEntityDepartments: activeEntityDepartments,
        existingCloudDepartmentIds: cloudDepartmentIdsRef.current[activeEntityId],
        auditEntry: entry,
        uid: roleScope,
      });

      const nextDepts = activeEntityDepartments.map((d) =>
        d.id === updatedDept.id ? updatedDept : d
      );
      const nextStore: PersistedStore = {
        ...store,
        departmentsByEntity: {
          ...store.departmentsByEntity,
          [activeEntityId]: nextDepts,
        },
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      showToast(`تم تحديث "${updatedDept.name}" بنجاح.`);
    } catch {
      showToast('تعذر تحديث الإدارة في قاعدة البيانات السحابية.', 'error');
    }
  };

  const handleDeleteDepartment = async (deptId: string): Promise<void> => {
    if (!canEditActiveEntity()) {
      notifyEditBlocked();
      return;
    }
    const target = activeEntityDepartments.find((d) => d.id === deptId);
    if (!target) return;

    const hasSubDepts = activeEntityDepartments.some(
      (d) => d.parentDepartmentId === deptId
    );
    if (hasSubDepts) {
      showToast('لا يمكن حذف إدارة رئيسية تحتها إدارات فرعية. احذف الفروع أولاً.', 'error');
      return;
    }

    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      'حذف إدارة من القائمة المرجعية',
      deptId,
      target,
      null,
      'تنظيم قائمة الإدارات'
    );
    try {
      await deleteDepartmentFromCloud({
        entityId: activeEntityId,
        departmentId: deptId,
        existsInCloud: cloudDepartmentIdsRef.current[activeEntityId].has(deptId),
        auditEntry: entry,
        uid: roleScope,
      });
      const nextDepts = activeEntityDepartments.filter((d) => d.id !== deptId);
      const nextStore: PersistedStore = {
        ...store,
        departmentsByEntity: {
          ...store.departmentsByEntity,
          [activeEntityId]: nextDepts,
        },
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      showToast(`تم حذف "${target.name}" من القائمة المرجعية.`);
    } catch {
      showToast('تعذر حذف الإدارة من قاعدة البيانات السحابية.', 'error');
    }
  };

  const handleAddJobTitle = async (title: string): Promise<JobTitleRecord | null> => {
    if (roleScope === 'VIEWER') {
      notifyEditBlocked();
      return null;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) return null;

    const existing = store.jobTitles.find((jt) => jt.title === cleanTitle);
    if (existing) {
      showToast(`المسمى "${cleanTitle}" مسجل مسبقاً.`, 'error');
      return existing;
    }

    const uniqueSuffix = `${Date.now().toString(36).slice(-4)}-${Math.random()
      .toString(36)
      .slice(2, 5)}`.toUpperCase();
    const newJobTitle: JobTitleRecord = {
      id: `JT-${uniqueSuffix}`,
      title: cleanTitle,
    };

    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      'إضافة مسمى وظيفي مرجعي',
      newJobTitle.id,
      null,
      newJobTitle,
      'توحيد المسميات الوظيفية',
      'ALL'
    );

    try {
      await saveJobTitleToCloud({
        jobTitle: newJobTitle,
        allJobTitles: store.jobTitles,
        existingCloudJobTitleIds: cloudJobTitleIdsRef.current,
        auditEntry: entry,
        uid: roleScope,
      });
      const nextTitles = [...store.jobTitles, newJobTitle].sort((a, b) =>
        a.title.localeCompare(b.title, 'ar')
      );
      const nextStore: PersistedStore = {
        ...store,
        jobTitles: nextTitles,
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      showToast(`تمت إضافة المسمى "${cleanTitle}" إلى القائمة المرجعية.`);
      return newJobTitle;
    } catch {
      showToast('تعذر حفظ المسمى الوظيفي في قاعدة البيانات السحابية.', 'error');
      return null;
    }
  };

  const handleUpdateJobTitle = async (updatedJobTitle: JobTitleRecord): Promise<void> => {
    if (roleScope === 'VIEWER') {
      notifyEditBlocked();
      return;
    }
    const cleanTitle = updatedJobTitle.title.trim();
    if (!cleanTitle) return;
    const before = store.jobTitles.find((jt) => jt.id === updatedJobTitle.id) || null;
    const nextRecord: JobTitleRecord = { ...updatedJobTitle, title: cleanTitle };
    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      'تعديل مسمى وظيفي مرجعي',
      nextRecord.id,
      before,
      nextRecord,
      'تحديث جدول المسميات الوظيفية',
      'ALL'
    );
    try {
      await saveJobTitleToCloud({
        jobTitle: nextRecord,
        allJobTitles: store.jobTitles,
        existingCloudJobTitleIds: cloudJobTitleIdsRef.current,
        auditEntry: entry,
        uid: roleScope,
      });
      const nextTitles = store.jobTitles
        .map((jt) => (jt.id === nextRecord.id ? nextRecord : jt))
        .sort((a, b) => a.title.localeCompare(b.title, 'ar'));
      const nextStore: PersistedStore = {
        ...store,
        jobTitles: nextTitles,
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      showToast(`تم تحديث المسمى الوظيفي إلى "${cleanTitle}".`);
    } catch {
      showToast('تعذر تحديث المسمى الوظيفي في قاعدة البيانات السحابية.', 'error');
    }
  };

  const handleDeleteJobTitle = async (titleId: string): Promise<void> => {
    if (roleScope === 'VIEWER') {
      notifyEditBlocked();
      return;
    }
    const target = store.jobTitles.find((jt) => jt.id === titleId);
    if (!target) return;

    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      'حذف مسمى وظيفي مرجعي',
      titleId,
      target,
      null,
      'تنظيم قائمة المسميات الوظيفية',
      'ALL'
    );
    try {
      await deleteJobTitleFromCloud({
        jobTitleId: titleId,
        existsInCloud: cloudJobTitleIdsRef.current.has(titleId),
        auditEntry: entry,
        uid: roleScope,
      });
      const nextStore: PersistedStore = {
        ...store,
        jobTitles: store.jobTitles.filter((jt) => jt.id !== titleId),
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      showToast(`تم حذف المسمى "${target.title}".`);
    } catch {
      showToast('تعذر حذف المسمى الوظيفي من قاعدة البيانات السحابية.', 'error');
    }
  };

  const handleAddAffiliation = async (name: string): Promise<AffiliationRecord | null> => {
    if (roleScope === 'VIEWER') {
      notifyEditBlocked();
      return null;
    }
    const cleanName = name.trim();
    if (!cleanName) return null;

    const existing = store.affiliations.find((a) => a.name === cleanName);
    if (existing) {
      showToast(`جهة التوظيف "${cleanName}" مسجلة مسبقاً.`, 'error');
      return existing;
    }

    const uniqueSuffix = `${Date.now().toString(36).slice(-4)}-${Math.random()
      .toString(36)
      .slice(2, 5)}`.toUpperCase();
    const newAff: AffiliationRecord = {
      id: `AFF-${uniqueSuffix}`,
      name: cleanName,
      sortOrder: store.affiliations.length,
    };

    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      'إضافة جهة توظيف / برنامج',
      newAff.id,
      null,
      newAff,
      'تحديث قائمة جهات التوظيف والبرامج',
      'ALL'
    );

    try {
      await saveAffiliationToCloud({
        affiliation: newAff,
        allAffiliations: store.affiliations,
        existingCloudAffiliationIds: cloudAffiliationIdsRef.current,
        auditEntry: entry,
        uid: roleScope,
      });
      const nextAffiliations = [...store.affiliations, newAff].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ar')
      );
      const nextStore: PersistedStore = {
        ...store,
        affiliations: nextAffiliations,
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      showToast(`تمت إضافة "${cleanName}" إلى قائمة جهات التوظيف.`);
      return newAff;
    } catch {
      showToast('تعذر حفظ جهة التوظيف في قاعدة البيانات السحابية.', 'error');
      return null;
    }
  };

  const handleUpdateAffiliation = async (updatedAff: AffiliationRecord): Promise<void> => {
    if (roleScope === 'VIEWER') {
      notifyEditBlocked();
      return;
    }
    const cleanName = updatedAff.name.trim();
    if (!cleanName) return;
    const before = store.affiliations.find((a) => a.id === updatedAff.id) || null;
    const nextRecord: AffiliationRecord = { ...updatedAff, name: cleanName };
    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      'تعديل جهة توظيف / برنامج',
      nextRecord.id,
      before,
      nextRecord,
      'تحديث جدول جهات التوظيف',
      'ALL'
    );
    try {
      await saveAffiliationToCloud({
        affiliation: nextRecord,
        allAffiliations: store.affiliations,
        existingCloudAffiliationIds: cloudAffiliationIdsRef.current,
        auditEntry: entry,
        uid: roleScope,
      });
      const nextAffiliations = store.affiliations
        .map((a) => (a.id === nextRecord.id ? nextRecord : a))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ar'));
      const nextStore: PersistedStore = {
        ...store,
        affiliations: nextAffiliations,
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      showToast(`تم تحديث جهة التوظيف "${cleanName}".`);
    } catch {
      showToast('تعذر تحديث جهة التوظيف في قاعدة البيانات السحابية.', 'error');
    }
  };

  const handleDeleteAffiliation = async (affiliationId: string): Promise<void> => {
    if (roleScope === 'VIEWER') {
      notifyEditBlocked();
      return;
    }
    const target = store.affiliations.find((a) => a.id === affiliationId);
    if (!target) return;

    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      'حذف جهة توظيف / برنامج',
      affiliationId,
      target,
      null,
      'تنظيم قائمة جهات التوظيف والبرامج',
      'ALL'
    );
    try {
      await deleteAffiliationFromCloud({
        affiliationId,
        existsInCloud: cloudAffiliationIdsRef.current.has(affiliationId),
        auditEntry: entry,
        uid: roleScope,
      });
      const nextStore: PersistedStore = {
        ...store,
        affiliations: store.affiliations.filter((a) => a.id !== affiliationId),
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      if (affiliationFilter === target.name) {
        setAffiliationFilter('ALL');
      }
      showToast(`تم حذف "${target.name}" من القائمة المرجعية.`);
    } catch {
      showToast('تعذر حذف جهة التوظيف من قاعدة البيانات السحابية.', 'error');
    }
  };

  const handleAddPerson = async (fullName: string): Promise<PersonRecord | null> => {
    if (roleScope === 'VIEWER') {
      notifyEditBlocked();
      return null;
    }
    const cleanName = fullName.trim();
    if (!cleanName) return null;

    const existing = store.persons.find((p) => p.fullName === cleanName);
    if (existing) {
      showToast(`الموظف "${cleanName}" مسجل مسبقاً برمز ${existing.id}.`, 'error');
      return existing;
    }
    const existingIds = new Set(store.persons.map((p) => p.id));
    let num = store.persons.length + 1;
    let pid = `PER-${String(num).padStart(3, '0')}`;
    while (existingIds.has(pid)) {
      num += 1;
      pid = `PER-${String(num).padStart(3, '0')}`;
    }
    const newPerson: PersonRecord = { id: pid, fullName: cleanName };
    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      'إضافة ملف شخص مستقل',
      pid,
      null,
      newPerson,
      'إضافة موظف جديد بصلاحية الموارد البشرية',
      activeEntityId
    );
    try {
      await addPersonToCloud({
        person: newPerson,
        auditEntry: entry,
        uid: roleScope,
      });
      const nextStore: PersistedStore = {
        ...store,
        persons: [...store.persons, newPerson],
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      showToast('تمت إضافة الموظف وحفظه في قاعدة البيانات السحابية.');
      return newPerson;
    } catch {
      showToast('تعذر حفظ الموظف في قاعدة البيانات السحابية.', 'error');
      return null;
    }
  };

  const handleUpdatePerson = async (personId: string, fullName: string): Promise<void> => {
    if (roleScope === 'VIEWER') {
      notifyEditBlocked();
      return;
    }
    const cleanName = fullName.trim();
    if (!cleanName) return;
    const before = store.persons.find((p) => p.id === personId);
    if (!before || before.fullName === cleanName) return;

    const updatedPerson: PersonRecord = { ...before, fullName: cleanName };
    const linkedPositionsToSync: {
      entityId: EntityId;
      position: PositionRecord;
      offset?: CardOffset;
    }[] = [];

    const nextPositionsByEntity: Record<EntityId, PositionRecord[]> = {
      TRM: store.positionsByEntity.TRM,
      WTH: store.positionsByEntity.WTH,
      GRS: store.positionsByEntity.GRS,
    };

    (Object.keys(store.positionsByEntity) as EntityId[]).forEach((eid) => {
      let changed = false;
      const updatedList = store.positionsByEntity[eid].map((pos) => {
        if (pos.personId === personId) {
          changed = true;
          const updatedPos: PositionRecord = { ...pos, employeeName: cleanName };
          linkedPositionsToSync.push({
            entityId: eid,
            position: updatedPos,
            offset: (store.cardOffsetsByEntity[eid] || {})[pos.id],
          });
          return updatedPos;
        }
        return pos;
      });
      if (changed) {
        nextPositionsByEntity[eid] = updatedList;
      }
    });

    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      'تعديل اسم موظف في قاعدة البيانات',
      personId,
      before,
      updatedPerson,
      'تعديل مباشر من جدول الموظفين',
      'ALL'
    );

    try {
      await updatePersonInCloud({
        person: updatedPerson,
        linkedPositionsToSync,
        auditEntry: entry,
        uid: roleScope,
      });
      linkedPositionsToSync.forEach(({ entityId, position, offset }) => {
        cloudPositionSignaturesRef.current[entityId].set(
          position.id,
          serializePositionForDiff(position, offset)
        );
      });
      const nextStore: PersistedStore = {
        ...store,
        persons: store.persons.map((p) => (p.id === personId ? updatedPerson : p)),
        positionsByEntity: nextPositionsByEntity,
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      showToast(`تم تحديث اسم الموظف إلى "${cleanName}" وتعميمه على جميع بطاقاته.`);
    } catch {
      showToast('تعذر تحديث اسم الموظف في قاعدة البيانات السحابية.', 'error');
    }
  };

  const handleDeletePerson = async (personId: string): Promise<void> => {
    if (roleScope === 'VIEWER') {
      notifyEditBlocked();
      return;
    }
    const held = getPersonPositions(personId);
    if (held.length > 0) {
      showToast('لا يمكن حذف موظف مرتبط بمنصب نشط. افصله من المنصب أولاً.', 'error');
      return;
    }
    const target = store.persons.find((p) => p.id === personId);
    if (!target) return;

    const { entry, logs, timestamp } = createAuditEntry(
      store.auditLogs,
      'حذف ملف شخص غير مرتبط',
      personId,
      target,
      null,
      'تنظيف سجل الموظفين',
      'ALL'
    );

    try {
      await deletePersonFromCloud({
        personId,
        existsInCloud: cloudPersonIdsRef.current.has(personId),
        auditEntry: entry,
        uid: roleScope,
      });
      const nextStore: PersistedStore = {
        ...store,
        persons: store.persons.filter((p) => p.id !== personId),
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      showToast(`تم حذف "${target.fullName}" من سجل الموظفين.`);
    } catch {
      showToast('تعذر حذف الموظف من قاعدة البيانات السحابية.', 'error');
    }
  };

  const handleApplyImport = (rawJson: string): boolean => {
    try {
      const parsed = JSON.parse(rawJson);
      if (!Array.isArray(parsed.positions)) {
        throw new Error('Invalid format');
      }

      setStore((prev) => {
        const nextPersons = [...prev.persons];
        const resolvePersonId = (name: string | null): string | null => {
          if (!name) return null;
          const found = nextPersons.find((p) => p.fullName === name);
          if (found) return found.id;
          const pid = `PER-${String(nextPersons.length + 1).padStart(3, '0')}`;
          nextPersons.push({ id: pid, fullName: name });
          return pid;
        };

        const entityDepts = prev.departmentsByEntity[activeEntityId] || [];
        const importedPositions: PositionRecord[] = parsed.positions.map(
          (p: PositionRecord) => {
            const resolved = resolvePositionDepartments(p, entityDepts);
            return {
              ...p,
              mainDepartment: resolved.mainDepartment,
              subDepartment: resolved.subDepartment,
              entityId: activeEntityId,
              personId: resolvePersonId(p.employeeName),
              archived: Boolean(p.archived),
              assignmentType: p.assignmentType || 'permanent',
            };
          }
        );

        const beforeCount = prev.positionsByEntity[activeEntityId].length;
        const { logs, timestamp } = createAuditEntry(
          prev.auditLogs,
          'استيراد بيانات JSON',
          activeEntityId,
          { count: beforeCount },
          { count: importedPositions.length },
          'استيراد بيانات معتمدة'
        );

        return {
          ...prev,
          persons: nextPersons,
          positionsByEntity: {
            ...prev.positionsByEntity,
            [activeEntityId]: importedPositions,
          },
          auditLogs: logs,
          lastUpdated: timestamp,
        };
      });

      showToast('تم استيراد البيانات بنجاح — اضغط "حفظ تعديلات الشجرة" لاعتماد الحفظ.');
      setDirtyEntities((prev) => markEntityDirty(prev, activeEntityId));
      return true;
    } catch {
      showToast('صيغة JSON غير صالحة. يرجى التحقق من مصفوفة positions.', 'error');
      return false;
    }
  };

  const editingPosition = useMemo(() => {
    if (positionModalState.mode !== 'edit' || !positionModalState.posId) return null;
    return activeEntityPositions.find((p) => p.id === positionModalState.posId) || null;
  }, [positionModalState, activeEntityPositions]);

  const activeCountInFocusDept = useMemo(
    () =>
      activeEntityPositions.filter((p) => {
        if (p.archived) return false;
        const resolved = resolvePositionDepartments(p, activeEntityDepartments);
        return resolved.mainDepartment === resolvedFocusDepartment;
      }).length,
    [activeEntityPositions, activeEntityDepartments, resolvedFocusDepartment]
  );

  return (
    <div className="h-screen overflow-hidden flex flex-col bg-background text-on-background print:h-auto print:overflow-visible">
      {/* Fixed Top Navigation & Toolbar Shell (never scrolls with chart or employee list) */}
      <div id="fixed-top-shell" className="shrink-0 z-30 shadow-xs">
        <Header
          lastUpdated={store.lastUpdated}
          roleScope={roleScope}
          onRoleScopeChange={(nextScope) => {
            setRoleScope(nextScope);
            showToast(`تم تحديث نطاق الصلاحية إلى: ${getRoleLabel(nextScope)}`);
          }}
          auditCount={store.auditLogs.length}
          onOpenAuditLog={() => setAuditModalOpen(true)}
          onOpenPersonsDir={() => setPersonsModalOpen(true)}
          onOpenCatalogs={() => setCatalogsModalOpen(true)}
          entities={store.entities}
          activeEntityId={activeEntityId}
          dirtyEntities={dirtyEntities}
          onSelectEntity={handleSelectEntity}
          onEditActiveEntity={handleOpenEditActiveEntity}
          positionsByEntity={store.positionsByEntity}
          affiliationBreakdown={affiliationBreakdown}
          affiliationScopeLabel={affiliationScopeLabel}
          affiliationFilter={affiliationFilter}
          onSelectAffiliationFilter={handleAffiliationFilterChange}
          statusFilter={statusFilter}
          onToggleActingFilter={() =>
            handleStatusFilterChange(statusFilter === 'acting' ? 'ACTIVE_ALL' : 'acting')
          }
          levelAnalytics={levelAnalytics}
          levelFilter={levelFilter}
          onSelectLevelFilter={handleLevelFilterChange}
          onOpenLevelsAnalytics={() => setDisplayMode('levels-analytics')}
        />

        <Toolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          levelFilter={levelFilter}
          onLevelFilterChange={handleLevelFilterChange}
          mainDepartmentFilter={mainDepartmentFilter}
          mainDepartments={activeMainDepartments}
          onMainDepartmentFilterChange={handleMainDepartmentFilterChange}
          subDepartmentFilter={subDepartmentFilter}
          subDepartments={activeSubDepartments}
          onSubDepartmentFilterChange={handleSubDepartmentFilterChange}
          affiliationFilter={affiliationFilter}
          affiliationOptions={activeAffiliationOptions}
          onAffiliationFilterChange={handleAffiliationFilterChange}
          statusFilter={statusFilter}
          onStatusFilterChange={handleStatusFilterChange}
          displayMode={displayMode}
          onDisplayModeChange={handleDisplayModeChange}
          hasUnsavedChanges={dirtyEntities.has(activeEntityId)}
          isSaving={isSaving}
          onSaveTreeChanges={handleSaveTreeChanges}
          onAddPosition={handleOpenAddPosition}
          onExportJson={() => setJsonModalState({ open: true, mode: 'export' })}
          onImportJson={() => {
            if (!canEditActiveEntity()) {
              notifyEditBlocked();
              return;
            }
            setJsonModalState({ open: true, mode: 'import' });
          }}
          onPrint={() => window.print()}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={handleClearAllFilters}
        />
      </div>

      {/* Main Content Viewport (independent scrolling/panning below the fixed top shell) */}
      <main className="flex-1 min-h-0 relative flex flex-col overflow-hidden print:overflow-visible">
        {displayMode === 'levels-analytics' ? (
          <LevelsAnalyticsView
            entityName={activeEntity.name}
            summary={levelAnalytics}
            entityDepartments={activeEntityDepartments}
            levelFilter={levelFilter}
            onSelectLevelFilter={handleLevelFilterChange}
            onSelectStatusActing={() =>
              handleStatusFilterChange(statusFilter === 'acting' ? 'ACTIVE_ALL' : 'acting')
            }
            onSelectStatusVacant={() =>
              handleStatusFilterChange(statusFilter === 'vacant' ? 'ACTIVE_ALL' : 'vacant')
            }
            onEditPosition={handleOpenEditPosition}
            onAddSubordinate={handleAddSubordinate}
            onJumpToChartWithLevel={(lvl) => {
              setLevelFilter(lvl);
              setDisplayMode('full-chart');
              setResetSignal((s) => s + 1);
            }}
            hasActiveFilters={hasActiveFilters}
            onClearFilters={handleClearAllFilters}
          />
        ) : displayMode === 'employee-list' ? (
          <EmployeeListView
            filteredPositions={filteredPositions}
            allEntityPositions={activeEntityPositions}
            entityDepartments={activeEntityDepartments}
            hierarchyMap={activeHierarchyMap}
            getPersonName={getPersonName}
            onEditPosition={handleOpenEditPosition}
            onClonePosition={handleClonePosition}
            onAddSubordinate={handleAddSubordinate}
            onRestorePosition={handleRestorePosition}
            hasActiveFilters={hasActiveFilters}
            onClearFilters={handleClearAllFilters}
          />
        ) : (
          <OrgChartCanvas
            displayMode={displayMode}
            focusDepartment={resolvedFocusDepartment}
            departments={activeMainDepartments}
            entityDepartments={activeEntityDepartments}
            allActiveCountInDept={activeCountInFocusDept}
            onChangeFocusDepartment={handleOpenDepartmentTree}
            onExitDeptFocus={() => {
              setMainDepartmentFilter('ALL');
              setSubDepartmentFilter('ALL');
              setDisplayMode('full-chart');
              setResetSignal((s) => s + 1);
            }}
            filteredPositions={filteredPositions}
            hierarchyMap={activeHierarchyMap}
            collapsedIds={activeCollapsedIds}
            onToggleCollapse={(posId) => {
              setStore((prev) => {
                const current = new Set(prev.collapsedIdsByEntity[activeEntityId] || []);
                if (current.has(posId)) current.delete(posId);
                else current.add(posId);
                return {
                  ...prev,
                  collapsedIdsByEntity: {
                    ...prev.collapsedIdsByEntity,
                    [activeEntityId]: Array.from(current),
                  },
                };
              });
              setDirtyEntities((prev) => markEntityDirty(prev, activeEntityId));
            }}
            cardOffsets={activeCardOffsets}
            onUpdateCardOffset={(posId, offset) => {
              setStore((prev) => ({
                ...prev,
                cardOffsetsByEntity: {
                  ...prev.cardOffsetsByEntity,
                  [activeEntityId]: {
                    ...(prev.cardOffsetsByEntity[activeEntityId] || {}),
                    [posId]: offset,
                  },
                },
              }));
              setDirtyEntities((prev) => markEntityDirty(prev, activeEntityId));
            }}
            onResetLayout={() => {
              setStore((prev) => ({
                ...prev,
                cardOffsetsByEntity: {
                  ...prev.cardOffsetsByEntity,
                  [activeEntityId]: {},
                },
              }));
              setDirtyEntities((prev) => markEntityDirty(prev, activeEntityId));
              showToast('تمت إعادة ترتيب البطاقات تلقائياً.');
            }}
            onDropReparent={handleDropReparent}
            onEditPosition={handleOpenEditPosition}
            onClonePosition={handleClonePosition}
            onAddSubordinate={handleAddSubordinate}
            onChangeConnectorSide={handleChangeConnectorSide}
            onOpenDepartmentTree={handleOpenDepartmentTree}
            getPersonName={getPersonName}
            getPersonPositions={getPersonPositions}
            resetSignal={resetSignal}
            hasActiveFilters={hasActiveFilters}
            onClearFilters={handleClearAllFilters}
          />
        )}
      </main>

      <PositionModal
        open={positionModalState.open}
        mode={positionModalState.mode}
        draftKind={positionModalState.draftKind}
        activeEntityId={activeEntityId}
        editingPosition={editingPosition}
        cloneDraft={positionModalState.cloneDraft}
        allEntityPositions={activeEntityPositions}
        hierarchyMap={activeHierarchyMap}
        entityDepartments={activeEntityDepartments}
        jobTitles={store.jobTitles}
        affiliations={store.affiliations}
        persons={store.persons}
        onClose={() =>
          setPositionModalState({
            open: false,
            mode: 'add',
            draftKind: 'new',
            posId: null,
            cloneDraft: null,
          })
        }
        onSubmit={handleSavePosition}
        onClonePosition={handleClonePosition}
        onQuickAddPerson={handleAddPerson}
        onQuickAddDepartment={handleAddDepartment}
        onQuickAddJobTitle={handleAddJobTitle}
        onQuickAddAffiliation={handleAddAffiliation}
        onDetachEmployee={handleDetachEmployee}
        onArchivePosition={handleArchivePosition}
        onDeletePosition={handleDeletePosition}
      />

      <CatalogsModal
        open={catalogsModalOpen}
        activeEntity={activeEntity}
        departments={activeEntityDepartments}
        jobTitles={store.jobTitles}
        affiliations={store.affiliations}
        persons={store.persons}
        positions={activeEntityPositions}
        hierarchyMap={activeHierarchyMap}
        getPersonPositions={getPersonPositions}
        getPersonName={getPersonName}
        onAddDepartment={handleAddDepartment}
        onUpdateDepartment={handleUpdateDepartment}
        onDeleteDepartment={handleDeleteDepartment}
        onAddJobTitle={handleAddJobTitle}
        onUpdateJobTitle={handleUpdateJobTitle}
        onDeleteJobTitle={handleDeleteJobTitle}
        onAddAffiliation={handleAddAffiliation}
        onUpdateAffiliation={handleUpdateAffiliation}
        onDeleteAffiliation={handleDeleteAffiliation}
        onAddPerson={handleAddPerson}
        onUpdatePerson={handleUpdatePerson}
        onDeletePerson={handleDeletePerson}
        onQuickUpdatePosition={handleQuickUpdatePosition}
        onOpenPositionEditor={handleOpenEditPosition}
        onClose={() => setCatalogsModalOpen(false)}
      />

      <EntityEditModal
        open={entityEditModalOpen}
        entity={activeEntity}
        onSave={handleSaveEntityDetails}
        onClose={() => setEntityEditModalOpen(false)}
      />

      <PersonsModal
        open={personsModalOpen}
        persons={store.persons}
        getPersonPositions={getPersonPositions}
        onAddPerson={handleAddPerson}
        onUpdatePerson={handleUpdatePerson}
        onDeletePerson={handleDeletePerson}
        onClose={() => setPersonsModalOpen(false)}
      />

      <AuditModal
        open={auditModalOpen}
        auditLogs={store.auditLogs}
        onClose={() => setAuditModalOpen(false)}
      />

      <JsonModal
        open={jsonModalState.open}
        mode={jsonModalState.mode}
        activeEntityId={activeEntityId}
        positions={activeEntityPositions}
        onApplyImport={handleApplyImport}
        onClose={() => setJsonModalState({ open: false, mode: 'export' })}
      />

      {/* Toast Notification Container */}
      <div
        id="toast-container"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={
              toast.type === 'error'
                ? 'pointer-events-auto px-gutter-lg py-gutter-sm rounded-lg border shadow-md font-label text-label-sm bg-vacant-surface text-on-vacant-surface border-on-vacant-surface/20'
                : 'pointer-events-auto px-gutter-lg py-gutter-sm rounded-lg border shadow-md font-label text-label-sm bg-primary text-on-primary border-primary'
            }
          >
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}
