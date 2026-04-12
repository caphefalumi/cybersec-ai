import { useState } from "react";
import { Link } from "react-router-dom";
import {
  DocumentChartBarIcon,
  LinkIcon,
  ChatBubbleLeftRightIcon,
  ArrowUpTrayIcon,
  ShieldCheckIcon,
  CheckCircleIcon,
  ArrowRightIcon,
  BoltIcon,
  LockClosedIcon,
  CloudArrowUpIcon,
  SparklesIcon,
  Bars3Icon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

function HomePage() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const features = [
    {
      title: "CSV Upload",
      description: "Batch fraud detection across multiple transactions",
      icon: DocumentChartBarIcon,
      path: "/dashboard/upload",
      color: "primary",
    },
    {
      title: "URL Check",
      description: "Analyze URLs for phishing and malicious content",
      icon: LinkIcon,
      path: "/dashboard/url",
      color: "danger",
    },
    {
      title: "Text Check",
      description: "Detect phishing in SMS and email messages",
      icon: ChatBubbleLeftRightIcon,
      path: "/dashboard/text",
      color: "success",
    },
  ];

  const stats = [
    { value: "99.2%", label: "Accuracy", icon: CheckCircleIcon },
    { value: "10M+", label: "URLs Analyzed", icon: BoltIcon },
    { value: "<1s", label: "Speed", icon: CloudArrowUpIcon },
    { value: "24/7", label: "Uptime", icon: LockClosedIcon },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-sky-50 via-white to-blue-50/50" />
        <div className="absolute top-0 right-0 w-[500px] h-[500px] md:w-[800px] md:h-[800px] bg-gradient-to-br from-primary/5 to-transparent rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] md:w-[600px] md:h-[600px] bg-gradient-to-tr from-secondary/5 to-transparent rounded-full blur-3xl" />
      </div>

      <nav className="fixed top-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-xl border-b border-sky-100">
        <div className="px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <Link to="/" className="flex items-center gap-2 sm:gap-3">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-lg shadow-primary/25">
                <ShieldCheckIcon className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
              </div>
              <span className="text-base sm:text-lg font-bold text-text">CyberSec AI</span>
            </Link>

            <div className="hidden md:flex items-center gap-6 lg:gap-8">
              <a
                href="#features"
                className="text-sm font-medium text-text-muted hover:text-primary transition-colors"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                className="text-sm font-medium text-text-muted hover:text-primary transition-colors"
              >
                How it Works
              </a>
              <a
                href="#stats"
                className="text-sm font-medium text-text-muted hover:text-primary transition-colors"
              >
                Stats
              </a>
            </div>

            <div className="hidden md:flex items-center gap-3">
              <Link
                to="/login"
                className="px-4 py-2 text-sm font-semibold text-text hover:text-primary transition-colors"
              >
                Sign In
              </Link>
              <Link
                to="/dashboard/upload"
                className="px-5 py-2.5 bg-gradient-to-r from-primary to-secondary text-white text-sm font-semibold rounded-xl hover:opacity-90 transition-all shadow-lg shadow-primary/25 min-h-[44px] flex items-center"
              >
                Get Started
              </Link>
            </div>

            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="md:hidden p-2 rounded-lg hover:bg-primary/10 text-text transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Toggle menu"
            >
              {isMobileMenuOpen ? (
                <XMarkIcon className="w-6 h-6" />
              ) : (
                <Bars3Icon className="w-6 h-6" />
              )}
            </button>
          </div>
        </div>

        {isMobileMenuOpen && (
          <div className="md:hidden border-t border-sky-100 bg-white">
            <div className="px-4 py-4 space-y-3">
              <a
                href="#features"
                onClick={() => setIsMobileMenuOpen(false)}
                className="block px-4 py-3 text-base font-medium text-text-muted hover:text-primary hover:bg-primary/5 rounded-lg transition-colors min-h-[44px]"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                onClick={() => setIsMobileMenuOpen(false)}
                className="block px-4 py-3 text-base font-medium text-text-muted hover:text-primary hover:bg-primary/5 rounded-lg transition-colors min-h-[44px]"
              >
                How it Works
              </a>
              <a
                href="#stats"
                onClick={() => setIsMobileMenuOpen(false)}
                className="block px-4 py-3 text-base font-medium text-text-muted hover:text-primary hover:bg-primary/5 rounded-lg transition-colors min-h-[44px]"
              >
                Stats
              </a>
              <div className="pt-3 border-t border-sky-100 space-y-2">
                <Link
                  to="/login"
                  className="block px-4 py-3 text-center text-base font-semibold text-text hover:bg-sky-50 rounded-lg transition-colors min-h-[44px]"
                >
                  Sign In
                </Link>
                <Link
                  to="/dashboard/upload"
                  className="block px-4 py-3 text-center bg-gradient-to-r from-primary to-secondary text-white text-base font-semibold rounded-xl hover:opacity-90 transition-all shadow-lg min-h-[44px]"
                >
                  Get Started
                </Link>
              </div>
            </div>
          </div>
        )}
      </nav>

      <div className="pt-16">
        <div className="px-4 sm:px-6 lg:px-8 py-8 sm:py-12 md:py-16 lg:py-24 max-w-7xl mx-auto">
          <div className="text-center mb-12 sm:mb-16 md:mb-20">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 sm:px-4 sm:py-2 rounded-full bg-gradient-to-r from-primary/10 to-secondary/10 text-primary text-xs sm:text-sm font-semibold mb-6 sm:mb-8 border border-primary/20">
              <SparklesIcon className="w-3 h-3 sm:w-4 sm:h-4" />
              AI-Powered Security
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl xl:text-7xl font-bold text-text mb-4 sm:mb-6 tracking-tight leading-tight px-2">
              <span className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
                Cybersecurity
              </span>
              <br />
              AI Detection
            </h1>

            <p className="text-base sm:text-lg md:text-xl lg:text-2xl text-text-muted max-w-2xl mx-auto mb-6 sm:mb-8 md:mb-10 leading-relaxed px-4">
              Detect fraud, phishing, and malicious content in real-time
            </p>

            <div className="flex flex-col sm:flex-row justify-center gap-3 sm:gap-4 mb-8 sm:mb-12 md:mb-16 px-4">
              <Link
                to="/dashboard/upload"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 sm:px-8 sm:py-4 bg-gradient-to-r from-primary to-secondary text-white font-semibold rounded-xl sm:rounded-2xl hover:opacity-90 transition-all shadow-xl shadow-primary/25 min-h-[48px] sm:min-h-[56px] text-sm sm:text-base"
              >
                <ArrowUpTrayIcon className="w-5 h-5" />
                Start Analysis
                <ArrowRightIcon className="w-4 h-4" />
              </Link>
              <Link
                to="/dashboard/url"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 sm:px-8 sm:py-4 bg-white text-text font-semibold rounded-xl sm:rounded-2xl border-2 border-sky-200 hover:border-primary hover:text-primary transition-all hover:shadow-lg min-h-[48px] sm:min-h-[56px] text-sm sm:text-base"
              >
                <LinkIcon className="w-5 h-5" />
                Quick URL Check
              </Link>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap justify-center items-center gap-4 sm:gap-6 lg:gap-8 text-text-muted px-4">
              <div className="flex items-center gap-2">
                <CheckCircleIcon className="w-4 h-4 sm:w-5 sm:h-5 text-success flex-shrink-0" />
                <span className="text-xs sm:text-sm font-medium">No credit card</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircleIcon className="w-4 h-4 sm:w-5 sm:h-5 text-success flex-shrink-0" />
                <span className="text-xs sm:text-sm font-medium">Free to start</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircleIcon className="w-4 h-4 sm:w-5 sm:h-5 text-success flex-shrink-0" />
                <span className="text-xs sm:text-sm font-medium">Enterprise security</span>
              </div>
            </div>
          </div>

          <div id="stats" className="mb-12 sm:mb-16 md:mb-24">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 md:gap-6">
              {stats.map((stat) => {
                const IconComponent = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="text-center p-4 sm:p-6 md:p-8 rounded-xl sm:rounded-2xl bg-white/60 backdrop-blur-sm border border-sky-100/50 shadow-lg"
                  >
                    <div className="w-10 h-10 sm:w-12 sm:h-12 mx-auto mb-3 sm:mb-4 rounded-lg sm:rounded-xl bg-gradient-to-br from-primary/10 to-secondary/10 flex items-center justify-center">
                      <IconComponent className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
                    </div>
                    <div className="text-2xl sm:text-3xl md:text-4xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
                      {stat.value}
                    </div>
                    <div className="text-xs sm:text-sm text-text-muted mt-1 font-medium">
                      {stat.label}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div id="features" className="mb-12 sm:mb-16 md:mb-24">
            <div className="text-center mb-8 sm:mb-12">
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-text mb-3 sm:mb-4 px-4">
                Detection Tools
              </h2>
              <p className="text-base sm:text-lg md:text-xl text-text-muted max-w-2xl mx-auto px-4">
                Choose the right tool for your security needs
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 md:gap-8">
              {features.map((feature) => {
                const IconComponent = feature.icon;
                return (
                  <Link
                    key={feature.path}
                    to={feature.path}
                    className="group p-6 sm:p-8 rounded-xl sm:rounded-2xl bg-white border-2 border-sky-100 hover:border-primary hover:shadow-xl transition-all duration-300 min-h-[44px]"
                  >
                    <div className="w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 rounded-xl sm:rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-4 sm:mb-6 group-hover:scale-110 transition-transform">
                      <IconComponent className="w-6 h-6 sm:w-7 sm:h-7 md:w-8 md:h-8" />
                    </div>
                    <h3 className="text-lg sm:text-xl md:text-2xl font-bold text-text mb-2 sm:mb-3">
                      {feature.title}
                    </h3>
                    <p className="text-sm sm:text-base text-text-muted mb-4 sm:mb-6 leading-relaxed">
                      {feature.description}
                    </p>
                    <div className="flex items-center gap-2 text-primary font-semibold text-sm sm:text-base">
                      <span>Get Started</span>
                      <ArrowRightIcon className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          <div id="how-it-works" className="mb-12 sm:mb-16 md:mb-24">
            <div className="text-center mb-8 sm:mb-12">
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent mb-3 sm:mb-4 px-4">
                How It Works
              </h2>
              <p className="text-base sm:text-lg md:text-xl text-text max-w-2xl mx-auto px-4 font-medium">
                Get started in three simple steps
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
              {[
                {
                  step: "01",
                  title: "Choose Type",
                  description: "Select CSV, URL, or text analysis",
                },
                {
                  step: "02",
                  title: "Input Data",
                  description: "Upload file, paste URL, or enter text",
                },
                {
                  step: "03",
                  title: "Get Results",
                  description: "Receive detailed risk analysis instantly",
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="p-6 sm:p-8 rounded-xl sm:rounded-2xl bg-white border border-sky-100 shadow-lg"
                >
                  <div className="text-4xl sm:text-5xl md:text-6xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent mb-3 sm:mb-4">
                    {item.step}
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-text mb-2 sm:mb-3">
                    {item.title}
                  </h3>
                  <p className="text-sm sm:text-base text-text-muted">{item.description}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mb-12 sm:mb-16 md:mb-24">
            <div className="relative rounded-2xl sm:rounded-3xl bg-gradient-to-r from-primary to-secondary p-0.5">
              <div className="relative rounded-[15px] sm:rounded-[22px] bg-white p-8 sm:p-12 md:p-16 text-center">
                <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-text mb-3 sm:mb-4 px-2">
                  Ready to Secure Your Systems?
                </h2>
                <p className="text-base sm:text-lg md:text-xl text-text-muted mb-6 sm:mb-8 max-w-2xl mx-auto px-4">
                  Start using AI-powered detection tools today
                </p>
                <div className="flex flex-col sm:flex-row justify-center gap-3 sm:gap-4 px-4">
                  <Link
                    to="/dashboard/upload"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 sm:px-8 sm:py-4 bg-gradient-to-r from-primary to-secondary text-white font-semibold rounded-xl sm:rounded-2xl hover:opacity-90 transition-all shadow-lg min-h-[48px] text-sm sm:text-base"
                  >
                    Start Free Analysis
                    <ArrowRightIcon className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 sm:px-8 sm:py-4 bg-sky-50 text-primary font-semibold rounded-xl sm:rounded-2xl hover:bg-sky-100 transition-all min-h-[48px] text-sm sm:text-base"
                  >
                    Create Account
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <footer className="bg-white border-t border-sky-100">
        <div className="px-4 sm:px-6 lg:px-8 py-8 sm:py-12 max-w-7xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="sm:col-span-2">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
                  <ShieldCheckIcon className="w-5 h-5 text-white" />
                </div>
                <span className="text-lg font-bold text-text">CyberSec AI</span>
              </div>
              <p className="text-sm sm:text-base text-text-muted max-w-md">
                AI-powered cybersecurity detection helping businesses stay protected
              </p>
            </div>
            <div>
              <h4 className="font-semibold text-text mb-4">Product</h4>
              <ul className="space-y-2">
                <li>
                  <Link
                    to="/dashboard/upload"
                    className="text-sm text-text-muted hover:text-primary transition-colors min-h-[44px] inline-block py-1"
                  >
                    CSV Upload
                  </Link>
                </li>
                <li>
                  <Link
                    to="/dashboard/url"
                    className="text-sm text-text-muted hover:text-primary transition-colors min-h-[44px] inline-block py-1"
                  >
                    URL Check
                  </Link>
                </li>
                <li>
                  <Link
                    to="/dashboard/text"
                    className="text-sm text-text-muted hover:text-primary transition-colors min-h-[44px] inline-block py-1"
                  >
                    Text Check
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-text mb-4">Company</h4>
              <ul className="space-y-2">
                <li>
                  <Link
                    to="/login"
                    className="text-sm text-text-muted hover:text-primary transition-colors min-h-[44px] inline-block py-1"
                  >
                    Sign In
                  </Link>
                </li>
                <li>
                  <Link
                    to="/login"
                    className="text-sm text-text-muted hover:text-primary transition-colors min-h-[44px] inline-block py-1"
                  >
                    Get Started
                  </Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-8 pt-8 border-t border-sky-100 text-center text-text-muted text-xs sm:text-sm">
            <p>© 2026 CyberSec AI. All rights reserved.</p>
          </div>
        </div>
      </footer>

      <div className="h-[env(safe-area-inset-bottom)]" />
    </div>
  );
}

export default HomePage;
