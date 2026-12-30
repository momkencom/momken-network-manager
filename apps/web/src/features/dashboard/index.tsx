import { useQuery } from '@tanstack/react-query'
import { Activity, Cable, MapPin, Router, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageShell } from '@/features/network/components/page-shell'
import { StatusBadge } from '@/features/network/components/status-badge'
import { apiRequest, type Connector, type Device, type Site } from '@/features/network/api'
import { formatDate } from '@/features/network/status'

export function Dashboard() {
  const sites = useQuery({ queryKey: ['sites'], queryFn: () => apiRequest<Site[]>('/sites') })
  const connectors = useQuery({ queryKey: ['connectors'], queryFn: () => apiRequest<Connector[]>('/edge/connectors') })
  const devices = useQuery({ queryKey: ['devices'], queryFn: () => apiRequest<Device[]>('/devices') })
  const siteRows = sites.data ?? []; const connectorRows = connectors.data ?? []; const deviceRows = devices.data ?? []
  const online = deviceRows.filter((device) => device.status === 'online').length
  const loading = sites.isLoading || connectors.isLoading || devices.isLoading
  const error = sites.error || connectors.error || devices.error
  const metrics = [
    { label: 'المواقع', value: sites.data?.length, icon: MapPin, note: 'مواقع مسجلة في مساحة العمل' },
    { label: 'الموصلات الطرفية', value: connectors.data?.length, icon: Cable, note: 'موصلات مسجلة' },
    { label: 'الأجهزة', value: devices.data?.length, icon: Router, note: 'أجهزة ضمن الجرد' },
    { label: 'الأجهزة المتصلة', value: online, icon: Activity, note: 'بحسب آخر بيانات مستلمة' },
  ]
  return <PageShell title='نظرة عامة' description='مركز عمليات شبكة مزود الخدمة'>
    <div className='mb-5 flex flex-wrap items-center justify-between gap-3'><div className='text-sm text-muted-foreground'>الملخص مبني على سجلات المنصة الفعلية، ولا يعرض قيماً تقديرية.</div><Button variant='outline' size='sm' onClick={() => { void sites.refetch(); void connectors.refetch(); void devices.refetch() }}><RefreshCw className='me-2 size-4' /> تحديث البيانات</Button></div>
    {error && <div role='alert' className='mb-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive'>{error instanceof Error ? error.message : 'تعذر تحميل بيانات مساحة العمل'}</div>}
    <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>{metrics.map((metric) => <Card key={metric.label}><CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'><CardTitle className='text-sm font-medium'>{metric.label}</CardTitle><metric.icon className='size-4 text-muted-foreground' /></CardHeader><CardContent><div className='text-3xl font-bold tabular-nums'>{loading ? '—' : metric.value ?? 0}</div><p className='mt-1 text-xs text-muted-foreground'>{metric.note}</p></CardContent></Card>)}</div>
    <div className='mt-5 grid gap-4 xl:grid-cols-2'>
      <Card><CardHeader><CardTitle>المواقع</CardTitle><CardDescription>المواقع المسجلة ضمن المؤسسة</CardDescription></CardHeader><CardContent><Table><TableHeader><TableRow><TableHead>الموقع</TableHead><TableHead>المعرّف</TableHead><TableHead>الحالة</TableHead></TableRow></TableHeader><TableBody>{siteRows.slice(0, 6).map((site) => <TableRow key={site.id}><TableCell className='font-medium'>{site.name}</TableCell><TableCell dir='ltr' className='text-start'>{site.slug}</TableCell><TableCell><StatusBadge status={site.status ?? 'active'} /></TableCell></TableRow>)}{!loading && siteRows.length === 0 && <TableRow><TableCell colSpan={3} className='h-24 text-center text-muted-foreground'>لا توجد مواقع مسجلة بعد.</TableCell></TableRow>}</TableBody></Table></CardContent></Card>
      <Card><CardHeader><CardTitle>الأجهزة</CardTitle><CardDescription>آخر حالة معروفة للأجهزة المسجلة</CardDescription></CardHeader><CardContent><Table><TableHeader><TableRow><TableHead>الجهاز</TableHead><TableHead>الشركة</TableHead><TableHead>الحالة</TableHead><TableHead>آخر ظهور</TableHead></TableRow></TableHeader><TableBody>{deviceRows.slice(0, 6).map((device) => <TableRow key={device.id}><TableCell className='font-medium'>{device.name}</TableCell><TableCell>{device.vendor}</TableCell><TableCell><StatusBadge status={device.status} /></TableCell><TableCell className='text-xs text-muted-foreground'>{formatDate(device.lastSeenAt)}</TableCell></TableRow>)}{!loading && deviceRows.length === 0 && <TableRow><TableCell colSpan={4} className='h-24 text-center text-muted-foreground'>لا توجد أجهزة في الجرد بعد.</TableCell></TableRow>}</TableBody></Table></CardContent></Card>
    </div>
    <Card className='mt-5'><CardHeader><CardTitle>حالة منظومة القياس</CardTitle><CardDescription>تعتمد المؤشرات الحية على اتصال الموصلات الطرفية واستقبال Telemetry موثقة.</CardDescription></CardHeader><CardContent className='flex flex-wrap items-center gap-3 text-sm'><StatusBadge status={connectorRows.some((connector) => connector.status === 'active') ? 'active' : 'unknown'} /><span className='text-muted-foreground'>{connectorRows.length ? 'توجد موصلات مسجلة. حالة القياس تظهر بعد استقبال العينات.' : 'لم يتم تسجيل موصلات بعد.'}</span></CardContent></Card>
  </PageShell>
}
