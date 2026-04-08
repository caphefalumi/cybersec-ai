import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
import { ShieldCheckIcon, ExclamationCircleIcon } from "@heroicons/react/24/outline";

export default function LoginPage() {
  const navigate = useNavigate();
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  useEffect(() => {
    const token = sessionStorage.getItem("google_jwt");
    if (token) {
      navigate("/dashboard", { replace: true });
    }
  }, [navigate]);

  const handleLoginSuccess = async (credentialResponse: any) => {
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      if (credentialResponse.credential) {
        const res = await fetch(
          `${import.meta.env.VITE_WORKER_URL || "https://cybersec-history-worker.dangduytoan13l.workers.dev"}/api/auth/google`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: credentialResponse.credential }),
          },
        );

        if (res.ok) {
          const data = await res.json();
          if (data.token) {
            sessionStorage.setItem("google_jwt", data.token);
          } else {
            sessionStorage.setItem("google_jwt", credentialResponse.credential);
          }
          if (data.user?.avatar_url) {
            localStorage.setItem("cybersec_avatar_url", data.user.avatar_url);
          }
          window.location.href = "/dashboard";
        } else {
          setLoginError("Authentication verification failed.");
          setIsLoggingIn(false);
        }
      }
    } catch {
      setLoginError("Authentication failed. Please try again.");
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      <div className="hidden lg:flex lg:w-1/2 bg-primary p-12 flex-col justify-between relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
            backgroundSize: "32px 32px",
          }}
        />
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-10">
            <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center">
              <ShieldCheckIcon className="w-7 h-7 text-white" />
            </div>
            <span className="text-2xl font-bold text-white">CyberSec AI</span>
          </div>
          <p className="text-white/80 font-bold text-4xl mb-4 leading-tight">
            Detect fraud, phishing, and threats in real-time with our advanced ML models.
          </p>
        </div>
        <div className="relative z-10 grid grid-cols-2 gap-4">
          {[
            { value: "99.2%", label: "Detection Accuracy" },
            { value: "Real-time", label: "Analysis Speed" },
            { value: "24/7", label: "Availability" },
            { value: "50K+", label: "URLs Analyzed" },
          ].map((stat) => (
            <div key={stat.label} className="bg-white/10 rounded-xl p-4">
              <div className="text-2xl font-bold text-white mb-1">{stat.value}</div>
              <div className="text-white/70 text-sm">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8 bg-background">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <ShieldCheckIcon className="w-6 h-6 text-primary" />
            </div>
            <span className="text-xl font-bold text-text">CyberSec AI</span>
          </div>

          <h2 className="text-3xl font-bold text-text mb-2">Welcome back</h2>
          <p className="text-text-muted mb-8">Sign in to access your security dashboard</p>

          {loginError && (
            <div
              className="mb-6 p-4 bg-red-50 border border-danger/20 rounded-xl flex items-start gap-3"
              role="alert"
            >
              <ExclamationCircleIcon className="w-5 h-5 text-danger shrink-0 mt-0.5" />
              <div>
                <p className="text-danger text-sm font-medium">{loginError}</p>
              </div>
            </div>
          )}

          <div className="w-full flex items-center justify-center">
            {isLoggingIn ? (
              <div className="flex items-center gap-3 px-6 py-4">
                <div
                  className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin"
                  role="status"
                  aria-label="Signing in"
                ></div>
                <span>Signing in...</span>
              </div>
            ) : (
              <GoogleLogin
                onSuccess={handleLoginSuccess}
                onError={() => setLoginError("Google Login Failed")}
                useOneTap
                shape="pill"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
