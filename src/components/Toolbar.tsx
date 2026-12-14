import React from 'react';
import { DisplayMode, StatusFilter } from '../types/org';

interface ToolbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  departmentFilter: string;
  departments: string[];
  onDepartmentFilterChange: (dept: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (status: StatusFilter) => void;
  displayMode: DisplayMode;
  onDisplayModeChange: (mode: DisplayMode) => void;
  hasUnsavedChanges: boolean;
  isSaving?: boolean;
  onSaveTreeChanges: () => void;
  onAddPosition: () => void;
  onExportJson: () => void;
  onImportJson: () => void;
  onPrint: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  searchQuery,
  onSearchChange,
  departmentFilter,
  departments,
  onDepartmentFilterChange,
  statusFilter,
  onStatusFilterChange,
  displayMode,
  onDisplayModeChange,
  hasUnsavedChanges,
  isSaving = false,
  onSaveTreeChanges,
  onAddPosition,
  onExportJson,
  onImportJson,
  onPrint,
}) => {
  const modeTabs: { id: DisplayMode; label: string; icon: string }[] = [
    { id: 'full-chart', label: 'المخطط الهرمي', icon: 'account_tree' },
    { id: 'department-focus', label: 'تركيز الإدارة', icon: 'filter_center_focus' },
    { id: 'employee-list', label: 'قائمة الموظفين', icon: 'table_rows' },
  ];

  return (
    <section
      id="toolbar-section"
      className="bg-surface-container-low border-b border-border-subtle"
    >
      <div className="max-w-[1600px] mx-auto px-gutter-lg md:px-page-margin py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        {/* Search & Filters */}
        <div className="flex flex-wrap items-center gap-gutter-sm flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <span
              className="material-symbols-outlined text-title-md text-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              id="search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="ابحث بالاسم، المسمى الوظيفي، أو رمز المنصب..."
              className="w-full pr-9 pl-3 py-gutter-sm rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface font-body text-body-sm focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary"
            />
          </div>

          <select
            id="department-filter"
            aria-label="تصفية حسب الإدارة"
            value={departmentFilter}
            onChange={(e) => onDepartmentFilterChange(e.target.value)}
            className="rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface font-body text-body-sm py-gutter-sm pr-3 pl-8 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary cursor-pointer"
          >
            <option value="ALL">جميع الإدارات</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            id="status-filter"
            aria-label="تصفية حسب الحالة"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value as StatusFilter)}
            className="rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface font-body text-body-sm py-gutter-sm pr-3 pl-8 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary cursor-pointer"
          >
            <option value="ACTIVE_ALL">جميع الحالات النشطة</option>
            <option value="acting">مكلف فقط</option>
            <option value="vacant">شاغر فقط</option>
            <option value="unconfirmed">بحاجة إلى تأكيد</option>
            <option value="active">نشط ومؤكد</option>
            <option value="ARCHIVED">السجلات المؤرشفة</option>
          </select>
        </div>

        {/* Display Modes & CRUD Actions */}
        <div className="flex flex-wrap items-center gap-gutter-sm">
          {/* Display Mode Switcher */}
          <div
            role="tablist"
            aria-label="أوضاع العرض"
            className="inline-flex items-center bg-surface-container p-1 rounded-[8px] border border-border-subtle"
          >
            {modeTabs.map((tab) => {
              const active = displayMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onDisplayModeChange(tab.id)}
                  className={
                    active
                      ? 'inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded-[8px] bg-secondary text-on-secondary font-label text-label-sm transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0'
                      : 'inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded-[8px] text-on-surface-variant hover:bg-surface-container-high font-label text-label-sm transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0'
                  }
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Primary Action: Save Tree & Company Modifications */}
          <button
            id="btn-save-tree"
            type="button"
            disabled={isSaving}
            onClick={onSaveTreeChanges}
            className={
              hasUnsavedChanges
                ? 'inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-[8px] bg-secondary text-on-secondary hover:bg-primary transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 shadow-sm disabled:opacity-60'
                : 'inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-[8px] border border-secondary bg-surface-container-lowest text-secondary hover:bg-secondary-container transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60'
            }
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              {isSaving ? 'sync' : 'cloud_upload'}
            </span>
            <span className="font-label text-label-lg">
              {isSaving ? 'جاري الحفظ...' : 'حفظ تعديلات الشجرة'}
            </span>
          </button>

          {/* Add Position */}
          <button
            type="button"
            onClick={onAddPosition}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-[8px] bg-primary text-on-primary hover:bg-secondary transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add_circle
            </span>
            <span className="font-label text-label-lg">إضافة منصب</span>
          </button>

          {/* Data Export / Import / Print */}
          <div className="inline-flex items-center gap-1 border border-border-subtle rounded-[8px] bg-surface-container-lowest p-1">
            <button
              type="button"
              onClick={onExportJson}
              title="تصدير JSON"
              aria-label="تصدير بيانات الكيان بصيغة JSON"
              className="p-1.5 rounded text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                download
              </span>
            </button>
            <button
              type="button"
              onClick={onImportJson}
              title="استيراد JSON"
              aria-label="استيراد بيانات JSON"
              className="p-1.5 rounded text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                upload
              </span>
            </button>
            <button
              type="button"
              onClick={onPrint}
              title="طباعة / PDF"
              aria-label="طباعة المخطط"
              className="p-1.5 rounded text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                print
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
