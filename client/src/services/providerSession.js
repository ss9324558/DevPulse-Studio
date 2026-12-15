// Accessing sessionStorage itself can throw when storage is blocked. A missing
// session must still allow local tools and the default demonstration analysis.
export function readProviderSession() {
  try {
    return {
      provider: sessionStorage.getItem('devpulse.provider'),
      key: sessionStorage.getItem('devpulse.key'),
      available: true,
    }
  } catch {
    return { provider: null, key: null, available: false }
  }
}

export function saveProviderSession(provider, key) {
  if (key) sessionStorage.setItem('devpulse.key', key)
  else sessionStorage.removeItem('devpulse.key')
  sessionStorage.setItem('devpulse.provider', provider)
}
