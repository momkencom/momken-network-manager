import { useEffect } from 'react'
import { Outlet, useNavigate } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'
import { LayoutProvider } from '@/context/layout-provider'
import { SearchProvider } from '@/context/search-provider'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { SkipToMain } from '@/components/skip-to-main'

export function AuthenticatedLayout() {
  const token = useAuthStore((state) => state.auth.accessToken)
  const navigate = useNavigate()
  useEffect(() => { if (!token) void navigate({ to: '/sign-in', replace: true }) }, [token, navigate])
  if (!token) return <div className='grid min-h-svh place-items-center text-sm text-muted-foreground'>جارٍ التحقق من الجلسة...</div>
  return (
    <SearchProvider>
      <LayoutProvider>
        <SidebarProvider defaultOpen>
          <SkipToMain />
          <AppSidebar />
          <SidebarInset className={cn('@container/content min-h-svh min-w-0', 'has-data-[layout=fixed]:h-svh', 'peer-data-[variant=inset]:has-data-[layout=fixed]:h-[calc(100svh-(var(--spacing)*4))]')}>
            <Outlet />
          </SidebarInset>
        </SidebarProvider>
      </LayoutProvider>
    </SearchProvider>
  )
}
