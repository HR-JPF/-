import { User } from 'firebase/auth';
import {
  collection,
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
  AuditLogEntry,
  CardOffset,
  EntityDefinition,
  EntityId,
  PersonRecord,
  PositionRecord,
  RoleScope,
} from '../types/org';
import {
  buildAuditLogPayload,
  buildEntityPayload,
  buildPersonPayload,
  buildPositionPayload,
  hydrateAuditLogFromFirestore,
  hydratePositionFromFirestore,
  isValidDocumentId,
} from '../utils/firestoreSanitizers';

export const ENTITY_IDS: EntityId[] = ['TRM', 'WTH', 'GRS'];

export interface CloudEntitiesSnapshot {
  entities: EntityDefinition[];
  collapsedByEntity: Partial<Record<EntityId, string[]>>;
  savedEntityIds: Set<EntityId>;
  latestUpdatedAt: string | null;
}

export interface CloudPositionsSnapshot {
  entityId: EntityId;
  positions: PositionRecord[];
  offsets: Record<string, CardOffset>;
  positionIds: Set<string>;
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
  onEntityPositions: (snap: CloudPositionsSnapshot) => void;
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
    // Non-admin users without an admin doc may receive permission-denied or not-found; fail closed to VIEWER.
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
  offsets: Record<string, CardOffset>;
  collapsedIds: string[];
  persons: PersonRecord[];
  existingCloudPositionIds: Set<string>;
  existingCloudPersonIds: Set<string>;
  auditEntry: AuditLogEntry;
  uid: string;
}): Promise<void> {
  const {
    entity,
    positions,
    offsets,
    collapsedIds,
    persons,
    existingCloudPositionIds,
    existingCloudPersonIds,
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

    // 2. Upsert all current positions for this entity
    const currentPosIds = new Set<string>();
    positions.forEach((pos) => {
      const posPayload = buildPositionPayload(
        pos,
        entity.id,
        offsets[pos.id],
        uid,
        ts
      );
      currentPosIds.add(posPayload.id);
      batch.set(doc(db, 'entities', entity.id, 'positions', posPayload.id), posPayload);
    });

    // 3. Delete any cloud positions that were removed locally
    existingCloudPositionIds.forEach((oldPosId) => {
      if (!currentPosIds.has(oldPosId) && isValidDocumentId(oldPosId, 64)) {
        batch.delete(doc(db, 'entities', entity.id, 'positions', oldPosId));
      }
    });

    // 4. Create any persons not yet stored in cloud (persons collection is append-only)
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
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, entityPath);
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
