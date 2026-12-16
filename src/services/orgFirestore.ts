import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AffiliationRecord,
  AuditLogEntry,
  CardOffset,
  DepartmentRecord,
  EntityDefinition,
  EntityId,
  JobTitleRecord,
  PersonRecord,
  PositionRecord,
  RoleScope,
} from '../types/org';
import {
  buildAffiliationPayload,
  buildAuditLogPayload,
  buildDepartmentPayload,
  buildEntityPayload,
  buildJobTitlePayload,
  buildPersonPayload,
  buildPositionPayload,
  hydrateAffiliationFromFirestore,
  hydrateAuditLogFromFirestore,
  hydrateDepartmentFromFirestore,
  hydrateJobTitleFromFirestore,
  hydratePositionFromFirestore,
  isValidDocumentId,
} from '../utils/firestoreSanitizers';
import { computeTreeSaveDiff } from '../utils/orgCloudDiff';

export const ENTITY_IDS: EntityId[] = ['TRM', 'WTH', 'GRS'];

export interface CloudEntitiesSnapshot {
  entities: EntityDefinition[];
  collapsedByEntity: Partial<Record<EntityId, string[]>>;
  savedEntityIds: Set<EntityId>;
  latestUpdatedAt: string | null;
}

export interface CloudDepartmentsSnapshot {
  entityId: EntityId;
  departments: DepartmentRecord[];
  departmentIds: Set<string>;
}

export interface CloudPositionsSnapshot {
  entityId: EntityId;
  positions: PositionRecord[];
  offsets: Record<string, CardOffset>;
  positionIds: Set<string>;
}

export interface CloudJobTitlesSnapshot {
  jobTitles: JobTitleRecord[];
  jobTitleIds: Set<string>;
}

export interface CloudAffiliationsSnapshot {
  affiliations: AffiliationRecord[];
  affiliationIds: Set<string>;
}

export interface CloudPersonsSnapshot {
  persons: PersonRecord[];
  personIds: Set<string>;
}

export interface CloudAuditSnapshot {
  logs: AuditLogEntry[];
}

export interface OrgCloudSubscriptionHandlers {
  onEntities: (snap: CloudEntitiesSnapshot) => void;
  onEntityDepartments: (snap: CloudDepartmentsSnapshot) => void;
  onEntityPositions: (snap: CloudPositionsSnapshot) => void;
  onJobTitles: (snap: CloudJobTitlesSnapshot) => void;
  onAffiliations: (snap: CloudAffiliationsSnapshot) => void;
  onPersons: (snap: CloudPersonsSnapshot) => void;
  onAuditLogs: (snap: CloudAuditSnapshot) => void;
  onError?: (error: Error) => void;
}

function formatFirestoreTimestamp(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;
  const maybeTs = value as { toDate?: () => Date };
  if (typeof maybeTs.toDate === 'function') {
    const d = maybeTs.toDate();
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 16).replace('T', ' ');
    }
  }
  return null;
}

export async function resolveServerRoleScope(user: User | null): Promise<RoleScope> {
  if (!user || !user.emailVerified) {
    return 'VIEWER';
  }
  if (user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    return 'ADMIN_ALL';
  }
  if (!isValidDocumentId(user.uid, 128)) {
    return 'VIEWER';
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    if (!snap.exists()) {
      return 'VIEWER';
    }
    const role = snap.data()?.role;
    if (role === 'ADMIN_ALL' || role === 'HR_TRM' || role === 'HR_WTH') {
      return role;
    }
    return 'VIEWER';
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('permission-denied') || msg.includes('PERMISSION_DENIED')) {
      return 'VIEWER';
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeOrgCloudData(
  handlers: OrgCloudSubscriptionHandlers
): () => void {
  const unsubscribers: (() => void)[] = [];

  const forwardError = (err: unknown, path: string) => {
    try {
      handleFirestoreError(err, OperationType.LIST, path);
    } catch (wrapped) {
      if (handlers.onError && wrapped instanceof Error) {
        handlers.onError(wrapped);
      }
    }
  };

  // 1. Entities collection
  const entitiesQuery = query(
    collection(db, 'entities'),
    where('isPublic', '==', true),
    limit(20)
  );
  unsubscribers.push(
    onSnapshot(
      entitiesQuery,
      (snapshot) => {
        const entities: EntityDefinition[] = [];
        const collapsedByEntity: Partial<Record<EntityId, string[]>> = {};
        const savedEntityIds = new Set<EntityId>();
        let latestUpdatedAt: string | null = null;

        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const eid = data.id as EntityId;
          if (!ENTITY_IDS.includes(eid)) return;
          savedEntityIds.add(eid);
          entities.push({
            id: eid,
            name: String(data.name || ''),
            description: typeof data.description === 'string' ? data.description : '',
          });
          if (Array.isArray(data.collapsedIds)) {
            collapsedByEntity[eid] = data.collapsedIds.filter(
              (item): item is string => typeof item === 'string'
            );
          }
          const formattedTs = formatFirestoreTimestamp(data.updatedAt);
          if (formattedTs && (!latestUpdatedAt || formattedTs > latestUpdatedAt)) {
            latestUpdatedAt = formattedTs;
          }
        });

        handlers.onEntities({
          entities,
          collapsedByEntity,
          savedEntityIds,
          latestUpdatedAt,
        });
      },
      (err) => forwardError(err, 'entities')
    )
  );

  // 1B. Departments subcollections per entity
  ENTITY_IDS.forEach((entityId) => {
    const deptPath = `entities/${entityId}/departments`;
    const deptQuery = query(
      collection(db, 'entities', entityId, 'departments'),
      where('isPublic', '==', true),
      limit(150)
    );
    unsubscribers.push(
      onSnapshot(
        deptQuery,
        (snapshot) => {
          const departments: DepartmentRecord[] = [];
          const departmentIds = new Set<string>();
          snapshot.forEach((docSnap) => {
            const dept = hydrateDepartmentFromFirestore(
              docSnap.data() as Record<string, unknown>,
              entityId
            );
            if (!dept) return;
            departments.push(dept);
            departmentIds.add(dept.id);
          });
          departments.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ar'));
          handlers.onEntityDepartments({
            entityId,
            departments,
            departmentIds,
          });
        },
        (err) => forwardError(err, deptPath)
      )
    );
  });

  // 2. Positions subcollections per entity
  ENTITY_IDS.forEach((entityId) => {
    const posPath = `entities/${entityId}/positions`;
    const posQuery = query(
      collection(db, 'entities', entityId, 'positions'),
      where('isPublic', '==', true),
      limit(200)
    );
    unsubscribers.push(
      onSnapshot(
        posQuery,
        (snapshot) => {
          const positions: PositionRecord[] = [];
          const offsets: Record<string, CardOffset> = {};
          const positionIds = new Set<string>();

          snapshot.forEach((docSnap) => {
            const hydrated = hydratePositionFromFirestore(
              docSnap.data() as Record<string, unknown>,
              entityId
            );
            if (!hydrated.position.id) return;
            positions.push(hydrated.position);
            positionIds.add(hydrated.position.id);
            if (hydrated.offset) {
              offsets[hydrated.position.id] = hydrated.offset;
            }
          });

          positions.sort((a, b) => a.id.localeCompare(b.id));

          handlers.onEntityPositions({
            entityId,
            positions,
            offsets,
            positionIds,
          });
        },
        (err) => forwardError(err, posPath)
      )
    );
  });

  // 2B. Standardized Job Titles catalog
  const jobTitlesQuery = query(
    collection(db, 'jobTitles'),
    where('isPublic', '==', true),
    limit(300)
  );
  unsubscribers.push(
    onSnapshot(
      jobTitlesQuery,
      (snapshot) => {
        const jobTitles: JobTitleRecord[] = [];
        const jobTitleIds = new Set<string>();
        snapshot.forEach((docSnap) => {
          const jt = hydrateJobTitleFromFirestore(
            docSnap.data() as Record<string, unknown>,
            docSnap.id
          );
          if (!jt) return;
          jobTitles.push(jt);
          jobTitleIds.add(jt.id);
        });
        jobTitles.sort((a, b) => a.title.localeCompare(b.title, 'ar'));
        handlers.onJobTitles({ jobTitles, jobTitleIds });
      },
      (err) => forwardError(err, 'jobTitles')
    )
  );

  // 2C. Standardized Employment Affiliations / Programs catalog
  const affiliationsQuery = query(
    collection(db, 'affiliations'),
    where('isPublic', '==', true),
    limit(100)
  );
  unsubscribers.push(
    onSnapshot(
      affiliationsQuery,
      (snapshot) => {
        const affiliations: AffiliationRecord[] = [];
        const affiliationIds = new Set<string>();
        snapshot.forEach((docSnap) => {
          const aff = hydrateAffiliationFromFirestore(
            docSnap.data() as Record<string, unknown>,
            docSnap.id
          );
          if (!aff) return;
          affiliations.push(aff);
          affiliationIds.add(aff.id);
        });
        affiliations.sort(
          (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ar')
        );
        handlers.onAffiliations({ affiliations, affiliationIds });
      },
      (err) => forwardError(err, 'affiliations')
    )
  );

  // 3. Independent Persons registry
  const personsQuery = query(
    collection(db, 'persons'),
    where('isPublic', '==', true),
    limit(300)
  );
  unsubscribers.push(
    onSnapshot(
      personsQuery,
      (snapshot) => {
        const persons: PersonRecord[] = [];
        const personIds = new Set<string>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const id = String(data.id || docSnap.id);
          const fullName = String(data.fullName || '');
          if (!id || !fullName) return;
          persons.push({ id, fullName });
          personIds.add(id);
        });
        persons.sort((a, b) => a.id.localeCompare(b.id));
        handlers.onPersons({ persons, personIds });
      },
      (err) => forwardError(err, 'persons')
    )
  );

  // 4. Immutable Audit Logs (sorted client-side to avoid requiring composite indexes)
  const auditQuery = query(
    collection(db, 'auditLogs'),
    where('isPublic', '==', true),
    limit(100)
  );
  unsubscribers.push(
    onSnapshot(
      auditQuery,
      (snapshot) => {
        const logs: AuditLogEntry[] = [];
        snapshot.forEach((docSnap) => {
          const entry = hydrateAuditLogFromFirestore(
            docSnap.data() as Record<string, unknown>
          );
          if (entry.id) logs.push(entry);
        });
        logs.sort((a, b) => {
          const tsCmp = b.timestamp.localeCompare(a.timestamp);
          return tsCmp !== 0 ? tsCmp : b.id.localeCompare(a.id);
        });
        handlers.onAuditLogs({ logs });
      },
      (err) => forwardError(err, 'auditLogs')
    )
  );

  return () => {
    unsubscribers.forEach((unsub) => unsub());
  };
}

export async function saveEntityTreeToCloud(params: {
  entity: EntityDefinition;
  positions: PositionRecord[];
  departments: DepartmentRecord[];
  jobTitles: JobTitleRecord[];
  affiliations: AffiliationRecord[];
  offsets: Record<string, CardOffset>;
  collapsedIds: string[];
  persons: PersonRecord[];
  existingCloudPositionIds: Set<string>;
  existingCloudDepartmentIds: Set<string>;
  existingCloudJobTitleIds: Set<string>;
  existingCloudAffiliationIds: Set<string>;
  existingCloudPersonIds: Set<string>;
  cloudPositionSignatures?: Map<string, string>;
  cloudDepartmentSignatures?: Map<string, string>;
  auditEntry: AuditLogEntry;
  uid: string;
}): Promise<{ writtenPositions: number; deletedPositions: number; writtenDepartments: number }> {
  const {
    entity,
    positions,
    departments,
    jobTitles,
    affiliations,
    offsets,
    collapsedIds,
    persons,
    existingCloudPositionIds,
    existingCloudDepartmentIds,
    existingCloudJobTitleIds,
    existingCloudAffiliationIds,
    existingCloudPersonIds,
    cloudPositionSignatures,
    cloudDepartmentSignatures,
    auditEntry,
    uid,
  } = params;

  const ts = serverTimestamp();
  const entityPath = `entities/${entity.id}`;

  try {
    const batch = writeBatch(db);

    // 1. Entity metadata + collapsed branches
    const entityPayload = buildEntityPayload(entity, collapsedIds, uid, ts);
    batch.set(doc(db, 'entities', entity.id), entityPayload);

    // Compute minimal diff when cloud signatures are available (turns ~55 writes into 2-4 writes!)
    const useDiff =
      Boolean(cloudPositionSignatures && cloudPositionSignatures.size > 0) ||
      Boolean(cloudDepartmentSignatures && cloudDepartmentSignatures.size > 0);

    let positionsToUpsert = positions;
    let positionIdsToDelete: string[] = [];
    let departmentsToUpsert = departments;
    let departmentIdsToDelete: string[] = [];

    if (useDiff) {
      const diff = computeTreeSaveDiff({
        positions,
        offsets,
        departments,
        cloudPositionSignatures: cloudPositionSignatures || new Map(),
        cloudDepartmentSignatures: cloudDepartmentSignatures || new Map(),
      });
      positionsToUpsert = diff.positionsToUpsert;
      positionIdsToDelete = diff.positionIdsToDelete;
      departmentsToUpsert = diff.departmentsToUpsert;
      departmentIdsToDelete = diff.departmentIdsToDelete;
    } else {
      const currentPosIds = new Set(positions.map((p) => p.id));
      existingCloudPositionIds.forEach((oldPosId) => {
        if (!currentPosIds.has(oldPosId)) positionIdsToDelete.push(oldPosId);
      });
      const currentDeptIds = new Set(departments.map((d) => d.id));
      existingCloudDepartmentIds.forEach((oldDeptId) => {
        if (!currentDeptIds.has(oldDeptId)) departmentIdsToDelete.push(oldDeptId);
      });
    }

    // 1B. Upsert only changed/new entity departments (and delete removed cloud departments)
    departmentsToUpsert.forEach((dept) => {
      const deptPayload = buildDepartmentPayload(dept, entity.id, uid, ts);
      batch.set(
        doc(db, 'entities', entity.id, 'departments', deptPayload.id),
        deptPayload
      );
    });
    departmentIdsToDelete.forEach((oldDeptId) => {
      if (isValidDocumentId(oldDeptId, 64)) {
        batch.delete(doc(db, 'entities', entity.id, 'departments', oldDeptId));
      }
    });

    // 2. Upsert only changed/new positions for this entity
    positionsToUpsert.forEach((pos) => {
      const posPayload = buildPositionPayload(
        pos,
        entity.id,
        offsets[pos.id],
        uid,
        ts
      );
      batch.set(doc(db, 'entities', entity.id, 'positions', posPayload.id), posPayload);
    });

    // 3. Delete any cloud positions that were removed locally
    positionIdsToDelete.forEach((oldPosId) => {
      if (isValidDocumentId(oldPosId, 64)) {
        batch.delete(doc(db, 'entities', entity.id, 'positions', oldPosId));
      }
    });

    // 3B. Upsert any new job titles not yet stored in cloud
    jobTitles.forEach((jt) => {
      if (!existingCloudJobTitleIds.has(jt.id)) {
        const jtPayload = buildJobTitlePayload(jt, uid, ts);
        batch.set(doc(db, 'jobTitles', jtPayload.id), jtPayload);
      }
    });

    // 3C. Upsert any new affiliations not yet stored in cloud
    affiliations.forEach((aff) => {
      if (!existingCloudAffiliationIds.has(aff.id)) {
        const affPayload = buildAffiliationPayload(aff, uid, ts);
        batch.set(doc(db, 'affiliations', affPayload.id), affPayload);
      }
    });

    // 4. Create any persons not yet stored in cloud
    const referencedPersonIds = new Set(
      positions.map((p) => p.personId).filter((pid): pid is string => Boolean(pid))
    );
    persons.forEach((person) => {
      if (
        !existingCloudPersonIds.has(person.id) &&
        (referencedPersonIds.has(person.id) || existingCloudPersonIds.size === 0)
      ) {
        const personPayload = buildPersonPayload(person, uid, ts);
        batch.set(doc(db, 'persons', personPayload.id), personPayload);
      }
    });

    // 5. Append immutable audit log entry
    const auditPayload = buildAuditLogPayload(auditEntry, uid, ts);
    batch.set(doc(db, 'auditLogs', auditPayload.id), auditPayload);

    await batch.commit();
    return {
      writtenPositions: positionsToUpsert.length,
      deletedPositions: positionIdsToDelete.length,
      writtenDepartments: departmentsToUpsert.length,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, entityPath);
  }
}

export async function saveEntityMetadataToCloud(params: {
  entity: EntityDefinition;
  collapsedIds: string[];
  auditEntry: AuditLogEntry;
  uid: string;
}): Promise<void> {
  const { entity, collapsedIds, auditEntry, uid } = params;
  const ts = serverTimestamp();
  const entityPath = `entities/${entity.id}`;
  try {
    const batch = writeBatch(db);
    const entityPayload = buildEntityPayload(entity, collapsedIds, uid, ts);
    batch.set(doc(db, 'entities', entity.id), entityPayload);
    const auditPayload = buildAuditLogPayload(auditEntry, uid, ts);
    batch.set(doc(db, 'auditLogs', auditPayload.id), auditPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, entityPath);
  }
}

export async function saveDepartmentToCloud(params: {
  entity: EntityDefinition;
  collapsedIds: string[];
  department: DepartmentRecord;
  allEntityDepartments?: DepartmentRecord[];
  existingCloudDepartmentIds?: Set<string>;
  auditEntry: AuditLogEntry;
  uid: string;
}): Promise<void> {
  const {
    entity,
    collapsedIds,
    department,
    allEntityDepartments,
    existingCloudDepartmentIds,
    auditEntry,
    uid,
  } = params;
  const ts = serverTimestamp();
  const path = `entities/${entity.id}/departments/${department.id}`;
  try {
    const batch = writeBatch(db);
    // Ensure parent entity exists in same batch so existsAfter master gate always passes
    const entityPayload = buildEntityPayload(entity, collapsedIds, uid, ts);
    batch.set(doc(db, 'entities', entity.id), entityPayload);

    // If this entity has not seeded its default departments into cloud yet, seed them atomically
    // alongside the new/updated department so other users never see only 1 lone department!
    if (
      allEntityDepartments &&
      existingCloudDepartmentIds &&
      existingCloudDepartmentIds.size === 0
    ) {
      allEntityDepartments.forEach((d) => {
        if (d.id === department.id) return;
        const seedPayload = buildDepartmentPayload(d, entity.id, uid, ts);
        batch.set(
          doc(db, 'entities', entity.id, 'departments', seedPayload.id),
          seedPayload
        );
      });
    }

    const deptPayload = buildDepartmentPayload(department, entity.id, uid, ts);
    batch.set(doc(db, 'entities', entity.id, 'departments', deptPayload.id), deptPayload);

    const auditPayload = buildAuditLogPayload(auditEntry, uid, ts);
    batch.set(doc(db, 'auditLogs', auditPayload.id), auditPayload);

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteDepartmentFromCloud(params: {
  entityId: EntityId;
  departmentId: string;
  existsInCloud: boolean;
  auditEntry: AuditLogEntry;
  uid: string;
}): Promise<void> {
  const { entityId, departmentId, existsInCloud, auditEntry, uid } = params;
  const ts = serverTimestamp();
  const path = `entities/${entityId}/departments/${departmentId}`;
  try {
    const batch = writeBatch(db);
    if (existsInCloud && isValidDocumentId(departmentId, 64)) {
      batch.delete(doc(db, 'entities', entityId, 'departments', departmentId));
    }
    const auditPayload = buildAuditLogPayload(auditEntry, uid, ts);
    batch.set(doc(db, 'auditLogs', auditPayload.id), auditPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveJobTitleToCloud(params: {
  jobTitle: JobTitleRecord;
  allJobTitles?: JobTitleRecord[];
  existingCloudJobTitleIds?: Set<string>;
  auditEntry: AuditLogEntry;
  uid: string;
}): Promise<void> {
  const { jobTitle, allJobTitles, existingCloudJobTitleIds, auditEntry, uid } = params;
  const ts = serverTimestamp();
  const path = `jobTitles/${jobTitle.id}`;
  try {
    const batch = writeBatch(db);
    if (
      allJobTitles &&
      existingCloudJobTitleIds &&
      existingCloudJobTitleIds.size === 0
    ) {
      allJobTitles.forEach((jt) => {
        if (jt.id === jobTitle.id) return;
        const seedPayload = buildJobTitlePayload(jt, uid, ts);
        batch.set(doc(db, 'jobTitles', seedPayload.id), seedPayload);
      });
    }
    const payload = buildJobTitlePayload(jobTitle, uid, ts);
    batch.set(doc(db, 'jobTitles', payload.id), payload);
    const auditPayload = buildAuditLogPayload(auditEntry, uid, ts);
    batch.set(doc(db, 'auditLogs', auditPayload.id), auditPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteJobTitleFromCloud(params: {
  jobTitleId: string;
  existsInCloud: boolean;
  auditEntry: AuditLogEntry;
  uid: string;
}): Promise<void> {
  const { jobTitleId, existsInCloud, auditEntry, uid } = params;
  const ts = serverTimestamp();
  const path = `jobTitles/${jobTitleId}`;
  try {
    if (existsInCloud && isValidDocumentId(jobTitleId, 64)) {
      await deleteDoc(doc(db, 'jobTitles', jobTitleId));
    }
    const batch = writeBatch(db);
    const auditPayload = buildAuditLogPayload(auditEntry, uid, ts);
    batch.set(doc(db, 'auditLogs', auditPayload.id), auditPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveAffiliationToCloud(params: {
  affiliation: AffiliationRecord;
  allAffiliations?: AffiliationRecord[];
  existingCloudAffiliationIds?: Set<string>;
  auditEntry: AuditLogEntry;
  uid: string;
}): Promise<void> {
  const { affiliation, allAffiliations, existingCloudAffiliationIds, auditEntry, uid } = params;
  const ts = serverTimestamp();
  const path = `affiliations/${affiliation.id}`;
  try {
    const batch = writeBatch(db);
    if (
      allAffiliations &&
      existingCloudAffiliationIds &&
      existingCloudAffiliationIds.size === 0
    ) {
      allAffiliations.forEach((aff) => {
        if (aff.id === affiliation.id) return;
        const seedPayload = buildAffiliationPayload(aff, uid, ts);
        batch.set(doc(db, 'affiliations', seedPayload.id), seedPayload);
      });
    }
    const payload = buildAffiliationPayload(affiliation, uid, ts);
    batch.set(doc(db, 'affiliations', payload.id), payload);
    const auditPayload = buildAuditLogPayload(auditEntry, uid, ts);
    batch.set(doc(db, 'auditLogs', auditPayload.id), auditPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAffiliationFromCloud(params: {
  affiliationId: string;
  existsInCloud: boolean;
  auditEntry: AuditLogEntry;
  uid: string;
}): Promise<void> {
  const { affiliationId, existsInCloud, auditEntry, uid } = params;
  const ts = serverTimestamp();
  const path = `affiliations/${affiliationId}`;
  try {
    if (existsInCloud && isValidDocumentId(affiliationId, 64)) {
      await deleteDoc(doc(db, 'affiliations', affiliationId));
    }
    const batch = writeBatch(db);
    const auditPayload = buildAuditLogPayload(auditEntry, uid, ts);
    batch.set(doc(db, 'auditLogs', auditPayload.id), auditPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function addPersonToCloud(params: {
  person: PersonRecord;
  auditEntry: AuditLogEntry;
  uid: string;
}): Promise<void> {
  const { person, auditEntry, uid } = params;
  const ts = serverTimestamp();
  const path = `persons/${person.id}`;
  try {
    const batch = writeBatch(db);
    const personPayload = buildPersonPayload(person, uid, ts);
    batch.set(doc(db, 'persons', personPayload.id), personPayload);
    const auditPayload = buildAuditLogPayload(auditEntry, uid, ts);
    batch.set(doc(db, 'auditLogs', auditPayload.id), auditPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePersonInCloud(params: {
  person: PersonRecord;
  linkedPositionsToSync?: {
    entityId: EntityId;
    position: PositionRecord;
    offset?: CardOffset;
  }[];
  auditEntry: AuditLogEntry;
  uid: string;
}): Promise<void> {
  const { person, linkedPositionsToSync = [], auditEntry, uid } = params;
  const ts = serverTimestamp();
  const path = `persons/${person.id}`;
  try {
    const batch = writeBatch(db);
    const personPayload = buildPersonPayload(person, uid, ts);
    batch.set(doc(db, 'persons', personPayload.id), personPayload);
    linkedPositionsToSync.forEach(({ entityId, position, offset }) => {
      const posPayload = buildPositionPayload(position, entityId, offset, uid, ts);
      batch.set(doc(db, 'entities', entityId, 'positions', posPayload.id), posPayload);
    });
    const auditPayload = buildAuditLogPayload(auditEntry, uid, ts);
    batch.set(doc(db, 'auditLogs', auditPayload.id), auditPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePersonFromCloud(params: {
  personId: string;
  existsInCloud: boolean;
  auditEntry: AuditLogEntry;
  uid: string;
}): Promise<void> {
  const { personId, existsInCloud, auditEntry, uid } = params;
  const ts = serverTimestamp();
  const path = `persons/${personId}`;
  try {
    const batch = writeBatch(db);
    if (existsInCloud && isValidDocumentId(personId, 64)) {
      batch.delete(doc(db, 'persons', personId));
    }
    const auditPayload = buildAuditLogPayload(auditEntry, uid, ts);
    batch.set(doc(db, 'auditLogs', auditPayload.id), auditPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveSinglePositionToCloud(params: {
  entity: EntityDefinition;
  collapsedIds: string[];
  position: PositionRecord;
  offset?: CardOffset;
  auditEntry: AuditLogEntry;
  uid: string;
}): Promise<void> {
  const { entity, collapsedIds, position, offset, auditEntry, uid } = params;
  const ts = serverTimestamp();
  const path = `entities/${entity.id}/positions/${position.id}`;
  try {
    const batch = writeBatch(db);
    const entityPayload = buildEntityPayload(entity, collapsedIds, uid, ts);
    batch.set(doc(db, 'entities', entity.id), entityPayload);
    const posPayload = buildPositionPayload(position, entity.id, offset, uid, ts);
    batch.set(doc(db, 'entities', entity.id, 'positions', posPayload.id), posPayload);
    const auditPayload = buildAuditLogPayload(auditEntry, uid, ts);
    batch.set(doc(db, 'auditLogs', auditPayload.id), auditPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
