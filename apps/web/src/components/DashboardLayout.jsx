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
  SparklesIcon
} from '@heroicons/react/24/outline';

export default function DashboardLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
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
    Object.keys(localStorage)
      .filter(k => k.startsWith('auth0.'))
      .forEach(k => localStorage.removeItem(k));
    logout({ logoutParams: { returnTo: window.location.origin } });
  };

  return (
    <div className="min-h-screen flex bg-background">
      <aside className={`${isSidebarOpen ? 'w-64' : 'w-20'} bg-surface border-r border-sky-100 transition-all duration-200 flex flex-col fixed h-full shadow-sm`}>
        <div className="p-4 border-b border-sky-100 flex items-center justify-between">
          {isSidebarOpen && (
            <Link to="/dashboard" className="flex items-center gap-3 cursor-pointer">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <ShieldCheckIcon className="w-6 h-6 text-primary" />
              </div>
              <span className="text-lg font-bold text-text">CyberSec AI</span>
            </Link>
          )}
          {!isSidebarOpen && (
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mx-auto">
              <ShieldCheckIcon className="w-6 h-6 text-primary" />
            </div>
          )}
          <button
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="p-2 rounded-lg hover:bg-primary/10 text-text-muted transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            aria-label="Toggle sidebar"
          >
            {isSidebarOpen ? (
              <ChevronDoubleLeftIcon className="w-5 h-5" />
            ) : (
              <ChevronDoubleRightIcon className="w-5 h-5" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path;
            const IconComponent = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-text-muted hover:bg-primary/5 hover:text-primary'
                }`}
              >
                <IconComponent className="w-5 h-5 flex-shrink-0" />
                {isSidebarOpen && <span className="font-medium">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-sky-100">
          <div className="relative">
            <button
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-primary/10 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <div className="w-10 h-10 rounded-full bg-primary text-white font-semibold flex items-center justify-center overflow-hidden">
                {user?.picture ? (
                  <img src={user.picture} alt={user?.name || 'User'} className="w-full h-full object-cover" />
                ) : (
                  <span>{user?.name?.[0]?.toUpperCase() || 'U'}</span>
                )}
              </div>
              {isSidebarOpen && (
                <div className="flex-1 text-left">
                  <div className="text-sm font-medium text-text truncate">{user?.name || 'User'}</div>
                  <div className="text-xs text-text-muted truncate">{user?.email || 'user@example.com'}</div>
                </div>
              )}
            </button>

            {isProfileOpen && isSidebarOpen && (
              <div className="absolute bottom-full left-0 w-full mb-2 bg-surface rounded-xl shadow-xl border border-sky-100 py-2">
                <button
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-3 px-4 py-2 text-text hover:bg-primary/5 transition-colors duration-200 cursor-pointer"
                >
                  <ArrowRightOnRectangleIcon className="w-5 h-5" />
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      <main className={`flex-1 ${isSidebarOpen ? 'ml-64' : 'ml-20'} transition-all duration-200 bg-background min-h-screen`}>
        <div className="p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
