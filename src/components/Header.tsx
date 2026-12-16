import React from 'react';
import { ROLE_SCOPE_OPTIONS } from '../data/initialSpec';
import {
  AffiliationFilter,
  EntityDefinition,
  EntityId,
  LevelFilter,
  OrgLevel,
  PositionRecord,
  RoleScope,
  StatusFilter,
} from '../types/org';
import { AffiliationBreakdown, isActingPosition } from '../utils/orgCatalogs';
import { LevelAnalyticsSummary } from '../utils/orgHierarchy';
import { APP_VERSION, formatAppVersionLabel } from '../config/appVersion';

interface HeaderProps {
  lastUpdated: string;
  roleScope: RoleScope;
  onRoleScopeChange: (scope: RoleScope) => void;
  auditCount: number;
  onOpenAuditLog: () => void;
  onOpenPersonsDir: () => void;
  onOpenCatalogs: () => void;
  entities: EntityDefinition[];
  activeEntityId: EntityId;
  dirtyEntities: Set<EntityId>;
  onSelectEntity: (entityId: EntityId) => void;
  onEditActiveEntity: () => void;
  positionsByEntity: Record<EntityId, PositionRecord[]>;
  affiliationBreakdown: AffiliationBreakdown;
  affiliationScopeLabel: string | null;
  affiliationFilter: AffiliationFilter;
  onSelectAffiliationFilter: (nextFilter: AffiliationFilter) => void;
  statusFilter: StatusFilter;
  onToggleActingFilter: () => void;
  levelAnalytics: LevelAnalyticsSummary;
  levelFilter: LevelFilter;
  onSelectLevelFilter: (level: LevelFilter) => void;
  onOpenLevelsAnalytics: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  lastUpdated,
  roleScope,
  onRoleScopeChange,
  auditCount,
  onOpenAuditLog,
  onOpenPersonsDir,
  onOpenCatalogs,
  entities,
  activeEntityId,
  dirtyEntities,
  onSelectEntity,
  onEditActiveEntity,
  positionsByEntity,
  affiliationBreakdown,
  affiliationScopeLabel,
  affiliationFilter,
  onSelectAffiliationFilter,
  statusFilter,
  onToggleActingFilter,
  levelAnalytics,
  levelFilter,
  onSelectLevelFilter,
  onOpenLevelsAnalytics,
}) => {
  const allEntityPositions = positionsByEntity[activeEntityId] || [];
  const allActive = allEntityPositions.filter((p) => !p.archived);
  const actingCount = allActive.filter((p) => isActingPosition(p)).length;
  const vacantCount = allActive.filter((p) => p.employmentStatus === 'vacant').length;
  const archivedCount = allEntityPositions.filter((p) => p.archived).length;
  const activeEntityHasUnsaved = dirtyEntities.has(activeEntityId);

  return (
    <header className="bg-primary text-on-primary border-b border-outline-variant">
      <div className="max-w-[1600px] mx-auto px-gutter-lg md:px-page-margin py-1.5 flex flex-wrap items-center justify-between gap-gutter-sm">
        {/* Brand & Title */}
        <div className="flex items-center gap-gutter-md">
          <div className="w-9 h-9 rounded-lg bg-secondary flex items-center justify-center text-on-secondary shrink-0">
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              account_tree
            </span>
          </div>
          <div>
            <h1 className="font-headline text-headline-md text-on-primary text-balance">
              الهيكل التنظيمي والوظيفي
            </h1>
            <div className="flex flex-wrap items-center gap-gutter-sm text-primary-container">
              <span className="font-body text-body-sm">المنصة المؤسسية الموحدة</span>
              <span aria-hidden="true">•</span>
              <span className="font-body text-body-sm tabular-nums">
                آخر تحديث: {lastUpdated}
              </span>
              <span aria-hidden="true">•</span>
              <span
                id="app-version-badge"
                title="رقم إصدار المنصة"
                className="inline-flex items-center px-2 py-0.5 rounded-[6px] bg-on-primary/15 border border-on-primary/25 text-on-primary font-label text-label-sm tabular-nums leading-tight"
              >
                {formatAppVersionLabel(APP_VERSION)}
              </span>
            </div>
          </div>
        </div>

        {/* Governance & Role Scope Selector + Global Actions */}
        <div className="flex flex-wrap items-center gap-gutter-sm">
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
              className="bg-transparent border-0 text-on-primary font-label text-label-sm focus:ring-0 focus:outline-none py-0 pr-1 pl-6 cursor-pointer"
            >
              {ROLE_SCOPE_OPTIONS.map((opt) => (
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
            id="btn-open-database-tables"
            type="button"
            onClick={onOpenCatalogs}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-[8px] bg-secondary hover:bg-secondary/90 text-on-secondary border border-on-primary/20 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              table_chart
            </span>
            <span className="font-label text-label-lg">إدارة الجداول</span>
          </button>

          <button
            type="button"
            onClick={onOpenAuditLog}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-[8px] bg-on-primary/10 hover:bg-on-primary/20 text-on-primary border border-on-primary/20 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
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
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-[8px] bg-on-primary/10 hover:bg-on-primary/20 text-on-primary border border-on-primary/20 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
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
        <div className="max-w-[1600px] mx-auto px-gutter-lg md:px-page-margin py-1.5 flex flex-wrap items-center justify-between gap-gutter-md">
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
                        ? 'inline-flex items-center gap-gutter-sm px-gutter-md py-1 rounded-lg bg-primary text-on-primary font-label text-label-lg transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0'
                        : 'inline-flex items-center gap-gutter-sm px-gutter-md py-1 rounded-lg text-on-surface-variant hover:bg-surface-container font-label text-label-lg transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0'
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

        {/* Live Employment Affiliation Analytics Strip (integrated with Total Positions & click-to-filter) */}
        <div
          id="affiliation-analytics-bar"
          className="border-t border-border-subtle/70 bg-surface-container-low/50"
        >
          <div className="max-w-[1600px] mx-auto px-gutter-lg md:px-page-margin py-1 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 font-label text-label-sm text-on-surface-variant ml-1">
                <span className="material-symbols-outlined text-body-md text-secondary" aria-hidden="true">
                  analytics
                </span>
                <span>تحليل جهات التوظيف</span>
                {affiliationScopeLabel ? (
                  <span className="text-secondary tabular-nums">
                    ({affiliationScopeLabel}: {affiliationBreakdown.totalScoped})
                  </span>
                ) : (
                  <span className="text-on-surface-variant/80 tabular-nums">
                    (الإجمالي: {affiliationBreakdown.totalScoped})
                  </span>
                )}
              </span>

              <div
                role="group"
                aria-label="تحليل وتصفية حسب جهة التوظيف"
                className="flex flex-wrap items-center gap-1.5"
              >
                {affiliationBreakdown.items.map((item) => {
                  const isSelected = affiliationFilter === item.key;
                  const handleToggle = () => {
                    onSelectAffiliationFilter(isSelected ? 'ALL' : item.key);
                  };
                  return (
                    <button
                      key={item.key}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={`تصفية حسب جهة التوظيف ${item.label}: ${item.count}`}
                      onClick={handleToggle}
                      className={
                        isSelected
                          ? 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] bg-primary text-on-primary border border-primary font-label text-label-sm transition-colors duration-150 cursor-pointer whitespace-nowrap tabular-nums'
                          : item.count > 0
                          ? 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] bg-surface-container-lowest text-on-surface border border-border-subtle hover:border-secondary hover:text-primary font-label text-label-sm transition-colors duration-150 cursor-pointer whitespace-nowrap tabular-nums'
                          : 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] bg-surface-container-lowest/60 text-on-surface-variant border border-border-subtle/70 hover:border-secondary hover:text-on-surface font-label text-label-sm transition-colors duration-150 cursor-pointer whitespace-nowrap tabular-nums'
                      }
                    >
                      <span>{item.label}:</span>
                      <strong
                        className={
                          isSelected
                            ? 'text-on-primary'
                            : item.isUnassigned
                            ? 'text-on-surface-variant'
                            : item.count > 0
                            ? 'text-secondary'
                            : 'text-on-surface-variant/80'
                        }
                      >
                        {item.count}
                      </strong>
                    </button>
                  );
                })}

                <span className="h-4 w-px bg-border-subtle/80 mx-0.5" aria-hidden="true" />
                <button
                  id="btn-analytics-acting"
                  type="button"
                  aria-pressed={statusFilter === 'acting'}
                  aria-label={`تصفية حسب المكلف: ${affiliationBreakdown.actingCount}`}
                  onClick={onToggleActingFilter}
                  className={
                    statusFilter === 'acting'
                      ? 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] bg-[#D97706] text-white border border-[#B45309] font-label text-label-sm transition-colors duration-150 cursor-pointer whitespace-nowrap tabular-nums'
                      : 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] bg-[#FFF4E5] text-[#92400E] border border-[#F59E0B] hover:bg-[#FDE68A]/70 font-label text-label-sm transition-colors duration-150 cursor-pointer whitespace-nowrap tabular-nums'
                  }
                >
                  <span>المكلف:</span>
                  <strong className={statusFilter === 'acting' ? 'text-white' : 'text-[#B45309]'}>
                    {affiliationBreakdown.actingCount}
                  </strong>
                </button>
              </div>
            </div>

            {(affiliationFilter !== 'ALL' || statusFilter === 'acting') && (
              <button
                type="button"
                onClick={() => {
                  if (affiliationFilter !== 'ALL') {
                    onSelectAffiliationFilter('ALL');
                  }
                  if (statusFilter === 'acting') {
                    onToggleActingFilter();
                  }
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] border border-secondary/40 bg-secondary-container/60 text-on-secondary-container hover:bg-secondary hover:text-on-secondary font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                  close
                </span>
                <span>عرض الكل</span>
              </button>
            )}
          </div>
        </div>
        {/* Interactive Levels Quick-Filter Strip (Apex L1 -> Base L6 + Who's in Each Level) */}
        <div
          id="levels-quick-analytics-bar"
          className="border-t border-border-subtle/70 bg-surface-container-lowest"
        >
          <div className="max-w-[1600px] mx-auto px-gutter-lg md:px-page-margin py-1 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 font-label text-label-sm text-on-surface-variant ml-1">
                <span className="material-symbols-outlined text-body-md text-[#4C2A85]" aria-hidden="true">
                  stairs
                </span>
                <span>توزيع المستويات</span>
              </span>

              <div
                role="group"
                aria-label="تصفية سريعة حسب المستوى التنظيمي"
                className="flex flex-wrap items-center gap-1"
              >
                {levelAnalytics.buckets.map((bucket) => {
                  const isSelected = levelFilter === bucket.level;
                  const dotStyle =
                    bucket.level === 4
                      ? { backgroundColor: '#FFFFFF', border: '1px solid #94A3B8' }
                      : { backgroundColor: bucket.meta.dotColorHex };
                  return (
                    <button
                      key={bucket.level}
                      type="button"
                      data-header-level={bucket.level}
                      aria-pressed={isSelected}
                      aria-label={`تصفية حسب ${bucket.meta.label}: ${bucket.totalCount}`}
                      onClick={() =>
                        onSelectLevelFilter(isSelected ? 'ALL' : (bucket.level as OrgLevel))
                      }
                      className={
                        isSelected
                          ? 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] bg-[#361D5C] text-white border border-[#361D5C] font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap tabular-nums'
                          : 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] bg-surface-container-low text-on-surface border border-border-subtle hover:border-[#4C2A85] font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap tabular-nums'
                      }
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                        style={dotStyle}
                        aria-hidden="true"
                      />
                      <span>{bucket.meta.shortLabel}:</span>
                      <strong>{bucket.totalCount}</strong>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {levelFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => onSelectLevelFilter('ALL')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] border border-border-subtle bg-surface-container-low text-on-surface-variant hover:text-primary font-label text-label-sm cursor-pointer whitespace-nowrap"
                >
                  <span>كل المستويات</span>
                </button>
              )}
              <button
                id="btn-open-levels-roster"
                type="button"
                onClick={onOpenLevelsAnalytics}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] border border-[#4C2A85]/35 bg-[#F5F1FA] text-[#361D5C] hover:bg-[#4C2A85] hover:text-white font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  insights
                </span>
                <span>من في كل مستوى؟</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
