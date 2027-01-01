import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, KeyRound, Plus, RadioTower, RefreshCw, Search, ShieldOff } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageShell } from './components/page-shell'
import { useAuthStore } from '@/stores/auth-store'
import { StatusBadge } from './components/status-badge'
import { apiRequest, errorMessage, type Connector, type Site } from './api'
import { formatDate } from './status'

export function ConnectorsPage() {
  const isAdmin = useAuthStore((state) => state.auth.user?.role === 'client_admin')
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [tokenOpen, setTokenOpen] = useState(false)
  const [revokeTarget, setRevokeTarget] = useState<Connector | null>(null)
  const [name, setName] = useState('')
  const [siteId, setSiteId] = useState('')
  const [kind, setKind] = useState('linux_go')
  const [token, setToken] = useState('')
  const [tokenExpiresIn, setTokenExpiresIn] = useState(0)
  const apiBaseUrl = new URL(import.meta.env.VITE_API_BASE_URL || '/api', window.location.origin).toString().replace(/\/$/, '')
  const installCommand = `curl -fsSLo /tmp/mnm-connector-install.sh https://raw.githubusercontent.com/momkencom/momken-network-manager/feature/mnm-clients-users-implementation/scripts/install-connector.sh && sudo bash /tmp/mnm-connector-install.sh --api-url '${apiBaseUrl}'`
  const [search, setSearch] = useState('')
  const sites = useQuery({ queryKey: ['sites'], queryFn: () => apiRequest<Site[]>('/sites') })
  const query = useQuery({ queryKey: ['connectors'], queryFn: () => apiRequest<Connector[]>('/edge/connectors'), refetchInterval: 30_000, refetchIntervalInBackground: false })
  const rows = useMemo(() => (query.data ?? []).filter((item) => `${item.name} ${item.kind} ${sites.data?.find((site) => site.id === item.siteId)?.name ?? ''}`.toLowerCase().includes(search.toLowerCase())), [query.data, sites.data, search])
  const create = useMutation({
    mutationFn: () => apiRequest<{ connector: Connector; bootstrapToken: string; expiresInSeconds: number }>('/sites/connectors', { method: 'POST', body: JSON.stringify({ name: name.trim(), siteId, kind }) }),
    onSuccess: async (result) => {
      setOpen(false); setName(''); setSiteId(''); setKind('linux_go'); setToken(result.bootstrapToken); setTokenExpiresIn(result.expiresInSeconds); setTokenOpen(true)
      await client.invalidateQueries({ queryKey: ['connectors'] })
      toast.success('تم إنشاء الموصل. انسخ رمز التسجيل الآن.')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  const revoke = useMutation({
    mutationFn: (id: string) => apiRequest<{ certificateRevocationStatus?: string }>(`/edge/connectors/${id}/revoke`, { method: 'POST' }),
    onSuccess: async (result) => {
      setRevokeTarget(null)
      await client.invalidateQueries({ queryKey: ['connectors'] })
      if (result.certificateRevocationStatus === 'pending') toast.warning('تم تعطيل الموصل محلياً، لكن تعذر تأكيد إبطال الشهادة لدى Vault. أعد المحاولة بعد استعادة الاتصال.')
      else if (result.certificateRevocationStatus === 'not_required') toast.success('تم إلغاء الموصل؛ لم تكن له شهادة صادرة.')
      else toast.success('أكد Vault إبطال الشهادة. تأكد من تحديث CRL وإعادة تحميله في وسيط MQTT.')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  function submit(event: FormEvent) { event.preventDefault(); create.mutate() }
  async function copyToken() {
    try { await navigator.clipboard.writeText(token); toast.success('تم نسخ رمز التسجيل') }
    catch { toast.error('تعذر النسخ تلقائياً. حدد الرمز وانسخه يدوياً.') }
  }

  async function copyInstallCommand() {
    try { await navigator.clipboard.writeText(installCommand); toast.success('تم نسخ أمر التثبيت') }
    catch { toast.error('تعذر نسخ أمر التثبيت تلقائياً') }
  }

  return (
    <PageShell title='الموصلات الطرفية' description='إدارة الوكلاء الآمنين الذين يربطون مواقع الشبكة بالمنصة.'
      actions={<>{isAdmin && <Button onClick={() => setOpen(true)} disabled={!sites.data?.length}><Plus className='me-2 size-4' /> تسجيل موصل</Button>}<Button variant='outline' size='icon' aria-label='تحديث الموصلات' onClick={() => void query.refetch()} disabled={query.isFetching}><RefreshCw className={`size-4 ${query.isFetching ? 'animate-spin' : ''}`} /></Button></>}
    >
      <div className='grid gap-3 sm:grid-cols-3'>
        {[{label:'إجمالي الموصلات',value:query.data?.length ?? 0},{label:'نشطة',value:(query.data ?? []).filter((x) => x.status === 'active').length},{label:'قيد الإعداد أو الاتصال',value:(query.data ?? []).filter((x) => x.status === 'pending_enrollment' || x.status === 'awaiting_certificate' || x.status === 'certificate_issued').length}].map((item) => <Card key={item.label}><CardContent className='p-4'><p className='text-xs text-muted-foreground'>{item.label}</p><p className='mt-1 text-2xl font-bold tabular-nums'>{query.isLoading ? '—' : item.value}</p></CardContent></Card>)}
      </div>
      <Card>
        <CardHeader className='gap-3 sm:flex-row sm:items-center sm:justify-between'><div><CardTitle>قائمة الموصلات</CardTitle><CardDescription>رموز التسجيل لا تُعرض بعد لحظة الإنشاء الأولى.</CardDescription></div><div className='relative w-full sm:max-w-xs'><Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' /><Input aria-label='البحث في الموصلات' placeholder='ابحث بالاسم أو النوع...' className='ps-9' value={search} onChange={(e) => setSearch(e.target.value)} /></div></CardHeader>
        <CardContent>
          <div className='grid gap-2 md:hidden'>
            {rows.map((item) => <div key={item.id} className='rounded-lg border p-3'>
              <div className='flex items-start justify-between gap-3'><div className='min-w-0'><p className='truncate font-semibold'>{item.name}</p><p className='mt-1 text-xs text-muted-foreground'>{sites.data?.find((site) => site.id === item.siteId)?.name ?? '—'}</p></div><div className='flex flex-col items-end gap-1'><StatusBadge status={item.status} />{item.certificateRevocationStatus === 'pending' && <span className='text-[11px] text-amber-700 dark:text-amber-400'>إبطال الشهادة قيد المحاولة</span>}</div></div>
              <div className='mt-3 flex items-center justify-between gap-2'><div className='flex flex-col gap-1'><span dir='ltr' className='text-xs text-muted-foreground'>{item.kind === 'linux_go' ? 'Linux / Go' : 'MikroTik RouterOS'}</span><span className='text-[11px] text-muted-foreground'>آخر نبضة: {formatDate(item.lastHeartbeatAt)}</span></div>{isAdmin && (item.status !== 'revoked' || item.certificateRevocationStatus === 'pending') && <Button size='sm' variant='outline' onClick={() => setRevokeTarget(item)}><ShieldOff className='me-2 size-4' /> {item.status === 'revoked' ? 'إعادة محاولة الإبطال' : 'إلغاء'}</Button>}</div>
            </div>)}
            {query.isLoading && <p className='py-6 text-center text-sm text-muted-foreground'>جارٍ تحميل الموصلات...</p>}
            {!query.isLoading && rows.length === 0 && <p className='py-6 text-center text-sm text-muted-foreground'>{search ? 'لا توجد نتائج مطابقة.' : 'لا توجد موصلات مسجلة.'}</p>}
          </div>
          <div className='hidden overflow-x-auto md:block'><Table><TableHeader><TableRow><TableHead>الموصل</TableHead><TableHead>النوع</TableHead><TableHead>الموقع</TableHead><TableHead>الحالة</TableHead><TableHead>آخر نبضة</TableHead>{isAdmin && <TableHead className='text-end'>الإجراء</TableHead>}</TableRow></TableHeader><TableBody>
          {rows.map((item) => <TableRow key={item.id}><TableCell><div className='flex items-center gap-2'><span className='flex size-8 items-center justify-center rounded-lg bg-muted'><RadioTower className='size-4' /></span><span className='font-medium'>{item.name}</span></div></TableCell><TableCell dir='ltr' className='text-start'>{item.kind === 'linux_go' ? 'Linux / Go' : 'MikroTik RouterOS'}</TableCell><TableCell>{sites.data?.find((site) => site.id === item.siteId)?.name ?? '—'}</TableCell><TableCell><div className='flex flex-col items-start gap-1'><StatusBadge status={item.status} />{item.certificateRevocationStatus === 'pending' && <span className='text-xs text-amber-700 dark:text-amber-400'>إبطال الشهادة قيد المحاولة</span>}</div></TableCell><TableCell className='text-xs text-muted-foreground'>{formatDate(item.lastHeartbeatAt)}</TableCell>{isAdmin && <TableCell className='text-end'>{(item.status !== 'revoked' || item.certificateRevocationStatus === 'pending') && <Button size='sm' variant='outline' onClick={() => setRevokeTarget(item)}><ShieldOff className='me-2 size-4' /> {item.status === 'revoked' ? 'إعادة محاولة الإبطال' : 'إلغاء'}</Button>}</TableCell>}</TableRow>)}
          {query.isLoading && <TableRow><TableCell colSpan={isAdmin ? 6 : 5} className='h-24 text-center text-muted-foreground'>جارٍ تحميل الموصلات...</TableCell></TableRow>}
          {query.error && <TableRow><TableCell colSpan={isAdmin ? 5 : 4} className='h-24 text-center text-destructive'>{errorMessage(query.error)}</TableCell></TableRow>}
          {!query.isLoading && !query.error && rows.length === 0 && <TableRow><TableCell colSpan={isAdmin ? 5 : 4} className='h-28 text-center text-muted-foreground'>{search ? 'لا توجد نتائج مطابقة.' : 'لا توجد موصلات مسجلة. ابدأ بتسجيل أول موصل.'}</TableCell></TableRow>}
        </TableBody></Table></div></CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>تسجيل موصل طرفي</DialogTitle><DialogDescription>اختر الموقع ونوع الوكيل. سيظهر رمز التسجيل مرة واحدة فقط.</DialogDescription></DialogHeader>
        <form id='create-connector-form' onSubmit={submit} className='grid gap-4'>
          <div className='grid gap-2'><Label htmlFor='connector-name'>اسم الموصل</Label><Input id='connector-name' autoFocus value={name} onChange={(e) => setName(e.target.value)} required placeholder='مثال: وكيل الفرع الرئيسي' /></div>
          <div className='grid gap-2'><Label htmlFor='connector-site'>الموقع</Label><select id='connector-site' className='h-10 rounded-md border border-input bg-background px-3 text-sm' value={siteId} onChange={(e) => setSiteId(e.target.value)} required><option value=''>اختر الموقع</option>{(sites.data ?? []).map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></div>
          <div className='grid gap-2'><Label htmlFor='connector-kind'>نوع الموصل</Label><select id='connector-kind' className='h-10 rounded-md border border-input bg-background px-3 text-sm' value={kind} onChange={(e) => setKind(e.target.value)}><option value='linux_go'>Linux / Go</option><option value='mikrotik_routeros'>MikroTik RouterOS</option></select></div>
        </form>
        <DialogFooter><Button variant='outline' onClick={() => setOpen(false)}>إلغاء</Button><Button type='submit' form='create-connector-form' disabled={create.isPending || !sites.data?.length || !name.trim() || !siteId}>{create.isPending ? 'جارٍ التسجيل...' : 'إنشاء رمز التسجيل'}</Button></DialogFooter>
      </DialogContent></Dialog>

      <Dialog open={tokenOpen} onOpenChange={(value) => { setTokenOpen(value); if (!value) setToken('') }}><DialogContent><DialogHeader><DialogTitle className='flex items-center gap-2'><KeyRound className='size-5 text-primary' /> رمز التسجيل</DialogTitle><DialogDescription>انسخ الرمز الآن؛ سيُستخدم مرة واحدة أثناء تثبيت الوكيل، ولن تتمكن من عرضه مجدداً. صلاحية الرمز {Math.ceil(tokenExpiresIn / 60)} دقيقة.</DialogDescription></DialogHeader>
        <div className='rounded-lg border bg-muted/50 p-3'><code dir='ltr' className='block break-all text-sm'>{token}</code></div>
        <div className='grid gap-2 rounded-lg border p-3'>
          <p className='text-sm font-medium'>تثبيت الوكيل على Linux (amd64 / arm64)</p>
          <p className='text-xs leading-6 text-muted-foreground'>نفّذ الأمر على خادم Linux الذي سيستضيف الموصل. سيطلب منك المثبّت رمز التسجيل دون إظهاره أثناء الكتابة، ثم يتحقق من SHA-256 للحزمة قبل تثبيتها.</p>
          <code dir='ltr' className='block max-h-28 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-2 text-xs'>{installCommand}</code>
          <Button type='button' variant='outline' onClick={() => void copyInstallCommand()}><Copy className='me-2 size-4' /> نسخ أمر التثبيت</Button>
          <p className='text-xs text-amber-700 dark:text-amber-400'>إذا كانت سلطة Vault ووسيط MQTT مهيأين في المنصة، سيولّد المثبّت المفتاح محلياً ويصدر شهادة mTLS ويضبط الاتصال. ستصبح الحالة «نشطة» بعد أول نبضة اتصال موثقة؛ إذا تعذر الوصول إلى Vault فأعد تشغيل أمر التثبيت لاستكمال التسجيل.</p>
        </div>
        <DialogFooter><Button variant='outline' onClick={() => setTokenOpen(false)}>إغلاق</Button><Button onClick={() => void copyToken()}><Copy className='me-2 size-4' /> نسخ الرمز</Button></DialogFooter>
      </DialogContent></Dialog>

      <Dialog open={!!revokeTarget} onOpenChange={(value) => { if (!value) setRevokeTarget(null) }}><DialogContent><DialogHeader><DialogTitle>{revokeTarget?.status === 'revoked' ? 'إعادة محاولة إبطال الشهادة' : 'إلغاء الموصل'}</DialogTitle><DialogDescription>{revokeTarget?.status === 'revoked' ? 'الموصل معطّل بالفعل. ستتم إعادة محاولة إبطال شهادته لدى Vault.' : <>سيتم تعطيل <strong>{revokeTarget?.name}</strong> وإبطال رموز التسجيل غير المستخدمة، ثم طلب إبطال شهادته لدى Vault.</>}</DialogDescription></DialogHeader><DialogFooter><Button variant='outline' onClick={() => setRevokeTarget(null)}>تراجع</Button><Button variant='destructive' disabled={revoke.isPending} onClick={() => revokeTarget && revoke.mutate(revokeTarget.id)}>{revoke.isPending ? 'جارٍ التنفيذ...' : revokeTarget?.status === 'revoked' ? 'إعادة المحاولة' : 'تأكيد الإلغاء'}</Button></DialogFooter></DialogContent></Dialog>
    </PageShell>
  )
}
