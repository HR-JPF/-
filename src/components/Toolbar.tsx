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
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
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
  hasActiveFilters = false,
  onClearFilters,
}) => {
  const modeTabs: { id: DisplayMode; label: string; icon: string }[] = [
    { id: 'full-chart', label: 'المخطط الهرمي', icon: 'account_tree' },
    { id: 'levels-analytics', label: 'تحليلات المستويات', icon: 'insights' },
    { id: 'department-focus', label: 'تركيز الإدارة', icon: 'filter_center_focus' },
    { id: 'employee-list', label: 'قائمة الموظفين', icon: 'table_rows' },
  ];

  return (
    <section
      id="toolbar-section"
      className="bg-surface-container-low border-b border-border-subtle"
    >
      <div className="max-w-[1600px] mx-auto px-gutter-lg md:px-page-margin py-1 space-y-1">
        {/* Band 1: Display Modes + Primary Cloud Save & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Display Mode Switcher */}
          <div
            role="tablist"
            aria-label="أوضاع العرض"
            className="inline-flex flex-wrap items-center bg-surface-container p-0.5 rounded-[8px] border border-border-subtle"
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
                      ? 'inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] bg-secondary text-on-secondary font-label text-label-sm transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0'
                      : 'inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] text-on-surface-variant hover:bg-surface-container-high font-label text-label-sm transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0'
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

          {/* Primary Actions: Fast Differential Save, Add Position, Export/Import/Print */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              id="btn-save-tree"
              type="button"
              disabled={isSaving}
              onClick={onSaveTreeChanges}
              className={
                hasUnsavedChanges
                  ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-secondary text-on-secondary hover:bg-primary transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 shadow-sm disabled:opacity-60'
                  : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-secondary bg-surface-container-lowest text-secondary hover:bg-secondary-container transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60'
              }
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                {isSaving ? 'sync' : 'cloud_upload'}
              </span>
              <span className="font-label text-label-sm">
                {isSaving ? 'جاري الحفظ السريع...' : 'حفظ تعديلات الشجرة'}
              </span>
            </button>

            <button
              type="button"
              onClick={onAddPosition}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-primary text-on-primary hover:bg-secondary transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                add_circle
              </span>
              <span className="font-label text-label-sm">إضافة منصب</span>
            </button>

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

        {/* Band 2: Top-Down Pyramid Ordered Filters (Apex -> Base, Readable Non-Clipped Widths) */}
        <div
          id="top-down-filters-bar"
          className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border-subtle/70"
        >
          {/* 1. Organizational Level (Apex L1 -> Base L6) */}
          <select
            id="level-filter"
            aria-label="تصفية حسب المستوى التنظيمي من رأس الهرم إلى القاعدة"
            value={levelFilter === 'ALL' ? 'ALL' : String(levelFilter)}
            onChange={(e) => {
              const val = e.target.value;
              onLevelFilterChange(val === 'ALL' ? 'ALL' : (Number(val) as OrgLevel));
            }}
            className="min-w-[148px] rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface font-body text-label-sm py-1 pr-2.5 pl-7 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary cursor-pointer"
          >
            <option value="ALL">المستوى: كل المستويات</option>
            {ORG_LEVELS.map((lvl) => (
              <option key={lvl} value={String(lvl)}>
                {`${ORG_LEVEL_META[lvl].shortLabel} — ${ORG_LEVEL_META[lvl].colorName}`}
              </option>
            ))}
          </select>

          {/* 2. Main Department (Ordered Strictly Top-Down from Executive Apex) */}
          <select
            id="main-department-filter"
            aria-label="تصفية حسب الإدارة الرئيسية مرتبة من رأس الهرم"
            value={mainDepartmentFilter}
            onChange={(e) => onMainDepartmentFilterChange(e.target.value)}
            className="min-w-[172px] rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface font-body text-label-sm py-1 pr-2.5 pl-7 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary cursor-pointer"
          >
            <option value="ALL">الإدارة الرئيسية: الكل</option>
            {mainDepartments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          {/* 3. Sub-Department (Cascading & Top-Down Ordered) */}
          <select
            id="sub-department-filter"
            aria-label="تصفية حسب الإدارة الفرعية"
            value={subDepartmentFilter}
            disabled={subDepartments.length === 0}
            onChange={(e) => onSubDepartmentFilterChange(e.target.value)}
            className="min-w-[152px] rounded-[8px] border border-border-subtle bg-surface-container-lowest disabled:bg-surface-container disabled:text-on-surface-variant/60 text-on-surface font-body text-label-sm py-1 pr-2.5 pl-7 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary cursor-pointer"
          >
            <option value="ALL">
              {subDepartments.length === 0 ? 'الفروع: لا توجد فروع' : 'الإدارة الفرعية: الكل'}
            </option>
            {subDepartments.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>

          {/* 4. Employment Affiliation (Catalog Ordered) */}
          <select
            id="affiliation-filter"
            aria-label="تصفية حسب جهة التوظيف"
            value={affiliationFilter}
            onChange={(e) => onAffiliationFilterChange(e.target.value as AffiliationFilter)}
            className="min-w-[152px] rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface font-body text-label-sm py-1 pr-2.5 pl-7 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary cursor-pointer"
          >
            <option value="ALL">جهة التوظيف: الكل</option>
            {affiliationOptions.map((affName) => (
              <option key={affName} value={affName}>
                {affName}
              </option>
            ))}
            <option value={UNASSIGNED_AFFILIATION}>غير محدد</option>
          </select>

          {/* 5. Occupancy Status (Logical Executive Order) */}
          <select
            id="status-filter"
            aria-label="تصفية حسب حالة شغل المنصب"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value as StatusFilter)}
            className="min-w-[144px] rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface font-body text-label-sm py-1 pr-2.5 pl-7 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary cursor-pointer"
          >
            <option value="ACTIVE_ALL">الحالة: جميع النشطة</option>
            <option value="active">نشط ومؤكد</option>
            <option value="acting">مكلف فقط</option>
            <option value="vacant">شاغر فقط</option>
            <option value="unconfirmed">بحاجة إلى تأكيد</option>
            <option value="temporarily_suspended">معلق مؤقتاً</option>
            <option value="ARCHIVED">السجلات المؤرشفة</option>
          </select>

          {/* 6. Search Input */}
          <div className="relative flex-1 min-w-[180px]">
            <span
              className="material-symbols-outlined text-title-md text-on-surface-variant absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              id="search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="بحث بالاسم، المسمى الوظيفي، الإدارة أو الرمز..."
              className="w-full pr-8 pl-3 py-1 rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface font-body text-label-sm focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary"
            />
          </div>

          {hasActiveFilters && onClearFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-secondary/40 bg-secondary-container/60 text-on-secondary-container hover:bg-secondary hover:text-on-secondary font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                filter_alt_off
              </span>
              <span>مسح الفلاتر</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
