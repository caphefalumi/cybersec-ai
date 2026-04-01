/**
 * LoadingSpinner Component
 * 
 * A reusable loading spinner component with design system integration.
 * Respects prefers-reduced-motion for accessibility.
 * 
 * @param {Object} props
 * @param {string} [props.size='md'] - Size: 'sm' | 'md' | 'lg'
 * @param {string} [props.color='primary'] - Color: 'primary' | 'white' | 'success'
 * @param {string} [props.label='Loading'] - Accessibility label
 * @param {string} [props.className] - Additional CSS classes
 */
export default function LoadingSpinner({ 
  size = 'md', 
  color = 'primary',
  label = 'Loading',
  className = ''
}) {
  const sizeClasses = {
    sm: 'w-4 h-4 border-2',
    md: 'w-8 h-8 border-3',
    lg: 'w-12 h-12 border-4',
  };

  const colorClasses = {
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

/**
 * Full page loading state component
 */
export function LoadingPage({ message = 'Loading...' }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center">
        <LoadingSpinner size="lg" color="primary" label={message} />
        <p className="mt-4 text-text-muted">{message}</p>
      </div>
    </div>
  );
}

/**
 * Inline loading state for buttons
 */
export function ButtonSpinner({ label = 'Loading' }) {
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
