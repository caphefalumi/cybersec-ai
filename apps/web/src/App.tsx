import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState, type ReactNode } from 'react'
import { jwtDecode } from 'jwt-decode'
import ErrorBoundary from './components/ErrorBoundary'
import LoginPage from './pages/LoginPage'
import DashboardLayout from './components/DashboardLayout'
import HomePage from './pages/HomePage'
import DashboardPage from './pages/DashboardPage'
import UploadPage from './pages/UploadPage'
import URLPage from './pages/URLPage'
import TextPage from './pages/TextPage'
import HistoryPage from './pages/HistoryPage'
import ChatbotPage from './pages/ChatbotPage'

interface ProtectedRouteProps {
  children: ReactNode
}

function ProtectedRoute({ children }: ProtectedRouteProps) {
  const [isVerifying, setIsVerifying] = useState(true)
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  useEffect(() => {
    const token = sessionStorage.getItem('google_jwt')
    if (!token) {
      setIsAuthenticated(false)
      setIsVerifying(false)
      return
    }
    try {
      const decoded: any = jwtDecode(token)
      if (decoded && typeof decoded === 'object' && decoded.exp) {
        if (decoded.exp * 1000 > Date.now()) {
          setIsAuthenticated(true)
        } else {
          sessionStorage.removeItem('google_jwt')
        }
      } else {
        sessionStorage.removeItem('google_jwt')
      }
    } catch {
      sessionStorage.removeItem('google_jwt')
    }
    setIsVerifying(false)
  }, [])

  if (isVerifying) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" role="status" aria-label="Loading"></div>
          <p className="text-text-muted">Loading...</p>
        </div>
      </div>
    )
  }

  if (isAuthenticated === false) {
    return <Navigate to="/login" replace />
  }

  return <>{children}</>
}

function App() {
  return (
    <ErrorBoundary>
      <Router>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<HomePage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="upload" element={<UploadPage />} />
            <Route path="url" element={<URLPage />} />
            <Route path="text" element={<TextPage />} />
            <Route path="history" element={<HistoryPage />} />
            <Route path="chatbot" element={<ChatbotPage />} />
          </Route>
        </Routes>
      </Router>
    </ErrorBoundary>
  )
}

export default App