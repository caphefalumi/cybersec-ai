import { CheckCircleIcon } from '@heroicons/react/24/outline';

interface SuccessMessageProps { 
  message?: string;
  description?: string;
  className?: string;
}

export default function SuccessMessage({ 
  message = 'Success!',
  description,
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
      </div>
    </div>
  );
}
