import { CheckCircleIcon, XMarkIcon } from '@heroicons/react/24/outline';

interface SuccessMessageProps { 
  message?: string;
  description?: string;
  onDismiss?: () => void;
  action?: React.ReactNode;
  className?: string;
}

export default function SuccessMessage({ 
  message = 'Success!',
  description,
  onDismiss,
  action,
  className = ''
}: SuccessMessageProps) {
  return (
    <div 
      className={`p-4 bg-success/5 border border-success/20 rounded-xl flex items-start gap-3 ${className}`}
      role="status"
      aria-live="polite"
    >
      <CheckCircleIcon className="w-5 h-5 text-success flex-shrink-0 mt-0.5" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="text-sm text-success font-medium">{message}</p>
        {description && (
          <p className="text-sm text-text-muted mt-1">{description}</p>
        )}
        {action && <div className="mt-3">{action}</div>}
      </div>
      {onDismiss && (
        <button
          onClick={onDismiss}
          className="absolute top-2 right-2 p-1 text-text-muted hover:text-success rounded"
          aria-label="Dismiss"
        >
          <XMarkIcon className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
