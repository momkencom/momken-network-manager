import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus, RefreshCw, ShieldCheck, UserRound, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageShell } from '@/features/network/components/page-shell'
import { apiRequest, errorMessage, type CustomerAccount, type UserRole } from '@/features/network/api'
import { useAuthStore } from '@/stores/auth-store'

const roleLabels: Record<Exclude<UserRole, 'global_admin'>, string> = {
  client_admin: 'مدير الحساب',
  operator: 'مشغّل',
  viewer: 'مشاهد',
}

export function UsersPage() {
  const user = useAuthStore((state) => state.auth.user)
  const queryClient = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Exclude<UserRole, 'global_admin'>>('client_admin')

  const accounts = useQuery({
    queryKey: ['admin', 'customer-accounts'],
    queryFn: () => apiRequest<CustomerAccount[]>('/auth/users'),
    enabled: user?.role === 'global_admin',
  })

  const createAccount = useMutation({
    mutationFn: () => apiRequest<CustomerAccount>('/auth/users', {
      method: 'POST',
      body: JSON.stringify({ email, password, role }),
    }),
    onSuccess: async () => {
      setEmail('')
      setPassword('')
      setRole('client_admin')
      toast.success('تم إنشاء حساب العميل')
      await queryClient.invalidateQueries({ queryKey: ['admin', 'customer-accounts'] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'disabled' }) =>
      apiRequest<CustomerAccount>(`/auth/users/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: async (_, variables) => {
      toast.success(variables.status === 'active' ? 'تم تفعيل الحساب' : 'تم تعطيل الحساب')
      await queryClient.invalidateQueries({ queryKey: ['admin', 'customer-accounts'] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  if (user?.role !== 'global_admin') {
    return <PageShell title='غير مصرح' description='هذه الصفحة مخصصة لمسؤول النظام.'>
      <Card><CardContent className='py-8 text-sm text-muted-foreground'>لا تملك صلاحية إدارة حسابات العملاء.</CardContent></Card>
    </PageShell>
  }

  return (
    <PageShell title='حسابات العملاء' description='إنشاء حسابات العملاء وإدارة حالة الوصول إلى حساباتهم المستقلة.'>
      <div className='grid gap-5 xl:grid-cols-[minmax(280px,360px)_1fr]'>
        <Card className='h-fit'>
          <CardHeader>
            <CardTitle className='flex items-center gap-2'><Plus className='size-4' /> إنشاء حساب عميل</CardTitle>
            <CardDescription>كل حساب مستخدم مستقل ويمتلك موارده الخاصة.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className='grid gap-4' onSubmit={(event) => { event.preventDefault(); createAccount.mutate() }}>
              <div className='grid gap-2'>
                <Label htmlFor='customer-email'>البريد الإلكتروني</Label>
                <Input id='customer-email' dir='ltr' type='email' autoComplete='off' required value={email} onChange={(event) => setEmail(event.target.value)} placeholder='customer@example.com' />
              </div>
              <div className='grid gap-2'>
                <Label htmlFor='customer-password'>كلمة المرور المؤقتة</Label>
                <Input id='customer-password' dir='ltr' type='password' minLength={12} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder='12 حرفاً على الأقل' />
              </div>
              <div className='grid gap-2'>
                <Label>دور الحساب</Label>
                <Select value={role} onValueChange={(value) => setRole(value as Exclude<UserRole, 'global_admin'>)}>
                  <SelectTrigger><SelectValue placeholder='اختر الدور' /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value='client_admin'>مدير الحساب</SelectItem>
                    <SelectItem value='operator'>مشغّل</SelectItem>
                    <SelectItem value='viewer'>مشاهد</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type='submit' disabled={createAccount.isPending || !email.trim() || password.length < 12}>
                {createAccount.isPending ? <Loader2 className='me-2 size-4 animate-spin' /> : <Plus className='me-2 size-4' />}
                إنشاء الحساب
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className='flex flex-row items-start justify-between gap-3'>
            <div>
              <CardTitle>الحسابات المسجلة</CardTitle>
              <CardDescription>لا تظهر حسابات Global Admin ضمن قائمة العملاء.</CardDescription>
            </div>
            <Button variant='outline' size='sm' onClick={() => void accounts.refetch()} disabled={accounts.isFetching}>
              <RefreshCw className={`me-2 size-4 ${accounts.isFetching ? 'animate-spin' : ''}`} /> تحديث
            </Button>
          </CardHeader>
          <CardContent>
            {accounts.error && <p role='alert' className='mb-3 text-sm text-destructive'>{errorMessage(accounts.error)}</p>}
            <Table>
              <TableHeader><TableRow>
                <TableHead>الحساب</TableHead><TableHead>الدور</TableHead><TableHead>الحالة</TableHead><TableHead className='text-end'>الإجراء</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {(accounts.data ?? []).map((account) => (
                  <TableRow key={account.id}>
                    <TableCell>
                      <div className='flex items-center gap-2'>
                        <span className='flex size-8 items-center justify-center rounded-full bg-muted'><UserRound className='size-4' /></span>
                        <div className='min-w-0'><div className='truncate font-medium' dir='ltr'>{account.email}</div><div className='text-xs text-muted-foreground'>{new Date(account.createdAt).toLocaleDateString('ar')}</div></div>
                      </div>
                    </TableCell>
                    <TableCell>{roleLabels[account.role]}</TableCell>
                    <TableCell><span className={account.status === 'active' ? 'text-emerald-600' : 'text-muted-foreground'}>{account.status === 'active' ? 'نشط' : 'معطّل'}</span></TableCell>
                    <TableCell className='text-end'>
                      <Button
                        size='sm'
                        variant='outline'
                        disabled={updateStatus.isPending}
                        onClick={() => updateStatus.mutate({ id: account.id, status: account.status === 'active' ? 'disabled' : 'active' })}
                      >
                        {account.status === 'active' ? <><UserX className='me-2 size-4' /> تعطيل</> : <><ShieldCheck className='me-2 size-4' /> تفعيل</>}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {!accounts.isLoading && (accounts.data?.length ?? 0) === 0 && (
                  <TableRow><TableCell colSpan={4} className='h-24 text-center text-muted-foreground'>لا توجد حسابات عملاء حتى الآن.</TableCell></TableRow>
                )}
                {accounts.isLoading && <TableRow><TableCell colSpan={4} className='h-24 text-center text-muted-foreground'><Loader2 className='mx-auto size-5 animate-spin' /></TableCell></TableRow>}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </PageShell>
  )
}
