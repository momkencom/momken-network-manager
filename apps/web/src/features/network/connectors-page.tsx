import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, RadioTower } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageShell } from './components/page-shell'
import { useAuthStore } from '@/stores/auth-store'
import { StatusBadge } from './components/status-badge'
import { apiRequest, errorMessage, type Connector, type Site } from './api'

export function ConnectorsPage() {
  const isAdmin = useAuthStore((state) => state.auth.user?.role === 'client_admin')
  const client = useQueryClient(); const [name, setName] = useState(''); const [siteId, setSiteId] = useState(''); const [kind, setKind] = useState('linux_go'); const [token, setToken] = useState('')
  const sites = useQuery({ queryKey: ['sites'], queryFn: () => apiRequest<Site[]>('/sites') })
  const query = useQuery({ queryKey: ['connectors'], queryFn: () => apiRequest<Connector[]>('/edge/connectors') })
  const mutation = useMutation({ mutationFn: () => apiRequest<{ bootstrapToken: string }>('/sites/connectors', { method: 'POST', body: JSON.stringify({ name, siteId, kind }) }), onSuccess: async (result) => { setToken(result.bootstrapToken); setName(''); await client.invalidateQueries({ queryKey: ['connectors'] }); toast.success('تم إنشاء الموصل. انسخ رمز التسجيل الآن.') }, onError: (e) => toast.error(errorMessage(e)) })
  function submit(event: FormEvent) { event.preventDefault(); mutation.mutate() }
  return <PageShell title='الموصلات الطرفية' description='تسجيل وإدارة اتصالات المواقع الآمنة'><div className='grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]'>
    <Card><CardHeader><CardTitle>الموصلات المسجلة</CardTitle><CardDescription>{query.data?.length ?? 0} موصل</CardDescription></CardHeader><CardContent><Table><TableHeader><TableRow><TableHead>الاسم</TableHead><TableHead>النوع</TableHead><TableHead>الموقع</TableHead><TableHead>الحالة</TableHead></TableRow></TableHeader><TableBody>{(query.data ?? []).map((item) => <TableRow key={item.id}><TableCell className='font-medium'>{item.name}</TableCell><TableCell dir='ltr' className='text-start'>{item.kind}</TableCell><TableCell>{sites.data?.find((site) => site.id === item.siteId)?.name ?? '—'}</TableCell><TableCell><StatusBadge status={item.status} /></TableCell></TableRow>)}{!query.isLoading && !query.data?.length && <TableRow><TableCell colSpan={4} className='h-24 text-center text-muted-foreground'>لا توجد موصلات مسجلة.</TableCell></TableRow>}</TableBody></Table></CardContent></Card>
    {isAdmin && <Card><CardHeader><CardTitle className='flex items-center gap-2'><RadioTower className='size-4' /> تسجيل موصل جديد</CardTitle><CardDescription>رمز التسجيل يظهر مرة واحدة فقط بعد الإنشاء.</CardDescription></CardHeader><CardContent><form onSubmit={submit} className='grid gap-4'><div className='grid gap-2'><Label htmlFor='connector-name'>اسم الموصل</Label><Input id='connector-name' value={name} onChange={(e) => setName(e.target.value)} required /></div><div className='grid gap-2'><Label htmlFor='connector-site'>الموقع</Label><select id='connector-site' className='h-9 rounded-md border border-input bg-background px-3 text-sm' value={siteId} onChange={(e) => setSiteId(e.target.value)} required><option value=''>اختر الموقع</option>{(sites.data ?? []).map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></div><div className='grid gap-2'><Label htmlFor='connector-kind'>نوع الموصل</Label><select id='connector-kind' className='h-9 rounded-md border border-input bg-background px-3 text-sm' value={kind} onChange={(e) => setKind(e.target.value)}><option value='linux_go'>Linux / Go</option><option value='mikrotik_routeros'>MikroTik RouterOS</option></select></div><Button disabled={mutation.isPending || !sites.data?.length}>{mutation.isPending ? 'جارٍ الإنشاء...' : 'إنشاء رمز التسجيل'}</Button></form>
      {token && <div className='mt-4 grid gap-2 rounded-lg border border-primary/40 bg-primary/5 p-3'><div className='text-sm font-semibold'>رمز تسجيل لمرة واحدة</div><code dir='ltr' className='break-all text-xs'>{token}</code><Button variant='outline' size='sm' onClick={() => { void navigator.clipboard.writeText(token); toast.success('تم نسخ الرمز') }}><Copy className='me-2 size-4' /> نسخ الرمز</Button><p className='text-xs text-muted-foreground'>احتفظ به في بيئة الموصل؛ لن يظهر مجدداً بعد إغلاق هذه الرسالة.</p></div>}
    </CardContent></Card>}
  </div></PageShell>
}
