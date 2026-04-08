import { Link } from "react-router-dom";

const WORKER_URL =
  import.meta.env.VITE_WORKER_URL || "https://cybersec-history-worker.dangduytoan13l.workers.dev";

// Safe UTF-8 JWT Decoder
import { Base64 } from "js-base64";

const robustJwtDecode = (token: string) => {
  const base64Url = token.split(".")[1];
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(Base64.decode(base64));
};

export default function DashboardPage() {
  const token = sessionStorage.getItem("google_jwt");
  let user: any = null;
  if (token) {
    try {
      user = robustJwtDecode(token);
    } catch (e) {
      console.error("Failed to decode JWT", e);
    }
  }

  // Resolve avatar: relative paths from R2 need the worker base URL prepended
  const avatarSrc = user?.picture
    ? user.picture.startsWith("/api/")
      ? `${WORKER_URL}${user.picture}`
      : user.picture
    : null;

  const features = [
    {
      title: "URL Check",
      description: "Analyze URLs for phishing attempts",
      icon: "M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1",
      gradient: "from-rose-500 via-red-500 to-orange-500",
      shadow: "shadow-rose-500/25",
      path: "/dashboard/url",
    },
    {
      title: "Text Check",
      description: "Detect phishing in SMS & emails",
      icon: "M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z",
      gradient: "from-emerald-500 via-green-500 to-teal-500",
      shadow: "shadow-emerald-500/25",
      path: "/dashboard/text",
    },
    {
      title: "AI Chat",
      description: "Security intelligence assistant",
      icon: "M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z",
      gradient: "from-violet-500 via-purple-500 to-fuchsia-500",
      shadow: "shadow-violet-500/25",
      path: "/dashboard/chatbot",
    },
    {
      title: "CSV Upload",
      description: "Batch analysis for multiple transactions",
      icon: "M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z",
      gradient: "from-cyan-500 via-cyan-600 to-blue-600",
      shadow: "shadow-cyan-500/25",
      path: "/dashboard/upload",
    },
  ];

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  };

  return (
    <div className="space-y-6 md:space-y-8">
      <div className="relative overflow-hidden rounded-2xl md:rounded-3xl bg-gradient-to-br from-white via-slate-50 to-white p-6 md:p-8 md:p-10 border border-slate-200 shadow-lg">
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute -top-20 md:-top-40 -right-20 md:-right-40 w-40 md:w-80 h-40 md:h-80 bg-cyan-500/5 rounded-full blur-2xl md:blur-3xl" />
          <div className="absolute -bottom-20 md:-bottom-40 -left-20 md:-left-40 w-40 md:w-80 h-40 md:h-80 bg-blue-500/5 rounded-full blur-2xl md:blur-3xl" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] md:w-[600px] h-[300px] md:h-[600px] bg-gradient-to-br from-cyan-500/3 to-blue-500/3 rounded-full blur-2xl md:blur-3xl" />
        </div>

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 md:gap-4">
          <div>
            <p className="text-cyan-600 font-medium mb-1 text-xs md:text-sm tracking-wide uppercase">
              {getGreeting()}
            </p>
            <h1 className="text-xl md:text-2xl lg:text-4xl font-bold text-slate-900">
              Welcome back, {user?.name?.split(" ")[0] || "User"}
            </h1>
            <p className="text-slate-500 mt-1 md:mt-2 text-sm md:text-lg">
              Here's your security overview
            </p>
          </div>

          <div className="flex items-center gap-2 md:gap-3 bg-slate-100/80 backdrop-blur-md rounded-xl md:rounded-2xl p-2 md:p-2 pr-3 md:pr-4 border border-slate-200">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={user.name || "User"}
                className="w-8 md:w-10 h-8 md:h-10 rounded-lg md:rounded-xl object-cover ring-2 ring-cyan-500/50"
              />
            ) : (
              <div className="w-8 md:w-10 h-8 md:h-10 rounded-lg md:rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center">
                <span className="text-white font-semibold text-xs md:text-sm">
                  {user?.name?.charAt(0) || "U"}
                </span>
              </div>
            )}
            <div className="hidden sm:block">
              <p className="text-slate-900 font-medium text-xs md:text-sm">
                {user?.name || "User"}
              </p>
              <p className="text-slate-500 text-[10px] md:text-xs capitalize">
                {user?.email?.split("@")[0] || "User"}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-4 md:mb-6">
          <h2 className="text-lg md:text-xl font-bold text-slate-900 font-heading">
            Quick Actions
          </h2>
          <Link
            to="/dashboard/history"
            className="text-xs md:text-sm font-medium text-cyan-600 hover:text-cyan-700 flex items-center gap-1 transition-colors"
          >
            <span className="hidden sm:inline">View all</span>
            <svg
              className="w-3 md:w-4 h-3 md:h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
          {features.map((feature, index) => (
            <Link
              key={feature.title}
              to={feature.path}
              className="group relative bg-white rounded-xl md:rounded-2xl p-4 md:p-6 border border-slate-100 hover:border-slate-200 transition-all duration-200 hover:-translate-y-1 overflow-hidden cursor-pointer"
              style={{
                animationDelay: `${index * 100}ms`,
                boxShadow: "var(--shadow-card)",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.boxShadow = "var(--shadow-card-hover)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.boxShadow = "var(--shadow-card)";
              }}
            >
              <div
                className={`absolute inset-0 bg-gradient-to-br ${feature.gradient} opacity-0 group-hover:opacity-20 transition-opacity duration-500`}
              />
              <div className="absolute inset-0 bg-gradient-to-b from-white/70 via-white/45 to-white/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
              <div
                className={`absolute top-0 left-0 h-1 w-0 bg-gradient-to-r ${feature.gradient} group-hover:w-full transition-all duration-500`}
              />

              <div className="relative z-10">
                <div
                  className={`w-10 md:w-14 h-10 md:h-14 rounded-xl md:rounded-2xl bg-gradient-to-br ${feature.gradient} flex items-center justify-center mb-3 md:mb-5 shadow-lg ring-2 ring-white/80 group-hover:scale-110 group-hover:rotate-3 transition-all duration-500 ${feature.shadow}`}
                >
                  <svg
                    className="w-5 md:w-7 h-5 md:h-7 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d={feature.icon}
                    />
                  </svg>
                </div>
                <h3 className="font-bold text-slate-900 mb-1 md:mb-2 text-sm md:text-lg group-hover:text-slate-900 transition-colors duration-300">
                  {feature.title}
                </h3>
                <p className="text-xs md:text-sm text-slate-500 group-hover:text-slate-700 transition-colors duration-300 leading-relaxed">
                  {feature.description}
                </p>
              </div>

              <div className="absolute bottom-4 right-4 opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all duration-300">
                <svg
                  className="w-4 md:w-5 h-4 md:h-5 text-slate-700"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M14 5l7 7m0 0l-7 7m7-7H3"
                  />
                </svg>
              </div>
            </Link>
          ))}
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl md:rounded-3xl bg-gradient-to-r from-cyan-600 via-cyan-700 to-blue-800 shadow-xl shadow-cyan-600/20">
        <div className="absolute inset-0 opacity-10">
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
            }}
          />
        </div>

        <div className="absolute -top-10 md:-top-20 -right-10 md:-right-20 w-30 md:w-60 h-30 md:h-60 bg-white/10 rounded-full blur-2xl md:blur-3xl" />
        <div className="absolute -bottom-10 md:-bottom-20 -left-10 md:-left-20 w-30 md:w-60 h-30 md:h-60 bg-cyan-400/10 rounded-full blur-2xl md:blur-3xl" />
      </div>
    </div>
  );
}
