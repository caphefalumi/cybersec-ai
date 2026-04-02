import { useState, useEffect } from 'react'
import { getPredictions, deletePrediction } from '../services/api'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'

function HistoryPage() {
  const [predictions, setPredictions] = useState<unknown[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [filterType, setFilterType] = useState('')

  useEffect(() => {
    let cancelled = false
    
    async function loadData() {
      setLoading(true)
      setError('')
      
      try {
        const data = await getPredictions(page, 20, filterType || null)
        if (!cancelled) {
          setPredictions(data.predictions || [])
          setLoading(false)
        }
      } catch (err) {
        if (!cancelled) {
          setError((err as Error).message || 'Failed to load predictions')
          setLoading(false)
        }
      }
    }
    
    loadData()
    
    return () => { cancelled = true }
  }, [page, filterType])

  const handleDelete = async (id: string) => {
    try {
      await deletePrediction(id)
      setPredictions(predictions.filter(p => (p as { id: string }).id !== id))
    } catch (err) {
      setError((err as Error).message || 'Failed to delete prediction')
    }
  }

  if (loading) return <LoadingSpinner />
  if (error) return <ErrorMessage message={error} />

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8">
        <h1 className="text-3xl md:text-4xl font-bold text-text font-heading">History</h1>
        <p className="text-text-muted mt-1">View your past scan results</p>
      </div>
      <div className="bg-white rounded-2xl p-6 shadow-card">
        <p className="text-text-muted">No predictions yet. Start by analyzing URLs or texts.</p>
      </div>
    </div>
  )
}

export default HistoryPage