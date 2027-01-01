import { useAuthStore } from '@/stores/auth-store'

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

export type UserRole = 'global_admin' | 'client_admin' | 'operator' | 'viewer'
export type User = { id: string; email: string; role: UserRole; status?: 'active' | 'disabled' }
export type CustomerAccount = { id: string; email: string; role: Exclude<UserRole, 'global_admin'>; status: 'active' | 'disabled'; createdAt: string }
export type AuthResponse = { accessToken: string; tokenType: 'Bearer'; expiresIn: number; user: User }
export type Site = { id: string; name: string; slug: string; location?: string | null; status?: string }
export type Connector = { id: string; siteId: string; name: string; kind: string; status: string; certificateRevocationStatus?: 'pending' | 'revoked' | null; certificateExpiresAt?: string | null; lastHeartbeatAt?: string | null; createdAt?: string }
export type Device = { id: string; siteId: string; name: string; vendor: string; model?: string | null; managementProtocol: string; managementAddress?: string | null; status: string; lastSeenAt?: string | null }
export type TelemetrySample = { id: string; metricName: string; metricKind: 'gauge' | 'counter'; value: number; unit: string; labelsJson: string; observedAt: string; receivedAt: string }

export async function apiRequest<T>(path: string, init: RequestInit = {}, authenticated = true): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const token = useAuthStore.getState().auth.accessToken
  if (authenticated && token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers, cache: 'no-store' })
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && authenticated) useAuthStore.getState().auth.reset()
    const message = typeof body === 'object' && body !== null && 'message' in body
      ? (body as { message?: string | string[] }).message
      : undefined
    throw new Error(Array.isArray(message) ? message.join('، ') : message || `تعذر إكمال الطلب (${response.status})`)
  }
  return body as T
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'حدث خطأ غير متوقع'
}
