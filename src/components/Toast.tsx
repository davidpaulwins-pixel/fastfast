import { CheckCircle2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function Toast() {
  const { toast, dismissToast } = useStore();
  if (!toast) return null;

  return (
    <div className="toast" role="status" key={toast.id}>
      <CheckCircle2 size={19} aria-hidden="true" />
      <span>{toast.message}</span>
      <button type="button" onClick={dismissToast} aria-label="Dismiss message">
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
