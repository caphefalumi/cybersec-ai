import { useState } from "react";
import TextInputForm from "../components/TextInputForm";
import PredictionResult from "../components/PredictionResult";

function TextPage() {
  const [result, setResult] = useState<unknown>(null);

  const handleSuccess = (data: unknown) => {
    setResult(data);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-3xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl md:text-4xl font-bold text-text font-heading">Text Check</h1>
          <p className="text-text-muted mt-1">
            Analyze email and SMS content for phishing attempts using DistilBERT
          </p>
        </div>

        <div className="bg-white rounded-2xl p-8 md:p-12 shadow-card">
          <TextInputForm onSuccess={handleSuccess} />
        </div>
      </div>

      {result && (
        <div className="max-w-3xl mx-auto mt-8">
          <div className="bg-white rounded-2xl p-8 md:p-10 shadow-card">
            <PredictionResult
              result={
                result as {
                  label: string;
                  confidence_score: number;
                  model_used?: string;
                  model_type?: string;
                  elapsed_time?: number;
                  is_uncertain?: boolean;
                  suspicious_keywords?: string[];
                  risk_level?: string;
                  is_phishing?: boolean;
                  confidence?: number;
                }
              }
              type="text"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default TextPage;
