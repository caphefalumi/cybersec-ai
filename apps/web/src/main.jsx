import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Auth0Provider } from '@auth0/auth0-react'
import './index.css'
import App from './App.jsx'

// Clear stale Auth0 tokens on app load
const STORAGE_KEYS = Object.keys(localStorage).filter(key => key.startsWith('auth0.'));
if (STORAGE_KEYS.length > 0) {
  const tokenKey = STORAGE_KEYS.find(k => k.includes('access_token') || k.includes('refresh_token'));
  if (tokenKey) {
    try {
      const stored = localStorage.getItem(tokenKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.expiresAt && parsed.expiresAt < Date.now() - 86400000) {
          STORAGE_KEYS.forEach(key => localStorage.removeItem(key));
        }
      }
    } catch {
      STORAGE_KEYS.forEach(key => localStorage.removeItem(key));
    }
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Auth0Provider
      domain="dev-75l0wxta62a4dj3u.us.auth0.com"
      clientId="EwoHPXp65DrpPT6fQeEzvio5TjLPBBjT"
      authorizationParams={{
        redirect_uri: window.location.origin,
        scope: 'openid profile email',
      }}
      cacheLocation="localstorage"
      useRefreshTokens={false}
      onRedirectCallback={() => {
        const keys = Object.keys(localStorage).filter(k => k.startsWith('auth0.'));
        keys.forEach(k => {
          try {
            const val = localStorage.getItem(k);
            if (val) {
              const parsed = JSON.parse(val);
              if (parsed.expiresAt && parsed.expiresAt < Date.now()) {
                localStorage.removeItem(k);
              }
            }
          } catch {}
        });
      }}
    >
      <App />
    </Auth0Provider>
  </StrictMode>,
)
