import React, { useEffect, useRef, useState } from 'react';
import {
  AssignmentType,
  EmploymentStatus,
  EntityId,
  PersonRecord,
  PositionRecord,
} from '../types/org';

interface PositionModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  activeEntityId: EntityId;
  editingPosition: PositionRecord | null;
  allEntityPositions: PositionRecord[];
  persons: PersonRecord[];
  onClose: () => void;
  onSubmit: (data: {
    mode: 'add' | 'edit';
    id: string;
    department: string;
    jobTitle: string;
    parentPositionId: string | null;
    personId: string | null;
    employmentStatus: EmploymentStatus;
    assignmentType: AssignmentType;
    notes: string;
    reason: string;
  }) => void;
  onDetachEmployee: (posId: string, reason: string) => void;
  onArchivePosition: (posId: string, reason: string) => void;
  onDeletePosition: (posId: string, reason: string) => void;
}

export const PositionModal: React.FC<PositionModalProps> = ({
  open,
  mode,
  activeEntityId,
  editingPosition,
  allEntityPositions,
  persons,
  onClose,
  onSubmit,
  onDetachEmployee,
  onArchivePosition,
  onDeletePosition,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const [id, setId] = useState('');
  const [department, setDepartment] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [parentPositionId, setParentPositionId] = useState('');
  const [personId, setPersonId] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState<EmploymentStatus>('vacant');
  const [assignmentType, setAssignmentType] = useState<AssignmentType>('permanent');
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!open) return;
    setReason('');
    if (mode === 'add') {
      setId(`${activeEntityId}-POS-${allEntityPositions.length + 1}`);
      setDepartment('');
      setJobTitle('');
      setParentPositionId('');
      setPersonId('');
      setEmploymentStatus('vacant');
      setAssignmentType('permanent');
      setNotes('');
    } else if (editingPosition) {
      setId(editingPosition.id);
      setDepartment(editingPosition.department);
      setJobTitle(editingPosition.jobTitle);
      setParentPositionId(editingPosition.parentPositionId || '');
      setPersonId(editingPosition.personId || '');
      setEmploymentStatus(editingPosition.employmentStatus);
      setAssignmentType(editingPosition.assignmentType || 'permanent');
      setNotes(editingPosition.notes || '');
    }
  }, [open, mode, activeEntityId, editingPosition, allEntityPositions.length]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      mode,
      id: id.trim(),
      department: department.trim(),
      jobTitle: jobTitle.trim(),
      parentPositionId: parentPositionId || null,
      personId: personId || null,
      employmentStatus,
      assignmentType,
      notes: notes.trim(),
      reason: reason.trim(),
    });
  };

  const availableParents = allEntityPositions.filter(
    (p) => !p.archived && p.id !== (editingPosition?.id || '')
  );

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto rounded-xl bg-surface-container-lowest text-on-surface border border-border-subtle shadow-xl max-w-xl w-[94vw] p-0"
    >
      <form onSubmit={handleSubmit}>
        <header className="flex items-center justify-between px-gutter-xl py-gutter-lg border-b border-border-subtle">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              {mode === 'add'
                ? 'إضافة منصب وظيفي جديد'
                : `تعديل المنصب: ${editingPosition?.jobTitle || ''}`}
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              تُسجل كافة التعديلات في سجل التدقيق مع القيم السابقة واللاحقة.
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

          <div>
            <label htmlFor="pos-dept" className="block font-label text-label-sm text-on-surface mb-1">
              الإدارة / القسم *
            </label>
            <input
              id="pos-dept"
              type="text"
              required
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="مثال: التحول المؤسسي"
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="pos-title" className="block font-label text-label-sm text-on-surface mb-1">
              المسمى الوظيفي *
            </label>
            <input
              id="pos-title"
              type="text"
              required
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="مثال: مدير إدارة..."
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="pos-parent" className="block font-label text-label-sm text-on-surface mb-1">
              التبعية الإدارية (المرجع)
            </label>
            <select
              id="pos-parent"
              value={parentPositionId}
              onChange={(e) => setParentPositionId(e.target.value)}
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
            >
              <option value="">— منصب قيادي أعلى (بدون مرجع) —</option>
              {availableParents.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.jobTitle} ({p.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pos-person" className="block font-label text-label-sm text-on-surface mb-1">
              الموظف الشاغل (كيان مستقل)
            </label>
            <select
              id="pos-person"
              value={personId}
              onChange={(e) => setPersonId(e.target.value)}
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm py-2 pr-3 pl-8"
            >
              <option value="">— شاغر / غير محدد —</option>
              {persons.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName}
                </option>
              ))}
            </select>
          </div>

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

          <div className="md:col-span-2">
            <label htmlFor="pos-notes" className="block font-label text-label-sm text-on-surface mb-1">
              ملاحظات حوكمة أو تبعية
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

          <div className="md:col-span-2">
            <label htmlFor="pos-reason" className="block font-label text-label-sm text-on-surface mb-1">
              سبب التعديل / القرار الإداري (إلزامي للتدقيق) *
            </label>
            <input
              id="pos-reason"
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="مثال: اعتماد هيكلة الإدارة المالية للربع الحالي"
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2"
            />
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-gutter-sm px-gutter-xl py-gutter-lg border-t border-border-subtle bg-surface-container-low">
          {mode === 'edit' && editingPosition && (
            <div className="flex items-center gap-gutter-xs">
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
              حفظ وتسجيل في التدقيق
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
};
