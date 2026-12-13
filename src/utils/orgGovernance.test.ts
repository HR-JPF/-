import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canEditEntity,
  clearEntityDirty,
  markEntityDirty,
  updateEntityMetadata,
} from './orgGovernance';
import { EntityDefinition, EntityId } from '../types/org';

test('canEditEntity enforces entity isolation by role scope', () => {
  assert.equal(canEditEntity('ADMIN_ALL', 'TRM'), true);
  assert.equal(canEditEntity('ADMIN_ALL', 'WTH'), true);
  assert.equal(canEditEntity('ADMIN_ALL', 'GRS'), true);

  assert.equal(canEditEntity('HR_TRM', 'TRM'), true);
  assert.equal(canEditEntity('HR_TRM', 'WTH'), false);

  assert.equal(canEditEntity('HR_WTH', 'WTH'), true);
  assert.equal(canEditEntity('HR_WTH', 'TRM'), false);

  assert.equal(canEditEntity('VIEWER', 'TRM'), false);
  assert.equal(canEditEntity('VIEWER', 'WTH'), false);
});

test('updateEntityMetadata updates target entity name and description without mutating others', () => {
  const initial: EntityDefinition[] = [
    { id: 'TRM', name: 'جمعية ترميم للتنمية' },
    { id: 'WTH', name: 'شركة وثر العمارة' },
    { id: 'GRS', name: 'وقف غراس' },
  ];

  const updated = updateEntityMetadata(initial, 'WTH', {
    name: '  شركة وثر العمارة القابضة  ',
    description: 'الذراع الهندسي والمشاريع',
  });

  assert.equal(updated[0].name, 'جمعية ترميم للتنمية');
  assert.equal(updated[1].name, 'شركة وثر العمارة القابضة');
  assert.equal(updated[1].description, 'الذراع الهندسي والمشاريع');
  assert.equal(updated[2].name, 'وقف غراس');
});

test('updateEntityMetadata rejects empty company name', () => {
  const initial: EntityDefinition[] = [{ id: 'WTH', name: 'شركة وثر العمارة' }];
  assert.throws(() => updateEntityMetadata(initial, 'WTH', { name: '   ' }));
});

test('dirty state helpers mark and clear per-entity unsaved flags cleanly', () => {
  let dirty = new Set<EntityId>();
  dirty = markEntityDirty(dirty, 'WTH');
  assert.equal(dirty.has('WTH'), true);
  assert.equal(dirty.has('TRM'), false);

  dirty = clearEntityDirty(dirty, 'WTH');
  assert.equal(dirty.has('WTH'), false);
});
