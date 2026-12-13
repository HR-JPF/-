import React, { useEffect, useRef, useState } from 'react';
import { EntityId, PositionRecord } from '../types/org';

interface JsonModalProps {
  open: boolean;
  mode: 'export' | 'import';
  activeEntityId: EntityId;
  positions: PositionRecord[];
  onApplyImport: (rawJson: string) => boolean;
  onClose: () => void;
}

export const JsonModal: React.FC<JsonModalProps> = ({
  open,
  mode,
  activeEntityId,
  positions,
  onApplyImport,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [text, setText] = useState('');

  useEffect(() => {
    if (!open) return;
    if (mode === 'export') {
      setText(
        JSON.stringify(
          {
            entityId: activeEntityId,
            exportedAt: new Date().toISOString(),
            positions,
          },
          null,
          2
        )
      );
    } else {
      setText('');
    }
  }, [open, mode, activeEntityId, positions]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const handleDownload = () => {
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeEntityId.toLowerCase()}-org-chart.json`;
    a.click();
    URL.revokeObjectURL(url);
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
        <h2 className="font-headline text-headline-md text-on-surface">
          {mode === 'export'
            ? `تصدير بيانات الكيان (${activeEntityId})`
            : `استيراد بيانات JSON للكيان (${activeEntityId})`}
        </h2>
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
        <textarea
          rows={12}
          dir="ltr"
          readOnly={mode === 'export'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            mode === 'import'
              ? '{"positions": [ ... ]}'
              : undefined
          }
          className="w-full rounded-[8px] border border-border-subtle bg-surface-container-low font-mono text-mono-sm p-3 text-left"
        />
        <div className="flex items-center justify-end gap-gutter-sm">
          {mode === 'export' && (
            <button
              type="button"
              onClick={handleDownload}
              className="px-gutter-lg py-gutter-sm rounded-[8px] bg-secondary text-on-secondary font-label text-label-lg cursor-pointer"
            >
              تنزيل ملف JSON
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-lg py-gutter-sm rounded-[8px] border border-outline-variant bg-surface-container-lowest font-label text-label-lg cursor-pointer"
          >
            إغلاق
          </button>
          {mode === 'import' && (
            <button
              type="button"
              onClick={() => {
                if (onApplyImport(text)) onClose();
              }}
              className="px-gutter-lg py-gutter-sm rounded-[8px] bg-primary text-on-primary font-label text-label-lg cursor-pointer"
            >
              استيراد وتطبيق
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
};
