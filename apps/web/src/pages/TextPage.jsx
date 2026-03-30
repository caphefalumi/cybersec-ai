import { useState, useEffect } from 'react';
import TextInputForm from '../components/TextInputForm';
import PredictionResult from '../components/PredictionResult';

function TextPage() {
  const [result, setResult] = useState(null);
  const [initialType, setInitialType] = useState('email');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const type = params.get('type');
    if (type === 'sms' || type === 'email') {
      setInitialType(type);
    }
  }, []);

  const handleSuccess = (data) => {
    setResult(data);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-3xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl md:text-4xl font-bold text-text font-heading">
            Text Check
          </h1>
          <p className="text-text-muted mt-1">
            Detect phishing in SMS messages and emails
          </p>
        </div>
        
        <div className="bg-white rounded-2xl p-8 md:p-12 shadow-card">
          <TextInputForm onSuccess={handleSuccess} initialInputType={initialType} />
        </div>
      </div>
      
      {result && (
        <div className="max-w-3xl mx-auto mt-8">
          <div className="bg-white rounded-2xl p-8 md:p-10 shadow-card">
            <PredictionResult result={result} type="text" />
          </div>
        </div>
      )}
    </div>
  );
}

export default TextPage;
