import { EntityDefinition, EntityId, RoleScope } from '../types/org';

export function canEditEntity(roleScope: RoleScope, entityId: EntityId): boolean {
  if (roleScope === 'ADMIN_ALL') return true;
  if (roleScope === 'HR_TRM' && entityId === 'TRM') return true;
  if (roleScope === 'HR_WTH' && entityId === 'WTH') return true;
  return false;
}

export function updateEntityMetadata(
  entities: EntityDefinition[],
  entityId: EntityId,
  updates: { name: string; description?: string }
): EntityDefinition[] {
  const trimmedName = updates.name.trim();
  if (!trimmedName) {
    throw new Error('اسم الشركة / الكيان مطلوب.');
  }
  const trimmedDesc = updates.description?.trim() || '';
  return entities.map((ent) =>
    ent.id === entityId
      ? {
          ...ent,
          name: trimmedName,
          description: trimmedDesc || undefined,
        }
      : ent
  );
}

export function markEntityDirty(
  dirtyEntities: Set<EntityId>,
  entityId: EntityId
): Set<EntityId> {
  const next = new Set(dirtyEntities);
  next.add(entityId);
  return next;
}

export function clearEntityDirty(
  dirtyEntities: Set<EntityId>,
  entityId: EntityId
): Set<EntityId> {
  const next = new Set(dirtyEntities);
  next.delete(entityId);
  return next;
}
