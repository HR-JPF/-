import React from 'react';
import { DepartmentRecord, PositionRecord } from '../types/org';
import { resolvePositionDepartments } from '../utils/orgCatalogs';

interface EmployeeListViewProps {
  filteredPositions: PositionRecord[];
  allEntityPositions: PositionRecord[];
  entityDepartments: DepartmentRecord[];
  getPersonName: (personId: string | null) => string | null;
  onEditPosition: (posId: string) => void;
  onClonePosition: (posId: string) => void;
  onRestorePosition: (posId: string) => void;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
}

export const EmployeeListView: React.FC<EmployeeListViewProps> = ({
  filteredPositions,
  allEntityPositions,
  entityDepartments,
  getPersonName,
  onEditPosition,
  onClonePosition,
  onRestorePosition,
  hasActiveFilters = false,
  onClearFilters,
}) => {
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
        <span className="px-2 py-0.5 rounded-full bg-acting-surface text-on-acting-surface font-label text-label-sm">
          مكلف
        </span>
      );
    }
    if (pos.employmentStatus === 'vacant') {
      return (
        <span className="px-2 py-0.5 rounded-full bg-vacant-surface text-on-vacant-surface font-label text-label-sm">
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
                  <th className="py-gutter-md px-gutter-lg font-label text-label-sm">رمز المنصب</th>
                  <th className="py-gutter-md px-gutter-lg font-label text-label-sm">شاغل المنصب</th>
                  <th className="py-gutter-md px-gutter-lg font-label text-label-sm">المسمى الوظيفي</th>
                  <th className="py-gutter-md px-gutter-lg font-label text-label-sm">الإدارة الرئيسية / الفرعية</th>
                  <th className="py-gutter-md px-gutter-lg font-label text-label-sm">جهة التوظيف</th>
                  <th className="py-gutter-md px-gutter-lg font-label text-label-sm">المرجعية الإدارية</th>
                  <th className="py-gutter-md px-gutter-lg font-label text-label-sm">الحالة</th>
                  <th className="py-gutter-md px-gutter-lg font-label text-label-sm">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle font-body text-body-sm">
                {filteredPositions.length === 0 ? (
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
                  filteredPositions.map((pos) => {
                    const personName = getPersonName(pos.personId);
                    const parentPos = allEntityPositions.find(
                      (p) => p.id === pos.parentPositionId
                    );
                    const resolvedDept = resolvePositionDepartments(pos, entityDepartments);
                    return (
                      <tr
                        key={pos.id}
                        className="hover:bg-surface-container-low transition-colors"
                      >
                        <td className="py-gutter-md px-gutter-lg font-mono text-mono-sm text-on-surface-variant tabular-nums">
                          {pos.id}
                        </td>
                        <td className="py-gutter-md px-gutter-lg font-title text-title-md text-on-surface">
                          {personName ||
                            (pos.employmentStatus === 'vacant' ? 'شاغر' : 'الاسم غير محدد')}
                        </td>
                        <td className="py-gutter-md px-gutter-lg">{pos.jobTitle}</td>
                        <td className="py-gutter-md px-gutter-lg">
                          <div className="text-on-surface">{resolvedDept.mainDepartment || pos.department}</div>
                          {resolvedDept.subDepartment && (
                            <div className="text-label-sm text-on-surface-variant">
                              {resolvedDept.subDepartment}
                            </div>
                          )}
                        </td>
                        <td className="py-gutter-md px-gutter-lg">
                          {pos.employmentAffiliation ? (
                            <span className="font-label text-label-sm text-secondary">
                              {pos.employmentAffiliation}
                            </span>
                          ) : (
                            <span className="text-label-sm text-on-surface-variant/70">غير محدد</span>
                          )}
                        </td>
                        <td className="py-gutter-md px-gutter-lg text-on-surface-variant">
                          {parentPos ? parentPos.jobTitle : '— أعلى الهرم —'}
                        </td>
                        <td className="py-gutter-md px-gutter-lg">{renderStatusBadge(pos)}</td>
                        <td className="py-gutter-md px-gutter-lg">
                          {pos.archived ? (
                            <button
                              type="button"
                              onClick={() => onRestorePosition(pos.id)}
                              className="px-2.5 py-1 rounded-[8px] bg-secondary text-on-secondary font-label text-label-sm hover:opacity-90 cursor-pointer"
                            >
                              استعادة
                            </button>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-label={`إدارة منصب ${pos.jobTitle}`}
                                onClick={() => onEditPosition(pos.id)}
                                className="px-2.5 py-1 rounded-[8px] border border-border-subtle hover:bg-surface-container font-label text-label-sm text-primary cursor-pointer"
                              >
                                إدارة
                              </button>
                              <button
                                type="button"
                                aria-label={`نسخ بطاقة ${pos.jobTitle}`}
                                onClick={() => onClonePosition(pos.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border border-secondary/30 bg-secondary-container/40 hover:bg-secondary hover:text-on-secondary font-label text-label-sm text-secondary transition-colors cursor-pointer"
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
