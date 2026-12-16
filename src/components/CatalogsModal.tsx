import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AffiliationRecord,
  DepartmentRecord,
  EntityDefinition,
  JobTitleRecord,
  PositionRecord,
} from '../types/org';
import {
  PositionHierarchyInfo,
  sortPositionsTopDown,
} from '../utils/orgHierarchy';

interface CatalogsModalProps {
  open: boolean;
  activeEntity: EntityDefinition;
  departments: DepartmentRecord[];
  jobTitles: JobTitleRecord[];
  affiliations: AffiliationRecord[];
  positions: PositionRecord[];
  hierarchyMap: Map<string, PositionHierarchyInfo>;
  onAddDepartment: (input: {
    name: string;
    level: 'main' | 'sub';
    parentDepartmentId: string | null;
    headPositionId: string | null;
  }) => Promise<DepartmentRecord | null>;
  onUpdateDepartment: (dept: DepartmentRecord) => Promise<void>;
  onDeleteDepartment: (deptId: string) => Promise<void>;
  onAddJobTitle: (title: string) => Promise<JobTitleRecord | null>;
  onDeleteJobTitle: (titleId: string) => Promise<void>;
  onAddAffiliation: (name: string) => Promise<AffiliationRecord | null>;
  onDeleteAffiliation: (affiliationId: string) => Promise<void>;
  onClose: () => void;
}

type CatalogTab = 'main-depts' | 'sub-depts' | 'job-titles' | 'affiliations';

export const CatalogsModal: React.FC<CatalogsModalProps> = ({
  open,
  activeEntity,
  departments,
  jobTitles,
  affiliations,
  positions,
  hierarchyMap,
  onAddDepartment,
  onUpdateDepartment,
  onDeleteDepartment,
  onAddJobTitle,
  onDeleteJobTitle,
  onAddAffiliation,
  onDeleteAffiliation,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [activeTab, setActiveTab] = useState<CatalogTab>('main-depts');

  // Add main department state
  const [newMainName, setNewMainName] = useState('');
  const [newMainHeadId, setNewMainHeadId] = useState('');

  // Add sub-department state
  const [newSubName, setNewSubName] = useState('');
  const [newSubParentId, setNewSubParentId] = useState('');
  const [newSubHeadId, setNewSubHeadId] = useState('');

  // Add job title state
  const [newTitle, setNewTitle] = useState('');
  // Add affiliation state
  const [newAffiliation, setNewAffiliation] = useState('');
  const [busy, setBusy] = useState(false);

  const mainDepartments = useMemo(
    () =>
      departments
        .filter((d) => d.level === 'main')
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ar')),
    [departments]
  );

  const subDepartments = useMemo(
    () =>
      departments
        .filter((d) => d.level === 'sub')
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ar')),
    [departments]
  );

  const activePositions = useMemo(
    () =>
      sortPositionsTopDown(
        positions.filter((p) => !p.archived),
        hierarchyMap
      ),
    [positions, hierarchyMap]
  );

  const formatPositionOption = (p: PositionRecord) => {
    const lvl = hierarchyMap.get(p.id)?.effectiveLevel ?? 1;
    return `[م${lvl}] ${p.jobTitle}`;
  };

  useEffect(() => {
    if (open && !newSubParentId && mainDepartments.length > 0) {
      setNewSubParentId(mainDepartments[0].id);
    }
  }, [open, mainDepartments, newSubParentId]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const handleCreateMainDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMainName.trim() || busy) return;
    setBusy(true);
    try {
      const created = await onAddDepartment({
        name: newMainName.trim(),
        level: 'main',
        parentDepartmentId: null,
        headPositionId: newMainHeadId || null,
      });
      if (created) {
        setNewMainName('');
        setNewMainHeadId('');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSubDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim() || !newSubParentId || busy) return;
    setBusy(true);
    try {
      const created = await onAddDepartment({
        name: newSubName.trim(),
        level: 'sub',
        parentDepartmentId: newSubParentId,
        headPositionId: newSubHeadId || null,
      });
      if (created) {
        setNewSubName('');
        setNewSubHeadId('');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateJobTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || busy) return;
    setBusy(true);
    try {
      const created = await onAddJobTitle(newTitle.trim());
      if (created) {
        setNewTitle('');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAffiliation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAffiliation.trim() || busy) return;
    setBusy(true);
    try {
      const created = await onAddAffiliation(newAffiliation.trim());
      if (created) {
        setNewAffiliation('');
      }
    } finally {
      setBusy(false);
    }
  };

  const getMainDeptName = (parentId: string | null) => {
    if (!parentId) return '—';
    return mainDepartments.find((d) => d.id === parentId)?.name || '—';
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto rounded-xl bg-surface-container-lowest text-on-surface border border-border-subtle shadow-xl max-w-3xl w-[95vw] p-0"
    >
      <header className="flex items-center justify-between px-gutter-xl py-gutter-lg border-b border-border-subtle">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">
            إدارة القوائم المرجعية — {activeEntity.name}
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            تنظيم الإدارات الرئيسية وفروعها والمسميات الوظيفية لتوحيد الاختيارات والربط التلقائي في الشجرة.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق"
          className="w-8 h-8 inline-flex items-center justify-center rounded hover:bg-surface-container text-on-surface-variant cursor-pointer"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            close
          </span>
        </button>
      </header>

      {/* Tabs */}
      <div className="px-gutter-xl pt-gutter-md border-b border-border-subtle bg-surface-container-low">
        <div role="tablist" aria-label="أقسام القوائم المرجعية" className="flex flex-wrap gap-gutter-xs">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'main-depts'}
            onClick={() => setActiveTab('main-depts')}
            className={
              activeTab === 'main-depts'
                ? 'px-gutter-md py-gutter-sm rounded-t-[8px] bg-surface-container-lowest border border-b-0 border-border-subtle text-primary font-label text-label-lg cursor-pointer'
                : 'px-gutter-md py-gutter-sm rounded-t-[8px] text-on-surface-variant hover:text-primary font-label text-label-lg cursor-pointer'
            }
          >
            الإدارات الرئيسية ({mainDepartments.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sub-depts'}
            onClick={() => setActiveTab('sub-depts')}
            className={
              activeTab === 'sub-depts'
                ? 'px-gutter-md py-gutter-sm rounded-t-[8px] bg-surface-container-lowest border border-b-0 border-border-subtle text-primary font-label text-label-lg cursor-pointer'
                : 'px-gutter-md py-gutter-sm rounded-t-[8px] text-on-surface-variant hover:text-primary font-label text-label-lg cursor-pointer'
            }
          >
            الإدارات الفرعية / الأقسام ({subDepartments.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'job-titles'}
            onClick={() => setActiveTab('job-titles')}
            className={
              activeTab === 'job-titles'
                ? 'px-gutter-md py-gutter-sm rounded-t-[8px] bg-surface-container-lowest border border-b-0 border-border-subtle text-primary font-label text-label-lg cursor-pointer'
                : 'px-gutter-md py-gutter-sm rounded-t-[8px] text-on-surface-variant hover:text-primary font-label text-label-lg cursor-pointer'
            }
          >
            المسميات الوظيفية ({jobTitles.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'affiliations'}
            onClick={() => setActiveTab('affiliations')}
            className={
              activeTab === 'affiliations'
                ? 'px-gutter-md py-gutter-sm rounded-t-[8px] bg-surface-container-lowest border border-b-0 border-border-subtle text-primary font-label text-label-lg cursor-pointer'
                : 'px-gutter-md py-gutter-sm rounded-t-[8px] text-on-surface-variant hover:text-primary font-label text-label-lg cursor-pointer'
            }
          >
            جهات التوظيف والبرامج ({affiliations.length})
          </button>
        </div>
      </div>

      {/* Tab Body */}
      <div className="p-gutter-xl max-h-[65vh] overflow-y-auto space-y-gutter-lg">
        {activeTab === 'main-depts' && (
          <>
            <form
              onSubmit={handleCreateMainDept}
              className="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end"
            >
              <div className="md:col-span-5">
                <label
                  htmlFor="new-main-dept-name"
                  className="block font-label text-label-sm text-on-surface mb-1"
                >
                  اسم الإدارة الرئيسية الجديدة
                </label>
                <input
                  id="new-main-dept-name"
                  type="text"
                  value={newMainName}
                  onChange={(e) => setNewMainName(e.target.value)}
                  placeholder="مثال: إدارة تقنية المعلومات"
                  className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2"
                />
              </div>
              <div className="md:col-span-5">
                <label
                  htmlFor="new-main-dept-head"
                  className="block font-label text-label-sm text-on-surface mb-1"
                >
                  منصب مدير الإدارة (للربط التلقائي)
                </label>
                <select
                  id="new-main-dept-head"
                  value={newMainHeadId}
                  onChange={(e) => setNewMainHeadId(e.target.value)}
                  className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
                >
                  <option value="">— يحدد لاحقاً —</option>
                  {activePositions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {formatPositionOption(p)} ({p.id})
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={busy || !newMainName.trim()}
                  className="w-full px-gutter-md py-2 rounded-[8px] bg-primary text-on-primary hover:bg-secondary font-label text-label-lg cursor-pointer disabled:opacity-50"
                >
                  إضافة
                </button>
              </div>
            </form>

            <div className="border border-border-subtle rounded-lg overflow-hidden">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-border-subtle text-on-surface-variant">
                    <th className="py-2.5 px-3 font-label text-label-sm">الإدارة الرئيسية</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">منصب المدير (المرجع التلقائي)</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">الفروع</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle font-body text-body-sm">
                  {mainDepartments.map((dept) => {
                    const childSubCount = subDepartments.filter(
                      (s) => s.parentDepartmentId === dept.id
                    ).length;
                    return (
                      <tr key={dept.id} className="hover:bg-surface-container-low/60">
                        <td className="py-2.5 px-3 font-title text-title-md text-on-surface">
                          {dept.name}
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            aria-label={`مدير إدارة ${dept.name}`}
                            value={dept.headPositionId || ''}
                            onChange={(e) =>
                              onUpdateDepartment({
                                ...dept,
                                headPositionId: e.target.value || null,
                              })
                            }
                            className="w-full max-w-xs rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-1.5 pr-2 pl-7"
                          >
                            <option value="">— غير مرتبط —</option>
                            {activePositions.map((p) => (
                              <option key={p.id} value={p.id}>
                                {formatPositionOption(p)}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3 tabular-nums text-on-surface-variant">
                          {childSubCount}
                        </td>
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            aria-label={`حذف إدارة ${dept.name}`}
                            onClick={() => onDeleteDepartment(dept.id)}
                            className="px-2 py-1 rounded-[6px] border border-error/30 bg-vacant-surface text-on-vacant-surface font-label text-label-sm cursor-pointer hover:opacity-90"
                          >
                            حذف
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {mainDepartments.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-on-surface-variant">
                        لا توجد إدارات رئيسية مسجلة حالياً.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {activeTab === 'sub-depts' && (
          <>
            <form
              onSubmit={handleCreateSubDept}
              className="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end"
            >
              <div className="md:col-span-4">
                <label
                  htmlFor="new-sub-dept-parent"
                  className="block font-label text-label-sm text-on-surface mb-1"
                >
                  الإدارة الرئيسية التابعة لها
                </label>
                <select
                  id="new-sub-dept-parent"
                  value={newSubParentId}
                  onChange={(e) => setNewSubParentId(e.target.value)}
                  className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
                >
                  {mainDepartments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <label
                  htmlFor="new-sub-dept-name"
                  className="block font-label text-label-sm text-on-surface mb-1"
                >
                  اسم الإدارة الفرعية / القسم
                </label>
                <input
                  id="new-sub-dept-name"
                  type="text"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  placeholder="مثال: قسم الموارد البشرية"
                  className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2"
                />
              </div>
              <div className="md:col-span-3">
                <label
                  htmlFor="new-sub-dept-head"
                  className="block font-label text-label-sm text-on-surface mb-1"
                >
                  منصب رئيس القسم (اختياري)
                </label>
                <select
                  id="new-sub-dept-head"
                  value={newSubHeadId}
                  onChange={(e) => setNewSubHeadId(e.target.value)}
                  className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
                >
                  <option value="">— يتبع مدير الإدارة الرئيسية —</option>
                  {activePositions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {formatPositionOption(p)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={busy || !newSubName.trim() || !newSubParentId}
                  className="w-full px-gutter-md py-2 rounded-[8px] bg-primary text-on-primary hover:bg-secondary font-label text-label-lg cursor-pointer disabled:opacity-50"
                >
                  إضافة
                </button>
              </div>
            </form>

            <div className="border border-border-subtle rounded-lg overflow-hidden">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-border-subtle text-on-surface-variant">
                    <th className="py-2.5 px-3 font-label text-label-sm">الإدارة الفرعية / القسم</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">الإدارة الرئيسية</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">منصب رئيس القسم</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle font-body text-body-sm">
                  {subDepartments.map((sub) => (
                    <tr key={sub.id} className="hover:bg-surface-container-low/60">
                      <td className="py-2.5 px-3 font-title text-title-md text-on-surface">
                        {sub.name}
                      </td>
                      <td className="py-2.5 px-3 text-on-surface-variant">
                        {getMainDeptName(sub.parentDepartmentId)}
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          aria-label={`رئيس قسم ${sub.name}`}
                          value={sub.headPositionId || ''}
                          onChange={(e) =>
                            onUpdateDepartment({
                              ...sub,
                              headPositionId: e.target.value || null,
                            })
                          }
                          className="w-full max-w-xs rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-1.5 pr-2 pl-7"
                        >
                          <option value="">— يتبع مدير الإدارة الرئيسية —</option>
                          {activePositions.map((p) => (
                            <option key={p.id} value={p.id}>
                              {formatPositionOption(p)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          aria-label={`حذف فرع ${sub.name}`}
                          onClick={() => onDeleteDepartment(sub.id)}
                          className="px-2 py-1 rounded-[6px] border border-error/30 bg-vacant-surface text-on-vacant-surface font-label text-label-sm cursor-pointer hover:opacity-90"
                        >
                          حذف
                        </button>
                      </td>
                    </tr>
                  ))}
                  {subDepartments.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-on-surface-variant">
                        لا توجد إدارات فرعية مسجلة حالياً.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {activeTab === 'job-titles' && (
          <>
            <form onSubmit={handleCreateJobTitle} className="flex gap-gutter-sm">
              <label htmlFor="new-job-title-input" className="sr-only">
                إضافة مسمى وظيفي جديد
              </label>
              <input
                id="new-job-title-input"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="أدخل المسمى الوظيفي الجديد (مثال: أخصائي أمن سيبراني)..."
                className="flex-1 rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2"
              />
              <button
                type="submit"
                disabled={busy || !newTitle.trim()}
                className="px-gutter-lg py-2 rounded-[8px] bg-primary text-on-primary hover:bg-secondary font-label text-label-lg cursor-pointer disabled:opacity-50"
              >
                إضافة مسمى
              </button>
            </form>

            <div className="border border-border-subtle rounded-lg overflow-hidden">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-border-subtle text-on-surface-variant">
                    <th className="py-2.5 px-3 font-label text-label-sm">الرمز</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">المسمى الوظيفي</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle font-body text-body-sm">
                  {jobTitles.map((jt) => (
                    <tr key={jt.id} className="hover:bg-surface-container-low/60">
                      <td className="py-2 px-3 font-mono text-mono-sm text-on-surface-variant">
                        {jt.id}
                      </td>
                      <td className="py-2 px-3 text-on-surface">{jt.title}</td>
                      <td className="py-2 px-3">
                        <button
                          type="button"
                          aria-label={`حذف المسمى ${jt.title}`}
                          onClick={() => onDeleteJobTitle(jt.id)}
                          className="px-2 py-1 rounded-[6px] border border-error/30 bg-vacant-surface text-on-vacant-surface font-label text-label-sm cursor-pointer hover:opacity-90"
                        >
                          حذف
                        </button>
                      </td>
                    </tr>
                  ))}
                  {jobTitles.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-on-surface-variant">
                        لا توجد مسميات وظيفية مسجلة حالياً.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {activeTab === 'affiliations' && (
          <>
            <form onSubmit={handleCreateAffiliation} className="flex gap-gutter-sm">
              <label htmlFor="new-affiliation-input" className="sr-only">
                إضافة جهة توظيف أو برنامج جديد
              </label>
              <input
                id="new-affiliation-input"
                type="text"
                value={newAffiliation}
                onChange={(e) => setNewAffiliation(e.target.value)}
                placeholder="أدخل اسم جهة التوظيف أو البرنامج (مثال: برنامج توطين)..."
                className="flex-1 rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2"
              />
              <button
                type="submit"
                disabled={busy || !newAffiliation.trim()}
                className="px-gutter-lg py-2 rounded-[8px] bg-primary text-on-primary hover:bg-secondary font-label text-label-lg cursor-pointer disabled:opacity-50"
              >
                إضافة جهة
              </button>
            </form>

            <div className="border border-border-subtle rounded-lg overflow-hidden">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-border-subtle text-on-surface-variant">
                    <th className="py-2.5 px-3 font-label text-label-sm">الرمز</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">جهة التوظيف / البرنامج</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">المناصب في {activeEntity.name}</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle font-body text-body-sm">
                  {affiliations.map((aff) => {
                    const countInEntity = activePositions.filter(
                      (p) => (p.employmentAffiliation || '').trim() === aff.name
                    ).length;
                    return (
                      <tr key={aff.id} className="hover:bg-surface-container-low/60">
                        <td className="py-2 px-3 font-mono text-mono-sm text-on-surface-variant">
                          {aff.id}
                        </td>
                        <td className="py-2 px-3 font-title text-title-md text-on-surface">
                          {aff.name}
                        </td>
                        <td className="py-2 px-3 tabular-nums text-secondary font-label text-label-sm">
                          {countInEntity}
                        </td>
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            aria-label={`حذف جهة التوظيف ${aff.name}`}
                            onClick={() => onDeleteAffiliation(aff.id)}
                            className="px-2 py-1 rounded-[6px] border border-error/30 bg-vacant-surface text-on-vacant-surface font-label text-label-sm cursor-pointer hover:opacity-90"
                          >
                            حذف
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {affiliations.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-on-surface-variant">
                        لا توجد جهات توظيف مسجلة حالياً.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <footer className="flex items-center justify-end px-gutter-xl py-gutter-md border-t border-border-subtle bg-surface-container-low">
        <button
          type="button"
          onClick={onClose}
          className="px-gutter-lg py-gutter-sm rounded-[8px] border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg cursor-pointer"
        >
          إغلاق
        </button>
      </footer>
    </dialog>
  );
};
