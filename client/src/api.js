const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export async function analyze(payload) {
  const response = await fetch(`${API_BASE}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const body = await response.json().catch(() => ({ success: false, error: { message: 'Server returned invalid JSON' } }))
  if (!response.ok || body.success === false) throw new Error(body.error?.message || 'Analysis failed')
  return body
}

export async function health() {
  const response = await fetch(`${API_BASE}/api/health`)
  if (!response.ok) throw new Error('API is unavailable')
  return response.json()
}
