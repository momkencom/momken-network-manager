import type { ReactNode } from 'react'
import { Network } from 'lucide-react'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'

type PageShellProps = {
  title: string
  description: string
  children: ReactNode
  actions?: ReactNode
  eyebrow?: string
}

export function PageShell({
  title,
  description,
  children,
  actions,
  eyebrow = 'مركز عمليات الشبكة',
}: PageShellProps) {
  return (
    <>
      <Header fixed className='border-b border-border/70 bg-background/90 backdrop-blur-xl'>
        <div className='flex min-w-0 items-center gap-2.5'>
          <span className='flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm'>
            <Network className='size-4' />
          </span>
          <div className='min-w-0'>
            <div className='truncate text-sm font-bold tracking-tight'>Momken Network Manager</div>
            <div className='hidden text-[11px] text-muted-foreground sm:block'>منصة إدارة ومراقبة الشبكات</div>
          </div>
        </div>
        <div className='ms-auto flex items-center gap-1 sm:gap-2'>
          <Search aria-label='البحث والتنقل داخل المنصة' className='w-9 flex-none justify-center px-0 sm:w-48 sm:justify-start sm:px-3 [&>span]:hidden sm:[&>span]:inline' placeholder='ابحث أو انتقل إلى قسم...' />
          <ThemeSwitch />
          <ConfigDrawer />
        </div>
      </Header>
      <Main fluid className='mx-auto w-full max-w-[1600px] space-y-5 px-3 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:space-y-6 sm:px-6 sm:py-7 lg:px-8'>
        <div className='flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between'>
          <div className='min-w-0'>
            <p className='mb-1 text-xs font-semibold tracking-wide text-primary'>{eyebrow}</p>
            <h1 className='text-2xl font-bold tracking-tight sm:text-[28px]'>{title}</h1>
            <p className='mt-1.5 max-w-3xl text-sm leading-6 text-muted-foreground'>{description}</p>
          </div>
          {actions && <div className='flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end [&>button]:min-h-10 [&>button]:flex-1 sm:[&>button]:flex-none'>{actions}</div>}
        </div>
        {children}
      </Main>
    </>
  )
}
