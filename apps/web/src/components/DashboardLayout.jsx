import { useState } from 'react';
import { Link, useLocation, Outlet } from 'react-router-dom';
import { useAuth0 } from '@auth0/auth0-react';
import {
  HomeIcon,
  DocumentChartBarIcon,
  LinkIcon,
  ChatBubbleLeftRightIcon,
  ClockIcon,
  ChevronDoubleLeftIcon,
  ChevronDoubleRightIcon,
  ArrowRightOnRectangleIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Bars3Icon,
  XMarkIcon
} from '@heroicons/react/24/outline';

export default function DashboardLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const location = useLocation();
  const { logout, user } = useAuth0();

  const navItems = [
    { path: '/dashboard', label: 'Dashboard', icon: HomeIcon },
    { path: '/dashboard/upload', label: 'CSV Upload', icon: DocumentChartBarIcon },
    { path: '/dashboard/url', label: 'URL Check', icon: LinkIcon },
    { path: '/dashboard/text', label: 'Text Check', icon: ChatBubbleLeftRightIcon },
    { path: '/dashboard/chatbot', label: 'AI Chat', icon: SparklesIcon },
    { path: '/dashboard/history', label: 'History', icon: ClockIcon },
  ];

  const handleSignOut = () => {
    setIsProfileOpen(false);
    Object.keys(localStorage)
      .filter(k => k.startsWith('auth0.'))
      .forEach(k => localStorage.removeItem(k));
    logout({ logoutParams: { returnTo: window.location.origin } });
  };

  const handleNavClick = () => {
    setIsSidebarOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-background">
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}
      
      <aside className={`
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'} 
        lg:translate-x-0
        ${isSidebarExpanded ? 'lg:w-64' : 'lg:w-20'}
        fixed lg:relative z-50 
        w-64 h-full
        bg-surface border-r border-sky-100 
        transition-all duration-300 
        flex flex-col 
        shadow-lg lg:shadow-sm
      `}>
        <div className="p-4 border-b border-sky-100 flex items-center justify-between">
          <Link to="/dashboard" className="flex items-center gap-3 cursor-pointer">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <ShieldCheckIcon className="w-6 h-6 text-primary" />
            </div>
            <span className="text-lg font-bold text-text hidden lg:block">CyberSec AI</span>
          </Link>
          <button
            onClick={() => setIsSidebarOpen(false)}
            className="p-2 rounded-lg hover:bg-primary/10 text-text-muted lg:hidden"
            aria-label="Close sidebar"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path;
            const IconComponent = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={handleNavClick}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 cursor-pointer ${
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-text-muted hover:bg-primary/5 hover:text-primary'
                }`}
              >
                <IconComponent className="w-5 h-5 flex-shrink-0" />
                <span className="font-medium hidden lg:block truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-sky-100">
          <div className="relative">
            <button
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-primary/10 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-primary text-white font-semibold flex items-center justify-center overflow-hidden shrink-0">
                {user?.picture ? (
                  <img src={user.picture} alt={user?.name || 'User'} className="w-full h-full object-cover" />
                ) : (
                  <span>{user?.name?.[0]?.toUpperCase() || 'U'}</span>
                )}
              </div>
              <div className="flex-1 text-left hidden lg:block">
                <div className="text-sm font-medium text-text truncate">{user?.name || 'User'}</div>
                <div className="text-xs text-text-muted truncate">{user?.email || 'user@example.com'}</div>
              </div>
            </button>

            {isProfileOpen && (
              <div className="absolute bottom-full left-0 w-full mb-2 bg-surface rounded-xl shadow-xl border border-sky-100 py-2 z-10">
                <button
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-3 px-4 py-2 text-text hover:bg-primary/5 transition-colors cursor-pointer"
                >
                  <ArrowRightOnRectangleIcon className="w-5 h-5" />
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-h-screen w-full">
        <header className="lg:hidden bg-surface border-b border-sky-100 p-4 flex items-center justify-between sticky top-0 z-30">
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="p-2 rounded-lg hover:bg-primary/10 text-text"
            aria-label="Open menu"
          >
            <Bars3Icon className="w-6 h-6" />
          </button>
          <span className="font-bold text-text">CyberSec AI</span>
          <div className="w-10 h-10 rounded-full bg-primary text-white font-semibold flex items-center justify-center overflow-hidden">
            {user?.picture ? (
              <img src={user.picture} alt={user?.name || 'User'} className="w-full h-full object-cover" />
            ) : (
              <span className="text-sm">{user?.name?.[0]?.toUpperCase() || 'U'}</span>
            )}
          </div>
        </header>

        {/* Desktop expand/collapse button */}
        <button
          onClick={() => setIsSidebarExpanded(!isSidebarExpanded)}
          className="hidden lg:flex absolute top-4 -left-3 z-10 p-1 rounded-full bg-surface border border-sky-200 hover:bg-primary/10 transition-colors"
          aria-label="Toggle sidebar"
        >
          {isSidebarExpanded ? (
            <ChevronDoubleLeftIcon className="w-4 h-4 text-text-muted" />
          ) : (
            <ChevronDoubleRightIcon className="w-4 h-4 text-text-muted" />
          )}
        </button>

        <div className="flex-1 p-4 lg:p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
