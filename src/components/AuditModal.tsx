import React, { useEffect, useRef } from 'react';
import { AuditLogEntry } from '../types/org';

interface AuditModalProps {
  open: boolean;
  auditLogs: AuditLogEntry[];
  onClose: () => void;
}

export const AuditModal: React.FC<AuditModalProps> = ({ open, auditLogs, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto rounded-xl bg-surface-container-lowest text-on-surface border border-border-subtle shadow-xl max-w-3xl w-[94vw] p-0"
    >
      <header className="flex items-center justify-between px-gutter-xl py-gutter-lg border-b border-border-subtle">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">
            سجل التدقيق المؤسسي (غير قابل للتعديل أو الحذف)
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            يوثق كافة عمليات الإضافة والتعديل والأرشفة والاستعادة وتغيير التبعية بالقيم السابقة واللاحقة.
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

      <div className="p-gutter-xl space-y-gutter-md max-h-[70vh] overflow-y-auto bg-surface-container-low">
        {auditLogs.map((entry) => (
          <div
            key={entry.id}
            className="bg-surface-container-lowest border border-border-subtle rounded-lg p-gutter-md space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-label text-label-lg text-primary">
                {entry.operation} —{' '}
                <span className="font-mono text-mono-sm">{entry.targetId}</span>
              </span>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {entry.timestamp}
              </span>
            </div>
            <div className="font-body text-body-sm text-on-surface-variant">
              المنفذ: <strong>{entry.user}</strong> | الكيان: <strong>{entry.entityId}</strong> |
              السبب: {entry.reason}
            </div>
            {(entry.before !== null || entry.after !== null) && (
              <details className="pt-1">
                <summary className="font-label text-label-sm text-secondary cursor-pointer select-none">
                  عرض تفاصيل القيم (قبل / بعد)
                </summary>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm mt-2">
                  <div className="bg-surface-container-low border border-border-subtle rounded p-2">
                    <div className="font-label text-label-sm text-on-surface-variant mb-1">
                      القيمة السابقة
                    </div>
                    <pre
                      dir="ltr"
                      className="font-mono text-mono-sm text-left overflow-x-auto whitespace-pre-wrap break-all text-on-surface"
                    >
                      {entry.before ? JSON.stringify(entry.before, null, 2) : '— لا يوجد —'}
                    </pre>
                  </div>
                  <div className="bg-surface-container-low border border-border-subtle rounded p-2">
                    <div className="font-label text-label-sm text-on-surface-variant mb-1">
                      القيمة اللاحقة
                    </div>
                    <pre
                      dir="ltr"
                      className="font-mono text-mono-sm text-left overflow-x-auto whitespace-pre-wrap break-all text-on-surface"
                    >
                      {entry.after ? JSON.stringify(entry.after, null, 2) : '— لا يوجد —'}
                    </pre>
                  </div>
                </div>
              </details>
            )}
          </div>
        ))}
      </div>
    </dialog>
  );
};
