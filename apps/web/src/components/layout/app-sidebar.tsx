import { Network } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { useLayout } from '@/context/layout-provider'
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarRail } from '@/components/ui/sidebar'
import { sidebarData } from './data/sidebar-data'
import { NavGroup } from './nav-group'
import { NavUser } from './nav-user'
import { TeamSwitcher } from './team-switcher'

export function AppSidebar() {
  const { collapsible, variant } = useLayout()
  const { user, tenant } = useAuthStore((state) => state.auth)
  const teams = [{ name: tenant?.name ?? 'Momken Network Manager', logo: Network, plan: 'WISP Network Workspace' }]
  const displayName = user?.email?.split('@')[0] ?? 'مستخدم'
  return (
    <Sidebar collapsible={collapsible} variant={variant} side='right'>
      <SidebarHeader><TeamSwitcher teams={teams} /></SidebarHeader>
      <SidebarContent>{sidebarData.navGroups.map((group) => <NavGroup key={group.title} {...group} />)}</SidebarContent>
      <SidebarFooter><NavUser user={{ name: displayName, email: user?.email ?? '', avatar: '' }} /></SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
