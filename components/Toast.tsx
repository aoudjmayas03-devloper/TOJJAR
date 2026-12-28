import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error';
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;
  const isSuccess = toast.type === 'success';
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 end-5 z-[100] max-w-sm animate-fade-up"
    >
      <div
        className={`flex items-start gap-3 px-4 py-3 rounded-xl border shadow-lg text-sm font-medium ${
          isSuccess
            ? 'bg-white dark:bg-[#121C24] border-[#0E5B4B]/30 text-[#0E5B4B] dark:text-[#2DA387]'
            : 'bg-white dark:bg-[#121C24] border-red-300 dark:border-red-800 text-red-700 dark:text-red-400'
        }`}
      >
        {isSuccess ? (
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
        ) : (
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
        )}
        <p className="leading-snug flex-1 text-[#111A22] dark:text-[#EFF3F5]">{toast.text}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="text-[#51606B] hover:text-[#111A22] dark:hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
