import { Link } from 'react-router-dom';

function HomePage() {
  const features = [
    {
      title: 'CSV Upload',
      description: 'Upload CSV files for batch fraud detection analysis across multiple transactions',
      icon: (
        <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ),
      path: '/upload',
      color: 'primary',
    },
    {
      title: 'URL Check',
      description: 'Analyze URLs for phishing attempts, malicious content, and suspicious patterns',
      icon: (
        <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
        </svg>
      ),
      path: '/url',
      color: 'red',
    },
    {
      title: 'Text Check',
      description: 'Detect phishing in SMS messages, emails, and other text-based communications',
      icon: (
        <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
        </svg>
      ),
      path: '/text',
      color: 'green',
    },
  ];

  const colorClasses = {
    primary: {
      bg: 'bg-cyan-50',
      text: 'text-primary',
      border: 'border-cyan-100',
      hover: 'hover:border-primary hover:shadow-card-hover',
    },
    red: {
      bg: 'bg-red-50',
      text: 'text-red-700',
      border: 'border-red-100',
      hover: 'hover:border-red-300 hover:shadow-card-hover',
    },
    green: {
      bg: 'bg-green-50',
      text: 'text-green-700',
      border: 'border-green-100',
      hover: 'hover:border-green-300 hover:shadow-card-hover',
    },
  };

  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center mb-16">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-cyan-50 text-primary text-sm font-medium mb-6">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
            </span>
            AI-Powered Security
          </div>
          
          <h1 className="text-5xl md:text-6xl font-bold text-text mb-6 tracking-tight font-heading">
            <span className="text-primary">Cybersecurity</span> AI
            <br />
            Detection System
          </h1>
          
          <p className="text-xl text-text-muted max-w-2xl mx-auto mb-10">
            Advanced machine learning models to detect fraud, phishing attempts, and malicious content in real-time
          </p>

          <div className="flex flex-wrap justify-center gap-4">
            <Link
              to="/upload"
              className="inline-flex items-center gap-2 px-8 py-4 bg-primary text-white font-semibold rounded-xl hover:bg-cyan-700 transition-all duration-200 hover:shadow-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              Start Analysis
            </Link>
            <Link
              to="/url"
              className="inline-flex items-center gap-2 px-8 py-4 bg-white text-text font-semibold rounded-xl border border-gray-200 hover:border-primary hover:text-primary transition-all duration-200 hover:shadow-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
              </svg>
              Quick URL Check
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {features.map((feature, index) => {
            const colors = colorClasses[feature.color];
            return (
              <Link
                key={feature.path}
                to={feature.path}
                className={`group p-8 rounded-2xl border-2 bg-white ${colors.border} ${colors.hover} transition-all duration-300 hover:-translate-y-1 cursor-pointer shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2`}
              >
                <div className={`w-14 h-14 rounded-xl ${colors.bg} ${colors.text} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300`}>
                  {feature.icon}
                </div>
                <h2 className="text-xl font-semibold text-text mb-2 font-heading">
                  {feature.title}
                </h2>
                <p className="text-text-muted">
                  {feature.description}
                </p>
              </Link>
            );
          })}
        </div>

        <div className="mt-20 grid grid-cols-2 md:grid-cols-4 gap-6">
          {[
            { value: '99.2%', label: 'Detection Accuracy' },
            { value: '50K+', label: 'URLs Analyzed' },
            { value: 'Real-time', label: 'Analysis Speed' },
            { value: '24/7', label: 'System Availability' },
          ].map((stat) => (
            <div key={stat.label} className="text-center p-6 rounded-2xl bg-gray-50 border border-gray-100">
              <div className="text-3xl font-bold text-primary font-heading">{stat.value}</div>
              <div className="text-sm text-text-muted mt-1">{stat.label}</div>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}

export default HomePage;
