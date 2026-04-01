import { Link } from 'react-router-dom';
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
  SparklesIcon
} from '@heroicons/react/24/outline';

function HomePage() {
  const features = [
    {
      title: 'CSV Upload',
      description: 'Upload CSV files for batch fraud detection analysis across multiple transactions',
      icon: DocumentChartBarIcon,
      path: '/dashboard/upload',
      color: 'primary',
      benefits: ['Batch processing', 'Export results', 'Historical analysis'],
    },
    {
      title: 'URL Check',
      description: 'Analyze URLs for phishing attempts, malicious content, and suspicious patterns',
      icon: LinkIcon,
      path: '/dashboard/url',
      color: 'danger',
      benefits: ['Real-time analysis', 'Risk scoring', 'Detailed report'],
    },
    {
      title: 'Text Check',
      description: 'Detect phishing in SMS messages, emails, and other text-based communications',
      icon: ChatBubbleLeftRightIcon,
      path: '/dashboard/text',
      color: 'success',
      benefits: ['Multi-format support', 'Confidence score', 'Quick verdict'],
    },
  ];

  const colorClasses = {
    primary: {
      bg: 'bg-sky-50',
      text: 'text-primary',
      border: 'border-sky-200',
      hover: 'hover:border-primary hover:shadow-xl hover:-translate-y-1',
      iconBg: 'bg-primary/10',
      iconText: 'text-primary',
    },
    danger: {
      bg: 'bg-red-50',
      text: 'text-danger',
      border: 'border-red-200',
      hover: 'hover:border-danger hover:shadow-xl hover:-translate-y-1',
      iconBg: 'bg-red-100',
      iconText: 'text-red-600',
    },
    success: {
      bg: 'bg-green-50',
      text: 'text-success',
      border: 'border-green-200',
      hover: 'hover:border-success hover:shadow-xl hover:-translate-y-1',
      iconBg: 'bg-green-100',
      iconText: 'text-green-600',
    },
  };

  const stats = [
    { value: '99.2%', label: 'Detection Accuracy', icon: CheckCircleIcon },
    { value: '50K+', label: 'URLs Analyzed', icon: BoltIcon },
    { value: '<1s', label: 'Analysis Speed', icon: CloudArrowUpIcon },
    { value: '24/7', label: 'System Availability', icon: LockClosedIcon },
  ];

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <div className="fixed inset-0 -z-10">
        <div className="absolute inset-0 bg-gradient-to-br from-sky-50 via-white to-blue-50/50" />
        <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-gradient-to-br from-primary/5 to-transparent rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-gradient-to-tr from-secondary/5 to-transparent rounded-full blur-3xl" />
      </div>

      <nav className="fixed top-0 left-0 right-0 z-50 backdrop-blur-xl bg-white/80 border-b border-sky-100/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-18 py-4">
            <div className="flex items-center gap-3">
              <Link to="/" className="flex items-center gap-3 group cursor-pointer">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-lg shadow-primary/25 group-hover:scale-105 transition-transform duration-200">
                  <ShieldCheckIcon className="w-6 h-6 text-white" />
                </div>
                <span className="text-xl font-bold text-text">
                  CyberSec AI
                </span>
              </Link>
            </div>

            <div className="hidden md:flex items-center gap-8">
              <a href="#features" className="text-sm font-medium text-text-muted hover:text-primary transition-colors duration-200">Features</a>
              <a href="#how-it-works" className="text-sm font-medium text-text-muted hover:text-primary transition-colors duration-200">How it Works</a>
              <a href="#stats" className="text-sm font-medium text-text-muted hover:text-primary transition-colors duration-200">Stats</a>
            </div>

            <div className="hidden md:flex items-center gap-4">
              <Link
                to="/login"
                className="px-5 py-2.5 text-text font-semibold hover:text-primary transition-colors duration-200 cursor-pointer"
              >
                Sign In
              </Link>
              <Link
                to="/dashboard/upload"
                className="px-6 py-2.5 bg-gradient-to-r from-primary to-secondary text-white font-semibold rounded-xl hover:opacity-90 transition-all duration-200 shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                Get Started
              </Link>
            </div>
          </div>
        </div>
      </nav>

      <div className="pt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24">
          {/* Hero Section */}
          <div className="text-center mb-20">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-primary/10 to-secondary/10 text-primary text-sm font-semibold mb-8 border border-primary/20">
              <SparklesIcon className="w-4 h-4" />
              AI-Powered Security
            </div>
            
            <h1 className="text-5xl md:text-6xl lg:text-7xl font-bold text-text mb-6 tracking-tight leading-tight">
              <span className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
                Cybersecurity
              </span>
              <br />
              AI Detection System
            </h1>
            
            <p className="text-xl md:text-2xl text-text-muted max-w-3xl mx-auto mb-10 leading-relaxed">
              Advanced machine learning models to detect fraud, phishing attempts, and malicious content in real-time
            </p>

            <div className="flex flex-wrap justify-center gap-4 mb-16">
              <Link
                to="/dashboard/upload"
                className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-primary to-secondary text-white font-semibold rounded-2xl hover:opacity-90 transition-all duration-200 shadow-xl shadow-primary/25 hover:shadow-2xl hover:shadow-primary/30 hover:-translate-y-1 cursor-pointer"
              >
                <ArrowUpTrayIcon className="w-5 h-5" />
                Start Analysis
                <ArrowRightIcon className="w-4 h-4" />
              </Link>
              <Link
                to="/dashboard/url"
                className="inline-flex items-center gap-2 px-8 py-4 bg-white text-text font-semibold rounded-2xl border-2 border-sky-200 hover:border-primary hover:text-primary transition-all duration-200 hover:shadow-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <LinkIcon className="w-5 h-5" />
                Quick URL Check
              </Link>
            </div>

            <div className="flex flex-wrap justify-center items-center gap-8 text-text-muted">
              <div className="flex items-center gap-2">
                <CheckCircleIcon className="w-5 h-5 text-success" />
                <span className="text-sm font-medium">No credit card required</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircleIcon className="w-5 h-5 text-success" />
                <span className="text-sm font-medium">Free to get started</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircleIcon className="w-5 h-5 text-success" />
                <span className="text-sm font-medium">Enterprise-grade security</span>
              </div>
            </div>
          </div>

          {/* Stats Section */}
          <div id="stats" className="mb-24">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
              {stats.map((stat) => {
                const IconComponent = stat.icon;
                return (
                  <div key={stat.label} className="text-center p-6 md:p-8 rounded-2xl bg-white/60 backdrop-blur-sm border border-sky-100/50 shadow-lg shadow-sky-100/50">
                    <div className="w-12 h-12 mx-auto mb-4 rounded-xl bg-gradient-to-br from-primary/10 to-secondary/10 flex items-center justify-center">
                      <IconComponent className="w-6 h-6 text-primary" />
                    </div>
                    <div className="text-3xl md:text-4xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">{stat.value}</div>
                    <div className="text-sm text-text-muted mt-1 font-medium">{stat.label}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div id="features" className="mb-24">
            <div className="text-center mb-12">
              <h2 className="text-3xl md:text-4xl font-bold text-text mb-4">
                Powerful Detection Tools
              </h2>
              <p className="text-xl text-text-muted max-w-2xl mx-auto">
                Choose from multiple detection methods tailored to your security needs
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
              {features.map((feature) => {
                const colors = colorClasses[feature.color];
                const IconComponent = feature.icon;
                return (
                  <Link
                    key={feature.path}
                    to={feature.path}
                    className={`group p-8 rounded-2xl bg-white border-2 ${colors.border} ${colors.hover} transition-all duration-300 cursor-pointer shadow-lg hover:bg-gradient-to-br hover:from-white hover:to-sky-50/30`}
                  >
                    <div className={`w-16 h-16 rounded-2xl ${colors.iconBg} ${colors.iconText} flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300`}>
                      <IconComponent className="w-8 h-8" />
                    </div>
                    <h2 className="text-2xl font-bold text-text mb-3">
                      {feature.title}
                    </h2>
                    <p className="text-text-muted mb-6 leading-relaxed">
                      {feature.description}
                    </p>
                    <ul className="space-y-2">
                      {feature.benefits.map((benefit) => (
                        <li key={benefit} className="flex items-center gap-2 text-sm text-text-muted">
                          <CheckCircleIcon className="w-4 h-4 text-success" />
                          {benefit}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-6 flex items-center gap-2 text-primary font-semibold">
                      <span>Get Started</span>
                      <ArrowRightIcon className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-200" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          <div id="how-it-works" className="mb-24">
            <div className="text-center mb-12">
              <h2 className="text-3xl md:text-4xl font-bold text-text mb-4">
                How It Works
              </h2>
              <p className="text-xl text-text-muted max-w-2xl mx-auto">
                Get started in seconds with our simple three-step process
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {[
                { step: '01', title: 'Choose Detection Type', description: 'Select from CSV upload, URL analysis, or text checking based on your needs' },
                { step: '02', title: 'Input Your Data', description: 'Upload a file, paste a URL, or enter text to analyze for potential threats' },
                { step: '03', title: 'Get Instant Results', description: 'Receive detailed analysis with risk scores and actionable recommendations' },
              ].map((item, index) => (
                <div key={item.step} className="relative">
                  <div className="p-8 rounded-2xl bg-white border border-sky-100 shadow-lg h-full">
                    <div className="text-6xl font-bold text-primary/10 mb-4">{item.step}</div>
                    <h3 className="text-xl font-bold text-text mb-3">{item.title}</h3>
                    <p className="text-text-muted">{item.description}</p>
                  </div>
                  {index < 2 && (
                    <div className="hidden md:block absolute top-1/2 -right-4 transform -translate-y-1/2">
                      <ArrowRightIcon className="w-6 h-6 text-primary/30" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="mb-24">
            <div className="relative rounded-3xl bg-gradient-to-r from-primary to-secondary p-1">
              <div className="absolute inset-0 bg-gradient-to-r from-primary to-secondary rounded-3xl blur-xl opacity-30" />
              <div className="relative rounded-[22px] bg-white p-12 md:p-16 text-center">
                <h2 className="text-3xl md:text-4xl font-bold text-text mb-4">
                  Ready to Secure Your Systems?
                </h2>
                <p className="text-xl text-text-muted mb-8 max-w-2xl mx-auto">
                  Start using our AI-powered detection tools today. It's free to get started.
                </p>
                <div className="flex flex-wrap justify-center gap-4">
                  <Link
                    to="/dashboard/upload"
                    className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-primary to-secondary text-white font-semibold rounded-2xl hover:opacity-90 transition-all duration-200 shadow-lg shadow-primary/25 cursor-pointer"
                  >
                    Start Free Analysis
                    <ArrowRightIcon className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 px-8 py-4 bg-sky-50 text-primary font-semibold rounded-2xl hover:bg-sky-100 transition-all duration-200 cursor-pointer"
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-2">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
                  <ShieldCheckIcon className="w-5 h-5 text-white" />
                </div>
                <span className="text-lg font-bold text-text">CyberSec AI</span>
              </div>
              <p className="text-text-muted max-w-md">
                Advanced AI-powered cybersecurity detection system helping businesses stay protected against modern threats.
              </p>
            </div>
            <div>
              <h4 className="font-semibold text-text mb-4">Product</h4>
              <ul className="space-y-2">
                <li><Link to="/dashboard/upload" className="text-text-muted hover:text-primary transition-colors">CSV Upload</Link></li>
                <li><Link to="/dashboard/url" className="text-text-muted hover:text-primary transition-colors">URL Check</Link></li>
                <li><Link to="/dashboard/text" className="text-text-muted hover:text-primary transition-colors">Text Check</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-text mb-4">Company</h4>
              <ul className="space-y-2">
                <li><Link to="/login" className="text-text-muted hover:text-primary transition-colors">Sign In</Link></li>
                <li><Link to="/login" className="text-text-muted hover:text-primary transition-colors">Get Started</Link></li>
              </ul>
            </div>
          </div>
          <div className="mt-12 pt-8 border-t border-sky-100 text-center text-text-muted text-sm">
            <p>© 2026 CyberSec AI. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default HomePage;