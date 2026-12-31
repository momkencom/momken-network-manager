import { Network, Users } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { useLayout } from '@/context/layout-provider'
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarRail } from '@/components/ui/sidebar'
import { sidebarData } from './data/sidebar-data'
import { NavGroup } from './nav-group'
import { NavUser } from './nav-user'

export function AppSidebar() {
  const { collapsible, variant } = useLayout()
  const user = useAuthStore((state) => state.auth.user)
  const displayName = user?.email?.split('@')[0] ?? 'مستخدم'
  const navGroups = user?.role === 'global_admin'
    ? [...sidebarData.navGroups, {
        title: 'إدارة النظام',
        items: [{ title: 'حسابات العملاء', url: '/users', icon: Users }],
      }]
    : sidebarData.navGroups

  return (
    <Sidebar collapsible={collapsible} variant={variant} side='right'>
      <SidebarHeader>
        <div className='flex h-10 items-center gap-2 px-2 text-sm font-semibold'>
          <span className='flex size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground'>
            <Network className='size-4' />
          </span>
          <span className='truncate'>Momken Network Manager</span>
        </div>
      </SidebarHeader>
      <SidebarContent>{navGroups.map((group) => <NavGroup key={group.title} {...group} />)}</SidebarContent>
      <SidebarFooter><NavUser user={{ name: displayName, email: user?.email ?? '', avatar: '' }} /></SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
