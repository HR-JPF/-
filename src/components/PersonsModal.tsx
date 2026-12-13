import React, { useEffect, useRef, useState } from 'react';
import { PersonRecord, PositionRecord } from '../types/org';

interface PersonsModalProps {
  open: boolean;
  persons: PersonRecord[];
  getPersonPositions: (personId: string) => PositionRecord[];
  onAddPerson: (fullName: string) => void;
  onClose: () => void;
}

export const PersonsModal: React.FC<PersonsModalProps> = ({
  open,
  persons,
  getPersonPositions,
  onAddPerson,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [newPersonName, setNewPersonName] = useState('');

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
    const trimmed = newPersonName.trim();
    if (!trimmed) return;
    onAddPerson(trimmed);
    setNewPersonName('');
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto rounded-xl bg-surface-container-lowest text-on-surface border border-border-subtle shadow-xl max-w-2xl w-[94vw] p-0"
    >
      <header className="flex items-center justify-between px-gutter-xl py-gutter-lg border-b border-border-subtle">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">سجل الأشخاص المستقل</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            كيان الشخص مستقل عن المنصب؛ يمكن للشخص الواحد شغل أكثر من منصب دون تكرار ملفه.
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

      <div className="p-gutter-xl space-y-gutter-lg max-h-[70vh] overflow-y-auto">
        <form
          onSubmit={handleSubmit}
          className="flex flex-wrap items-end gap-gutter-sm bg-surface-container-low p-gutter-md rounded-lg border border-border-subtle"
        >
          <div className="flex-1 min-w-[200px]">
            <label
              htmlFor="new-person-name"
              className="block font-label text-label-sm text-on-surface mb-1"
            >
              إضافة موظف جديد (صلاحية الموارد البشرية)
            </label>
            <input
              id="new-person-name"
              type="text"
              required
              value={newPersonName}
              onChange={(e) => setNewPersonName(e.target.value)}
              placeholder="الاسم الكامل للموظف..."
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2"
            />
          </div>
          <button
            type="submit"
            className="px-gutter-md py-2 rounded-[8px] bg-secondary text-on-secondary font-label text-label-sm hover:opacity-90 cursor-pointer"
          >
            إضافة للسجل
          </button>
        </form>

        <div className="divide-y divide-border-subtle border border-border-subtle rounded-lg">
          {persons.map((p) => {
            const held = getPersonPositions(p.id);
            return (
              <div
                key={p.id}
                className="p-gutter-md flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <div className="font-title text-title-md text-on-surface">{p.fullName}</div>
                  <div className="font-mono text-mono-sm text-on-surface-variant">{p.id}</div>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {held.length > 0 ? (
                    held.map((h) => (
                      <span
                        key={`${h.entityId}-${h.id}`}
                        className="px-2 py-0.5 rounded bg-surface-container text-on-surface-variant font-label text-label-sm"
                      >
                        {h.entityId}: {h.jobTitle}
                      </span>
                    ))
                  ) : (
                    <span className="text-on-surface-variant font-body text-body-sm">
                      غير مرتبط بمنصب حالياً
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </dialog>
  );
};
