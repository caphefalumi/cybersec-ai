import { useState, useEffect } from 'react'
import { getPredictions, deletePrediction } from '../services/api'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'

type HistoryRow = {
  id: string
  input_type: 'url' | 'text' | 'csv' | string
  model_used?: string
  timestamp?: string
  created_at?: string
  result_summary?: Record<string, unknown> | string | null
  metadata?: Record<string, unknown> | string | null
}

function safeObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }

  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      return {}
    }
  }

  return {}
}

function toNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function toInteger(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null
}

function toStringValue(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function deriveInputValue(item: HistoryRow, summary: Record<string, unknown>): string {
  if (item.input_type === 'url') {
    const url = toStringValue(summary.url)
    return url ?? 'URL not available'
  }

  if (item.input_type === 'text') {
    const text = toStringValue(summary.text) ?? toStringValue(summary.text_preview)
    return text ?? 'Text not available'
  }

  return 'N/A'
}

function deriveRiskLevel(summary: Record<string, unknown>, confidence: number | null, prediction: number | null): string {
  const explicit = toStringValue(summary.risk_level)
  if (explicit) {
    return explicit
  }

  if (prediction === 1) {
    if (confidence !== null) {
      if (confidence >= 0.8) return 'high'
      if (confidence >= 0.6) return 'medium'
      return 'low'
    }
    return 'medium'
  }

  if (prediction === 0) {
    return 'low'
  }

  return 'unknown'
}

function HistoryPage() {
  const [predictions, setPredictions] = useState<HistoryRow[]>([])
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
          const items = Array.isArray(data)
            ? (data as HistoryRow[])
            : Array.isArray(data?.predictions)
            ? (data.predictions as HistoryRow[])
            : []
          setPredictions(items)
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
      setPredictions(predictions.filter((p) => p.id !== id))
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
        {predictions.length === 0 ? (
          <p className="text-text-muted">No predictions yet. Start by analyzing URLs or texts.</p>
        ) : (
          <div className="space-y-4">
            {predictions.map((item) => {
              const summary = safeObject(item.result_summary)
              const metadata = safeObject(item.metadata)

              const label = toStringValue(summary.label) ?? 'Unknown'
              const prediction = toInteger(summary.prediction)
              const confidenceRaw = toNumber(summary.confidence)
              const confidencePct = confidenceRaw !== null ? `${(confidenceRaw * 100).toFixed(1)}%` : 'N/A'
              const riskLevel = deriveRiskLevel(summary, confidenceRaw, prediction)
              const inputValue = deriveInputValue(item, summary)
              let probFraud = toNumber(metadata.prob_fraud)
              let probLegitimate = toNumber(metadata.prob_legitimate)

              if (probFraud === null && confidenceRaw !== null && prediction !== null) {
                probFraud = prediction === 1 ? confidenceRaw : 1 - confidenceRaw
              }

              if (probLegitimate === null && probFraud !== null) {
                probLegitimate = 1 - probFraud
              }

              const createdAt = item.timestamp ?? item.created_at ?? 'Unknown time'

              return (
                <div key={item.id} className="border border-sky-100 rounded-xl p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs uppercase tracking-wide text-text-muted mb-1">
                        {item.input_type.toUpperCase()} · {item.model_used ?? 'Unknown model'}
                      </p>
                      <p className="text-sm text-text break-all">{inputValue}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="text-xs px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-4 text-sm">
                    <div>
                      <p className="text-xs text-text-muted">Label</p>
                      <p className="font-semibold text-text">{label}</p>
                    </div>
                    <div>
                      <p className="text-xs text-text-muted">Confidence</p>
                      <p className="font-semibold text-text">{confidencePct}</p>
                    </div>
                    <div>
                      <p className="text-xs text-text-muted">Risk</p>
                      <p className="font-semibold text-text capitalize">{riskLevel}</p>
                    </div>
                    <div>
                      <p className="text-xs text-text-muted">Prob. Fraud</p>
                      <p className="font-semibold text-text">{probFraud !== null ? probFraud.toFixed(4) : 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-text-muted">Prob. Legit</p>
                      <p className="font-semibold text-text">{probLegitimate !== null ? probLegitimate.toFixed(4) : 'N/A'}</p>
                    </div>
                  </div>

                  <p className="text-xs text-text-muted mt-3">{createdAt}</p>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export default HistoryPage
