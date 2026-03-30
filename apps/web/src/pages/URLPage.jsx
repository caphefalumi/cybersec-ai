import { useState } from 'react';
import URLInputForm from '../components/URLInputForm';
import PredictionResult from '../components/PredictionResult';

function URLPage() {
  const [result, setResult] = useState(null);

  const handleSuccess = (data) => {
    setResult(data);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-3xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl md:text-4xl font-bold text-text font-heading">
            URL Check
          </h1>
          <p className="text-text-muted mt-1">
            Analyze URLs for phishing attempts and malicious content
          </p>
        </div>
        
        <div className="bg-white rounded-2xl p-8 md:p-12 shadow-card">
          <URLInputForm onSuccess={handleSuccess} />
        </div>
      </div>
      
      {result && (
        <div className="max-w-3xl mx-auto mt-8">
          <div className="bg-white rounded-2xl p-8 md:p-10 shadow-card">
            <PredictionResult result={result} type="url" />
          </div>
        </div>
      )}
    </div>
  );
}

export default URLPage;
