import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth0 } from '@auth0/auth0-react';
import { 
  Bars3Icon, 
  XMarkIcon,
  ShieldCheckIcon 
} from '@heroicons/react/24/outline';

function Navigation() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const location = useLocation();
  const { isAuthenticated, logout, user } = useAuth0();

  const navItems = [
    { path: '/', label: 'Home' },
    { path: '/#features', label: 'Features' },
    { path: '/#pricing', label: 'Pricing' },
    { path: '/#contact', label: 'Contact' },
  ];

  const isActive = (path) => location.pathname === path;

  const handleSignOut = () => {
    logout({ logoutParams: { returnTo: window.location.origin } });
  };

  return (
    <nav className="fixed top-4 left-4 right-4 z-50 bg-surface rounded-2xl shadow-lg border border-sky-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex items-center">
            <Link to="/" className="flex items-center gap-3 group cursor-pointer">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors duration-200">
                <ShieldCheckIcon className="w-6 h-6 text-primary" />
              </div>
              <span className="text-xl font-bold text-text">
                CyberSec AI
              </span>
            </Link>
          </div>

          <div className="hidden md:flex items-center gap-1">
            {navItems.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                className={`relative px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer ${
                  isActive(item.path)
                    ? 'text-primary bg-primary/10'
                    : 'text-text-muted hover:text-primary hover:bg-primary/5'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>

          <div className="hidden md:flex items-center gap-3">
            {isAuthenticated ? (
              <>
                <Link
                  to="/dashboard"
                  className="px-5 py-2 bg-cta text-white font-semibold rounded-lg hover:opacity-90 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cta focus-visible:ring-offset-2"
                >
                  Dashboard
                </Link>
                <div className="relative">
                  <button
                    onClick={() => setIsProfileOpen(!isProfileOpen)}
                    className="flex items-center gap-2 p-1 rounded-full hover:bg-primary/10 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <div className="w-9 h-9 rounded-full bg-primary text-white font-semibold text-sm flex items-center justify-center">
                      {user?.name?.[0]?.toUpperCase() || 'U'}
                    </div>
                  </button>
                  {isProfileOpen && (
                    <div className="absolute right-0 mt-2 w-48 bg-surface rounded-xl shadow-xl border border-sky-100 py-2">
                      <div className="px-4 py-2 border-b border-sky-100">
                        <div className="text-sm font-medium text-text truncate">{user?.name}</div>
                        <div className="text-xs text-text-muted truncate">{user?.email}</div>
                      </div>
                      <Link
                        to="/dashboard"
                        className="block px-4 py-2 text-sm text-text hover:bg-primary/5 transition-colors duration-200 cursor-pointer"
                      >
                        Dashboard
                      </Link>
                      <button
                        onClick={handleSignOut}
                        className="w-full text-left px-4 py-2 text-sm text-text hover:bg-primary/5 transition-colors duration-200 cursor-pointer"
                      >
                        Sign Out
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-5 py-2 text-text font-medium hover:text-primary transition-colors duration-200 cursor-pointer"
                >
                  Sign In
                </Link>
                <Link
                  to="/login"
                  className="px-5 py-2 bg-cta text-white font-semibold rounded-lg hover:opacity-90 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cta focus-visible:ring-offset-2"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>

          <div className="md:hidden flex items-center">
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2 rounded-lg text-text hover:bg-primary/10 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              aria-label="Toggle menu"
            >
              {isMobileMenuOpen ? (
                <XMarkIcon className="h-6 w-6" />
              ) : (
                <Bars3Icon className="h-6 w-6" />
              )}
            </button>
          </div>
        </div>
      </div>

      {isMobileMenuOpen && (
        <div className="md:hidden bg-surface border-t border-sky-100 rounded-b-2xl">
          <div className="px-4 py-3 space-y-1">
            {navItems.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setIsMobileMenuOpen(false)}
                className={`block px-4 py-3 rounded-lg text-base font-medium transition-colors duration-200 cursor-pointer ${
                  isActive(item.path)
                    ? 'text-primary bg-primary/10'
                    : 'text-text-muted hover:text-primary hover:bg-primary/5'
                }`}
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-3 border-t border-sky-100 space-y-2">
              {isAuthenticated ? (
                <>
                  <Link
                    to="/dashboard"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="block px-4 py-3 bg-cta text-white font-semibold rounded-xl text-center cursor-pointer hover:opacity-90 transition-all duration-200"
                  >
                    Dashboard
                  </Link>
                  <button
                    onClick={() => { handleSignOut(); setIsMobileMenuOpen(false); }}
                    className="block w-full px-4 py-3 text-text font-medium rounded-xl text-center hover:bg-primary/5 transition-colors duration-200 cursor-pointer"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="block px-4 py-3 bg-cta text-white font-semibold rounded-xl text-center cursor-pointer hover:opacity-90 transition-all duration-200"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}

export default Navigation;
