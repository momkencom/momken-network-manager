import { Network } from 'lucide-react'
export function AuthLayout({ children }: { children: React.ReactNode }) {
  return <main className='grid min-h-svh place-items-center bg-background px-4 py-10'><div className='w-full max-w-md'>
    <div className='mb-7 flex items-center justify-center gap-3'><div className='grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground'><Network className='size-6' /></div><div className='text-start'><div className='text-xl font-bold tracking-tight'>Momken</div><div className='text-[10px] font-semibold tracking-[0.2em] text-muted-foreground'>NETWORK MANAGER</div></div></div>
    {children}
    <p className='mt-6 text-center text-xs text-muted-foreground'>منصة موحّدة لإدارة ومراقبة شبكات مزودي الإنترنت</p>
  </div></main>
}
