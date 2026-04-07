import { useState, useCallback } from "react";
import { ArrowDownTrayIcon } from "@heroicons/react/24/outline";

interface Props {
  data: Record<string, unknown> | Record<string, unknown>[];
  filename?: string;
}

const ExportButton: React.FC<Props> = ({ data, filename = "predictions" }) => {
  const [format, setFormat] = useState("json");

  const triggerDownload = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportAsJSON = useCallback(() => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const timestamp = Date.now();
    triggerDownload(blob, `${filename}_${timestamp}.json`);
  }, [data, filename]);

  const exportAsCSV = useCallback(() => {
    if (!data || (Array.isArray(data) && data.length === 0)) return;
    let csv = "";
    if (Array.isArray(data)) {
      const headers = Object.keys(data[0]);
      csv =
        headers.join(",") +
        "\n" +
        data
          .map((row) =>
            headers
              .map((h) => {
                const v = (row as Record<string, unknown>)[h];
                return typeof v === "object" ? `"${JSON.stringify(v).replace(/"/g, '""')}"` : v;
              })
              .join(","),
          )
          .join("\n");
    } else {
      csv =
        "Key,Value\n" +
        Object.entries(data)
          .map(([k, v]) => `${k},${typeof v === "object" ? JSON.stringify(v) : v}`)
          .join("\n");
    }
    const blob = new Blob([csv], { type: "text/csv" });
    const timestamp = Date.now();
    triggerDownload(blob, `${filename}_${timestamp}.csv`);
  }, [data, filename]);

  return (
    <div className="flex items-center gap-2">
      <select
        value={format}
        onChange={(e) => setFormat(e.target.value)}
        aria-label="Export format"
        className="px-3 py-2 border-2 border-sky-200 rounded-lg bg-surface text-text text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200 cursor-pointer hover:border-primary/50"
      >
        <option value="json">JSON</option>
        <option value="csv">CSV</option>
      </select>
      <button
        onClick={format === "json" ? exportAsJSON : exportAsCSV}
        className="flex items-center gap-2 px-4 py-2 bg-green-500 text-white font-semibold rounded-lg hover:opacity-90 transition-all duration-200 text-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cta focus-visible:ring-offset-2"
      >
        <ArrowDownTrayIcon className="w-4 h-4" />
        Export
      </button>
    </div>
  );
};

export default ExportButton;
