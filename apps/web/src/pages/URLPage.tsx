import { useState } from "react";
import URLInputForm from "../components/URLInputForm";
import PredictionResult from "../components/PredictionResult";

function URLPage() {
  const [result, setResult] = useState<unknown>(null);

  const handleSuccess = (data: unknown) => {
    setResult(data);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-3xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl md:text-4xl font-bold text-text font-heading">URL Check</h1>
          <p className="text-text-muted mt-1">
            Analyze URLs for phishing attempts and malicious content
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 sm:p-8 md:p-12 shadow-card">
          <URLInputForm onSuccess={handleSuccess} />
        </div>
      </div>

      {result && (
        <div className="max-w-3xl mx-auto mt-8">
          <div className="bg-white rounded-2xl p-5 sm:p-8 md:p-10 shadow-card">
            <PredictionResult
              result={
                result as {
                  label: string;
                  confidence_score: number;
                  url?: string;
                  model_used?: string;
                  elapsed_time?: number;
                  is_uncertain?: boolean;
                  risk_level?: string;
                  risk_indicators?: Record<string, unknown>;
                  top_similar_urls?: Array<{ similar_url: string; URLSimilarityIndex: number }>;
                  suspicious_keywords?: string[];
                  summary_statistics?: Record<string, unknown>;
                }
              }
              type="url"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default URLPage;
