import { create } from 'zustand'
import type { AuthResponse, Tenant, User } from '@/features/network/api'

type AuthSlice = { user: User | null; tenant: Tenant | null; accessToken: string }
type AuthState = { auth: AuthSlice & { setSession: (session: AuthResponse) => void; reset: () => void } }

export const useAuthStore = create<AuthState>()((set) => ({
  auth: {
    user: null,
    tenant: null,
    accessToken: '',
    setSession: (session) => set((state) => ({ auth: { ...state.auth, ...session } })),
    reset: () => set((state) => ({ auth: { ...state.auth, user: null, tenant: null, accessToken: '' } })),
  },
}))
