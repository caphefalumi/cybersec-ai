import { useState, useRef } from 'react';
import { uploadCSV } from '../services/api';

function CSVUploadForm({ onSuccess }) {
  const [file, setFile] = useState(null);
  const [taskType, setTaskType] = useState('credit_card');
  const [modelType, setModelType] = useState('random_forest');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fileMetadata, setFileMetadata] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    processFile(selectedFile);
  };

  const processFile = (selectedFile) => {
    setError('');
    
    if (!selectedFile) {
      setFile(null);
      setFileMetadata(null);
      return;
    }

    if (!selectedFile.name.endsWith('.csv')) {
      setError('Please select a CSV file');
      setFile(null);
      setFileMetadata(null);
      return;
    }

    const maxSize = 10 * 1024 * 1024;
    if (selectedFile.size > maxSize) {
      setError('File size exceeds 10MB limit');
      setFile(null);
      setFileMetadata(null);
      return;
    }

    setFile(selectedFile);
    setFileMetadata({
      name: selectedFile.name,
      size: (selectedFile.size / 1024).toFixed(2) + ' KB',
      sizeBytes: selectedFile.size,
    });
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files[0];
    processFile(droppedFile);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!file) {
      setError('Please select a file');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await uploadCSV(file, modelType);
      setLoading(false);
      
      if (onSuccess) {
        onSuccess(result);
      }
      
      setFile(null);
      setFileMetadata(null);
      e.target.reset();
    } catch (err) {
      setLoading(false);
      setError(err.message || 'Failed to upload file');
    }
  };

  const formatFileSize = (bytes) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  const getDropzoneStyles = () => {
    if (isDragging) return 'border-primary bg-cyan-50';
    if (file) return 'border-green-400 bg-green-50';
    return 'border-gray-300 hover:border-primary hover:bg-gray-50';
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl mx-auto">
      <div className="mb-8">
        <label htmlFor="task-type" className="block text-base font-semibold text-gray-800 mb-3">
          Task Type
        </label>
        <select
          id="task-type"
          value={taskType}
          onChange={(e) => setTaskType(e.target.value)}
          disabled={loading}
          className="block w-full px-5 py-4 text-lg border-2 border-gray-200 rounded-xl bg-white text-gray-800 focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/30 transition-all cursor-pointer hover:border-gray-300"
        >
          <option value="credit_card">Credit Card Fraud</option>
          <option value="sms_email_url">SMS, Email, URL</option>
        </select>
      </div>

      <div className="mb-8">
        <label className="block text-base font-semibold text-gray-800 mb-3">
          Select CSV File
        </label>
        
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`relative border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-300 ${getDropzoneStyles()} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2`}
        >
          <input
            ref={fileInputRef}
            id="csv-file"
            type="file"
            accept=".csv"
            onChange={handleFileChange}
            disabled={loading}
            className="hidden"
          />
          
          {file ? (
            <div className="flex flex-col items-center gap-4">
              <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center">
                <svg className="w-10 h-10 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <p className="text-xl font-semibold text-gray-800">{fileMetadata?.name}</p>
                <p className="text-base text-gray-600 mt-2">{formatFileSize(fileMetadata?.sizeBytes)}</p>
              </div>
              <p className="text-base text-green-700 font-medium">Click or drag to replace</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4">
              <div className="w-20 h-20 rounded-full bg-gray-100 flex items-center justify-center">
                <svg className="w-10 h-10 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
              </div>
              <div>
                <p className="text-xl font-semibold text-gray-800">Drop your CSV file here</p>
                <p className="text-base text-gray-600 mt-2">or click to browse (max 10MB)</p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mb-8">
        <label htmlFor="model-type" className="block text-base font-semibold text-gray-800 mb-3">
          Model Type
        </label>
        <select
          id="model-type"
          value={modelType}
          onChange={(e) => setModelType(e.target.value)}
          disabled={loading}
          className="block w-full px-5 py-4 text-lg border-2 border-gray-200 rounded-xl bg-white text-gray-800 focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/30 transition-all cursor-pointer hover:border-gray-300"
        >
          <option value="random_forest">Random Forest</option>
          <option value="xgboost">XGBoost</option>
        </select>
      </div>

      {error && (
        <div className="mb-8 p-5 bg-red-50 border border-red-200 rounded-xl">
          <div className="flex items-center gap-3">
            <svg className="w-6 h-6 text-red-600 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-lg text-red-800 font-medium">{error}</p>
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={!file || loading}
        className="w-full flex items-center justify-center gap-3 px-8 py-5 text-xl bg-primary text-white font-semibold rounded-xl hover:bg-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {loading ? (
          <>
            <svg className="animate-spin w-6 h-6" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            Processing...
          </>
        ) : (
          <>
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            Upload and Analyze
          </>
        )}
      </button>
    </form>
  );
}

export default CSVUploadForm;
