import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PersonRecord, PositionRecord } from '../types/org';

interface PersonsModalProps {
  open: boolean;
  persons: PersonRecord[];
  getPersonPositions: (personId: string) => PositionRecord[];
  onAddPerson: (fullName: string) => void;
  onUpdatePerson: (personId: string, fullName: string) => Promise<void>;
  onDeletePerson: (personId: string) => Promise<void>;
  onClose: () => void;
}

export const PersonsModal: React.FC<PersonsModalProps> = ({
  open,
  persons,
  getPersonPositions,
  onAddPerson,
  onUpdatePerson,
  onDeletePerson,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [newPersonName, setNewPersonName] = useState('');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
      setEditingId(null);
      setSearch('');
    }
  }, [open]);

  const filteredPersons = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return persons;
    return persons.filter(
      (p) => p.fullName.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)
    );
  }, [persons, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPersonName.trim();
    if (!trimmed) return;
    onAddPerson(trimmed);
    setNewPersonName('');
  };

  const handleSaveEdit = async (personId: string) => {
    if (!editingName.trim() || busy) return;
    setBusy(true);
    try {
      await onUpdatePerson(personId, editingName.trim());
      setEditingId(null);
      setEditingName('');
    } finally {
      setBusy(false);
    }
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
            كيان الشخص مستقل عن المنصب؛ يمكنك إضافة وتعديل أسماء الموظفين مع التحديث التلقائي في كل البطاقات المرتبطة.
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

      <div className="p-gutter-xl space-y-gutter-md max-h-[70vh] overflow-y-auto">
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

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="بحث في سجل الأشخاص بالاسم أو الرمز..."
          className="w-full rounded-[8px] border border-border-subtle bg-surface-container-lowest font-body text-body-sm px-3 py-1.5"
        />

        <div className="divide-y divide-border-subtle border border-border-subtle rounded-lg">
          {filteredPersons.map((p) => {
            const held = getPersonPositions(p.id);
            const isEditing = editingId === p.id;
            return (
              <div
                key={p.id}
                className="p-gutter-md flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex-1 min-w-[180px]">
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSaveEdit(p.id);
                          } else if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        className="flex-1 rounded-[6px] border border-secondary bg-surface-container-lowest px-2.5 py-1 font-body text-body-sm"
                        autoFocus
                      />
                      <button
                        type="button"
                        disabled={busy || !editingName.trim()}
                        onClick={() => void handleSaveEdit(p.id)}
                        className="px-2.5 py-1 rounded-[6px] bg-secondary text-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                      >
                        حفظ
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-2 py-1 rounded-[6px] border border-border-subtle font-label text-label-sm cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="font-title text-title-md text-on-surface">{p.fullName}</div>
                      <div className="font-mono text-mono-sm text-on-surface-variant">{p.id}</div>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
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

                  {!isEditing && (
                    <>
                      <button
                        type="button"
                        aria-label={`تعديل اسم ${p.fullName}`}
                        onClick={() => {
                          setEditingId(p.id);
                          setEditingName(p.fullName);
                        }}
                        className="px-2 py-0.5 rounded-[6px] border border-secondary/40 bg-secondary-container/50 text-on-secondary-container hover:bg-secondary hover:text-on-secondary font-label text-[11px] cursor-pointer"
                      >
                        تعديل
                      </button>
                      <button
                        type="button"
                        disabled={held.length > 0 || busy}
                        title={
                          held.length > 0
                            ? 'لا يمكن حذف موظف مرتبط بمنصب نشط'
                            : `حذف ${p.fullName}`
                        }
                        aria-label={`حذف ${p.fullName}`}
                        onClick={() => void onDeletePerson(p.id)}
                        className="px-2 py-0.5 rounded-[6px] border border-error/30 bg-vacant-surface text-on-vacant-surface font-label text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        حذف
                      </button>
                    </>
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
