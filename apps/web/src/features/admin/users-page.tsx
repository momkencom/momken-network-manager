import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus, RefreshCw, Search, ShieldCheck, UserRound, UserX, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageShell } from '@/features/network/components/page-shell'
import { apiRequest, errorMessage, type CustomerAccount, type UserRole } from '@/features/network/api'
import { useAuthStore } from '@/stores/auth-store'

type CustomerRole = Exclude<UserRole, 'global_admin'>
const roleLabels: Record<CustomerRole, string> = { client_admin: 'مدير الحساب', operator: 'مشغّل', viewer: 'مشاهد' }

export function UsersPage() {
  const user = useAuthStore((state) => state.auth.user)
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [pendingAccount, setPendingAccount] = useState<CustomerAccount | null>(null)
  const [search, setSearch] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<CustomerRole>('client_admin')
  const accounts = useQuery({ queryKey: ['admin', 'customer-accounts'], queryFn: () => apiRequest<CustomerAccount[]>('/auth/users'), enabled: user?.role === 'global_admin' })
  const rows = useMemo(() => (accounts.data ?? []).filter((account) => account.email.toLowerCase().includes(search.toLowerCase())), [accounts.data, search])
  const createAccount = useMutation({
    mutationFn: () => apiRequest<CustomerAccount>('/auth/users', { method: 'POST', body: JSON.stringify({ email: email.trim(), password, role }) }),
    onSuccess: async () => { setOpen(false); setEmail(''); setPassword(''); setRole('client_admin'); toast.success('تم إنشاء حساب العميل'); await queryClient.invalidateQueries({ queryKey: ['admin', 'customer-accounts'] }) },
    onError: (error) => toast.error(errorMessage(error)),
  })
  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'disabled' }) => apiRequest<CustomerAccount>(`/auth/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: async (_, variables) => { setPendingAccount(null); toast.success(variables.status === 'active' ? 'تم تفعيل الحساب' : 'تم تعطيل الحساب'); await queryClient.invalidateQueries({ queryKey: ['admin', 'customer-accounts'] }) },
    onError: (error) => toast.error(errorMessage(error)),
  })
  function submit(event: FormEvent) { event.preventDefault(); createAccount.mutate() }

  if (user?.role !== 'global_admin') return <PageShell title='غير مصرح' description='هذه الصفحة مخصصة لمسؤول النظام.'><Card><CardContent className='py-10 text-center text-sm text-muted-foreground'>لا تملك صلاحية إدارة حسابات العملاء.</CardContent></Card></PageShell>

  return (
    <PageShell title='حسابات العملاء' description='إنشاء حسابات العملاء وإدارة حالة الوصول. كل حساب مستقل ويمتلك موارده الخاصة.'
      actions={<><Button onClick={() => setOpen(true)}><Plus className='me-2 size-4' /> إنشاء حساب</Button><Button variant='outline' size='icon' aria-label='تحديث الحسابات' onClick={() => void accounts.refetch()} disabled={accounts.isFetching}><RefreshCw className={`size-4 ${accounts.isFetching ? 'animate-spin' : ''}`} /></Button></>}
    >
      <div className='grid gap-3 sm:grid-cols-3'>
        {[{label:'إجمالي الحسابات',value:accounts.data?.length ?? 0},{label:'نشطة',value:(accounts.data ?? []).filter((x) => x.status === 'active').length},{label:'معطّلة',value:(accounts.data ?? []).filter((x) => x.status !== 'active').length}].map((item) => <Card key={item.label}><CardContent className='p-4'><p className='text-xs text-muted-foreground'>{item.label}</p><p className='mt-1 text-2xl font-bold tabular-nums'>{accounts.isLoading ? '—' : item.value}</p></CardContent></Card>)}
      </div>
      <Card>
        <CardHeader className='gap-3 sm:flex-row sm:items-center sm:justify-between'><div><CardTitle className='flex items-center gap-2'><Users className='size-4' /> حسابات المنصة</CardTitle><CardDescription>لا تظهر حسابات مسؤولي النظام ضمن قائمة العملاء.</CardDescription></div><div className='relative w-full sm:max-w-xs'><Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' /><Input aria-label='البحث في الحسابات' placeholder='ابحث بالبريد الإلكتروني...' className='ps-9' value={search} onChange={(e) => setSearch(e.target.value)} /></div></CardHeader>
        <CardContent>
          <div className='grid gap-2 md:hidden'>
            {rows.map((account) => <div key={account.id} className='rounded-lg border p-3'>
              <div className='flex items-start justify-between gap-3'><div className='min-w-0'><p dir='ltr' className='truncate text-start text-sm font-semibold'>{account.email}</p><p className='mt-1 text-xs text-muted-foreground'>{roleLabels[account.role]}</p></div><Badge variant={account.status === 'active' ? 'default' : 'secondary'}>{account.status === 'active' ? 'نشط' : 'معطّل'}</Badge></div>
              <div className='mt-3 flex items-center justify-between gap-2'><span className='text-xs text-muted-foreground'>{new Date(account.createdAt).toLocaleDateString('ar')}</span><Button size='sm' variant='outline' onClick={() => setPendingAccount(account)}>{account.status === 'active' ? <><UserX className='me-2 size-4' /> تعطيل</> : <><ShieldCheck className='me-2 size-4' /> تفعيل</>}</Button></div>
            </div>)}
            {accounts.isLoading && <p className='py-6 text-center text-sm text-muted-foreground'>جارٍ تحميل الحسابات...</p>}
            {!accounts.isLoading && rows.length === 0 && <p className='py-6 text-center text-sm text-muted-foreground'>{search ? 'لا توجد نتائج مطابقة.' : 'لا توجد حسابات عملاء بعد.'}</p>}
          </div>
          <div className='hidden overflow-x-auto md:block'><Table><TableHeader><TableRow><TableHead>الحساب</TableHead><TableHead>الدور</TableHead><TableHead>تاريخ الإنشاء</TableHead><TableHead>الحالة</TableHead><TableHead className='text-end'>الإجراء</TableHead></TableRow></TableHeader><TableBody>
          {rows.map((account) => <TableRow key={account.id}><TableCell><div className='flex items-center gap-2'><span className='flex size-9 items-center justify-center rounded-full bg-muted'><UserRound className='size-4' /></span><div className='min-w-0'><div dir='ltr' className='truncate text-start font-medium'>{account.email}</div><div className='text-xs text-muted-foreground'>حساب عميل مستقل</div></div></div></TableCell><TableCell>{roleLabels[account.role]}</TableCell><TableCell className='whitespace-nowrap text-xs text-muted-foreground'>{new Date(account.createdAt).toLocaleDateString('ar')}</TableCell><TableCell><Badge variant={account.status === 'active' ? 'default' : 'secondary'}>{account.status === 'active' ? 'نشط' : 'معطّل'}</Badge></TableCell><TableCell className='text-end'><Button size='sm' variant='outline' onClick={() => setPendingAccount(account)}><>{account.status === 'active' ? <><UserX className='me-2 size-4' /> تعطيل</> : <><ShieldCheck className='me-2 size-4' /> تفعيل</>}</></Button></TableCell></TableRow>)}
          {accounts.isLoading && <TableRow><TableCell colSpan={5} className='h-24 text-center'><Loader2 className='mx-auto size-5 animate-spin text-muted-foreground' /></TableCell></TableRow>}
          {accounts.error && <TableRow><TableCell colSpan={5} className='h-24 text-center text-destructive'>{errorMessage(accounts.error)}</TableCell></TableRow>}
          {!accounts.isLoading && !accounts.error && rows.length === 0 && <TableRow><TableCell colSpan={5} className='h-28 text-center text-muted-foreground'>{search ? 'لا توجد نتائج مطابقة.' : 'لم يتم إنشاء حسابات عملاء بعد.'}</TableCell></TableRow>}
        </TableBody></Table></div></CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>إنشاء حساب عميل</DialogTitle><DialogDescription>أنشئ بيانات الدخول وحدد الدور الأولي للحساب.</DialogDescription></DialogHeader>
        <form id='create-customer-form' onSubmit={submit} className='grid gap-4'>
          <div className='grid gap-2'><Label htmlFor='customer-email'>البريد الإلكتروني</Label><Input id='customer-email' dir='ltr' type='email' autoComplete='off' required value={email} onChange={(e) => setEmail(e.target.value)} placeholder='customer@example.com' /></div>
          <div className='grid gap-2'><Label htmlFor='customer-password'>كلمة المرور المؤقتة</Label><Input id='customer-password' dir='ltr' type='password' minLength={12} autoComplete='new-password' required value={password} onChange={(e) => setPassword(e.target.value)} placeholder='12 حرفاً على الأقل' /></div>
          <div className='grid gap-2'><Label htmlFor='customer-role'>دور الحساب</Label><Select value={role} onValueChange={(value) => setRole(value as CustomerRole)}><SelectTrigger id='customer-role'><SelectValue placeholder='اختر الدور' /></SelectTrigger><SelectContent><SelectItem value='client_admin'>مدير الحساب</SelectItem><SelectItem value='operator'>مشغّل</SelectItem><SelectItem value='viewer'>مشاهد</SelectItem></SelectContent></Select></div>
        </form>
        <DialogFooter><Button variant='outline' onClick={() => setOpen(false)}>إلغاء</Button><Button type='submit' form='create-customer-form' disabled={createAccount.isPending || !email.trim() || password.length < 12}>{createAccount.isPending ? 'جارٍ الإنشاء...' : 'إنشاء الحساب'}</Button></DialogFooter>
      </DialogContent></Dialog>

      <Dialog open={!!pendingAccount} onOpenChange={(value) => { if (!value) setPendingAccount(null) }}><DialogContent><DialogHeader><DialogTitle>{pendingAccount?.status === 'active' ? 'تعطيل حساب العميل' : 'تفعيل حساب العميل'}</DialogTitle><DialogDescription>{pendingAccount?.status === 'active' ? 'سيُمنع هذا الحساب من تسجيل الدخول واستخدام موارده حتى إعادة تفعيله.' : 'سيتمكن هذا الحساب من تسجيل الدخول واستخدام موارده وفق دوره.'} <strong dir='ltr'>{pendingAccount?.email}</strong></DialogDescription></DialogHeader><DialogFooter><Button variant='outline' onClick={() => setPendingAccount(null)}>إلغاء</Button><Button variant={pendingAccount?.status === 'active' ? 'destructive' : 'default'} disabled={updateStatus.isPending} onClick={() => pendingAccount && updateStatus.mutate({ id: pendingAccount.id, status: pendingAccount.status === 'active' ? 'disabled' : 'active' })}>{updateStatus.isPending ? 'جارٍ التحديث...' : 'تأكيد'}</Button></DialogFooter></DialogContent></Dialog>
    </PageShell>
  )
}
