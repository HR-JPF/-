import React from 'react';
import { DepartmentRecord, LevelFilter, OrgLevel } from '../types/org';
import { resolvePositionDepartments } from '../utils/orgCatalogs';
import { CONNECTOR_SIDE_SHORT_LABELS, normalizeConnectorSide } from '../utils/orgConnectors';
import { LevelAnalyticsSummary } from '../utils/orgHierarchy';

interface LevelsAnalyticsViewProps {
  entityName: string;
  summary: LevelAnalyticsSummary;
  entityDepartments: DepartmentRecord[];
  levelFilter: LevelFilter;
  onSelectLevelFilter: (level: LevelFilter) => void;
  onSelectStatusActing: () => void;
  onSelectStatusVacant: () => void;
  onEditPosition: (posId: string) => void;
  onAddSubordinate: (parentPosId: string) => void;
  onJumpToChartWithLevel: (level: LevelFilter) => void;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}

export const LevelsAnalyticsView: React.FC<LevelsAnalyticsViewProps> = ({
  entityName,
  summary,
  entityDepartments,
  levelFilter,
  onSelectLevelFilter,
  onSelectStatusActing,
  onSelectStatusVacant,
  onEditPosition,
  onAddSubordinate,
  onJumpToChartWithLevel,
  hasActiveFilters,
  onClearFilters,
}) => {
  const visibleBuckets =
    levelFilter === 'ALL'
      ? summary.buckets.filter((b) => b.totalCount > 0)
      : summary.buckets.filter((b) => b.level === levelFilter);

  const maxBucketCount = Math.max(1, ...summary.buckets.map((b) => b.totalCount));

  return (
    <section
      id="levels-analytics-view"
      aria-label="تحليلات المستويات التنظيمية ومن في كل مستوى"
      className="flex-1 min-h-0 overflow-y-auto bg-background"
    >
      <div className="max-w-[1600px] mx-auto px-gutter-lg md:px-page-margin py-gutter-lg space-y-gutter-lg">
        {/* Page Section Header */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              تحليلات المستويات التنظيمية — {entityName}
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              توزيع هرمي مباشر من رأس الهرم (المستوى 1) حتى المستوى 6 لمعرفة من يشغل كل مستوى، نسب الإشغال، ونطاق الإشراف.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-xs">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="inline-flex items-center gap-1 px-gutter-md py-1.5 rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface-variant hover:text-primary hover:border-secondary font-label text-label-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  filter_alt_off
                </span>
                <span>إلغاء جميع الفلاتر</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onJumpToChartWithLevel(levelFilter)}
              className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded-[8px] bg-primary text-on-primary hover:bg-secondary font-label text-label-sm transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                account_tree
              </span>
              <span>
                {levelFilter === 'ALL'
                  ? 'عرض الهيكل الكامل في الشجرة'
                  : `عرض المستوى ${levelFilter} في الشجرة`}
              </span>
            </button>
          </div>
        </div>

        {/* Row 1: 4 Executive KPI Cards (Real Live Metrics Only) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <div className="bg-surface-container-lowest border border-border-subtle rounded-xl p-gutter-lg relative overflow-hidden">
            <div className="absolute inset-x-0 top-0 h-1 bg-[#361D5C]" aria-hidden="true" />
            <div className="flex items-center justify-between text-on-surface-variant mb-2">
              <span className="font-label text-label-sm">إجمالي المناصب النشطة</span>
              <span className="material-symbols-outlined text-title-md text-[#361D5C]" aria-hidden="true">
                workspaces
              </span>
            </div>
            <div className="font-headline text-[28px] leading-tight text-on-surface tabular-nums">
              {summary.totalActive}
            </div>
            <p className="font-body text-body-sm text-on-surface-variant mt-1.5 tabular-nums">
              مشغول: <strong className="text-on-surface">{summary.filledCount}</strong> • شاغر:{' '}
              <strong className="text-[#B91C1C]">{summary.vacantCount}</strong>
            </p>
          </div>

          <div className="bg-surface-container-lowest border border-border-subtle rounded-xl p-gutter-lg relative overflow-hidden">
            <div className="absolute inset-x-0 top-0 h-1 bg-[#0E6B74]" aria-hidden="true" />
            <div className="flex items-center justify-between text-on-surface-variant mb-2">
              <span className="font-label text-label-sm">نسبة إشغال الهيكل</span>
              <span className="material-symbols-outlined text-title-md text-[#0E6B74]" aria-hidden="true">
                donut_large
              </span>
            </div>
            <div className="font-headline text-[28px] leading-tight text-on-surface tabular-nums">
              {summary.occupancyRate}%
            </div>
            <div className="mt-2 h-2 w-full rounded-full bg-surface-container overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0E6B74] transition-all duration-300"
                style={{ width: `${summary.occupancyRate}%` }}
              />
            </div>
          </div>

          <div className="bg-surface-container-lowest border border-border-subtle rounded-xl p-gutter-lg relative overflow-hidden">
            <div className="absolute inset-x-0 top-0 h-1 bg-[#D97706]" aria-hidden="true" />
            <div className="flex items-center justify-between text-on-surface-variant mb-2">
              <span className="font-label text-label-sm">التكليف والشواغر</span>
              <span className="material-symbols-outlined text-title-md text-[#D97706]" aria-hidden="true">
                assignment_ind
              </span>
            </div>
            <div className="flex items-baseline gap-4 tabular-nums">
              <button
                type="button"
                onClick={onSelectStatusActing}
                className="text-right group cursor-pointer"
                title="تصفية المناصب المكلفة"
              >
                <span className="font-headline text-[26px] leading-tight text-[#B45309] group-hover:underline">
                  {summary.actingCount}
                </span>
                <span className="block font-label text-label-sm text-[#92400E]">مكلف</span>
              </button>
              <span className="h-8 w-px bg-border-subtle" aria-hidden="true" />
              <button
                type="button"
                onClick={onSelectStatusVacant}
                className="text-right group cursor-pointer"
                title="تصفية المناصب الشاغرة"
              >
                <span className="font-headline text-[26px] leading-tight text-[#B91C1C] group-hover:underline">
                  {summary.vacantCount}
                </span>
                <span className="block font-label text-label-sm text-[#991B1B]">شاغر</span>
              </button>
            </div>
          </div>

          <div className="bg-surface-container-lowest border border-border-subtle rounded-xl p-gutter-lg relative overflow-hidden">
            <div className="absolute inset-x-0 top-0 h-1 bg-[#4C2A85]" aria-hidden="true" />
            <div className="flex items-center justify-between text-on-surface-variant mb-2">
              <span className="font-label text-label-sm">متوسط نطاق الإشراف</span>
              <span className="material-symbols-outlined text-title-md text-[#4C2A85]" aria-hidden="true">
                hub
              </span>
            </div>
            <div className="font-headline text-[28px] leading-tight text-on-surface tabular-nums">
              {summary.avgSpanOfControl}
            </div>
            <p className="font-body text-body-sm text-on-surface-variant mt-1.5 tabular-nums">
              معدل التابعين المباشرين عبر <strong className="text-on-surface">{summary.managersCount}</strong> منصب إشرافي
            </p>
          </div>
        </div>

        {/* Row 2: Proportional 6-Level Pyramid Distribution Chart */}
        <div className="bg-surface-container-lowest border border-border-subtle rounded-xl p-gutter-lg space-y-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border-subtle">
            <div>
              <h3 className="font-title text-title-md text-on-surface">
                التوزيع الهرمي للمستويات (من المستوى 1 إلى المستوى 6)
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                اضغط على أي مستوى لعرض الموظفين والمناصب التابعة له بالتفصيل أدناه.
              </p>
            </div>
            {levelFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => onSelectLevelFilter('ALL')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-secondary/40 bg-secondary-container/60 text-on-secondary-container hover:bg-secondary hover:text-on-secondary font-label text-label-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                  close
                </span>
                <span>إظهار كل المستويات</span>
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {summary.buckets.map((bucket) => {
              const isSelected = levelFilter === bucket.level;
              const barWidthPct =
                bucket.totalCount > 0
                  ? Math.max(6, Math.round((bucket.totalCount / maxBucketCount) * 100))
                  : 0;
              const fillColor =
                bucket.level === 4 ? '#94A3B8' : bucket.meta.dotColorHex;

              return (
                <button
                  key={bucket.level}
                  type="button"
                  data-level-bar={bucket.level}
                  aria-pressed={isSelected}
                  onClick={() =>
                    onSelectLevelFilter(isSelected ? 'ALL' : (bucket.level as OrgLevel))
                  }
                  className={[
                    'w-full text-right rounded-lg border px-3 py-2.5 transition-colors cursor-pointer grid grid-cols-1 md:grid-cols-12 items-center gap-2',
                    isSelected
                      ? 'border-primary bg-primary-container/25 ring-1 ring-primary'
                      : 'border-border-subtle/80 bg-surface-container-low/40 hover:bg-surface-container-low',
                  ].join(' ')}
                >
                  <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                    <span
                      className={`inline-flex items-center justify-center min-w-[30px] px-1.5 py-0.5 rounded-[5px] font-label text-label-sm tabular-nums shrink-0 ${bucket.meta.badgeClass}`}
                    >
                      {bucket.meta.shortLabel}
                    </span>
                    <span className="font-label text-label-sm text-on-surface truncate">
                      {bucket.meta.label.replace(/^المستوى \d+ — /, '')}
                    </span>
                  </div>

                  <div className="md:col-span-5 flex items-center gap-2">
                    <div className="flex-1 h-3 rounded-full bg-surface-container overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${barWidthPct}%`, backgroundColor: fillColor }}
                      />
                    </div>
                  </div>

                  <div className="md:col-span-3 flex items-center justify-end gap-3 font-label text-label-sm tabular-nums">
                    <span className="text-on-surface">
                      <strong>{bucket.totalCount}</strong> منصب ({bucket.percentage}%)
                    </span>
                    {bucket.actingCount > 0 && (
                      <span className="text-[#B45309]">مكلف: {bucket.actingCount}</span>
                    )}
                    {bucket.vacantCount > 0 && (
                      <span className="text-[#B91C1C]">شاغر: {bucket.vacantCount}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 3: Interactive "Who's in Each Level" Roster */}
        <div className="space-y-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-headline text-title-md text-on-surface">
              من في كل مستوى؟ (القائمة التفصيلية من رأس الهرم إلى القاعدة)
            </h3>
            <div
              role="tablist"
              aria-label="تصفية قائمة المستويات"
              className="flex flex-wrap items-center gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={levelFilter === 'ALL'}
                onClick={() => onSelectLevelFilter('ALL')}
                className={
                  levelFilter === 'ALL'
                    ? 'px-3 py-1 rounded-[7px] bg-primary text-on-primary font-label text-label-sm cursor-pointer tabular-nums'
                    : 'px-3 py-1 rounded-[7px] border border-border-subtle bg-surface-container-lowest text-on-surface-variant hover:text-primary font-label text-label-sm cursor-pointer tabular-nums'
                }
              >
                كل المستويات ({summary.totalActive})
              </button>
              {summary.buckets.map((b) => {
                const selected = levelFilter === b.level;
                return (
                  <button
                    key={b.level}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => onSelectLevelFilter(b.level)}
                    className={
                      selected
                        ? 'px-2.5 py-1 rounded-[7px] bg-secondary text-on-secondary font-label text-label-sm cursor-pointer tabular-nums'
                        : 'px-2.5 py-1 rounded-[7px] border border-border-subtle bg-surface-container-lowest text-on-surface-variant hover:text-primary font-label text-label-sm cursor-pointer tabular-nums'
                    }
                  >
                    {b.meta.shortLabel} ({b.totalCount})
                  </button>
                );
              })}
            </div>
          </div>

          {visibleBuckets.length === 0 ? (
            <div className="bg-surface-container-lowest border border-border-subtle rounded-xl p-10 text-center space-y-3">
              <p className="font-body text-body-md text-on-surface-variant">
                لا توجد مناصب مسجلة في هذا المستوى وفقاً لمعايير التصفية الحالية.
              </p>
              <button
                type="button"
                onClick={() => onSelectLevelFilter('ALL')}
                className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded-[8px] bg-primary text-on-primary hover:bg-secondary font-label text-label-sm cursor-pointer"
              >
                عرض جميع المستويات
              </button>
            </div>
          ) : (
            <div className="space-y-gutter-lg">
              {visibleBuckets.map((bucket) => (
                <div
                  key={bucket.level}
                  data-level-section={bucket.level}
                  className="bg-surface-container-lowest border border-border-subtle rounded-xl overflow-hidden"
                >
                  {/* Level Section Header */}
                  <div className="px-gutter-lg py-gutter-md bg-surface-container-low border-b border-border-subtle flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-[6px] font-label text-label-sm tabular-nums ${bucket.meta.badgeClass}`}
                      >
                        {bucket.meta.shortLabel}
                      </span>
                      <h4 className="font-title text-title-md text-on-surface">
                        {bucket.meta.label}
                      </h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 font-label text-label-sm text-on-surface-variant tabular-nums">
                      <span>
                        الإجمالي: <strong className="text-on-surface">{bucket.totalCount}</strong>
                      </span>
                      <span>
                        مشغول: <strong className="text-on-surface">{bucket.filledCount}</strong>
                      </span>
                      {bucket.actingCount > 0 && (
                        <span className="text-[#B45309]">مكلف: {bucket.actingCount}</span>
                      )}
                      {bucket.vacantCount > 0 && (
                        <span className="text-[#B91C1C]">شاغر: {bucket.vacantCount}</span>
                      )}
                    </div>
                  </div>

                  {/* Members Grid */}
                  {bucket.members.length === 0 ? (
                    <div className="p-6 text-center font-body text-body-sm text-on-surface-variant">
                      لا يوجد موظفون في هذا المستوى حالياً.
                    </div>
                  ) : (
                    <div className="p-gutter-md grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
                      {bucket.members.map((member) => {
                        const pos = member.position;
                        const resolvedDept = resolvePositionDepartments(pos, entityDepartments);
                        const deptLabel = resolvedDept.subDepartment
                          ? `${resolvedDept.mainDepartment} / ${resolvedDept.subDepartment}`
                          : resolvedDept.mainDepartment || pos.department;
                        const wireSide = normalizeConnectorSide(pos.connectorSide);

                        const cardClass = member.isVacant
                          ? 'bg-[#FEF2F2] border-[#EF4444]/80'
                          : member.isActing
                          ? 'bg-[#FFF4E5] border-[#F59E0B]/90'
                          : 'bg-surface-container-lowest border-border-subtle';

                        return (
                          <article
                            key={pos.id}
                            className={`rounded-lg border p-gutter-md flex flex-col justify-between gap-2.5 transition-colors hover:border-secondary ${cardClass}`}
                          >
                            <div className="space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <h5
                                    className={[
                                      'font-title text-title-md truncate',
                                      member.employeeName
                                        ? 'text-on-surface'
                                        : member.isVacant
                                        ? 'text-[#991B1B]'
                                        : 'text-on-surface-variant',
                                    ].join(' ')}
                                  >
                                    {member.employeeName || (member.isVacant ? 'منصب شاغر' : 'الاسم غير محدد')}
                                  </h5>
                                  <p className="font-body text-body-sm text-on-surface-variant">
                                    {pos.jobTitle}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {member.isActing && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#FFEDD5] text-[#9A3412] border border-[#FDBA74] font-label text-[11px]">
                                      مكلف
                                    </span>
                                  )}
                                  {member.isVacant && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] font-label text-[11px]">
                                      شاغر
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-1 pt-1 font-body text-label-sm text-on-surface-variant">
                                <div className="flex items-center gap-1.5 truncate">
                                  <span className="material-symbols-outlined text-[15px] text-secondary shrink-0" aria-hidden="true">
                                    apartment
                                  </span>
                                  <span className="truncate">{deptLabel}</span>
                                </div>
                                {member.parentJobTitle && (
                                  <div className="flex items-center gap-1.5 truncate">
                                    <span className="material-symbols-outlined text-[15px] text-on-surface-variant shrink-0" aria-hidden="true">
                                      north
                                    </span>
                                    <span className="truncate">يتبع: {member.parentJobTitle}</span>
                                  </div>
                                )}
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums">
                                  {pos.employmentAffiliation && (
                                    <span className="text-secondary font-label">
                                      جهة التوظيف: {pos.employmentAffiliation}
                                    </span>
                                  )}
                                  {member.directChildrenCount > 0 && (
                                    <span className="text-on-surface-variant">
                                      يشرف على: <strong>{member.directChildrenCount}</strong> (الفرع: {member.subtreeCount})
                                    </span>
                                  )}
                                  <span className="text-on-surface-variant">
                                    السلك: {CONNECTOR_SIDE_SHORT_LABELS[wireSide]}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="pt-2 border-t border-border-subtle/70 flex items-center justify-between gap-2">
                              <span className="font-mono text-mono-sm text-on-surface-variant">
                                {pos.id}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onAddSubordinate(pos.id)}
                                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-[6px] bg-secondary-container/70 text-on-secondary-container hover:bg-secondary hover:text-on-secondary font-label text-[11px] cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                    add
                                  </span>
                                  <span>تابع</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onEditPosition(pos.id)}
                                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-[6px] border border-border-subtle bg-surface-container-lowest text-on-surface hover:border-primary hover:text-primary font-label text-[11px] cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                    edit
                                  </span>
                                  <span>تعديل</span>
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
