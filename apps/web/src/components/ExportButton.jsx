import { useState } from 'react';

function ExportButton({ data, filename = 'predictions' }) {
  const [format, setFormat] = useState('json');

  const exportAsJSON = () => {
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filename}_${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportAsCSV = () => {
    if (!data || (Array.isArray(data) && data.length === 0)) {
      alert('No data to export');
      return;
    }

    let csvContent = '';
    
    if (Array.isArray(data)) {
      const headers = Object.keys(data[0]);
      csvContent = headers.join(',') + '\n';
      
      data.forEach(row => {
        const values = headers.map(header => {
          const value = row[header];
          if (typeof value === 'object') {
            return JSON.stringify(value).replace(/"/g, '""');
          }
          return value;
        });
        csvContent += values.join(',') + '\n';
      });
    } else {
      csvContent = 'Key,Value\n';
      Object.entries(data).forEach(([key, value]) => {
        const val = typeof value === 'object' ? JSON.stringify(value) : value;
        csvContent += `${key},${val}\n`;
      });
    }

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filename}_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExport = () => {
    if (format === 'json') {
      exportAsJSON();
    } else if (format === 'csv') {
      exportAsCSV();
    }
  };

  return (
    <div className="flex items-center gap-2">
      <select
        value={format}
        onChange={(e) => setFormat(e.target.value)}
        className="px-4 py-2.5 border border-gray-200 rounded-xl bg-white text-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary cursor-pointer transition-colors hover:border-gray-300"
      >
        <option value="json">JSON</option>
        <option value="csv">CSV</option>
      </select>
      
      <button
        onClick={handleExport}
        className="px-5 py-2.5 bg-cta text-white font-semibold rounded-xl hover:bg-green-700 transition-colors text-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cta focus-visible:ring-offset-2"
      >
        Export
      </button>
    </div>
  );
}

export default ExportButton;
