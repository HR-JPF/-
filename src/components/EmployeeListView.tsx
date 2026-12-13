import React from 'react';
import { PositionRecord } from '../types/org';

interface EmployeeListViewProps {
  filteredPositions: PositionRecord[];
  allEntityPositions: PositionRecord[];
  getPersonName: (personId: string | null) => string | null;
  onEditPosition: (posId: string) => void;
  onRestorePosition: (posId: string) => void;
}

export const EmployeeListView: React.FC<EmployeeListViewProps> = ({
  filteredPositions,
  allEntityPositions,
  getPersonName,
  onEditPosition,
  onRestorePosition,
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
    <div className="flex-1 max-w-[1600px] w-full mx-auto px-gutter-lg md:px-page-margin py-gutter-xl">
      <div className="bg-surface-container-lowest border border-border-subtle rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-surface-container-low border-b border-border-subtle text-on-surface-variant">
                <th className="py-gutter-md px-gutter-lg font-label text-label-sm">رمز المنصب</th>
                <th className="py-gutter-md px-gutter-lg font-label text-label-sm">شاغل المنصب</th>
                <th className="py-gutter-md px-gutter-lg font-label text-label-sm">المسمى الوظيفي</th>
                <th className="py-gutter-md px-gutter-lg font-label text-label-sm">الإدارة</th>
                <th className="py-gutter-md px-gutter-lg font-label text-label-sm">المرجعية الإدارية</th>
                <th className="py-gutter-md px-gutter-lg font-label text-label-sm">الحالة</th>
                <th className="py-gutter-md px-gutter-lg font-label text-label-sm">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle font-body text-body-sm">
              {filteredPositions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-on-surface-variant">
                    لا توجد سجلات مطابقة.
                  </td>
                </tr>
              ) : (
                filteredPositions.map((pos) => {
                  const personName = getPersonName(pos.personId);
                  const parentPos = allEntityPositions.find(
                    (p) => p.id === pos.parentPositionId
                  );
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
                      <td className="py-gutter-md px-gutter-lg">{pos.department}</td>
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
                          <button
                            type="button"
                            onClick={() => onEditPosition(pos.id)}
                            className="px-2.5 py-1 rounded-[8px] border border-border-subtle hover:bg-surface-container font-label text-label-sm text-primary cursor-pointer"
                          >
                            إدارة
                          </button>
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
  );
};
