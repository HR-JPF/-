import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AffiliationRecord,
  ConnectorSide,
  DepartmentRecord,
  EntityDefinition,
  JobTitleRecord,
  OrgLevel,
  PersonRecord,
  PositionRecord,
} from '../types/org';
import {
  CONNECTOR_SIDE_SHORT_LABELS,
  normalizeConnectorSide,
} from '../utils/orgConnectors';
import {
  ORG_LEVELS,
  ORG_LEVEL_META,
  PositionHierarchyInfo,
  sortPositionsTopDown,
} from '../utils/orgHierarchy';

interface CatalogsModalProps {
  open: boolean;
  activeEntity: EntityDefinition;
  departments: DepartmentRecord[];
  jobTitles: JobTitleRecord[];
  affiliations: AffiliationRecord[];
  persons: PersonRecord[];
  positions: PositionRecord[];
  hierarchyMap: Map<string, PositionHierarchyInfo>;
  getPersonPositions: (personId: string) => PositionRecord[];
  getPersonName: (personId: string | null) => string | null;
  onAddDepartment: (input: {
    name: string;
    level: 'main' | 'sub';
    parentDepartmentId: string | null;
    headPositionId: string | null;
  }) => Promise<DepartmentRecord | null>;
  onUpdateDepartment: (dept: DepartmentRecord) => Promise<void>;
  onDeleteDepartment: (deptId: string) => Promise<void>;
  onAddJobTitle: (title: string) => Promise<JobTitleRecord | null>;
  onUpdateJobTitle: (jobTitle: JobTitleRecord) => Promise<void>;
  onDeleteJobTitle: (titleId: string) => Promise<void>;
  onAddAffiliation: (name: string) => Promise<AffiliationRecord | null>;
  onUpdateAffiliation: (affiliation: AffiliationRecord) => Promise<void>;
  onDeleteAffiliation: (affiliationId: string) => Promise<void>;
  onAddPerson: (fullName: string) => Promise<PersonRecord | null>;
  onUpdatePerson: (personId: string, fullName: string) => Promise<void>;
  onDeletePerson: (personId: string) => Promise<void>;
  onQuickUpdatePosition: (updatedPos: PositionRecord) => Promise<void>;
  onOpenPositionEditor: (posId: string) => void;
  onClose: () => void;
}

type DatabaseTableTab =
  | 'persons'
  | 'job-titles'
  | 'main-depts'
  | 'sub-depts'
  | 'affiliations'
  | 'positions';

export const CatalogsModal: React.FC<CatalogsModalProps> = ({
  open,
  activeEntity,
  departments,
  jobTitles,
  affiliations,
  persons,
  positions,
  hierarchyMap,
  getPersonPositions,
  getPersonName,
  onAddDepartment,
  onUpdateDepartment,
  onDeleteDepartment,
  onAddJobTitle,
  onUpdateJobTitle,
  onDeleteJobTitle,
  onAddAffiliation,
  onUpdateAffiliation,
  onDeleteAffiliation,
  onAddPerson,
  onUpdatePerson,
  onDeletePerson,
  onQuickUpdatePosition,
  onOpenPositionEditor,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [activeTab, setActiveTab] = useState<DatabaseTableTab>('persons');
  const [tableSearch, setTableSearch] = useState('');

  // Add forms state
  const [newPersonName, setNewPersonName] = useState('');
  const [newMainName, setNewMainName] = useState('');
  const [newMainHeadId, setNewMainHeadId] = useState('');
  const [newSubName, setNewSubName] = useState('');
  const [newSubParentId, setNewSubParentId] = useState('');
  const [newSubHeadId, setNewSubHeadId] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newAffiliation, setNewAffiliation] = useState('');
  const [busy, setBusy] = useState(false);

  // Inline edit state (one active inline row edit at a time across tabs)
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [editingSortOrder, setEditingSortOrder] = useState<number>(0);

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

  const q = tableSearch.trim().toLowerCase();

  const filteredPersons = useMemo(() => {
    if (!q) return persons;
    return persons.filter(
      (p) => p.fullName.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)
    );
  }, [persons, q]);

  const filteredJobTitles = useMemo(() => {
    if (!q) return jobTitles;
    return jobTitles.filter(
      (jt) => jt.title.toLowerCase().includes(q) || jt.id.toLowerCase().includes(q)
    );
  }, [jobTitles, q]);

  const filteredMainDepts = useMemo(() => {
    if (!q) return mainDepartments;
    return mainDepartments.filter((d) => d.name.toLowerCase().includes(q));
  }, [mainDepartments, q]);

  const filteredSubDepts = useMemo(() => {
    if (!q) return subDepartments;
    return subDepartments.filter((d) => d.name.toLowerCase().includes(q));
  }, [subDepartments, q]);

  const filteredAffiliations = useMemo(() => {
    if (!q) return affiliations;
    return affiliations.filter((a) => a.name.toLowerCase().includes(q));
  }, [affiliations, q]);

  const filteredPositions = useMemo(() => {
    if (!q) return activePositions;
    return activePositions.filter((p) => {
      const empName = (getPersonName(p.personId) || '').toLowerCase();
      return (
        p.jobTitle.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        empName.includes(q)
      );
    });
  }, [activePositions, q, getPersonName]);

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
      setEditingRowId(null);
      setTableSearch('');
    }
  }, [open]);

  const switchTab = (tab: DatabaseTableTab) => {
    setActiveTab(tab);
    setEditingRowId(null);
    setTableSearch('');
  };

  const startInlineEdit = (id: string, text: string, sortOrder = 0) => {
    setEditingRowId(id);
    setEditingText(text);
    setEditingSortOrder(sortOrder);
  };

  const cancelInlineEdit = () => {
    setEditingRowId(null);
    setEditingText('');
  };

  const handleCreatePerson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPersonName.trim() || busy) return;
    setBusy(true);
    try {
      const created = await onAddPerson(newPersonName.trim());
      if (created) setNewPersonName('');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePersonInline = async (personId: string) => {
    if (!editingText.trim() || busy) return;
    setBusy(true);
    try {
      await onUpdatePerson(personId, editingText.trim());
      cancelInlineEdit();
    } finally {
      setBusy(false);
    }
  };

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

  const handleSaveDeptInline = async (dept: DepartmentRecord) => {
    if (!editingText.trim() || busy) return;
    setBusy(true);
    try {
      await onUpdateDepartment({
        ...dept,
        name: editingText.trim(),
        sortOrder: Number.isFinite(editingSortOrder) ? editingSortOrder : dept.sortOrder,
      });
      cancelInlineEdit();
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
      if (created) setNewTitle('');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveJobTitleInline = async (jt: JobTitleRecord) => {
    if (!editingText.trim() || busy) return;
    setBusy(true);
    try {
      await onUpdateJobTitle({ ...jt, title: editingText.trim() });
      cancelInlineEdit();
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
      if (created) setNewAffiliation('');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAffiliationInline = async (aff: AffiliationRecord) => {
    if (!editingText.trim() || busy) return;
    setBusy(true);
    try {
      await onUpdateAffiliation({
        ...aff,
        name: editingText.trim(),
        sortOrder: Number.isFinite(editingSortOrder) ? editingSortOrder : aff.sortOrder,
      });
      cancelInlineEdit();
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: DatabaseTableTab; label: string; count: number; icon: string }[] = [
    { id: 'persons', label: 'الموظفون', count: persons.length, icon: 'groups' },
    { id: 'job-titles', label: 'المسميات الوظيفية', count: jobTitles.length, icon: 'work' },
    { id: 'main-depts', label: 'الإدارات الرئيسية', count: mainDepartments.length, icon: 'apartment' },
    { id: 'sub-depts', label: 'الإدارات الفرعية', count: subDepartments.length, icon: 'account_tree' },
    { id: 'affiliations', label: 'جهات التوظيف', count: affiliations.length, icon: 'badge' },
    { id: 'positions', label: 'جدول المناصب', count: activePositions.length, icon: 'view_list' },
  ];

  return (
    <dialog
      id="database-tables-modal"
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto rounded-xl bg-surface-container-lowest text-on-surface border border-border-subtle shadow-xl max-w-5xl w-[96vw] p-0"
    >
      <header className="flex items-center justify-between px-gutter-xl py-gutter-lg border-b border-border-subtle">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">
            إدارة وتعديل جداول قاعدة البيانات — {activeEntity.name}
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            تعديل مباشر لأسماء الموظفين، المسميات الوظيفية، الإدارات، جهات التوظيف، وجدول المناصب مع حفظ سحابي فوري.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق إدارة الجداول"
          className="w-8 h-8 inline-flex items-center justify-center rounded hover:bg-surface-container text-on-surface-variant cursor-pointer"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            close
          </span>
        </button>
      </header>

      {/* Tabs + Live Search Bar */}
      <div className="px-gutter-xl pt-gutter-md pb-gutter-sm border-b border-border-subtle bg-surface-container-low space-y-2.5">
        <div role="tablist" aria-label="جداول قاعدة البيانات" className="flex flex-wrap gap-1.5">
          {tabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                data-db-tab={tab.id}
                aria-selected={selected}
                onClick={() => switchTab(tab.id)}
                className={
                  selected
                    ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-primary text-on-primary font-label text-label-sm cursor-pointer tabular-nums'
                    : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-surface-container-lowest border border-border-subtle text-on-surface-variant hover:text-primary hover:border-secondary font-label text-label-sm cursor-pointer tabular-nums'
                }
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
                <span
                  className={
                    selected
                      ? 'px-1.5 py-0.2 rounded bg-on-primary/20 text-on-primary text-[11px]'
                      : 'px-1.5 py-0.2 rounded bg-surface-container text-on-surface-variant text-[11px]'
                  }
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative max-w-md">
          <span
            className="material-symbols-outlined text-title-md text-on-surface-variant absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            id="db-tables-search"
            type="search"
            value={tableSearch}
            onChange={(e) => setTableSearch(e.target.value)}
            placeholder="بحث سريع داخل الجدول الحالي..."
            className="w-full pr-8 pl-3 py-1.5 rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm focus:outline-none focus:border-secondary"
          />
        </div>
      </div>

      {/* Tab Body */}
      <div className="p-gutter-xl max-h-[64vh] overflow-y-auto space-y-gutter-lg">
        {/* 1. PERSONS TABLE */}
        {activeTab === 'persons' && (
          <>
            <form onSubmit={handleCreatePerson} className="flex flex-wrap gap-gutter-sm">
              <label htmlFor="db-new-person-input" className="sr-only">
                إضافة موظف جديد
              </label>
              <input
                id="db-new-person-input"
                type="text"
                value={newPersonName}
                onChange={(e) => setNewPersonName(e.target.value)}
                placeholder="أدخل الاسم الكامل للموظف الجديد..."
                className="flex-1 min-w-[220px] rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2"
              />
              <button
                type="submit"
                disabled={busy || !newPersonName.trim()}
                className="px-gutter-lg py-2 rounded-[8px] bg-primary text-on-primary hover:bg-secondary font-label text-label-lg cursor-pointer disabled:opacity-50"
              >
                إضافة موظف
              </button>
            </form>

            <div className="border border-border-subtle rounded-lg overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-border-subtle text-on-surface-variant">
                    <th className="py-2.5 px-3 font-label text-label-sm">الرمز</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">اسم الموظف</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">المناصب المرتبطة</th>
                    <th className="py-2.5 px-3 font-label text-label-sm w-44">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle font-body text-body-sm">
                  {filteredPersons.map((p) => {
                    const held = getPersonPositions(p.id);
                    const isEditing = editingRowId === p.id;
                    return (
                      <tr key={p.id} className="hover:bg-surface-container-low/60">
                        <td className="py-2 px-3 font-mono text-mono-sm text-on-surface-variant">
                          {p.id}
                        </td>
                        <td className="py-2 px-3">
                          {isEditing ? (
                            <input
                              type="text"
                              aria-label={`تعديل اسم الموظف ${p.fullName}`}
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleSavePersonInline(p.id);
                                } else if (e.key === 'Escape') {
                                  cancelInlineEdit();
                                }
                              }}
                              className="w-full rounded-[6px] border border-secondary bg-surface-container-lowest px-2.5 py-1 font-body text-body-sm"
                              autoFocus
                            />
                          ) : (
                            <span className="font-title text-title-md text-on-surface">
                              {p.fullName}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          {held.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {held.map((h) => (
                                <span
                                  key={`${h.entityId}-${h.id}`}
                                  className="px-2 py-0.5 rounded bg-surface-container text-on-surface-variant font-label text-[11px]"
                                >
                                  {h.entityId}: {h.jobTitle}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-on-surface-variant text-label-sm">غير مرتبط</span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busy || !editingText.trim()}
                                  onClick={() => void handleSavePersonInline(p.id)}
                                  className="px-2.5 py-1 rounded-[6px] bg-secondary text-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                                >
                                  حفظ
                                </button>
                                <button
                                  type="button"
                                  onClick={cancelInlineEdit}
                                  className="px-2 py-1 rounded-[6px] border border-border-subtle bg-surface-container-lowest text-on-surface-variant font-label text-label-sm cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  aria-label={`تعديل اسم ${p.fullName}`}
                                  onClick={() => startInlineEdit(p.id, p.fullName)}
                                  className="px-2.5 py-1 rounded-[6px] border border-secondary/40 bg-secondary-container/50 text-on-secondary-container hover:bg-secondary hover:text-on-secondary font-label text-label-sm cursor-pointer"
                                >
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  disabled={held.length > 0 || busy}
                                  title={
                                    held.length > 0
                                      ? 'لا يمكن حذف موظف مرتبط بمنصب نشط؛ افصله من المنصب أولاً'
                                      : `حذف ${p.fullName}`
                                  }
                                  aria-label={`حذف الموظف ${p.fullName}`}
                                  onClick={() => void onDeletePerson(p.id)}
                                  className="px-2 py-1 rounded-[6px] border border-error/30 bg-vacant-surface text-on-vacant-surface font-label text-label-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  حذف
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredPersons.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-on-surface-variant">
                        لا توجد نتائج مطابقة في جدول الموظفين.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* 2. JOB TITLES TABLE */}
        {activeTab === 'job-titles' && (
          <>
            <form onSubmit={handleCreateJobTitle} className="flex flex-wrap gap-gutter-sm">
              <label htmlFor="new-job-title-input" className="sr-only">
                إضافة مسمى وظيفي جديد
              </label>
              <input
                id="new-job-title-input"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="أدخل المسمى الوظيفي الجديد (مثال: أخصائي أمن سيبراني)..."
                className="flex-1 min-w-[220px] rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2"
              />
              <button
                type="submit"
                disabled={busy || !newTitle.trim()}
                className="px-gutter-lg py-2 rounded-[8px] bg-primary text-on-primary hover:bg-secondary font-label text-label-lg cursor-pointer disabled:opacity-50"
              >
                إضافة مسمى
              </button>
            </form>

            <div className="border border-border-subtle rounded-lg overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-border-subtle text-on-surface-variant">
                    <th className="py-2.5 px-3 font-label text-label-sm">الرمز</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">المسمى الوظيفي</th>
                    <th className="py-2.5 px-3 font-label text-label-sm w-44">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle font-body text-body-sm">
                  {filteredJobTitles.map((jt) => {
                    const isEditing = editingRowId === jt.id;
                    return (
                      <tr key={jt.id} className="hover:bg-surface-container-low/60">
                        <td className="py-2 px-3 font-mono text-mono-sm text-on-surface-variant">
                          {jt.id}
                        </td>
                        <td className="py-2 px-3">
                          {isEditing ? (
                            <input
                              type="text"
                              aria-label={`تعديل المسمى ${jt.title}`}
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleSaveJobTitleInline(jt);
                                } else if (e.key === 'Escape') {
                                  cancelInlineEdit();
                                }
                              }}
                              className="w-full rounded-[6px] border border-secondary bg-surface-container-lowest px-2.5 py-1 font-body text-body-sm"
                              autoFocus
                            />
                          ) : (
                            <span className="text-on-surface">{jt.title}</span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busy || !editingText.trim()}
                                  onClick={() => void handleSaveJobTitleInline(jt)}
                                  className="px-2.5 py-1 rounded-[6px] bg-secondary text-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                                >
                                  حفظ
                                </button>
                                <button
                                  type="button"
                                  onClick={cancelInlineEdit}
                                  className="px-2 py-1 rounded-[6px] border border-border-subtle bg-surface-container-lowest text-on-surface-variant font-label text-label-sm cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  aria-label={`تعديل المسمى ${jt.title}`}
                                  onClick={() => startInlineEdit(jt.id, jt.title)}
                                  className="px-2.5 py-1 rounded-[6px] border border-secondary/40 bg-secondary-container/50 text-on-secondary-container hover:bg-secondary hover:text-on-secondary font-label text-label-sm cursor-pointer"
                                >
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  aria-label={`حذف المسمى ${jt.title}`}
                                  onClick={() => void onDeleteJobTitle(jt.id)}
                                  className="px-2 py-1 rounded-[6px] border border-error/30 bg-vacant-surface text-on-vacant-surface font-label text-label-sm cursor-pointer hover:opacity-90"
                                >
                                  حذف
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredJobTitles.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-on-surface-variant">
                        لا توجد مسميات وظيفية مطابقة.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* 3. MAIN DEPARTMENTS TABLE */}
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

            <div className="border border-border-subtle rounded-lg overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-border-subtle text-on-surface-variant">
                    <th className="py-2.5 px-3 font-label text-label-sm">الترتيب</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">الإدارة الرئيسية</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">منصب المدير (المرجع التلقائي)</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">الفروع</th>
                    <th className="py-2.5 px-3 font-label text-label-sm w-44">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle font-body text-body-sm">
                  {filteredMainDepts.map((dept) => {
                    const childSubCount = subDepartments.filter(
                      (s) => s.parentDepartmentId === dept.id
                    ).length;
                    const isEditing = editingRowId === dept.id;
                    return (
                      <tr key={dept.id} className="hover:bg-surface-container-low/60">
                        <td className="py-2.5 px-3 tabular-nums text-on-surface-variant">
                          {isEditing ? (
                            <input
                              type="number"
                              min={0}
                              max={999}
                              aria-label="ترتيب الإدارة"
                              value={editingSortOrder}
                              onChange={(e) => setEditingSortOrder(Number(e.target.value))}
                              className="w-16 rounded-[6px] border border-secondary bg-surface-container-lowest px-2 py-1 text-center font-mono text-body-sm"
                            />
                          ) : (
                            dept.sortOrder
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          {isEditing ? (
                            <input
                              type="text"
                              aria-label={`تعديل اسم إدارة ${dept.name}`}
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              className="w-full rounded-[6px] border border-secondary bg-surface-container-lowest px-2.5 py-1 font-body text-body-sm"
                              autoFocus
                            />
                          ) : (
                            <span className="font-title text-title-md text-on-surface">
                              {dept.name}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            aria-label={`مدير إدارة ${dept.name}`}
                            value={dept.headPositionId || ''}
                            onChange={(e) =>
                              void onUpdateDepartment({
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
                          <div className="flex items-center gap-1.5">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busy || !editingText.trim()}
                                  onClick={() => void handleSaveDeptInline(dept)}
                                  className="px-2.5 py-1 rounded-[6px] bg-secondary text-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                                >
                                  حفظ
                                </button>
                                <button
                                  type="button"
                                  onClick={cancelInlineEdit}
                                  className="px-2 py-1 rounded-[6px] border border-border-subtle bg-surface-container-lowest text-on-surface-variant font-label text-label-sm cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  aria-label={`تعديل إدارة ${dept.name}`}
                                  onClick={() => startInlineEdit(dept.id, dept.name, dept.sortOrder)}
                                  className="px-2.5 py-1 rounded-[6px] border border-secondary/40 bg-secondary-container/50 text-on-secondary-container hover:bg-secondary hover:text-on-secondary font-label text-label-sm cursor-pointer"
                                >
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  aria-label={`حذف إدارة ${dept.name}`}
                                  onClick={() => void onDeleteDepartment(dept.id)}
                                  className="px-2 py-1 rounded-[6px] border border-error/30 bg-vacant-surface text-on-vacant-surface font-label text-label-sm cursor-pointer hover:opacity-90"
                                >
                                  حذف
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredMainDepts.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-on-surface-variant">
                        لا توجد إدارات رئيسية مطابقة.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* 4. SUB-DEPARTMENTS TABLE */}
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

            <div className="border border-border-subtle rounded-lg overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-border-subtle text-on-surface-variant">
                    <th className="py-2.5 px-3 font-label text-label-sm">الإدارة الفرعية / القسم</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">الإدارة الرئيسية</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">منصب رئيس القسم</th>
                    <th className="py-2.5 px-3 font-label text-label-sm w-44">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle font-body text-body-sm">
                  {filteredSubDepts.map((sub) => {
                    const isEditing = editingRowId === sub.id;
                    return (
                      <tr key={sub.id} className="hover:bg-surface-container-low/60">
                        <td className="py-2.5 px-3">
                          {isEditing ? (
                            <input
                              type="text"
                              aria-label={`تعديل اسم فرع ${sub.name}`}
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              className="w-full rounded-[6px] border border-secondary bg-surface-container-lowest px-2.5 py-1 font-body text-body-sm"
                              autoFocus
                            />
                          ) : (
                            <span className="font-title text-title-md text-on-surface">
                              {sub.name}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            aria-label={`الإدارة الرئيسية لفرع ${sub.name}`}
                            value={sub.parentDepartmentId || ''}
                            onChange={(e) =>
                              void onUpdateDepartment({
                                ...sub,
                                parentDepartmentId: e.target.value || null,
                              })
                            }
                            className="w-full max-w-[180px] rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-1.5 pr-2 pl-6"
                          >
                            {mainDepartments.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            aria-label={`رئيس قسم ${sub.name}`}
                            value={sub.headPositionId || ''}
                            onChange={(e) =>
                              void onUpdateDepartment({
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
                          <div className="flex items-center gap-1.5">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busy || !editingText.trim()}
                                  onClick={() => void handleSaveDeptInline(sub)}
                                  className="px-2.5 py-1 rounded-[6px] bg-secondary text-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                                >
                                  حفظ
                                </button>
                                <button
                                  type="button"
                                  onClick={cancelInlineEdit}
                                  className="px-2 py-1 rounded-[6px] border border-border-subtle bg-surface-container-lowest text-on-surface-variant font-label text-label-sm cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  aria-label={`تعديل فرع ${sub.name}`}
                                  onClick={() => startInlineEdit(sub.id, sub.name, sub.sortOrder)}
                                  className="px-2.5 py-1 rounded-[6px] border border-secondary/40 bg-secondary-container/50 text-on-secondary-container hover:bg-secondary hover:text-on-secondary font-label text-label-sm cursor-pointer"
                                >
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  aria-label={`حذف فرع ${sub.name}`}
                                  onClick={() => void onDeleteDepartment(sub.id)}
                                  className="px-2 py-1 rounded-[6px] border border-error/30 bg-vacant-surface text-on-vacant-surface font-label text-label-sm cursor-pointer hover:opacity-90"
                                >
                                  حذف
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredSubDepts.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-on-surface-variant">
                        لا توجد إدارات فرعية مطابقة.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* 5. AFFILIATIONS TABLE */}
        {activeTab === 'affiliations' && (
          <>
            <form onSubmit={handleCreateAffiliation} className="flex flex-wrap gap-gutter-sm">
              <label htmlFor="new-affiliation-input" className="sr-only">
                إضافة جهة توظيف أو برنامج جديد
              </label>
              <input
                id="new-affiliation-input"
                type="text"
                value={newAffiliation}
                onChange={(e) => setNewAffiliation(e.target.value)}
                placeholder="أدخل اسم جهة التوظيف أو البرنامج (مثال: برنامج توطين)..."
                className="flex-1 min-w-[220px] rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2"
              />
              <button
                type="submit"
                disabled={busy || !newAffiliation.trim()}
                className="px-gutter-lg py-2 rounded-[8px] bg-primary text-on-primary hover:bg-secondary font-label text-label-lg cursor-pointer disabled:opacity-50"
              >
                إضافة جهة
              </button>
            </form>

            <div className="border border-border-subtle rounded-lg overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-border-subtle text-on-surface-variant">
                    <th className="py-2.5 px-3 font-label text-label-sm">الترتيب</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">جهة التوظيف / البرنامج</th>
                    <th className="py-2.5 px-3 font-label text-label-sm">المناصب في {activeEntity.name}</th>
                    <th className="py-2.5 px-3 font-label text-label-sm w-44">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle font-body text-body-sm">
                  {filteredAffiliations.map((aff) => {
                    const countInEntity = activePositions.filter(
                      (p) => (p.employmentAffiliation || '').trim() === aff.name
                    ).length;
                    const isEditing = editingRowId === aff.id;
                    return (
                      <tr key={aff.id} className="hover:bg-surface-container-low/60">
                        <td className="py-2 px-3 tabular-nums text-on-surface-variant">
                          {isEditing ? (
                            <input
                              type="number"
                              min={0}
                              max={999}
                              aria-label="ترتيب جهة التوظيف"
                              value={editingSortOrder}
                              onChange={(e) => setEditingSortOrder(Number(e.target.value))}
                              className="w-16 rounded-[6px] border border-secondary bg-surface-container-lowest px-2 py-1 text-center font-mono text-body-sm"
                            />
                          ) : (
                            aff.sortOrder
                          )}
                        </td>
                        <td className="py-2 px-3">
                          {isEditing ? (
                            <input
                              type="text"
                              aria-label={`تعديل جهة التوظيف ${aff.name}`}
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              className="w-full rounded-[6px] border border-secondary bg-surface-container-lowest px-2.5 py-1 font-body text-body-sm"
                              autoFocus
                            />
                          ) : (
                            <span className="font-title text-title-md text-on-surface">
                              {aff.name}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 tabular-nums text-secondary font-label text-label-sm">
                          {countInEntity}
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busy || !editingText.trim()}
                                  onClick={() => void handleSaveAffiliationInline(aff)}
                                  className="px-2.5 py-1 rounded-[6px] bg-secondary text-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                                >
                                  حفظ
                                </button>
                                <button
                                  type="button"
                                  onClick={cancelInlineEdit}
                                  className="px-2 py-1 rounded-[6px] border border-border-subtle bg-surface-container-lowest text-on-surface-variant font-label text-label-sm cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  aria-label={`تعديل جهة التوظيف ${aff.name}`}
                                  onClick={() => startInlineEdit(aff.id, aff.name, aff.sortOrder)}
                                  className="px-2.5 py-1 rounded-[6px] border border-secondary/40 bg-secondary-container/50 text-on-secondary-container hover:bg-secondary hover:text-on-secondary font-label text-label-sm cursor-pointer"
                                >
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  aria-label={`حذف جهة التوظيف ${aff.name}`}
                                  onClick={() => void onDeleteAffiliation(aff.id)}
                                  className="px-2 py-1 rounded-[6px] border border-error/30 bg-vacant-surface text-on-vacant-surface font-label text-label-sm cursor-pointer hover:opacity-90"
                                >
                                  حذف
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredAffiliations.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-on-surface-variant">
                        لا توجد جهات توظيف مطابقة.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* 6. QUICK POSITIONS TABLE (TOP-DOWN EDITABLE) */}
        {activeTab === 'positions' && (
          <div className="border border-border-subtle rounded-lg overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-border-subtle text-on-surface-variant">
                  <th className="py-2.5 px-3 font-label text-label-sm">الموظف / المنصب</th>
                  <th className="py-2.5 px-3 font-label text-label-sm">المستوى</th>
                  <th className="py-2.5 px-3 font-label text-label-sm">مخرج السلك</th>
                  <th className="py-2.5 px-3 font-label text-label-sm">جهة التوظيف</th>
                  <th className="py-2.5 px-3 font-label text-label-sm">تعديل البطاقة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle font-body text-body-sm">
                {filteredPositions.map((pos) => {
                  const empName = getPersonName(pos.personId);
                  const effLevel = hierarchyMap.get(pos.id)?.effectiveLevel ?? 1;
                  const side = normalizeConnectorSide(pos.connectorSide);
                  return (
                    <tr key={pos.id} className="hover:bg-surface-container-low/60">
                      <td className="py-2 px-3">
                        <div className="font-title text-title-md text-on-surface">
                          {empName || (pos.employmentStatus === 'vacant' ? 'شاغر' : 'غير محدد')}
                        </div>
                        <div className="font-body text-label-sm text-on-surface-variant">
                          {pos.jobTitle} • <span className="font-mono">{pos.id}</span>
                        </div>
                      </td>
                      <td className="py-2 px-3">
                        <select
                          aria-label={`المستوى التنظيمي لمنصب ${pos.jobTitle}`}
                          value={pos.orgLevel ? String(pos.orgLevel) : 'AUTO'}
                          onChange={(e) => {
                            const val = e.target.value;
                            void onQuickUpdatePosition({
                              ...pos,
                              orgLevel: val === 'AUTO' ? undefined : (Number(val) as OrgLevel),
                            });
                          }}
                          className="rounded-[6px] border border-border-subtle bg-surface-container-lowest font-body text-label-sm py-1 pr-2 pl-6"
                        >
                          <option value="AUTO">تلقائي ({ORG_LEVEL_META[effLevel].shortLabel})</option>
                          {ORG_LEVELS.map((lvl) => (
                            <option key={lvl} value={String(lvl)}>
                              {ORG_LEVEL_META[lvl].shortLabel} — {ORG_LEVEL_META[lvl].colorName}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 px-3">
                        <select
                          aria-label={`مخرج السلك لمنصب ${pos.jobTitle}`}
                          value={side}
                          onChange={(e) =>
                            void onQuickUpdatePosition({
                              ...pos,
                              connectorSide: e.target.value as ConnectorSide,
                            })
                          }
                          className="rounded-[6px] border border-border-subtle bg-surface-container-lowest font-body text-label-sm py-1 pr-2 pl-6"
                        >
                          <option value="bottom">{CONNECTOR_SIDE_SHORT_LABELS.bottom}</option>
                          <option value="right">{CONNECTOR_SIDE_SHORT_LABELS.right}</option>
                          <option value="left">{CONNECTOR_SIDE_SHORT_LABELS.left}</option>
                        </select>
                      </td>
                      <td className="py-2 px-3">
                        <select
                          aria-label={`جهة التوظيف لمنصب ${pos.jobTitle}`}
                          value={(pos.employmentAffiliation || '').trim()}
                          onChange={(e) =>
                            void onQuickUpdatePosition({
                              ...pos,
                              employmentAffiliation: e.target.value || undefined,
                            })
                          }
                          className="rounded-[6px] border border-border-subtle bg-surface-container-lowest font-body text-label-sm py-1 pr-2 pl-6"
                        >
                          <option value="">— غير محدد —</option>
                          {affiliations.map((aff) => (
                            <option key={aff.id} value={aff.name}>
                              {aff.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 px-3">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenPositionEditor(pos.id);
                          }}
                          className="px-2.5 py-1 rounded-[6px] border border-primary/30 bg-primary-container/30 text-primary hover:bg-primary hover:text-on-primary font-label text-label-sm cursor-pointer whitespace-nowrap"
                        >
                          تعديل شامل
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredPositions.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-on-surface-variant">
                      لا توجد مناصب مطابقة للبحث.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <footer className="flex items-center justify-between px-gutter-xl py-gutter-md border-t border-border-subtle bg-surface-container-low">
        <span className="font-body text-label-sm text-on-surface-variant">
          تُحفظ التعديلات في هذه الجداول مباشرةً في قاعدة البيانات السحابية فور الضغط على "حفظ".
        </span>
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
