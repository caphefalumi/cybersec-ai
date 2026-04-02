import { useState } from 'react'
import CSVUploadForm from '../components/CSVUploadForm'
import BarChart from '../components/charts/BarChart'
import PieChart from '../components/charts/PieChart'
import ExportButton from '../components/ExportButton'

function UploadPage() {
  const [result] = useState<unknown>(null)

  const getConfidenceDistribution = () => {
    if (!result) return null
    return null
  }

  const getRiskDistribution = () => {
    if (!result) return null
    return null
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl md:text-4xl font-bold text-text font-heading">
            CSV Upload
          </h1>
          <p className="text-text-muted mt-1">
            Batch fraud detection analysis
          </p>
        </div>
      </div>
      
      <div className="max-w-3xl mx-auto">
        <div className="bg-white rounded-2xl p-8 md:p-12 shadow-card">
          <CSVUploadForm />
        </div>
      </div>
    </div>
  )
}

export default UploadPage