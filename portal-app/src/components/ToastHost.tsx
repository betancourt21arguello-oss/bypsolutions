import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

export interface Toast {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

let nextId = 0;
const listeners = new Set<(toast: Toast) => void>();

export function emitToast(message: string, type: 'success' | 'error' | 'info' = 'success') {
  const toast: Toast = { id: ++nextId, message, type };
  for (const fn of listeners) fn(toast);
}

export default function ToastHost() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const remove = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const handler = (toast: Toast) => {
      setToasts((prev) => [...prev, toast]);
      setTimeout(() => remove(toast.id), 5000);
    };
    listeners.add(handler);
    return () => { listeners.delete(handler); };
  }, [remove]);

  if (toasts.length === 0) return null;

  const colors: Record<Toast['type'], string> = {
    success: '#059669',
    error: '#E11D48',
    info: '#2563EB',
  };

  return createPortal(
    <div
      style={{
        position: 'fixed',
        bottom: 24,
        right: 24,
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        maxWidth: 380,
      }}
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          aria-live="polite"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 18px',
            background: 'var(--surface)',
            border: `1px solid ${colors[t.type]}33`,
            borderLeft: `4px solid ${colors[t.type]}`,
            borderRadius: 10,
            boxShadow: '0 8px 24px rgba(0,0,0,.12)',
            animation: 'toast-in .3s ease both',
            fontSize: 13,
            fontWeight: 500,
            color: 'var(--text)',
            pointerEvents: 'auto',
          }}
        >
          <span style={{ flex: 1, lineHeight: 1.4 }}>{t.message}</span>
          <button
            type="button"
            onClick={() => remove(t.id)}
            aria-label="Cerrar"
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: 2,
              color: 'var(--text-3)',
              fontSize: 16,
              lineHeight: 1,
              flexShrink: 0,
            }}
          >
            ×
          </button>
        </div>
      ))}
    </div>,
    document.body
  );
}
