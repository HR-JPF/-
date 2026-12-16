import React, { useMemo } from 'react';
import { DepartmentRecord, PositionRecord } from '../types/org';
import { resolvePositionDepartments } from '../utils/orgCatalogs';
import {
  ORG_LEVEL_META,
  PositionHierarchyInfo,
  sortPositionsTopDown,
} from '../utils/orgHierarchy';

interface EmployeeListViewProps {
  filteredPositions: PositionRecord[];
  allEntityPositions: PositionRecord[];
  entityDepartments: DepartmentRecord[];
  hierarchyMap: Map<string, PositionHierarchyInfo>;
  getPersonName: (personId: string | null) => string | null;
  onEditPosition: (posId: string) => void;
  onClonePosition: (posId: string) => void;
  onAddSubordinate: (parentPosId: string) => void;
  onRestorePosition: (posId: string) => void;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
}

export const EmployeeListView: React.FC<EmployeeListViewProps> = ({
  filteredPositions,
  allEntityPositions,
  entityDepartments,
  hierarchyMap,
  getPersonName,
  onEditPosition,
  onClonePosition,
  onAddSubordinate,
  onRestorePosition,
  hasActiveFilters = false,
  onClearFilters,
}) => {
  const orderedPositions = useMemo(
    () => sortPositionsTopDown(filteredPositions, hierarchyMap),
    [filteredPositions, hierarchyMap]
  );

  const renderStatusBadge = (pos: PositionRecord) => {
    if (pos.archived) {
      return (
        <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-label text-label-sm">
          مؤرشف
        </span>
      );
    }
    if (pos.employmentStatus === 'acting' || pos.assignmentType === 'acting') {
      return (
        <span className="px-2 py-0.5 rounded-full bg-[#FFEDD5] text-[#9A3412] border border-[#FDBA74] font-label text-label-sm">
          مكلف
        </span>
      );
    }
    if (pos.employmentStatus === 'vacant') {
      return (
        <span className="px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] font-label text-label-sm">
          شاغر
        </span>
      );
    }
    if (pos.employmentStatus === 'active') {
      return (
        <span className="px-2 py-0.5 rounded-full bg-success-surface text-on-success-surface font-label text-label-sm">
          نشط
        </span>
      );
    }
    if (pos.employmentStatus === 'temporarily_suspended') {
      return (
        <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-label text-label-sm">
          معلق مؤقتاً
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full bg-unconfirmed-surface text-on-unconfirmed-surface font-label text-label-sm">
        غير مؤكد
      </span>
    );
  };

  return (
    <div
      id="employee-list-scroll"
      className="flex-1 min-h-0 overflow-y-auto w-full"
    >
      <div className="max-w-[1600px] w-full mx-auto px-gutter-lg md:px-page-margin py-gutter-lg">
        <div className="bg-surface-container-lowest border border-border-subtle rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-border-subtle text-on-surface-variant">
                  <th className="py-gutter-md px-gutter-md font-label text-label-sm">المستوى</th>
                  <th className="py-gutter-md px-gutter-md font-label text-label-sm">المسمى الوظيفي (من الأعلى للأسفل)</th>
                  <th className="py-gutter-md px-gutter-md font-label text-label-sm">شاغل المنصب</th>
                  <th className="py-gutter-md px-gutter-md font-label text-label-sm">الإدارة الرئيسية / الفرعية</th>
                  <th className="py-gutter-md px-gutter-md font-label text-label-sm">جهة التوظيف</th>
                  <th className="py-gutter-md px-gutter-md font-label text-label-sm">المرجعية الإدارية</th>
                  <th className="py-gutter-md px-gutter-md font-label text-label-sm">الحالة</th>
                  <th className="py-gutter-md px-gutter-md font-label text-label-sm">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle font-body text-body-sm">
                {orderedPositions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-on-surface-variant">
                      <div className="flex flex-col items-center gap-2">
                        <span>لا توجد سجلات مطابقة.</span>
                        {hasActiveFilters && onClearFilters && (
                          <button
                            type="button"
                            onClick={onClearFilters}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-[8px] bg-primary text-on-primary hover:bg-secondary font-label text-label-sm cursor-pointer"
                          >
                            عرض جميع السجلات
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  orderedPositions.map((pos) => {
                    const personName = getPersonName(pos.personId);
                    const parentPos = allEntityPositions.find(
                      (p) => p.id === pos.parentPositionId
                    );
                    const resolvedDept = resolvePositionDepartments(pos, entityDepartments);
                    const hierarchyInfo = hierarchyMap.get(pos.id);
                    const effectiveLevel = hierarchyInfo?.effectiveLevel ?? 1;
                    const levelMeta = ORG_LEVEL_META[effectiveLevel];
                    const isActing =
                      !pos.archived &&
                      (pos.employmentStatus === 'acting' || pos.assignmentType === 'acting');
                    const isVacant = !pos.archived && pos.employmentStatus === 'vacant';

                    const rowTintClass = isVacant
                      ? 'bg-[#FEF2F2]/85 hover:bg-[#FEE2E2]/80'
                      : isActing
                      ? 'bg-[#FFF4E5]/85 hover:bg-[#FFEDD5]/80'
                      : 'hover:bg-surface-container-low';

                    const indentPx = Math.max(0, (effectiveLevel - 1) * 14);

                    return (
                      <tr
                        key={pos.id}
                        data-org-level={effectiveLevel}
                        className={`${rowTintClass} transition-colors`}
                      >
                        <td className="py-gutter-sm px-gutter-md whitespace-nowrap">
                          <span
                            title={levelMeta.label}
                            className={`inline-flex items-center px-2 py-0.5 rounded-[5px] font-label text-label-sm tabular-nums ${levelMeta.badgeClass}`}
                          >
                            {levelMeta.shortLabel}
                          </span>
                        </td>
                        <td className="py-gutter-sm px-gutter-md">
                          <div
                            style={{ paddingRight: `${indentPx}px` }}
                            className="flex items-center gap-1.5"
                          >
                            {effectiveLevel > 1 && (
                              <span
                                className="text-on-surface-variant/50 font-mono text-label-sm shrink-0"
                                aria-hidden="true"
                              >
                                ↳
                              </span>
                            )}
                            <div>
                              <div className="font-title text-body-md text-on-surface">
                                {pos.jobTitle}
                              </div>
                              <div className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                                {pos.id}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-gutter-sm px-gutter-md font-title text-title-md text-on-surface">
                          <span className={isVacant ? 'text-[#991B1B]' : undefined}>
                            {personName ||
                              (pos.employmentStatus === 'vacant' ? 'شاغر' : 'الاسم غير محدد')}
                          </span>
                        </td>
                        <td className="py-gutter-sm px-gutter-md">
                          <div className="text-on-surface">
                            {resolvedDept.mainDepartment || pos.department}
                          </div>
                          {resolvedDept.subDepartment && (
                            <div className="text-label-sm text-on-surface-variant">
                              {resolvedDept.subDepartment}
                            </div>
                          )}
                        </td>
                        <td className="py-gutter-sm px-gutter-md">
                          {pos.employmentAffiliation ? (
                            <span className="font-label text-label-sm text-secondary">
                              {pos.employmentAffiliation}
                            </span>
                          ) : (
                            <span className="text-label-sm text-on-surface-variant/70">
                              غير محدد
                            </span>
                          )}
                        </td>
                        <td className="py-gutter-sm px-gutter-md text-on-surface-variant">
                          {parentPos ? parentPos.jobTitle : '— رأس الهرم —'}
                        </td>
                        <td className="py-gutter-sm px-gutter-md">{renderStatusBadge(pos)}</td>
                        <td className="py-gutter-sm px-gutter-md">
                          {pos.archived ? (
                            <button
                              type="button"
                              onClick={() => onRestorePosition(pos.id)}
                              className="px-2.5 py-1 rounded-[8px] bg-secondary text-on-secondary font-label text-label-sm hover:opacity-90 cursor-pointer"
                            >
                              استعادة
                            </button>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                title="إضافة منصب تابع تحت هذا الشخص"
                                aria-label={`إضافة منصب تابع تحت ${pos.jobTitle}`}
                                onClick={() => onAddSubordinate(pos.id)}
                                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-[8px] bg-secondary/10 border border-secondary/30 hover:bg-secondary hover:text-on-secondary font-label text-label-sm text-secondary transition-colors cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                                  add
                                </span>
                                <span>تابع</span>
                              </button>
                              <button
                                type="button"
                                aria-label={`إدارة منصب ${pos.jobTitle}`}
                                onClick={() => onEditPosition(pos.id)}
                                className="px-2 py-1 rounded-[8px] border border-border-subtle bg-surface-container-lowest hover:bg-surface-container font-label text-label-sm text-primary cursor-pointer"
                              >
                                إدارة
                              </button>
                              <button
                                type="button"
                                aria-label={`نسخ بطاقة ${pos.jobTitle}`}
                                onClick={() => onClonePosition(pos.id)}
                                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-[8px] border border-secondary/30 bg-surface-container-lowest hover:bg-secondary hover:text-on-secondary font-label text-label-sm text-secondary transition-colors cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                                  content_copy
                                </span>
                                <span>نسخ</span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
