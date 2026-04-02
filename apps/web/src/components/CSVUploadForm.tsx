import { useState, useRef, type FormEvent, type ChangeEvent } from 'react';
import { uploadCSV } from '../services/api';
import {
  CloudArrowUpIcon,
  CheckCircleIcon,
  ArrowUpTrayIcon
} from '@heroicons/react/24/outline';
import ErrorMessage from './ErrorMessage';
import type { UploadResponse } from '../types';

interface FileMetadata {
  name: string;
  sizeBytes: number;
}

interface Props {
  onSuccess?: (result: UploadResponse) => void;
  onError?: (error: Error) => void;
}

const CSVUploadForm: React.FC<Props> = ({ onSuccess }) => {
  const [file, setFile] = useState<File | null>(null);
  const [taskType, setTaskType] = useState('credit_card');
  const [modelType, setModelType] = useState('random_forest');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fileMetadata, setFileMetadata] = useState<FileMetadata | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processFile = (selectedFile: File | undefined) => {
    setError('');
    if (!selectedFile) { setFile(null); setFileMetadata(null); return; }
    if (!selectedFile.name.endsWith('.csv')) {
      setError('Please select a CSV file'); setFile(null); setFileMetadata(null); return;
    }
    if (selectedFile.size > 10 * 1024 * 1024) {
      setError('File size exceeds 10MB limit'); setFile(null); setFileMetadata(null); return;
    }
    setFile(selectedFile);
    setFileMetadata({ name: selectedFile.name, sizeBytes: selectedFile.size });
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!file) { setError('Please select a file'); return; }
    setLoading(true); setError('');
    try {
      const result = await uploadCSV(file, modelType);
      setLoading(false);
      if (onSuccess) onSuccess(result);
      setFile(null); setFileMetadata(null);
      (e.target as HTMLFormElement).reset();
    } catch (err) {
      setLoading(false);
      setError(err instanceof Error ? err.message : 'Failed to upload file');
    }
  };

  const dropzoneClass = isDragging
    ? 'border-primary bg-primary/5'
    : file
    ? 'border-success bg-success/5'
    : 'border-sky-200 hover:border-primary hover:bg-primary/5';

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl mx-auto space-y-6">
      {/* Task Type */}
      <div>
        <label htmlFor="task-type" className="block text-sm font-semibold text-text mb-2">
          Task Type
        </label>
        <select
          id="task-type"
          value={taskType}
          onChange={(e: ChangeEvent<HTMLSelectElement>) => setTaskType(e.target.value)}
          disabled={loading}
          aria-label="Select task type"
          className="block w-full px-4 py-3 border-2 border-sky-200 rounded-xl bg-surface text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-200 cursor-pointer hover:border-primary/50 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <option value="credit_card">Credit Card Fraud</option>
          <option value="sms_email_url">SMS, Email, URL</option>
        </select>
      </div>

      {/* File Drop Zone */}
      <div>
        <label className="block text-sm font-semibold text-text mb-2">
          Select CSV File
        </label>
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
          onDrop={(e) => { e.preventDefault(); setIsDragging(false); processFile(e.dataTransfer.files[0]); }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          aria-label="Upload CSV file - click or drag and drop"
          onKeyDown={(e) => e.key === 'Enter' && fileInputRef.current?.click()}
          className={`relative border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all duration-200 ${dropzoneClass} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2`}
        >
          <input
            ref={fileInputRef}
            id="csv-file"
            type="file"
            accept=".csv"
            onChange={(e: ChangeEvent<HTMLInputElement>) => processFile(e.target.files?.[0])}
            disabled={loading}
            className="hidden"
            aria-label="CSV file input"
          />
          {file ? (
            <div className="flex flex-col items-center gap-3">
              <CheckCircleIcon className="w-12 h-12 text-success" />
              <p className="text-base font-semibold text-text">{fileMetadata?.name}</p>
              <p className="text-sm text-text-muted">{formatFileSize(fileMetadata?.sizeBytes)}</p>
              <p className="text-sm text-success font-medium">Click or drag to replace</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <CloudArrowUpIcon className="w-12 h-12 text-text-muted" />
              <p className="text-base font-semibold text-text">Drop your CSV file here</p>
              <p className="text-sm text-text-muted">or click to browse (max 10MB)</p>
            </div>
          )}
        </div>
      </div>

      {/* Model Type */}
      <div>
        <label htmlFor="model-type" className="block text-sm font-semibold text-text mb-2">
          Model Type
        </label>
        <select
          id="model-type"
          value={modelType}
          onChange={(e: ChangeEvent<HTMLSelectElement>) => setModelType(e.target.value)}
          disabled={loading}
          aria-label="Select model type"
          className="block w-full px-4 py-3 border-2 border-sky-200 rounded-xl bg-surface text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-200 cursor-pointer hover:border-primary/50 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <option value="random_forest">Random Forest</option>
          <option value="xgboost">XGBoost</option>
        </select>
      </div>

      {error && <ErrorMessage message={error} />}

      {/* Submit */}
      <button
        type="submit"
        disabled={!file || loading}
        className="w-full flex items-center justify-center gap-3 px-6 py-4 bg-green-500 text-white font-semibold rounded-xl hover:bg-green-600 hover:shadow-lg hover:scale-[1.02] active:scale-[0.98] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-none transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2 min-h-[56px]"
      >
        {loading ? (
          <>
            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" role="status" aria-label="Processing"></div>
            Processing...
          </>
        ) : (
          <>
            <ArrowUpTrayIcon className="w-5 h-5" />
            Upload and Analyze
          </>
        )}
      </button>
    </form>
  );
};

export default CSVUploadForm;
