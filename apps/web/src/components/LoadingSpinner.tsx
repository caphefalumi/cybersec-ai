type SpinnerSize = 'sm' | 'md' | 'lg';
type SpinnerColor = 'primary' | 'white' | 'success';

interface LoadingSpinnerProps { 
  size?: SpinnerSize; 
  color?: SpinnerColor;
  label?: string;
  className?: string;
}

export default function LoadingSpinner({ 
  size = 'md', 
  color = 'primary',
  label = 'Loading',
  className = ''
}: LoadingSpinnerProps) {
  const sizeClasses: Record<SpinnerSize, string> = {
    sm: 'w-4 h-4 border-2',
    md: 'w-8 h-8 border-3',
    lg: 'w-12 h-12 border-4',
  };

  const colorClasses: Record<SpinnerColor, string> = {
    primary: 'border-primary border-t-transparent',
    white: 'border-white border-t-transparent',
    success: 'border-success border-t-transparent',
  };

  return (
    <div 
      className={`inline-flex items-center justify-center ${className}`}
      role="status"
      aria-label={label}
    >
      <div
        className={`rounded-full animate-spin ${sizeClasses[size]} ${colorClasses[color]}`}
      />
      <span className="sr-only">{label}</span>
    </div>
  );
}

interface LoadingPageProps { message?: string; }

export function LoadingPage({ message = 'Loading...' }: LoadingPageProps) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center">
        <LoadingSpinner size="lg" color="primary" label={message} />
        <p className="mt-4 text-text-muted">{message}</p>
      </div>
    </div>
  );
}

interface ButtonSpinnerProps { label?: string; }

export function ButtonSpinner({ label = 'Loading' }: ButtonSpinnerProps) {
  return (
    <>
      <div 
        className="w-5 h-5 border-2 border-current/30 border-t-current rounded-full animate-spin" 
        role="status" 
        aria-label={label}
      />
      <span className="sr-only">{label}</span>
    </>
  );
}

export function InlineLoader({ text = 'Processing' }: { text?: string }) {
  return (
    <div className="inline-flex items-center gap-2 text-sm text-text-muted">
      <div className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      <span>{text}</span>
    </div>
  );
}
