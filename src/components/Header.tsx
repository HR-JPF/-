import React from 'react';
import { ROLE_SCOPE_OPTIONS } from '../data/initialSpec';
import { EntityDefinition, EntityId, PositionRecord, RoleScope } from '../types/org';

interface HeaderProps {
  lastUpdated: string;
  authUser: { displayName: string | null; email: string | null } | null;
  authLoading: boolean;
  serverRoleScope: RoleScope;
  roleScope: RoleScope;
  onRoleScopeChange: (scope: RoleScope) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  auditCount: number;
  onOpenAuditLog: () => void;
  onOpenPersonsDir: () => void;
  entities: EntityDefinition[];
  activeEntityId: EntityId;
  dirtyEntities: Set<EntityId>;
  onSelectEntity: (entityId: EntityId) => void;
  onEditActiveEntity: () => void;
  positionsByEntity: Record<EntityId, PositionRecord[]>;
}

export const Header: React.FC<HeaderProps> = ({
  lastUpdated,
  authUser,
  authLoading,
  serverRoleScope,
  roleScope,
  onRoleScopeChange,
  onSignIn,
  onSignOut,
  auditCount,
  onOpenAuditLog,
  onOpenPersonsDir,
  entities,
  activeEntityId,
  dirtyEntities,
  onSelectEntity,
  onEditActiveEntity,
  positionsByEntity,
}) => {
  const allEntityPositions = positionsByEntity[activeEntityId] || [];
  const allActive = allEntityPositions.filter((p) => !p.archived);
  const actingCount = allActive.filter(
    (p) => p.employmentStatus === 'acting' || p.assignmentType === 'acting'
  ).length;
  const vacantCount = allActive.filter((p) => p.employmentStatus === 'vacant').length;
  const archivedCount = allEntityPositions.filter((p) => p.archived).length;
  const activeEntityHasUnsaved = dirtyEntities.has(activeEntityId);

  const availableRoleOptions =
    serverRoleScope === 'ADMIN_ALL'
      ? ROLE_SCOPE_OPTIONS
      : serverRoleScope === 'VIEWER'
      ? ROLE_SCOPE_OPTIONS.filter((opt) => opt.value === 'VIEWER')
      : ROLE_SCOPE_OPTIONS.filter(
          (opt) => opt.value === serverRoleScope || opt.value === 'VIEWER'
        );

  return (
    <header className="bg-primary text-on-primary border-b border-outline-variant sticky top-0 z-30">
      <div className="max-w-[1600px] mx-auto px-gutter-lg md:px-page-margin py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        {/* Brand & Title */}
        <div className="flex items-center gap-gutter-md">
          <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center text-on-secondary shrink-0">
            <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
              account_tree
            </span>
          </div>
          <div>
            <h1 className="font-headline text-headline-md md:text-headline-lg text-on-primary text-balance">
              الهيكل التنظيمي والوظيفي
            </h1>
            <div className="flex flex-wrap items-center gap-gutter-md text-primary-container">
              <span className="font-body text-body-sm">المنصة المؤسسية الموحدة</span>
              <span aria-hidden="true">•</span>
              <span className="font-body text-body-sm tabular-nums">
                آخر تحديث: {lastUpdated}
              </span>
            </div>
          </div>
        </div>

        {/* Governance, Auth & Global Actions */}
        <div className="flex flex-wrap items-center gap-gutter-sm">
          {authUser ? (
            <>
              <div className="flex items-center gap-gutter-xs bg-on-primary-container/20 border border-on-primary/20 rounded-[8px] px-gutter-sm py-gutter-xs">
                <span
                  className="material-symbols-outlined text-title-md text-primary-container"
                  aria-hidden="true"
                >
                  verified_user
                </span>
                <label htmlFor="role-scope-select" className="sr-only">
                  نطاق الصلاحية
                </label>
                <select
                  id="role-scope-select"
                  value={roleScope}
                  onChange={(e) => onRoleScopeChange(e.target.value as RoleScope)}
                  disabled={availableRoleOptions.length <= 1}
                  className="bg-transparent border-0 text-on-primary font-label text-label-sm focus:ring-0 focus:outline-none py-0 pr-1 pl-6 cursor-pointer disabled:opacity-80 disabled:cursor-default"
                >
                  {availableRoleOptions.map((opt) => (
                    <option
                      key={opt.value}
                      value={opt.value}
                      className="text-on-surface bg-surface-container-lowest"
                    >
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                id="btn-sign-out"
                type="button"
                onClick={onSignOut}
                title={authUser.email || 'تسجيل الخروج'}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-[8px] bg-on-primary/10 hover:bg-on-primary/20 text-on-primary border border-on-primary/20 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  logout
                </span>
                <span className="font-label text-label-lg max-w-[140px] truncate">
                  {authUser.displayName || authUser.email || 'خروج'}
                </span>
              </button>
            </>
          ) : (
            <button
              id="btn-sign-in"
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-[8px] bg-secondary hover:bg-secondary/90 text-on-secondary border border-on-primary/20 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                login
              </span>
              <span className="font-label text-label-lg">
                {authLoading ? 'جاري التحقق...' : 'تسجيل الدخول للتعديل'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAuditLog}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-[8px] bg-on-primary/10 hover:bg-on-primary/20 text-on-primary border border-on-primary/20 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              history_edu
            </span>
            <span className="font-label text-label-lg">سجل التدقيق</span>
            <span className="inline-flex items-center justify-center min-w-[20px] px-1.5 py-0.5 rounded-full bg-secondary text-on-secondary font-label text-label-sm tabular-nums">
              {auditCount}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenPersonsDir}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-[8px] bg-on-primary/10 hover:bg-on-primary/20 text-on-primary border border-on-primary/20 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              groups
            </span>
            <span className="font-label text-label-lg">سجل الأشخاص</span>
          </button>
        </div>
      </div>

      {/* Independent Entity Navigation Tabs */}
      <div className="bg-surface-container-lowest text-on-surface border-b border-border-subtle">
        <div className="max-w-[1600px] mx-auto px-gutter-lg md:px-page-margin py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <div
              role="tablist"
              aria-label="الكيانات التنظيمية المستقلة"
              className="flex flex-wrap items-center gap-gutter-xs"
            >
              {entities.map((ent) => {
                const isActive = ent.id === activeEntityId;
                const activeCount = (positionsByEntity[ent.id] || []).filter(
                  (p) => !p.archived
                ).length;
                const isDirty = dirtyEntities.has(ent.id);
                return (
                  <button
                    key={ent.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onSelectEntity(ent.id)}
                    className={
                      isActive
                        ? 'inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-lg bg-primary text-on-primary font-label text-label-lg transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0'
                        : 'inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-lg text-on-surface-variant hover:bg-surface-container font-label text-label-lg transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0'
                    }
                  >
                    <span>
                      {ent.name}
                      {isDirty ? ' *' : ''}
                    </span>
                    <span
                      className={
                        isActive
                          ? 'px-2 py-0.5 rounded-full bg-secondary text-on-secondary font-label text-label-sm tabular-nums'
                          : 'px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-label text-label-sm tabular-nums'
                      }
                    >
                      {activeCount}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onEditActiveEntity}
              title="تعديل بيانات الشركة / الكيان النشط"
              className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded-[8px] border border-border-subtle text-on-surface-variant hover:bg-surface-container hover:text-primary font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                edit_square
              </span>
              <span>تعديل بيانات الشركة</span>
            </button>
          </div>

          {/* Entity Isolation & Quick Stats */}
          <div className="flex flex-wrap items-center gap-gutter-md font-body text-body-sm text-on-surface-variant tabular-nums">
            {activeEntityHasUnsaved && (
              <span className="font-label text-label-sm text-on-acting-surface">
                يوجد تعديلات غير محفوظة
              </span>
            )}
            <span>
              إجمالي المناصب: <strong className="text-on-surface">{allActive.length}</strong>
            </span>
            <span>
              مكلف: <strong className="text-on-acting-surface">{actingCount}</strong>
            </span>
            <span>
              شاغر: <strong className="text-on-vacant-surface">{vacantCount}</strong>
            </span>
            <span>
              مؤرشف: <strong className="text-on-surface-variant">{archivedCount}</strong>
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};
