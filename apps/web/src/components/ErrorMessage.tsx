import { ExclamationCircleIcon, ArrowPathIcon, XMarkIcon } from '@heroicons/react/24/outline';

interface ErrorMessageProps { 
  message?: string;
  description?: string;
  retryable?: boolean;
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}

export default function ErrorMessage({ 
  message = 'An error occurred. Please try again.',
  description,
  retryable = false,
  onRetry,
  onDismiss,
  className = ''
}: ErrorMessageProps) {
  return (
    <div 
      className={`p-4 bg-danger/5 border border-danger/20 rounded-xl flex items-start gap-3 ${className}`}
      role="alert"
      aria-live="polite"
    >
      <ExclamationCircleIcon className="w-5 h-5 text-danger flex-shrink-0 mt-0.5" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="text-sm text-danger font-medium">{message}</p>
        {description && (
          <p className="text-sm text-text-muted mt-1">{description}</p>
        )}
        {retryable && onRetry && (
          <button
            onClick={onRetry}
            className="mt-3 inline-flex items-center gap-1.5 text-sm text-danger font-medium hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger focus-visible:ring-offset-2 rounded"
          >
            <ArrowPathIcon className="w-4 h-4" aria-hidden="true" />
            Try again
          </button>
        )}
        {onDismiss && (
          <button
            onClick={onDismiss}
            className="absolute top-2 right-2 p-1 text-text-muted hover:text-danger rounded"
            aria-label="Dismiss error"
          >
            <XMarkIcon className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
