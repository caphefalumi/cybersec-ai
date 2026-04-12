import { useState, useEffect, useRef } from "react";
import { Link, useLocation, Outlet } from "react-router-dom";

const WORKER_URL =
  import.meta.env.VITE_WORKER_URL || "https://cybersec-history-worker.dangduytoan13l.workers.dev";

const resolveAvatarUrl = (picture: string | undefined | null): string | null => {
  if (!picture) return null;
  // New tokens store avatar paths as worker-relative API routes, while older
  // tokens can still carry absolute URLs.
  return picture.startsWith("/api/") ? `${WORKER_URL}${picture}` : picture;
};

// Safe UTF-8 JWT Decoder
import { Base64 } from "js-base64";

const robustJwtDecode = (token: string) => {
  // js-base64 avoids Unicode corruption that can happen with plain atob for
  // non-ASCII payload claims.
  const base64Url = token.split(".")[1];
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(Base64.decode(base64));
};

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
  XMarkIcon,
  CameraIcon,
} from "@heroicons/react/24/outline";
import { uploadProfilePicture } from "../services/api";

interface NavItem {
  path: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const navSections: NavSection[] = [
  {
    title: "Overview",
    items: [{ path: "/dashboard", label: "Dashboard", icon: HomeIcon }],
  },
  {
    title: "Detection Tools",
    items: [
      { path: "/dashboard/url", label: "URL Check", icon: LinkIcon },
      { path: "/dashboard/text", label: "Text Check", icon: ChatBubbleLeftRightIcon },
      { path: "/dashboard/upload", label: "CSV Upload", icon: DocumentChartBarIcon },
    ],
  },
  {
    title: "Intelligence",
    items: [{ path: "/dashboard/chatbot", label: "AI Chat", icon: SparklesIcon }],
  },
  {
    title: "Reports",
    items: [{ path: "/dashboard/history", label: "History", icon: ClockIcon }],
  },
];

export default function DashboardLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [profilePicture, setProfilePicture] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const location = useLocation();

  const token = sessionStorage.getItem("google_jwt");
  let user: any = null;
  if (token) {
    try {
      user = robustJwtDecode(token);
    } catch (e) {
      console.error("Failed to decode JWT", e);
    }
  }

  useEffect(() => {
    // Always resolve from JWT picture (which is now always the R2 /api/ path)
    const resolved = resolveAvatarUrl(user?.picture);
    if (resolved) {
      setProfilePicture(resolved);
    }
  }, [user?.picture]);

  const handleProfilePictureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      alert("File too large. Maximum size is 2MB.");
      return;
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowedTypes.includes(file.type)) {
      alert("Invalid file type. Allowed: JPEG, PNG, WebP, GIF");
      return;
    }

    setIsUploading(true);
    try {
      if (!token) throw new Error("Not authenticated");
      const result = await uploadProfilePicture(file, token);

      // Update JWT token if provided
      if (result.token) {
        sessionStorage.setItem("google_jwt", result.token);
      }

      const fullUrl = `${import.meta.env.VITE_WORKER_URL || "https://cybersec-history-worker.dangduytoan13l.workers.dev"}${result.avatarUrl}`;
      setProfilePicture(fullUrl);

      // Other screens read avatar from decoded token on mount, so reload keeps
      // avatar state consistent without a shared auth store.
      // Force page reload to update all components with new JWT
      window.location.reload();
    } catch (error) {
      console.error("Failed to upload profile picture:", error);
      alert("Failed to upload profile picture. Please try again.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSignOut = () => {
    setIsProfileOpen(false);
    sessionStorage.removeItem("google_jwt");
    Object.keys(localStorage)
      .filter(
        (k) =>
          k.startsWith("auth0.") || k === "cybersec_avatar_url" || k === "cybersec_google_avatar",
      )
      .forEach((k) => localStorage.removeItem(k));
    window.location.href = "/login";
  };

  const handleNavClick = () => {
    setIsSidebarOpen(false);
  };

  const truncateEmail = (email: string) => {
    const maxChars = 10;
    return email.length > maxChars ? `${email.slice(0, maxChars)}...` : email;
  };

  return (
    <div className="h-screen flex bg-background overflow-hidden">
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      <aside
        className={`
        ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"} 
        lg:translate-x-0
        ${isSidebarExpanded ? "lg:w-64" : "lg:w-20"}
        fixed lg:sticky top-0 z-50 
        w-64 h-screen
        bg-surface border-r border-sky-100 
        transition-all duration-300 
        flex flex-col 
        shadow-lg lg:shadow-sm
      `}
      >
        <div className="p-4 border-b border-sky-100 flex items-center justify-between">
          <Link to="/dashboard" className="flex items-center gap-3 cursor-pointer">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <ShieldCheckIcon className="w-6 h-6 text-primary" />
            </div>
            <span className="text-lg font-bold text-text hidden lg:block">CyberSec AI</span>
          </Link>
          <button
            onClick={() => setIsSidebarOpen(false)}
            className="p-2 rounded-lg hover:bg-primary/10 text-text lg:hidden min-h-11 min-w-11 flex items-center justify-center"
            aria-label="Close sidebar"
          >
            <XMarkIcon className="w-6 h-6" />
          </button>
        </div>

        <nav className="flex-1 p-4">
          {navSections.map((section, sectionIndex) => (
            <div key={section.title} className={sectionIndex > 0 ? "mt-6" : ""}>
              <div className={`px-4 mb-2 ${isSidebarExpanded ? "block" : "block lg:hidden"}`}>
                <span className="text-xs uppercase tracking-wide font-semibold text-text-muted/60">
                  {section.title}
                </span>
              </div>
              <div className="space-y-1">
                {section.items.map((item) => {
                  const isActive = location.pathname === item.path;
                  const IconComponent = item.icon;
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={handleNavClick}
                      className={`group flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 cursor-pointer ${
                        isSidebarExpanded ? "lg:justify-start" : "lg:justify-center lg:px-2"
                      } ${
                        isActive
                          ? "bg-primary/10 text-primary shadow-sm"
                          : "text-text-muted hover:bg-primary/5 hover:text-primary hover:translate-x-1"
                      }`}
                    >
                      <IconComponent
                        className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                          isActive ? "scale-110" : "group-hover:scale-105"
                        }`}
                      />
                      <span
                        className={`font-medium truncate ${isSidebarExpanded ? "block" : "block lg:hidden"}`}
                      >
                        {item.label}
                      </span>
                      {isActive && (
                        <div
                          className={`ml-auto w-1.5 h-1.5 rounded-full bg-primary animate-pulse ${isSidebarExpanded ? "block" : "block lg:hidden"}`}
                        />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="px-4 py-3 mx-4 mb-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></div>
            <span className="text-xs font-medium text-emerald-400">All Systems Operational</span>
          </div>
        </div>

        <div className="p-4 border-t border-sky-100">
          <div className="relative">
            <button
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-primary/5 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-primary text-white font-semibold flex items-center justify-center overflow-hidden shrink-0">
                {isUploading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : profilePicture ? (
                  <img
                    src={profilePicture}
                    alt={user?.name || "User"}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{user?.name?.[0]?.toUpperCase() || "U"}</span>
                )}
              </div>
              <div
                className={`flex-1 text-left ${isSidebarExpanded ? "block" : "block lg:hidden"}`}
              >
                <div className="text-sm font-medium text-text truncate">{user?.name || "User"}</div>
                <div className="text-xs text-text-muted truncate">
                  {truncateEmail(user?.email || "guest@example.com")}
                </div>
              </div>
            </button>

            {isProfileOpen && (
              <div className="absolute bottom-full left-0 w-full mb-2 bg-surface rounded-xl shadow-xl border border-sky-100 py-2 z-10">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleProfilePictureUpload}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center gap-3 px-4 py-2 text-text hover:bg-primary/5 transition-colors cursor-pointer"
                >
                  <CameraIcon className="w-5 h-5" />
                  {profilePicture ? "Change Photo" : "Upload Photo"}
                </button>
                <div className="border-t border-sky-100 my-1" />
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

      <main className="flex-1 flex flex-col min-h-0 w-full overflow-hidden">
        <header className="lg:hidden bg-surface border-b border-sky-100 p-4 flex items-center justify-between sticky top-0 z-30">
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="p-2 rounded-lg hover:bg-primary/10 text-text min-h-11 min-w-11 flex items-center justify-center"
            aria-label="Open menu"
          >
            <Bars3Icon className="w-6 h-6" />
          </button>
          <span className="font-bold text-text">CyberSec AI</span>
          <div className="w-10 h-10 rounded-full bg-primary text-white font-semibold flex items-center justify-center overflow-hidden">
            {profilePicture ? (
              <img
                src={profilePicture}
                alt={user?.name || "User"}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-sm">{user?.name?.[0]?.toUpperCase() || "U"}</span>
            )}
          </div>
        </header>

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

        <div id="main-content" className="flex-1 min-h-0 overflow-y-auto p-4 lg:p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
