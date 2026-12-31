import { Network, Users, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { useAuthStore } from '@/stores/auth-store'
import { useLayout } from '@/context/layout-provider'
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarRail } from '@/components/ui/sidebar'
import { sidebarData } from './data/sidebar-data'
import { NavGroup } from './nav-group'
import { NavUser } from './nav-user'

const roleLabels: Record<string, string> = {
  global_admin: 'مسؤول المنصة',
  client_admin: 'مدير الحساب',
  operator: 'مشغّل',
  viewer: 'مشاهد',
}

export function AppSidebar() {
  const { collapsible, variant } = useLayout()
  const user = useAuthStore((state) => state.auth.user)
  const displayName = user?.email?.split('@')[0] ?? 'مستخدم'
  const navGroups = user?.role === 'global_admin'
    ? [...sidebarData.navGroups, {
        title: 'إدارة المنصة',
        items: [{ title: 'حسابات العملاء', url: '/users', icon: Users }],
      }]
    : sidebarData.navGroups

  return (
    <Sidebar collapsible={collapsible} variant={variant} side='right'>
      <SidebarHeader className='gap-3 border-b border-sidebar-border p-4'>
        <div className='flex min-w-0 items-center gap-3'>
          <span className='flex size-10 shrink-0 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground shadow-sm'>
            <Network className='size-5' />
          </span>
          <div className='min-w-0'>
            <div className='truncate text-sm font-bold tracking-tight'>Momken Network</div>
            <div className='truncate text-xs text-sidebar-foreground/65'>Manager</div>
          </div>
        </div>
        <div className='flex items-center justify-between gap-2 rounded-lg border border-sidebar-border bg-sidebar-accent/40 px-3 py-2'>
          <div className='flex min-w-0 items-center gap-2'>
            <ShieldCheck className='size-4 shrink-0 text-sidebar-foreground/70' />
            <span className='truncate text-xs font-medium'>{roleLabels[user?.role ?? ''] ?? 'حساب الشبكة'}</span>
          </div>
          <Badge variant='outline' className='shrink-0 border-sidebar-border bg-transparent text-[10px]'>نشط</Badge>
        </div>
      </SidebarHeader>
      <SidebarContent className='px-1 py-2'>
        {navGroups.map((group) => <NavGroup key={group.title} {...group} />)}
      </SidebarContent>
      <SidebarFooter className='border-t border-sidebar-border p-2'>
        <NavUser user={{ name: displayName, email: user?.email ?? '', avatar: '' }} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
