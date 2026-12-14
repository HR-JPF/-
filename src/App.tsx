import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuditModal } from './components/AuditModal';
import { EmployeeListView } from './components/EmployeeListView';
import { EntityEditModal } from './components/EntityEditModal';
import { Header } from './components/Header';
import { JsonModal } from './components/JsonModal';
import { OrgChartCanvas } from './components/OrgChartCanvas';
import { PersonsModal } from './components/PersonsModal';
import { PositionModal } from './components/PositionModal';
import { Toolbar } from './components/Toolbar';
import { createInitialStoreState, INITIAL_SPEC, ROLE_SCOPE_OPTIONS } from './data/initialSpec';
import { auth, googleProvider } from './firebase';
import {
  addPersonToCloud,
  resolveServerRoleScope,
  saveEntityTreeToCloud,
  subscribeOrgCloudData,
} from './services/orgFirestore';
import {
  AssignmentType,
  AuditLogEntry,
  CardOffset,
  DisplayMode,
  EmploymentStatus,
  EntityDefinition,
  EntityId,
  PersonRecord,
  PositionRecord,
  RoleScope,
  StatusFilter,
  ToastItem,
} from './types/org';
import {
  canEditEntity,
  clearEntityDirty,
  markEntityDirty,
  updateEntityMetadata,
} from './utils/orgGovernance';

const STORAGE_KEY = 'org_platform_governance_v1';

interface PersistedStore {
  entities: EntityDefinition[];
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
      if (parsed && parsed.positionsByEntity && Array.isArray(parsed.persons) && Array.isArray(parsed.auditLogs)) {
        return {
          entities: Array.isArray(parsed.entities) && parsed.entities.length > 0
            ? parsed.entities
            : INITIAL_SPEC.entities.map((e) => ({ ...e })),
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

  // Firebase Auth & RBAC state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [serverRoleScope, setServerRoleScope] = useState<RoleScope>('VIEWER');
  const [roleScope, setRoleScope] = useState<RoleScope>('VIEWER');
  const [isSaving, setIsSaving] = useState(false);

  // Track cloud document IDs so batch saves only delete removed positions and create new persons
  const cloudPositionIdsRef = useRef<Record<EntityId, Set<string>>>({
    TRM: new Set(),
    WTH: new Set(),
    GRS: new Set(),
  });
  const cloudPersonIdsRef = useRef<Set<string>>(new Set());

  const [activeEntityId, setActiveEntityId] = useState<EntityId>('TRM');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('full-chart');
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ACTIVE_ALL');
  const [focusDepartment, setFocusDepartment] = useState('');
  const [resetSignal, setResetSignal] = useState(0);

  // Modals
  const [positionModalState, setPositionModalState] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    posId: string | null;
  }>({ open: false, mode: 'add', posId: null });
  const [entityEditModalOpen, setEntityEditModalOpen] = useState(false);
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

  // Auth listener
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setAuthUser(user);
      if (!user) {
        setServerRoleScope('VIEWER');
        setRoleScope('VIEWER');
        setAuthLoading(false);
        return;
      }
      try {
        const resolved = await resolveServerRoleScope(user);
        if (!active) return;
        setServerRoleScope(resolved);
        setRoleScope(resolved);
      } catch {
        if (!active) return;
        setServerRoleScope('VIEWER');
        setRoleScope('VIEWER');
      } finally {
        if (active) setAuthLoading(false);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Real-time Firestore cloud sync (public read for all visitors + live updates across devices)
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
      onEntityPositions: ({ entityId, positions, offsets, positionIds }) => {
        cloudPositionIdsRef.current[entityId] = positionIds;
        // Before first cloud save of this entity, keep initial seed visible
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

  const handleSignIn = useCallback(async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const resolved = await resolveServerRoleScope(result.user);
      setServerRoleScope(resolved);
      setRoleScope(resolved);
      if (resolved === 'VIEWER') {
        showToast('تم تسجيل الدخول بوضع العرض فقط (الحساب غير مضاف لقائمة المحررين).', 'info');
      } else {
        showToast(`مرحباً ${result.user.displayName || result.user.email} — يمكنك الآن التعديل والحفظ السحابي.`);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') return;
      if (code === 'auth/unauthorized-domain') {
        showToast('يرجى إضافة هذا النطاق في إعدادات Authorized Domains داخل Firebase Console.', 'error');
        return;
      }
      showToast('تعذر إتمام تسجيل الدخول بحساب Google. يرجى المحاولة مرة أخرى.', 'error');
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      setServerRoleScope('VIEWER');
      setRoleScope('VIEWER');
      showToast('تم تسجيل الخروج بنجاح.');
    } catch {
      showToast('تعذر تسجيل الخروج حالياً.', 'error');
    }
  }, [showToast]);

  const canEditActiveEntity = useCallback(
    () => Boolean(authUser) && canEditEntity(roleScope, activeEntityId),
    [authUser, roleScope, activeEntityId]
  );

  const notifyEditBlocked = useCallback(() => {
    if (!authUser) {
      showToast('يرجى تسجيل الدخول أولاً من زر "تسجيل الدخول للتعديل" لحفظ التعديلات للجميع.', 'error');
      return;
    }
    showToast('صلاحيتك الحالية لا تسمح بتعديل بيانات هذا الكيان (عزل الكيانات مفعل).', 'error');
  }, [authUser, showToast]);

  const activeEntity = useMemo(
    () => store.entities.find((e) => e.id === activeEntityId) || store.entities[0],
    [store.entities, activeEntityId]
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

  const activeDepartments = useMemo(() => {
    const list = activeEntityPositions.filter((p) => !p.archived);
    return Array.from(new Set(list.map((p) => p.department)));
  }, [activeEntityPositions]);

  const resolvedFocusDepartment = useMemo(() => {
    if (focusDepartment && activeDepartments.includes(focusDepartment)) {
      return focusDepartment;
    }
    return activeDepartments[0] || '';
  }, [focusDepartment, activeDepartments]);

  const filteredPositions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeEntityPositions.filter((pos) => {
      if (statusFilter === 'ARCHIVED') {
        if (!pos.archived) return false;
      } else {
        if (pos.archived) return false;
        if (statusFilter !== 'ACTIVE_ALL' && pos.employmentStatus !== statusFilter) {
          return false;
        }
      }

      if (displayMode === 'department-focus' && resolvedFocusDepartment) {
        if (pos.department !== resolvedFocusDepartment) return false;
      } else if (departmentFilter !== 'ALL' && pos.department !== departmentFilter) {
        return false;
      }

      if (q) {
        const pName = (getPersonName(pos.personId) || '').toLowerCase();
        const match =
          pos.id.toLowerCase().includes(q) ||
          pos.jobTitle.toLowerCase().includes(q) ||
          pos.department.toLowerCase().includes(q) ||
          pName.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [
    activeEntityPositions,
    statusFilter,
    displayMode,
    resolvedFocusDepartment,
    departmentFilter,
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
      const actorName =
        authUser?.displayName || authUser?.email || getRoleLabel();
      const entry: AuditLogEntry = {
        id: `AUD-${uniqueSuffix}`,
        timestamp: ts,
        user: actorName,
        entityId,
        operation,
        targetId,
        reason: reason || 'إجراء إداري',
        before,
        after,
      };
      return { entry, logs: [entry, ...prevLogs], timestamp: ts };
    },
    [activeEntityId, authUser, getRoleLabel]
  );

  // Handlers
  const handleSelectEntity = (eid: EntityId) => {
    setActiveEntityId(eid);
    setDepartmentFilter('ALL');
    setFocusDepartment('');
    setResetSignal((s) => s + 1);
  };

  const handleOpenDepartmentTree = (deptName: string) => {
    if (!deptName) return;
    setFocusDepartment(deptName);
    setDepartmentFilter(deptName);
    setStore((prev) => ({
      ...prev,
      collapsedIdsByEntity: { ...prev.collapsedIdsByEntity, [activeEntityId]: [] },
    }));
    setDisplayMode('department-focus');
    setResetSignal((s) => s + 1);
  };

  const handleSaveTreeChanges = async () => {
    if (!canEditActiveEntity() || !authUser) {
      notifyEditBlocked();
      return;
    }
    if (isSaving) return;

    const entityPositions = store.positionsByEntity[activeEntityId] || [];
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
        customPositionedCards: offsetsCount,
      },
      `حفظ واعتماد تعديلات شجرة ${activeEntity.name}`
    );

    setIsSaving(true);
    try {
      await saveEntityTreeToCloud({
        entity: activeEntity,
        positions: entityPositions,
        offsets: entityOffsets,
        collapsedIds: entityCollapsed,
        persons: store.persons,
        existingCloudPositionIds: cloudPositionIdsRef.current[activeEntityId],
        existingCloudPersonIds: cloudPersonIdsRef.current,
        auditEntry: entry,
        uid: authUser.uid,
      });

      const nextStore: PersistedStore = {
        ...store,
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      persistStore(nextStore);
      setStore(nextStore);
      setDirtyEntities((prev) => clearEntityDirty(prev, activeEntityId));
      showToast(`تم حفظ تعديلات شجرة "${activeEntity.name}" في قاعدة البيانات السحابية بنجاح.`);
    } catch {
      showToast('تعذر حفظ التعديلات في قاعدة البيانات السحابية. تحقق من صلاحيات الحساب واتصال الإنترنت.', 'error');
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
    if (!canEditActiveEntity() || !authUser) {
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
      updates.reason
    );

    setIsSaving(true);
    try {
      await saveEntityTreeToCloud({
        entity: updatedEntity,
        positions: store.positionsByEntity[activeEntityId] || [],
        offsets: store.cardOffsetsByEntity[activeEntityId] || {},
        collapsedIds: store.collapsedIdsByEntity[activeEntityId] || [],
        persons: store.persons,
        existingCloudPositionIds: cloudPositionIdsRef.current[activeEntityId],
        existingCloudPersonIds: cloudPersonIdsRef.current,
        auditEntry: entry,
        uid: authUser.uid,
      });

      const nextStore: PersistedStore = {
        ...store,
        entities: nextEntities,
        auditLogs: logs,
        lastUpdated: timestamp,
      };
      setStore(nextStore);
      persistStore(nextStore);
      setDirtyEntities((prev) => clearEntityDirty(prev, activeEntityId));
      setEntityEditModalOpen(false);
      showToast(`تم حفظ تعديل بيانات "${updatedEntity.name}" في قاعدة البيانات السحابية بنجاح.`);
    } catch {
      showToast('تعذر حفظ تعديل بيانات الشركة في قاعدة البيانات السحابية.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDepartmentFilterChange = (dept: string) => {
    setDepartmentFilter(dept);
    if (displayMode !== 'employee-list') {
      if (dept === 'ALL') {
        setDisplayMode('full-chart');
        setResetSignal((s) => s + 1);
      } else {
        handleOpenDepartmentTree(dept);
      }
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

  const handleOpenAddPosition = () => {
    if (!canEditActiveEntity()) {
      notifyEditBlocked();
      return;
    }
    setPositionModalState({ open: true, mode: 'add', posId: null });
  };

  const handleOpenEditPosition = (posId: string) => {
    if (!canEditActiveEntity()) {
      notifyEditBlocked();
      return;
    }
    setPositionModalState({ open: true, mode: 'edit', posId });
  };

  const handleSavePosition = (data: {
    mode: 'add' | 'edit';
    id: string;
    department: string;
    jobTitle: string;
    parentPositionId: string | null;
    personId: string | null;
    employmentStatus: EmploymentStatus;
    assignmentType: AssignmentType;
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
        parentPositionId: data.parentPositionId,
        employmentStatus: data.employmentStatus,
        assignmentType: data.assignmentType,
        notes: data.notes,
        sourceStatus: 'confirmed',
        archived: false,
      };
      setStore((prev) => {
        const { logs, timestamp } = createAuditEntry(
          prev.auditLogs,
          'إضافة منصب',
          data.id,
          null,
          newPos,
          data.reason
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
      showToast('تمت إضافة المنصب — اضغط "حفظ تعديلات الشجرة" لاعتماد الحفظ.');
    } else {
      const existing = activeEntityPositions.find((p) => p.id === data.id);
      if (!existing) return;
      const before = { ...existing };
      const updated: PositionRecord = {
        ...existing,
        department: data.department,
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
          data.reason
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
    setPositionModalState({ open: false, mode: 'add', posId: null });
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
    setPositionModalState({ open: false, mode: 'add', posId: null });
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
    setPositionModalState({ open: false, mode: 'add', posId: null });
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
    setPositionModalState({ open: false, mode: 'add', posId: null });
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

  const handleAddPerson = async (fullName: string) => {
    if (!authUser || roleScope === 'VIEWER') {
      notifyEditBlocked();
      return;
    }
    const existing = store.persons.find((p) => p.fullName === fullName);
    if (existing) {
      showToast(`الموظف "${fullName}" مسجل مسبقاً برمز ${existing.id}.`, 'error');
      return;
    }
    const existingIds = new Set(store.persons.map((p) => p.id));
    let num = store.persons.length + 1;
    let pid = `PER-${String(num).padStart(3, '0')}`;
    while (existingIds.has(pid)) {
      num += 1;
      pid = `PER-${String(num).padStart(3, '0')}`;
    }
    const newPerson: PersonRecord = { id: pid, fullName };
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
        uid: authUser.uid,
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
    } catch {
      showToast('تعذر حفظ الموظف في قاعدة البيانات السحابية.', 'error');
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

        const importedPositions: PositionRecord[] = parsed.positions.map(
          (p: PositionRecord) => ({
            ...p,
            entityId: activeEntityId,
            personId: resolvePersonId(p.employeeName),
            archived: Boolean(p.archived),
            assignmentType: p.assignmentType || 'permanent',
          })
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
      activeEntityPositions.filter(
        (p) => !p.archived && p.department === resolvedFocusDepartment
      ).length,
    [activeEntityPositions, resolvedFocusDepartment]
  );

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      <Header
        lastUpdated={store.lastUpdated}
        authUser={
          authUser
            ? { displayName: authUser.displayName, email: authUser.email }
            : null
        }
        authLoading={authLoading}
        serverRoleScope={serverRoleScope}
        roleScope={roleScope}
        onRoleScopeChange={(nextScope) => {
          setRoleScope(nextScope);
          showToast(`تم تحديث نطاق الصلاحية إلى: ${getRoleLabel(nextScope)}`);
        }}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        auditCount={store.auditLogs.length}
        onOpenAuditLog={() => setAuditModalOpen(true)}
        onOpenPersonsDir={() => setPersonsModalOpen(true)}
        entities={store.entities}
        activeEntityId={activeEntityId}
        dirtyEntities={dirtyEntities}
        onSelectEntity={handleSelectEntity}
        onEditActiveEntity={handleOpenEditActiveEntity}
        positionsByEntity={store.positionsByEntity}
      />

      <Toolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        departmentFilter={departmentFilter}
        departments={activeDepartments}
        onDepartmentFilterChange={handleDepartmentFilterChange}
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
      />

      <main className="flex-1 relative flex flex-col min-h-[620px]">
        {displayMode === 'employee-list' ? (
          <EmployeeListView
            filteredPositions={filteredPositions}
            allEntityPositions={activeEntityPositions}
            getPersonName={getPersonName}
            onEditPosition={handleOpenEditPosition}
            onRestorePosition={handleRestorePosition}
          />
        ) : (
          <OrgChartCanvas
            displayMode={displayMode}
            focusDepartment={resolvedFocusDepartment}
            departments={activeDepartments}
            allActiveCountInDept={activeCountInFocusDept}
            onChangeFocusDepartment={handleOpenDepartmentTree}
            onExitDeptFocus={() => {
              setDepartmentFilter('ALL');
              setDisplayMode('full-chart');
              setResetSignal((s) => s + 1);
            }}
            filteredPositions={filteredPositions}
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
            onOpenDepartmentTree={handleOpenDepartmentTree}
            getPersonName={getPersonName}
            getPersonPositions={getPersonPositions}
            resetSignal={resetSignal}
          />
        )}
      </main>

      <PositionModal
        open={positionModalState.open}
        mode={positionModalState.mode}
        activeEntityId={activeEntityId}
        editingPosition={editingPosition}
        allEntityPositions={activeEntityPositions}
        persons={store.persons}
        onClose={() => setPositionModalState({ open: false, mode: 'add', posId: null })}
        onSubmit={handleSavePosition}
        onDetachEmployee={handleDetachEmployee}
        onArchivePosition={handleArchivePosition}
        onDeletePosition={handleDeletePosition}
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
        className="fixed bottom-20 right-5 z-50 flex flex-col gap-2 pointer-events-none"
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
