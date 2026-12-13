import React, { useEffect, useRef, useState } from 'react';
import { EntityDefinition } from '../types/org';

interface EntityEditModalProps {
  open: boolean;
  entity: EntityDefinition | null;
  onSave: (updates: { name: string; description: string; reason: string }) => void;
  onClose: () => void;
}

export const EntityEditModal: React.FC<EntityEditModalProps> = ({
  open,
  entity,
  onSave,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!open || !entity) return;
    setName(entity.name);
    setDescription(entity.description || '');
    setReason('');
  }, [open, entity]);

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
    if (!name.trim()) return;
    onSave({
      name: name.trim(),
      description: description.trim(),
      reason: reason.trim(),
    });
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto rounded-xl bg-surface-container-lowest text-on-surface border border-border-subtle shadow-xl max-w-lg w-[94vw] p-0"
    >
      <form onSubmit={handleSubmit}>
        <header className="flex items-center justify-between px-gutter-xl py-gutter-lg border-b border-border-subtle">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              تعديل بيانات الشركة / الكيان
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              رمز الكيان:{' '}
              <span className="font-mono text-mono-sm text-primary">{entity?.id}</span>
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

        <div className="p-gutter-xl space-y-gutter-md">
          <div>
            <label
              htmlFor="entity-name-input"
              className="block font-label text-label-sm text-on-surface mb-1"
            >
              اسم الشركة / الكيان *
            </label>
            <input
              id="entity-name-input"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: شركة وثر العمارة"
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary"
            />
          </div>

          <div>
            <label
              htmlFor="entity-desc-input"
              className="block font-label text-label-sm text-on-surface mb-1"
            >
              وصف أو ملاحظات تعريفية
            </label>
            <textarea
              id="entity-desc-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="وصف مختصر لنطاق عمل الشركة أو الكيان..."
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary"
            />
          </div>

          <div>
            <label
              htmlFor="entity-reason-input"
              className="block font-label text-label-sm text-on-surface mb-1"
            >
              سبب التعديل (للتوثيق في سجل التدقيق) *
            </label>
            <input
              id="entity-reason-input"
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="مثال: تحديث المسمى الرسمي للشركة"
              className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-2 focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary"
            />
          </div>
        </div>

        <footer className="flex items-center justify-end gap-gutter-sm px-gutter-xl py-gutter-lg border-t border-border-subtle bg-surface-container-low">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-lg py-gutter-sm rounded-[8px] border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-[8px] bg-secondary text-on-secondary hover:bg-primary font-label text-label-lg cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              save
            </span>
            <span>حفظ تعديل الشركة</span>
          </button>
        </footer>
      </form>
    </dialog>
  );
};
