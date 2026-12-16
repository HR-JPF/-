import React from 'react';
import {
  AffiliationFilter,
  DisplayMode,
  LevelFilter,
  OrgLevel,
  StatusFilter,
} from '../types/org';
import { UNASSIGNED_AFFILIATION } from '../utils/orgCatalogs';
import { ORG_LEVELS, ORG_LEVEL_META } from '../utils/orgHierarchy';

interface ToolbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  levelFilter: LevelFilter;
  onLevelFilterChange: (level: LevelFilter) => void;
  mainDepartmentFilter: string;
  mainDepartments: string[];
  onMainDepartmentFilterChange: (dept: string) => void;
  subDepartmentFilter: string;
  subDepartments: string[];
  onSubDepartmentFilterChange: (subDept: string) => void;
  affiliationFilter: AffiliationFilter;
  affiliationOptions: string[];
  onAffiliationFilterChange: (affiliation: AffiliationFilter) => void;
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
  levelFilter,
  onLevelFilterChange,
  mainDepartmentFilter,
  mainDepartments,
  onMainDepartmentFilterChange,
  subDepartmentFilter,
  subDepartments,
  onSubDepartmentFilterChange,
  affiliationFilter,
  affiliationOptions,
  onAffiliationFilterChange,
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
      <div className="max-w-[1600px] mx-auto px-gutter-md xl:px-gutter-lg py-1.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-1.5">
        {/* Search & Cascading Top-Down Filters */}
        <div className="flex flex-wrap xl:flex-nowrap items-center gap-1 flex-1 min-w-0">
          <div className="relative w-28 xl:w-32 shrink-0">
            <span
              className="material-symbols-outlined text-title-md text-on-surface-variant absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              id="search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="بحث..."
              className="w-full pr-7 pl-2 py-1.5 rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface font-body text-label-sm focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary"
            />
          </div>

          <select
            id="level-filter"
            aria-label="تصفية حسب المستوى التنظيمي"
            value={levelFilter === 'ALL' ? 'ALL' : String(levelFilter)}
            onChange={(e) => {
              const val = e.target.value;
              onLevelFilterChange(val === 'ALL' ? 'ALL' : (Number(val) as OrgLevel));
            }}
            className="max-w-[94px] rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface font-body text-label-sm py-1.5 pr-2 pl-5 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary cursor-pointer truncate shrink-0"
          >
            <option value="ALL">كل المستويات</option>
            {ORG_LEVELS.map((lvl) => (
              <option key={lvl} value={String(lvl)}>
                {`${ORG_LEVEL_META[lvl].shortLabel} — ${ORG_LEVEL_META[lvl].colorName}`}
              </option>
            ))}
          </select>

          <select
            id="main-department-filter"
            aria-label="تصفية حسب الإدارة الرئيسية"
            value={mainDepartmentFilter}
            onChange={(e) => onMainDepartmentFilterChange(e.target.value)}
            className="max-w-[114px] rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface font-body text-label-sm py-1.5 pr-2 pl-5 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary cursor-pointer truncate shrink-0"
          >
            <option value="ALL">كل الإدارات الرئيسية</option>
            {mainDepartments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            id="sub-department-filter"
            aria-label="تصفية حسب الإدارة الفرعية"
            value={subDepartmentFilter}
            disabled={subDepartments.length === 0}
            onChange={(e) => onSubDepartmentFilterChange(e.target.value)}
            className="max-w-[96px] rounded-[8px] border border-border-subtle bg-surface-container-lowest disabled:bg-surface-container disabled:text-on-surface-variant/60 text-on-surface font-body text-label-sm py-1.5 pr-2 pl-5 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary cursor-pointer truncate shrink-0"
          >
            <option value="ALL">
              {subDepartments.length === 0 ? 'لا توجد فروع' : 'كل الفروع'}
            </option>
            {subDepartments.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>

          <select
            id="affiliation-filter"
            aria-label="تصفية حسب جهة التوظيف"
            value={affiliationFilter}
            onChange={(e) => onAffiliationFilterChange(e.target.value as AffiliationFilter)}
            className="max-w-[104px] rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface font-body text-label-sm py-1.5 pr-2 pl-5 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary cursor-pointer truncate shrink-0"
          >
            <option value="ALL">كل جهات التوظيف</option>
            {affiliationOptions.map((affName) => (
              <option key={affName} value={affName}>
                {affName}
              </option>
            ))}
            <option value={UNASSIGNED_AFFILIATION}>غير محدد</option>
          </select>

          <select
            id="status-filter"
            aria-label="تصفية حسب الحالة"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value as StatusFilter)}
            className="max-w-[100px] rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface font-body text-label-sm py-1.5 pr-2 pl-5 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary cursor-pointer truncate shrink-0"
          >
            <option value="ACTIVE_ALL">جميع الحالات</option>
            <option value="acting">مكلف فقط</option>
            <option value="vacant">شاغر فقط</option>
            <option value="unconfirmed">بحاجة إلى تأكيد</option>
            <option value="active">نشط ومؤكد</option>
            <option value="ARCHIVED">السجلات المؤرشفة</option>
          </select>
        </div>

        {/* Display Modes & CRUD Actions */}
        <div className="flex flex-wrap xl:flex-nowrap items-center gap-1 shrink-0">
          {/* Display Mode Switcher */}
          <div
            role="tablist"
            aria-label="أوضاع العرض"
            className="inline-flex items-center bg-surface-container p-0.5 rounded-[8px] border border-border-subtle"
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
                      ? 'inline-flex items-center gap-1 px-2 py-1 rounded-[6px] bg-secondary text-on-secondary font-label text-label-sm transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0'
                      : 'inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-on-surface-variant hover:bg-surface-container-high font-label text-label-sm transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0'
                  }
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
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
                ? 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-secondary text-on-secondary hover:bg-primary transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 shadow-sm disabled:opacity-60'
                : 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-secondary bg-surface-container-lowest text-secondary hover:bg-secondary-container transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60'
            }
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              {isSaving ? 'sync' : 'cloud_upload'}
            </span>
            <span className="font-label text-label-sm">
              {isSaving ? 'جاري الحفظ...' : 'حفظ تعديلات الشجرة'}
            </span>
          </button>

          {/* Add Position */}
          <button
            type="button"
            onClick={onAddPosition}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-primary text-on-primary hover:bg-secondary transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add_circle
            </span>
            <span className="font-label text-label-sm">إضافة منصب</span>
          </button>

          {/* Data Export / Import / Print */}
          <div className="inline-flex items-center gap-0.5 border border-border-subtle rounded-[8px] bg-surface-container-lowest p-0.5">
            <button
              type="button"
              onClick={onExportJson}
              title="تصدير JSON"
              aria-label="تصدير بيانات الكيان بصيغة JSON"
              className="p-1 rounded text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors cursor-pointer"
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
              className="p-1 rounded text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors cursor-pointer"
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
              className="p-1 rounded text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors cursor-pointer"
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
