import React, { useState, useEffect } from 'react';

export interface CustomDialogConfig {
  title: string;
  message: string;
  mode: 'alert' | 'confirm' | 'prompt';
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm?: (val?: string) => void;
  onCancel?: () => void;
}

interface CustomDialogModalProps {
  dialog: CustomDialogConfig | null;
  onClose: () => void;
}

export const CustomDialogModal: React.FC<CustomDialogModalProps> = ({ dialog, onClose }) => {
  const [inputVal, setInputVal] = useState(dialog?.defaultValue || '');

  useEffect(() => {
    setInputVal(dialog?.defaultValue || '');
  }, [dialog]);

  if (!dialog) return null;

  const handleConfirm = () => {
    const cb = dialog.onConfirm;
    onClose();
    cb?.(dialog.mode === 'prompt' ? inputVal : undefined);
  };

  const handleCancel = () => {
    const cb = dialog.onCancel;
    onClose();
    cb?.();
  };

  return (
    <div id="custom-dialog-modal" className="modal-overlay" style={{ zIndex: 100080 }}>
      <div className="modal-content" style={{ maxWidth: '340px', textAlign: 'center' }}>
        <div className="modal-header" style={{ justifyContent: 'center' }}>
          <h3 style={{ color: 'white', margin: 0 }} id="dialog-title">
            {dialog.title}
          </h3>
        </div>
        <div className="modal-body" style={{ padding: '20px' }}>
          <p
            id="dialog-message"
            style={{
              fontSize: '1.05rem',
              fontFamily: 'var(--font-body)',
              margin: '0 0 16px 0',
              lineHeight: 1.4,
              whiteSpace: 'pre-line',
            }}
          >
            {dialog.message}
          </p>

          {dialog.mode === 'prompt' && (
            <input
              type="text"
              className="dm-input mb-10"
              style={{ textAlign: 'center', fontWeight: 'bold' }}
              value={inputVal}
              placeholder={dialog.placeholder || ''}
              autoFocus
              onChange={(e) => setInputVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConfirm();
              }}
            />
          )}

          <div className="flex justify-center gap-10" id="dialog-buttons">
            {dialog.mode !== 'alert' && (
              <button
                type="button"
                className="btn-action clickable"
                style={{ background: '#555', color: '#fff', padding: '7px 14px', fontSize: '0.95rem' }}
                onClick={handleCancel}
              >
                {dialog.cancelLabel || 'CANCELAR'}
              </button>
            )}
            <button
              type="button"
              className="btn-action clickable"
              style={{ background: '#000', color: '#fff', padding: '7px 16px', fontSize: '0.95rem' }}
              onClick={handleConfirm}
            >
              {dialog.confirmLabel || 'ACEPTAR'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
