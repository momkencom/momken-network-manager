import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Activity, ArrowLeft, Cable, MapPin, Plus, RadioTower, RefreshCw, Router, ShieldCheck, Signal, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageShell } from '@/features/network/components/page-shell'
import { StatusBadge } from '@/features/network/components/status-badge'
import { apiRequest, errorMessage, type Connector, type Device, type Site } from '@/features/network/api'
import { formatDate } from '@/features/network/status'
import { useAuthStore } from '@/stores/auth-store'

export function Dashboard() {
  const role = useAuthStore((state) => state.auth.user?.role)
  const isGlobalAdmin = role === 'global_admin'
  const sites = useQuery({ queryKey: ['sites'], queryFn: () => apiRequest<Site[]>('/sites'), enabled: !isGlobalAdmin })
  const connectors = useQuery({ queryKey: ['connectors'], queryFn: () => apiRequest<Connector[]>('/edge/connectors'), enabled: !isGlobalAdmin })
  const devices = useQuery({ queryKey: ['devices'], queryFn: () => apiRequest<Device[]>('/devices'), enabled: !isGlobalAdmin })
  const accounts = useQuery({ queryKey: ['admin', 'customer-accounts'], queryFn: () => apiRequest<Array<{ id: string; status: string }>>('/auth/users'), enabled: isGlobalAdmin })
  if (isGlobalAdmin) {
    const accountRows = accounts.data ?? []
    return (
      <PageShell title='إدارة المنصة' description='متابعة حسابات العملاء وحالة الوصول إلى منصة إدارة الشبكات.' actions={<Button asChild><Link to='/users'><Users className='me-2 size-4' /> إدارة حسابات العملاء</Link></Button>}>
        {accounts.error && <div role='alert' className='rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive'>{errorMessage(accounts.error)}</div>}
        <section className='grid gap-3 sm:grid-cols-3'>
          {[{label:'إجمالي حسابات العملاء',value:accountRows.length},{label:'حسابات نشطة',value:accountRows.filter((account) => account.status === 'active').length},{label:'حسابات معطّلة',value:accountRows.filter((account) => account.status !== 'active').length}].map((item) => <Card key={item.label}><CardContent className='p-5'><p className='text-sm text-muted-foreground'>{item.label}</p>{accounts.isLoading ? <Skeleton className='mt-3 h-9 w-16' /> : <p className='mt-2 text-3xl font-bold tabular-nums'>{item.value}</p>}</CardContent></Card>)}
        </section>
        <Card><CardHeader><CardTitle className='flex items-center gap-2'><ShieldCheck className='size-5' /> نطاق صلاحيات مسؤول المنصة</CardTitle><CardDescription>مسؤول المنصة يدير حسابات العملاء وإعدادات المنصة، ولا يمتلك موارد الشبكة التابعة للعملاء.</CardDescription></CardHeader><CardContent><Button variant='outline' asChild><Link to='/users'>فتح إدارة الحسابات <ArrowLeft className='ms-2 size-4' /></Link></Button></CardContent></Card>
      </PageShell>
    )
  }
  const siteRows = sites.data ?? []
  const connectorRows = connectors.data ?? []
  const deviceRows = devices.data ?? []
  const online = deviceRows.filter((device) => device.status === 'online').length
  const offline = deviceRows.filter((device) => device.status === 'offline').length
  const loading = sites.isLoading || connectors.isLoading || devices.isLoading
  const error = sites.error || connectors.error || devices.error
  const refresh = () => { void sites.refetch(); void connectors.refetch(); void devices.refetch() }
  const metrics = [
    { label: 'المواقع', value: siteRows.length, note: 'مواقع الشبكة المسجلة', icon: MapPin, href: '/sites' as const },
    { label: 'الموصلات الطرفية', value: connectorRows.length, note: 'قنوات الاتصال المسجلة', icon: Cable, href: '/connectors' as const },
    { label: 'إجمالي الأجهزة', value: deviceRows.length, note: 'أجهزة ضمن الجرد', icon: Router, href: '/devices' as const },
    { label: 'الأجهزة المتصلة', value: online, note: offline ? `${offline} غير متصل حالياً` : 'بحسب آخر حالة مستلمة', icon: Activity, href: '/devices' as const },
  ]

  return (
    <PageShell
      title='نظرة عامة'
      description='صورة تشغيلية موحدة لمواقعك وموصلاتك وأجهزة الشبكة.'
      actions={<Button variant='outline' onClick={refresh} disabled={loading}><RefreshCw className={`me-2 size-4 ${loading ? 'animate-spin' : ''}`} /> تحديث البيانات</Button>}
    >
      {error && <div role='alert' className='rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive'>{errorMessage(error)}</div>}

      <section aria-label='مؤشرات الشبكة' className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
        {metrics.map((metric) => (
          <Link key={metric.label} to={metric.href} className='group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'>
            <Card className='h-full transition-colors group-hover:border-primary/40'>
              <CardContent className='flex items-start justify-between gap-3 p-4 sm:p-5'>
                <div className='min-w-0'>
                  <p className='text-sm font-medium text-muted-foreground'>{metric.label}</p>
                  {loading ? <Skeleton className='mt-3 h-9 w-16' /> : <p className='mt-2 text-3xl font-bold tabular-nums tracking-tight'>{metric.value}</p>}
                  <p className='mt-1 text-xs text-muted-foreground'>{metric.note}</p>
                </div>
                <span className='flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground/80 group-hover:bg-primary/10 group-hover:text-primary'>
                  <metric.icon className='size-5' />
                </span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>

      <section className='grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(280px,0.85fr)]'>
        <Card className='min-w-0'>
          <CardHeader className='flex flex-row items-start justify-between gap-3'>
            <div><CardTitle>الأجهزة</CardTitle><CardDescription>آخر حالة معروفة للأجهزة المسجلة</CardDescription></div>
            <Button variant='ghost' size='sm' asChild><Link to='/devices'>عرض الكل <ArrowLeft className='ms-1 size-4' /></Link></Button>
          </CardHeader>
          <CardContent>
            <div className='grid gap-2 md:hidden'>
              {deviceRows.slice(0, 6).map((device) => (
                <Link key={device.id} to='/devices' className='rounded-xl border bg-card p-3 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'>
                  <div className='flex items-start justify-between gap-3'>
                    <div className='min-w-0'>
                      <p className='truncate text-sm font-semibold'>{device.name}</p>
                      <p className='mt-1 truncate text-xs text-muted-foreground'>{siteRows.find((site) => site.id === device.siteId)?.name ?? '—'} · {device.vendor.replace(/_/g, ' ')}</p>
                    </div>
                    <StatusBadge status={device.status} />
                  </div>
                  <p className='mt-3 text-xs text-muted-foreground'>آخر ظهور: {formatDate(device.lastSeenAt)}</p>
                </Link>
              ))}
              {loading && <div className='rounded-xl border p-4 text-center text-sm text-muted-foreground'>جارٍ تحميل بيانات الأجهزة...</div>}
              {!loading && deviceRows.length === 0 && <div className='rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground'>لا توجد أجهزة مسجلة حتى الآن.</div>}
            </div>
            <div className='hidden overflow-x-auto md:block'>
              <Table>
                <TableHeader><TableRow><TableHead>الجهاز</TableHead><TableHead>الموقع</TableHead><TableHead>الشركة</TableHead><TableHead>الحالة</TableHead><TableHead>آخر ظهور</TableHead></TableRow></TableHeader>
                <TableBody>
                  {deviceRows.slice(0, 6).map((device) => <TableRow key={device.id}>
                    <TableCell className='min-w-32 font-medium'>{device.name}</TableCell>
                    <TableCell>{siteRows.find((site) => site.id === device.siteId)?.name ?? '—'}</TableCell>
                    <TableCell className='capitalize'>{device.vendor.replace(/_/g, ' ')}</TableCell>
                    <TableCell><StatusBadge status={device.status} /></TableCell>
                    <TableCell className='whitespace-nowrap text-xs text-muted-foreground'>{formatDate(device.lastSeenAt)}</TableCell>
                  </TableRow>)}
                  {loading && Array.from({ length: 3 }).map((_, i) => <TableRow key={i}><TableCell colSpan={5}><Skeleton className='h-5 w-full' /></TableCell></TableRow>)}
                  {!loading && deviceRows.length === 0 && <TableRow><TableCell colSpan={5} className='h-28 text-center text-sm text-muted-foreground'>لم تتم إضافة أجهزة بعد. ابدأ بتسجيل أول جهاز في الشبكة.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <div className='grid content-start gap-4'>
          <Card>
            <CardHeader><CardTitle>حالة الاتصال</CardTitle><CardDescription>ملخص الموصلات الطرفية</CardDescription></CardHeader>
            <CardContent className='space-y-4'>
              <div className='flex items-center justify-between gap-3 rounded-lg bg-muted/50 p-3'>
                <div className='flex items-center gap-2.5'><span className='flex size-9 items-center justify-center rounded-lg bg-background'><Signal className='size-4' /></span><div><p className='text-sm font-medium'>موصلات نشطة</p><p className='text-xs text-muted-foreground'>اتصال موثوق</p></div></div>
                <span className='text-xl font-bold tabular-nums'>{loading ? '—' : connectorRows.filter((item) => item.status === 'active').length}</span>
              </div>
              <div className='flex items-center justify-between gap-3 rounded-lg bg-muted/50 p-3'>
                <div className='flex items-center gap-2.5'><span className='flex size-9 items-center justify-center rounded-lg bg-background'><ShieldCheck className='size-4' /></span><div><p className='text-sm font-medium'>بانتظار التسجيل</p><p className='text-xs text-muted-foreground'>تحتاج إلى إكمال الإعداد</p></div></div>
                <span className='text-xl font-bold tabular-nums'>{loading ? '—' : connectorRows.filter((item) => item.status === 'pending_enrollment' || item.status === 'awaiting_certificate').length}</span>
              </div>
              <div className='flex flex-wrap gap-2'>
                <Badge variant={online > 0 ? 'default' : 'secondary'}>{online} جهاز متصل</Badge>
                <Badge variant='outline'>{offline} غير متصل</Badge>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>إجراءات سريعة</CardTitle><CardDescription>اختصارات للمهام المتكررة</CardDescription></CardHeader>
            <CardContent className='grid gap-2'>
              <Button variant='outline' className='justify-start' asChild><Link to='/sites'><Plus className='me-2 size-4' /> إضافة موقع جديد</Link></Button>
              <Button variant='outline' className='justify-start' asChild><Link to='/connectors'><RadioTower className='me-2 size-4' /> تسجيل موصل طرفي</Link></Button>
              <Button variant='outline' className='justify-start' asChild><Link to='/devices'><Router className='me-2 size-4' /> إضافة جهاز للشبكة</Link></Button>
            </CardContent>
          </Card>
        </div>
      </section>
    </PageShell>
  )
}
