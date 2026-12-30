import { Link, useNavigate } from '@tanstack/react-router'
import { ChevronsUpDown, LogOut, Settings, UserRound } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@/components/ui/sidebar'
import { useAuthStore } from '@/stores/auth-store'

export function NavUser({ user }: { user: { name: string; email: string; avatar: string } }) {
  const { isMobile } = useSidebar()
  const navigate = useNavigate()
  const reset = useAuthStore((state) => state.auth.reset)
  const initials = user.name.slice(0, 2).toUpperCase()
  return (
    <SidebarMenu><SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><SidebarMenuButton size='lg' className='data-[state=open]:bg-sidebar-accent'>
          <Avatar className='h-8 w-8 rounded-lg'><AvatarFallback className='rounded-lg'>{initials}</AvatarFallback></Avatar>
          <div className='grid flex-1 text-start text-sm leading-tight'><span className='truncate font-semibold'>{user.name}</span><span className='truncate text-xs text-muted-foreground'>{user.email}</span></div>
          <ChevronsUpDown className='ms-auto size-4' />
        </SidebarMenuButton></DropdownMenuTrigger>
        <DropdownMenuContent className='w-56' side={isMobile ? 'bottom' : 'right'} align='end' sideOffset={4}>
          <DropdownMenuLabel className='font-normal'><div className='grid gap-1'><span className='font-medium'>{user.name}</span><span className='text-xs text-muted-foreground'>{user.email}</span></div></DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild><Link to='/settings'><UserRound /> الملف الشخصي</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to='/settings/appearance'><Settings /> المظهر</Link></DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant='destructive' onClick={() => { reset(); void navigate({ to: '/sign-in', replace: true }) }}><LogOut /> تسجيل الخروج</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem></SidebarMenu>
  )
}
