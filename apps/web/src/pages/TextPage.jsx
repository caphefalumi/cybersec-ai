import { useState } from 'react';
import TextInputForm from '../components/TextInputForm';
import PredictionResult from '../components/PredictionResult';

function TextPage() {
  const [result, setResult] = useState(null);

  const handleSuccess = (data) => {
    setResult(data);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8">
        <h1 className="text-3xl md:text-4xl font-bold text-text font-heading">
          Text Check
        </h1>
        <p className="text-text-muted mt-1">
          Detect phishing in SMS messages and emails
        </p>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 md:p-8 shadow-card">
          <TextInputForm onSuccess={handleSuccess} />
        </div>
        
        <div>
          {result && (
            <div className="bg-white rounded-2xl p-6 md:p-8 shadow-card">
              <PredictionResult result={result} type="text" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default TextPage;
