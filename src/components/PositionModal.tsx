import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AffiliationRecord,
  AssignmentType,
  ConnectorSide,
  DepartmentRecord,
  EmploymentStatus,
  EntityId,
  JobTitleRecord,
  OrgLevel,
  PersonRecord,
  PositionRecord,
} from '../types/org';
import { CONNECTOR_SIDE_LABELS, normalizeConnectorSide } from '../utils/orgConnectors';
import {
  generateUniquePositionId,
  getDepartmentReportingOptions,
  PositionDraft,
  resolveAutoParentPositionId,
  resolvePositionDepartments,
} from '../utils/orgCatalogs';
import {
  clampOrgLevel,
  ORG_LEVELS,
  ORG_LEVEL_META,
  PositionHierarchyInfo,
} from '../utils/orgHierarchy';

interface PositionModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  draftKind?: 'new' | 'clone' | 'subordinate';
  activeEntityId: EntityId;
  editingPosition: PositionRecord | null;
  cloneDraft: PositionDraft | null;
  allEntityPositions: PositionRecord[];
  hierarchyMap: Map<string, PositionHierarchyInfo>;
  entityDepartments: DepartmentRecord[];
  jobTitles: JobTitleRecord[];
  affiliations: AffiliationRecord[];
  persons: PersonRecord[];
  onClose: () => void;
  onSubmit: (data: {
    mode: 'add' | 'edit';
    id: string;
    mainDepartment: string;
    subDepartment: string;
    department: string;
    jobTitle: string;
    parentPositionId: string | null;
    personId: string | null;
    employmentStatus: EmploymentStatus;
    assignmentType: AssignmentType;
    employmentAffiliation: string;
    orgLevel?: OrgLevel;
    connectorSide: ConnectorSide;
    notes: string;
    reason: string;
  }) => void;
  onClonePosition: (posId: string) => void;
  onQuickAddPerson: (fullName: string) => Promise<PersonRecord | null>;
  onQuickAddDepartment: (input: {
    name: string;
    level: 'main' | 'sub';
    parentDepartmentId: string | null;
    headPositionId: string | null;
  }) => Promise<DepartmentRecord | null>;
  onQuickAddJobTitle: (title: string) => Promise<JobTitleRecord | null>;
  onQuickAddAffiliation: (name: string) => Promise<AffiliationRecord | null>;
  onDetachEmployee: (posId: string, reason: string) => void;
  onArchivePosition: (posId: string, reason: string) => void;
  onDeletePosition: (posId: string, reason: string) => void;
}

export const PositionModal: React.FC<PositionModalProps> = ({
  open,
  mode,
  draftKind = 'new',
  activeEntityId,
  editingPosition,
  cloneDraft,
  allEntityPositions,
  hierarchyMap,
  entityDepartments,
  jobTitles,
  affiliations,
  persons,
  onClose,
  onSubmit,
  onClonePosition,
  onQuickAddPerson,
  onQuickAddDepartment,
  onQuickAddJobTitle,
  onQuickAddAffiliation,
  onDetachEmployee,
  onArchivePosition,
  onDeletePosition,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const [id, setId] = useState('');
  const [mainDepartment, setMainDepartment] = useState('');
  const [subDepartment, setSubDepartment] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [parentPositionId, setParentPositionId] = useState('');
  const [autoLinkedHint, setAutoLinkedHint] = useState(false);
  const [personId, setPersonId] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState<EmploymentStatus>('vacant');
  const [assignmentType, setAssignmentType] = useState<AssignmentType>('permanent');
  const [employmentAffiliation, setEmploymentAffiliation] = useState('');
  const [orgLevelValue, setOrgLevelValue] = useState<string>('AUTO');
  const [connectorSide, setConnectorSide] = useState<ConnectorSide>('bottom');
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');

  // Inline quick-add panels
  const [addingMainDept, setAddingMainDept] = useState(false);
  const [newMainDeptName, setNewMainDeptName] = useState('');
  const [addingSubDept, setAddingSubDept] = useState(false);
  const [newSubDeptName, setNewSubDeptName] = useState('');
  const [addingJobTitle, setAddingJobTitle] = useState(false);
  const [newJobTitleText, setNewJobTitleText] = useState('');
  const [addingAffiliation, setAddingAffiliation] = useState(false);
  const [newAffiliationName, setNewAffiliationName] = useState('');
  const [addingPerson, setAddingPerson] = useState(false);
  const [newPersonFullName, setNewPersonFullName] = useState('');
  const [quickAddBusy, setQuickAddBusy] = useState(false);

  const mainDepartments = useMemo(
    () =>
      entityDepartments
        .filter((d) => d.level === 'main')
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ar')),
    [entityDepartments]
  );

  const selectedMainDeptObj = useMemo(
    () => mainDepartments.find((d) => d.name === mainDepartment) || null,
    [mainDepartments, mainDepartment]
  );

  const availableSubDepartments = useMemo(() => {
    if (!selectedMainDeptObj) return [];
    return entityDepartments
      .filter((d) => d.level === 'sub' && d.parentDepartmentId === selectedMainDeptObj.id)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ar'));
  }, [entityDepartments, selectedMainDeptObj]);

  const reportingOptions = useMemo(() => {
    const base = getDepartmentReportingOptions({
      entityDepartments,
      positions: allEntityPositions,
      excludePositionId: mode === 'edit' ? editingPosition?.id : null,
      currentParentId: parentPositionId || null,
    });
    return [...base].sort((a, b) => {
      const rankA = hierarchyMap.get(a.positionId)?.sortRank ?? 999999;
      const rankB = hierarchyMap.get(b.positionId)?.sortRank ?? 999999;
      return rankA - rankB;
    });
  }, [entityDepartments, allEntityPositions, hierarchyMap, mode, editingPosition?.id, parentPositionId]);

  const computedAutoLevel: OrgLevel = useMemo(() => {
    if (!parentPositionId) return 1;
    const parentLevel = hierarchyMap.get(parentPositionId)?.effectiveLevel ?? 1;
    return clampOrgLevel(parentLevel + 1);
  }, [parentPositionId, hierarchyMap]);

  const previewHierarchyPath = useMemo(() => {
    const parentInfo = parentPositionId ? hierarchyMap.get(parentPositionId) : null;
    const parentChain = parentInfo ? parentInfo.pathTitles : [];
    const currentLabel = jobTitle.trim() || 'المنصب الجديد';
    return [...parentChain, currentLabel];
  }, [parentPositionId, hierarchyMap, jobTitle]);

  const previewEffectiveLevel: OrgLevel =
    orgLevelValue === 'AUTO' ? computedAutoLevel : (Number(orgLevelValue) as OrgLevel);

  useEffect(() => {
    if (!open) return;
    setReason('');
    setAutoLinkedHint(false);
    setAddingMainDept(false);
    setNewMainDeptName('');
    setAddingSubDept(false);
    setNewSubDeptName('');
    setAddingJobTitle(false);
    setNewJobTitleText('');
    setAddingAffiliation(false);
    setNewAffiliationName('');
    setAddingPerson(false);
    setNewPersonFullName('');

    if (mode === 'add' && cloneDraft) {
      setId(cloneDraft.id);
      setMainDepartment(cloneDraft.mainDepartment);
      setSubDepartment(cloneDraft.subDepartment);
      setJobTitle(cloneDraft.jobTitle);
      setParentPositionId(cloneDraft.parentPositionId || '');
      setPersonId('');
      setEmploymentStatus('vacant');
      setAssignmentType(cloneDraft.assignmentType || 'permanent');
      setEmploymentAffiliation(cloneDraft.employmentAffiliation || '');
      setOrgLevelValue(cloneDraft.orgLevel ? String(cloneDraft.orgLevel) : 'AUTO');
      setConnectorSide(normalizeConnectorSide(cloneDraft.connectorSide));
      setNotes(cloneDraft.notes || '');
    } else if (mode === 'add') {
      const defaultMain = mainDepartments[0]?.name || '';
      const autoParent = defaultMain
        ? resolveAutoParentPositionId({
            entityDepartments,
            positions: allEntityPositions,
            mainDepartment: defaultMain,
            subDepartment: '',
            currentPositionId: null,
          })
        : null;
      setId(generateUniquePositionId(activeEntityId, allEntityPositions));
      setMainDepartment(defaultMain);
      setSubDepartment('');
      setJobTitle(jobTitles[0]?.title || '');
      setParentPositionId(autoParent || '');
      setAutoLinkedHint(Boolean(autoParent));
      setPersonId('');
      setEmploymentStatus('vacant');
      setAssignmentType('permanent');
      setEmploymentAffiliation('');
      setOrgLevelValue('AUTO');
      setConnectorSide('bottom');
      setNotes('');
    } else if (editingPosition) {
      const resolved = resolvePositionDepartments(editingPosition, entityDepartments);
      setId(editingPosition.id);
      setMainDepartment(resolved.mainDepartment);
      setSubDepartment(resolved.subDepartment);
      setJobTitle(editingPosition.jobTitle);
      setParentPositionId(editingPosition.parentPositionId || '');
      setPersonId(editingPosition.personId || '');
      setEmploymentStatus(editingPosition.employmentStatus);
      setAssignmentType(editingPosition.assignmentType || 'permanent');
      setEmploymentAffiliation((editingPosition.employmentAffiliation || '').trim());
      setOrgLevelValue(editingPosition.orgLevel ? String(editingPosition.orgLevel) : 'AUTO');
      setConnectorSide(normalizeConnectorSide(editingPosition.connectorSide));
      setNotes(editingPosition.notes || '');
    }
    // Only re-initialize when opening or switching target position/clone draft
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, draftKind, editingPosition?.id, cloneDraft?.id, activeEntityId]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const applyAutoParent = (nextMain: string, nextSub: string) => {
    const autoParent = resolveAutoParentPositionId({
      entityDepartments,
      positions: allEntityPositions,
      mainDepartment: nextMain,
      subDepartment: nextSub,
      currentPositionId: mode === 'edit' ? editingPosition?.id : null,
    });
    setParentPositionId(autoParent || '');
    setAutoLinkedHint(Boolean(autoParent));
  };

  const handleMainDeptChange = (nextMain: string) => {
    setMainDepartment(nextMain);
    setSubDepartment('');
    applyAutoParent(nextMain, '');
  };

  const handleSubDeptChange = (nextSub: string) => {
    setSubDepartment(nextSub);
    applyAutoParent(mainDepartment, nextSub);
  };

  const handlePersonChange = (nextPersonId: string) => {
    setPersonId(nextPersonId);
    if (nextPersonId && employmentStatus === 'vacant') {
      setEmploymentStatus('active');
    } else if (!nextPersonId && employmentStatus === 'active') {
      setEmploymentStatus('vacant');
    }
  };

  const handleConfirmQuickMainDept = async () => {
    const clean = newMainDeptName.trim();
    if (!clean || quickAddBusy) return;
    setQuickAddBusy(true);
    try {
      const created = await onQuickAddDepartment({
        name: clean,
        level: 'main',
        parentDepartmentId: null,
        headPositionId: null,
      });
      if (created) {
        setMainDepartment(created.name);
        setSubDepartment('');
        applyAutoParent(created.name, '');
        setAddingMainDept(false);
        setNewMainDeptName('');
      }
    } finally {
      setQuickAddBusy(false);
    }
  };

  const handleConfirmQuickSubDept = async () => {
    const clean = newSubDeptName.trim();
    if (!clean || !selectedMainDeptObj || quickAddBusy) return;
    setQuickAddBusy(true);
    try {
      const created = await onQuickAddDepartment({
        name: clean,
        level: 'sub',
        parentDepartmentId: selectedMainDeptObj.id,
        headPositionId: null,
      });
      if (created) {
        setSubDepartment(created.name);
        applyAutoParent(mainDepartment, created.name);
        setAddingSubDept(false);
        setNewSubDeptName('');
      }
    } finally {
      setQuickAddBusy(false);
    }
  };

  const handleConfirmQuickJobTitle = async () => {
    const clean = newJobTitleText.trim();
    if (!clean || quickAddBusy) return;
    setQuickAddBusy(true);
    try {
      const created = await onQuickAddJobTitle(clean);
      if (created) {
        setJobTitle(created.title);
        setAddingJobTitle(false);
        setNewJobTitleText('');
      }
    } finally {
      setQuickAddBusy(false);
    }
  };

  const handleConfirmQuickAffiliation = async () => {
    const clean = newAffiliationName.trim();
    if (!clean || quickAddBusy) return;
    setQuickAddBusy(true);
    try {
      const created = await onQuickAddAffiliation(clean);
      if (created) {
        setEmploymentAffiliation(created.name);
        setAddingAffiliation(false);
        setNewAffiliationName('');
      }
    } finally {
      setQuickAddBusy(false);
    }
  };

  const handleConfirmQuickPerson = async () => {
    const clean = newPersonFullName.trim();
    if (!clean || quickAddBusy) return;
    setQuickAddBusy(true);
    try {
      const created = await onQuickAddPerson(clean);
      if (created) {
        setPersonId(created.id);
        if (employmentStatus === 'vacant') {
          setEmploymentStatus('active');
        }
        setAddingPerson(false);
        setNewPersonFullName('');
      }
    } finally {
      setQuickAddBusy(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMain = mainDepartment.trim();
    const cleanSub = subDepartment.trim();
    const displayDept = cleanSub || cleanMain || 'الإدارة العامة';
    const explicitOrgLevel: OrgLevel | undefined =
      orgLevelValue === 'AUTO' ? undefined : (Number(orgLevelValue) as OrgLevel);
    onSubmit({
      mode,
      id: id.trim(),
      mainDepartment: cleanMain,
      subDepartment: cleanSub,
      department: displayDept,
      jobTitle: jobTitle.trim(),
      parentPositionId: parentPositionId || null,
      personId: personId || null,
      employmentStatus,
      assignmentType,
      employmentAffiliation: employmentAffiliation.trim(),
      orgLevel: explicitOrgLevel,
      connectorSide,
      notes: notes.trim(),
      reason: reason.trim() || 'تعديل إداري',
    });
  };

  const hasCurrentMainInList =
    !mainDepartment || mainDepartments.some((d) => d.name === mainDepartment);
  const hasCurrentSubInList =
    !subDepartment || availableSubDepartments.some((d) => d.name === subDepartment);
  const hasCurrentTitleInList =
    !jobTitle || jobTitles.some((jt) => jt.title === jobTitle);
  const hasCurrentAffiliationInList =
    !employmentAffiliation || affiliations.some((a) => a.name === employmentAffiliation);

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto rounded-xl bg-surface-container-lowest text-on-surface border border-border-subtle shadow-xl max-w-2xl w-[95vw] p-0"
    >
      <form onSubmit={handleSubmit}>
        <header className="flex items-center justify-between px-gutter-xl py-gutter-lg border-b border-border-subtle">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              {mode === 'add'
                ? draftKind === 'subordinate'
                  ? 'إضافة منصب تابع في التسلسل الهرمي'
                  : cloneDraft
                  ? 'نسخ بطاقة وظيفية جديدة'
                  : 'إضافة منصب وظيفي جديد'
                : `تعديل المنصب: ${editingPosition?.jobTitle || ''}`}
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              {draftKind === 'subordinate'
                ? 'تم ربط هذا المنصب تلقائياً تحت الشخص الذي ضغطت منه مع تحديد المستوى التنظيمي التالي.'
                : cloneDraft
                ? 'تم نسخ بيانات البطاقة تلقائياً وترك خانة الموظف شاغرة لاختيار أو إضافة الموظف الجديد.'
                : 'اختر الإدارة والمسمى الوظيفي من القوائم الموحدة مع تحديد المستوى والتسلسل الهرمي.'}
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

        <div className="p-gutter-xl grid grid-cols-1 md:grid-cols-2 gap-gutter-md max-h-[70vh] overflow-y-auto">
          {/* Live Hierarchy Path Preview */}
          <div
            id="pos-hierarchy-breadcrumb"
            className="md:col-span-2 rounded-[8px] border border-border-subtle bg-surface-container-low px-3 py-2 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex flex-wrap items-center gap-1.5 font-body text-body-sm text-on-surface-variant">
              <span className="material-symbols-outlined text-title-md text-secondary shrink-0" aria-hidden="true">
                account_tree
              </span>
              <span className="font-label text-label-sm text-on-surface">التسلسل الهرمي:</span>
              {previewHierarchyPath.map((segment, idx) => (
                <React.Fragment key={`${segment}-${idx}`}>
                  {idx > 0 && (
                    <span className="text-on-surface-variant/60" aria-hidden="true">
                      ←
                    </span>
                  )}
                  <span
                    className={
                      idx === previewHierarchyPath.length - 1
                        ? 'font-label text-label-sm text-primary'
                        : 'text-on-surface-variant'
                    }
                  >
                    {segment}
                  </span>
                </React.Fragment>
              ))}
            </div>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-[6px] font-label text-label-sm shrink-0 ${ORG_LEVEL_META[previewEffectiveLevel].badgeClass}`}
            >
              {ORG_LEVEL_META[previewEffectiveLevel].shortLabel} — {ORG_LEVEL_META[previewEffectiveLevel].colorName}
            </span>
          </div>

          {/* Position ID */}
          <div>
            <label htmlFor="pos-id" className="block font-label text-label-sm text-on-surface mb-1">
              المعرف الثابت للمنصب *
            </label>
            <input
              id="pos-id"
              type="text"
              required
              disabled={mode === 'edit'}
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="مثال: TRM-NEW-ROLE"
              dir="ltr"
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest disabled:bg-surface-container font-mono text-body-sm px-3 py-2 text-left"
            />
          </div>

          {/* Job Title Dropdown + Quick Add */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="pos-title" className="font-label text-label-sm text-on-surface">
                المسمى الوظيفي *
              </label>
              <button
                type="button"
                onClick={() => setAddingJobTitle((v) => !v)}
                className="inline-flex items-center gap-0.5 font-label text-label-sm text-secondary hover:text-primary cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  add
                </span>
                <span>مسمى جديد</span>
              </button>
            </div>
            <select
              id="pos-title"
              required
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
            >
              <option value="">— اختر المسمى الوظيفي —</option>
              {!hasCurrentTitleInList && (
                <option value={jobTitle}>{jobTitle}</option>
              )}
              {jobTitles.map((jt) => (
                <option key={jt.id} value={jt.title}>
                  {jt.title}
                </option>
              ))}
            </select>
            {addingJobTitle && (
              <div className="mt-1.5 flex items-center gap-1.5">
                <input
                  id="quick-job-title-input"
                  type="text"
                  value={newJobTitleText}
                  onChange={(e) => setNewJobTitleText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleConfirmQuickJobTitle();
                    }
                  }}
                  placeholder="أدخل مسمى وظيفي جديد..."
                  className="flex-1 rounded-[8px] border border-secondary bg-surface-container-lowest font-body text-body-sm px-2.5 py-1.5"
                />
                <button
                  type="button"
                  disabled={quickAddBusy || !newJobTitleText.trim()}
                  onClick={() => void handleConfirmQuickJobTitle()}
                  className="px-2.5 py-1.5 rounded-[8px] bg-secondary text-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                >
                  حفظ
                </button>
              </div>
            )}
          </div>

          {/* Main Department Dropdown + Quick Add */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="pos-main-dept" className="font-label text-label-sm text-on-surface">
                الإدارة الرئيسية *
              </label>
              <button
                type="button"
                onClick={() => setAddingMainDept((v) => !v)}
                className="inline-flex items-center gap-0.5 font-label text-label-sm text-secondary hover:text-primary cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  add
                </span>
                <span>إدارة جديدة</span>
              </button>
            </div>
            <select
              id="pos-main-dept"
              required
              value={mainDepartment}
              onChange={(e) => handleMainDeptChange(e.target.value)}
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
            >
              <option value="">— اختر الإدارة الرئيسية —</option>
              {!hasCurrentMainInList && (
                <option value={mainDepartment}>{mainDepartment}</option>
              )}
              {mainDepartments.map((dept) => (
                <option key={dept.id} value={dept.name}>
                  {dept.name}
                </option>
              ))}
            </select>
            {addingMainDept && (
              <div className="mt-1.5 flex items-center gap-1.5">
                <input
                  id="quick-main-dept-input"
                  type="text"
                  value={newMainDeptName}
                  onChange={(e) => setNewMainDeptName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleConfirmQuickMainDept();
                    }
                  }}
                  placeholder="اسم الإدارة الرئيسية الجديدة..."
                  className="flex-1 rounded-[8px] border border-secondary bg-surface-container-lowest font-body text-body-sm px-2.5 py-1.5"
                />
                <button
                  type="button"
                  disabled={quickAddBusy || !newMainDeptName.trim()}
                  onClick={() => void handleConfirmQuickMainDept()}
                  className="px-2.5 py-1.5 rounded-[8px] bg-secondary text-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                >
                  حفظ
                </button>
              </div>
            )}
          </div>

          {/* Sub-Department Dropdown + Quick Add */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="pos-sub-dept" className="font-label text-label-sm text-on-surface">
                الإدارة الفرعية / القسم
              </label>
              <button
                type="button"
                disabled={!selectedMainDeptObj}
                onClick={() => setAddingSubDept((v) => !v)}
                className="inline-flex items-center gap-0.5 font-label text-label-sm text-secondary hover:text-primary cursor-pointer disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  add
                </span>
                <span>فرع جديد</span>
              </button>
            </div>
            <select
              id="pos-sub-dept"
              value={subDepartment}
              onChange={(e) => handleSubDeptChange(e.target.value)}
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
            >
              <option value="">— مباشر تحت الإدارة الرئيسية —</option>
              {!hasCurrentSubInList && (
                <option value={subDepartment}>{subDepartment}</option>
              )}
              {availableSubDepartments.map((sub) => (
                <option key={sub.id} value={sub.name}>
                  {sub.name}
                </option>
              ))}
            </select>
            {addingSubDept && selectedMainDeptObj && (
              <div className="mt-1.5 flex items-center gap-1.5">
                <input
                  id="quick-sub-dept-input"
                  type="text"
                  value={newSubDeptName}
                  onChange={(e) => setNewSubDeptName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleConfirmQuickSubDept();
                    }
                  }}
                  placeholder={`فرع جديد تحت ${selectedMainDeptObj.name}...`}
                  className="flex-1 rounded-[8px] border border-secondary bg-surface-container-lowest font-body text-body-sm px-2.5 py-1.5"
                />
                <button
                  type="button"
                  disabled={quickAddBusy || !newSubDeptName.trim()}
                  onClick={() => void handleConfirmQuickSubDept()}
                  className="px-2.5 py-1.5 rounded-[8px] bg-secondary text-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                >
                  حفظ
                </button>
              </div>
            )}
          </div>

          {/* Reporting Parent (Top-Down Ordered) */}
          <div>
            <label htmlFor="pos-parent" className="block font-label text-label-sm text-on-surface mb-1">
              التبعية الإدارية (المرجع في التسلسل الهرمي)
            </label>
            <select
              id="pos-parent"
              value={parentPositionId}
              onChange={(e) => {
                setParentPositionId(e.target.value);
                setAutoLinkedHint(false);
              }}
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
            >
              <option value="">— رأس الهرم (المستوى الأول) —</option>
              {reportingOptions.map((opt) => {
                const lvl = hierarchyMap.get(opt.positionId)?.effectiveLevel ?? 1;
                return (
                  <option key={opt.positionId} value={opt.positionId}>
                    {`[م${lvl}] ${opt.label}`}
                  </option>
                );
              })}
            </select>
            {autoLinkedHint && (
              <p className="mt-1 font-body text-label-sm text-secondary">
                تم ضبط التبعية الإدارية تلقائياً ويمكنك تعديلها عند الحاجة.
              </p>
            )}
          </div>

          {/* Organizational Level (1 through 6) */}
          <div>
            <label htmlFor="pos-org-level" className="block font-label text-label-sm text-on-surface mb-1">
              المستوى التنظيمي (1 إلى 6)
            </label>
            <select
              id="pos-org-level"
              value={orgLevelValue}
              onChange={(e) => setOrgLevelValue(e.target.value)}
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
            >
              <option value="AUTO">
                {`تلقائي حسب الشجرة (${ORG_LEVEL_META[computedAutoLevel].shortLabel} — ${ORG_LEVEL_META[computedAutoLevel].colorName})`}
              </option>
              {ORG_LEVELS.map((lvl) => (
                <option key={lvl} value={String(lvl)}>
                  {ORG_LEVEL_META[lvl].label}
                </option>
              ))}
            </select>
          </div>

          {/* Wire Connector Direction (Bottom / Right / Left) */}
          <div className="md:col-span-2">
            <label htmlFor="pos-connector-side" className="block font-label text-label-sm text-on-surface mb-1">
              اتجاه خروج السلك من البطاقة الأم (أسفل / يمين / يسار)
            </label>
            <select
              id="pos-connector-side"
              value={connectorSide}
              onChange={(e) => setConnectorSide(e.target.value as ConnectorSide)}
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
            >
              <option value="bottom">{CONNECTOR_SIDE_LABELS.bottom}</option>
              <option value="right">{CONNECTOR_SIDE_LABELS.right}</option>
              <option value="left">{CONNECTOR_SIDE_LABELS.left}</option>
            </select>
          </div>

          {/* Employee Dropdown + Inline Add Employee Button (Same as Persons Directory) */}
          <div className="md:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="pos-person" className="font-label text-label-sm text-on-surface">
                الموظف الشاغل (كيان مستقل)
              </label>
              <button
                type="button"
                id="btn-inline-add-person"
                onClick={() => setAddingPerson((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-secondary-container text-on-secondary-container hover:bg-secondary hover:text-on-secondary font-label text-label-sm transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  person_add
                </span>
                <span>إضافة موظف</span>
              </button>
            </div>

            <select
              id="pos-person"
              value={personId}
              onChange={(e) => handlePersonChange(e.target.value)}
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
            >
              <option value="">— شاغر / غير محدد —</option>
              {persons.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName}
                </option>
              ))}
            </select>

            {addingPerson && (
              <div className="mt-2 p-gutter-sm rounded-[8px] bg-surface-container-low border border-secondary/30 flex flex-wrap items-center gap-gutter-xs">
                <label htmlFor="inline-new-person-name" className="sr-only">
                  الاسم الكامل للموظف الجديد
                </label>
                <input
                  id="inline-new-person-name"
                  type="text"
                  value={newPersonFullName}
                  onChange={(e) => setNewPersonFullName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleConfirmQuickPerson();
                    }
                  }}
                  placeholder="أدخل الاسم الكامل للموظف الجديد (يُحفظ مباشرة في سجل الأشخاص)..."
                  className="flex-1 min-w-[200px] rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-1.5"
                />
                <button
                  type="button"
                  id="btn-confirm-inline-person"
                  disabled={quickAddBusy || !newPersonFullName.trim()}
                  onClick={() => void handleConfirmQuickPerson()}
                  className="px-gutter-md py-1.5 rounded-[8px] bg-primary text-on-primary hover:bg-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                >
                  حفظ واختيار
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddingPerson(false);
                    setNewPersonFullName('');
                  }}
                  className="px-gutter-sm py-1.5 rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface-variant font-label text-label-sm cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            )}
          </div>

          {/* Status */}
          <div>
            <label htmlFor="pos-status" className="block font-label text-label-sm text-on-surface mb-1">
              حالة شغل المنصب
            </label>
            <select
              id="pos-status"
              value={employmentStatus}
              onChange={(e) => setEmploymentStatus(e.target.value as EmploymentStatus)}
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
            >
              <option value="active">نشط ومؤكد</option>
              <option value="acting">مكلف (acting)</option>
              <option value="vacant">شاغر (vacant)</option>
              <option value="unconfirmed">بحاجة إلى تأكيد (unconfirmed)</option>
              <option value="temporarily_suspended">معلق مؤقتاً</option>
            </select>
          </div>

          {/* Assignment Type */}
          <div>
            <label
              htmlFor="pos-assignment-type"
              className="block font-label text-label-sm text-on-surface mb-1"
            >
              نوع الارتباط
            </label>
            <select
              id="pos-assignment-type"
              value={assignmentType}
              onChange={(e) => setAssignmentType(e.target.value as AssignmentType)}
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
            >
              <option value="permanent">أصيل / دائم</option>
              <option value="acting">تكليف</option>
              <option value="delegated">تفويض</option>
              <option value="temporary">مؤقت</option>
            </select>
          </div>

          {/* Employment Affiliation / Program Dropdown + Quick Add */}
          <div className="md:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="pos-affiliation" className="font-label text-label-sm text-on-surface">
                جهة التوظيف / البرنامج
              </label>
              <button
                type="button"
                onClick={() => setAddingAffiliation((v) => !v)}
                className="inline-flex items-center gap-0.5 font-label text-label-sm text-secondary hover:text-primary cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  add
                </span>
                <span>جهة جديدة</span>
              </button>
            </div>
            <select
              id="pos-affiliation"
              value={employmentAffiliation}
              onChange={(e) => setEmploymentAffiliation(e.target.value)}
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
            >
              <option value="">— غير محدد —</option>
              {!hasCurrentAffiliationInList && (
                <option value={employmentAffiliation}>{employmentAffiliation}</option>
              )}
              {affiliations.map((aff) => (
                <option key={aff.id} value={aff.name}>
                  {aff.name}
                </option>
              ))}
            </select>
            {addingAffiliation && (
              <div className="mt-1.5 flex items-center gap-1.5">
                <input
                  id="quick-affiliation-input"
                  type="text"
                  value={newAffiliationName}
                  onChange={(e) => setNewAffiliationName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleConfirmQuickAffiliation();
                    }
                  }}
                  placeholder="مثال: برنامج دعم جديد..."
                  className="flex-1 rounded-[8px] border border-secondary bg-surface-container-lowest font-body text-body-sm px-2.5 py-1.5"
                />
                <button
                  type="button"
                  disabled={quickAddBusy || !newAffiliationName.trim()}
                  onClick={() => void handleConfirmQuickAffiliation()}
                  className="px-2.5 py-1.5 rounded-[8px] bg-secondary text-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                >
                  حفظ
                </button>
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="md:col-span-2">
            <label htmlFor="pos-notes" className="block font-label text-label-sm text-on-surface mb-1">
              ملاحظات حوكمة أو تبعية (اختياري)
            </label>
            <textarea
              id="pos-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="أي تفاصيل إضافية عن التكليف أو المرجعية..."
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2"
            />
          </div>

          {/* Audit Reason (Optional) */}
          <div className="md:col-span-2">
            <label htmlFor="pos-reason" className="block font-label text-label-sm text-on-surface mb-1">
              سبب التعديل / القرار الإداري (اختياري)
            </label>
            <input
              id="pos-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="اختياري — اتركه فارغاً لتسجيل التعديل سريعاً"
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2"
            />
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-gutter-sm px-gutter-xl py-gutter-lg border-t border-border-subtle bg-surface-container-low">
          {mode === 'edit' && editingPosition && (
            <div className="flex flex-wrap items-center gap-gutter-xs">
              <button
                type="button"
                onClick={() => onClonePosition(editingPosition.id)}
                className="inline-flex items-center gap-1 px-gutter-md py-gutter-sm rounded-[8px] border border-secondary/40 bg-secondary-container/60 text-on-secondary-container hover:bg-secondary hover:text-on-secondary font-label text-label-sm transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  content_copy
                </span>
                <span>نسخ البطاقة</span>
              </button>
              <button
                type="button"
                onClick={() => onDetachEmployee(editingPosition.id, reason.trim())}
                className="px-gutter-md py-gutter-sm rounded-[8px] border border-border-subtle bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container font-label text-label-sm cursor-pointer"
              >
                فصل الموظف
              </button>
              <button
                type="button"
                onClick={() => onArchivePosition(editingPosition.id, reason.trim())}
                className="px-gutter-md py-gutter-sm rounded-[8px] border border-on-acting-surface/30 bg-acting-surface text-on-acting-surface font-label text-label-sm cursor-pointer"
              >
                أرشفة
              </button>
              <button
                type="button"
                onClick={() => onDeletePosition(editingPosition.id, reason.trim())}
                className="px-gutter-md py-gutter-sm rounded-[8px] border border-error/30 bg-vacant-surface text-on-vacant-surface font-label text-label-sm cursor-pointer"
              >
                حذف بضوابط
              </button>
            </div>
          )}

          <div className="flex items-center gap-gutter-sm mr-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-gutter-lg py-gutter-sm rounded-[8px] border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded-[8px] bg-primary text-on-primary hover:bg-secondary font-label text-label-lg cursor-pointer"
            >
              حفظ البطاقة
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
};
