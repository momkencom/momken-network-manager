import type { ReactNode } from 'react'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'

export function PageShell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <><Header fixed><div className='min-w-0'><div className='text-sm font-semibold'>{title}</div><div className='hidden text-xs text-muted-foreground sm:block'>{description}</div></div><div className='ms-auto flex items-center gap-1'><Search placeholder='تنقل سريع بين الأقسام...'  /><ThemeSwitch /><ConfigDrawer /></div></Header><Main fluid><div className='mb-6'><h1 className='text-2xl font-bold tracking-tight'>{title}</h1><p className='mt-1 text-sm text-muted-foreground'>{description}</p></div>{children}</Main></>
}
