import { create } from 'zustand'
import type { AuthResponse, User } from '@/features/network/api'

type AuthSlice = { user: User | null; accessToken: string }
type AuthState = { auth: AuthSlice & { setSession: (session: AuthResponse) => void; reset: () => void } }

export const useAuthStore = create<AuthState>()((set) => ({
  auth: {
    user: null,
    accessToken: '',
    setSession: (session) => set((state) => ({
      auth: { ...state.auth, user: session.user, accessToken: session.accessToken },
    })),
    reset: () => set((state) => ({ auth: { ...state.auth, user: null, accessToken: '' } })),
  },
}))
