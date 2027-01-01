import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Activity, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageShell } from './components/page-shell'
import { apiRequest, errorMessage, type Device, type TelemetrySample } from './api'
import { formatDate } from './status'

export function TelemetryPage() {
  const [deviceId, setDeviceId] = useState('')
  const devices = useQuery({ queryKey: ['devices'], queryFn: () => apiRequest<Device[]>('/devices') })
  const samples = useQuery({
    queryKey: ['telemetry', deviceId],
    queryFn: () => apiRequest<TelemetrySample[]>(`/devices/${deviceId}/telemetry?limit=100`),
    enabled: !!deviceId,
  })
  const selectedDevice = devices.data?.find((device) => device.id === deviceId)

  return (
    <PageShell title='بيانات القياس' description='استعرض عينات Telemetry الموثقة التي وصلت من أجهزتك.'
      actions={<Button variant='outline' onClick={() => void samples.refetch()} disabled={!deviceId || samples.isFetching}><RefreshCw className={`me-2 size-4 ${samples.isFetching ? 'animate-spin' : ''}`} /> تحديث القياسات</Button>}
    >
      <Card>
        <CardHeader className='gap-4 sm:flex-row sm:items-center sm:justify-between'>
          <div><CardTitle className='flex items-center gap-2'><Activity className='size-4' /> سجل القياسات</CardTitle><CardDescription>اختر جهازاً لعرض أحدث 100 عينة محفوظة.</CardDescription></div>
          <div className='grid w-full gap-2 sm:max-w-xs'><Label htmlFor='telemetry-device'>الجهاز</Label><select id='telemetry-device' className='h-10 rounded-md border border-input bg-background px-3 text-sm' value={deviceId} onChange={(event) => setDeviceId(event.target.value)}><option value=''>اختر الجهاز</option>{(devices.data ?? []).map((device) => <option key={device.id} value={device.id}>{device.name}</option>)}</select></div>
        </CardHeader>
        <CardContent>
          {devices.error && <div role='alert' className='mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive'>{errorMessage(devices.error)}</div>}
          {samples.error && <div role='alert' className='mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive'>{errorMessage(samples.error)}</div>}
          {deviceId && <div className='mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2'><span className='text-sm font-medium'>{selectedDevice?.name ?? 'الجهاز المحدد'}</span><span className='text-xs text-muted-foreground'>{samples.data?.length ?? 0} عينة</span></div>}
          <div className='grid gap-2 md:hidden'>
            {(samples.data ?? []).map((sample) => <div key={sample.id} className='rounded-lg border p-3'>
              <div className='flex items-start justify-between gap-3'><code dir='ltr' className='text-sm font-semibold'>{sample.metricName}</code><span className='text-xs text-muted-foreground'>{sample.metricKind === 'gauge' ? 'قياس لحظي' : 'عداد تراكمي'}</span></div>
              <div className='mt-3 flex items-end justify-between gap-3'><div><span className='text-2xl font-bold tabular-nums'>{sample.value}</span><span className='ms-1 text-xs text-muted-foreground'>{sample.unit}</span></div><span className='text-xs text-muted-foreground'>{formatDate(sample.observedAt)}</span></div>
            </div>)}
            {!deviceId && <p className='py-8 text-center text-sm text-muted-foreground'>اختر جهازاً لعرض بيانات القياس.</p>}
            {deviceId && samples.isLoading && <p className='py-8 text-center text-sm text-muted-foreground'>جارٍ تحميل العينات...</p>}
            {deviceId && !samples.isLoading && !samples.error && !samples.data?.length && <p className='py-8 text-center text-sm text-muted-foreground'>لا توجد عينات مخزنة لهذا الجهاز حتى الآن.</p>}
          </div>
          <div className='hidden overflow-x-auto md:block'>
            <Table>
              <TableHeader><TableRow><TableHead>المقياس</TableHead><TableHead>النوع</TableHead><TableHead>القيمة</TableHead><TableHead>الوحدة</TableHead><TableHead>وقت الرصد</TableHead></TableRow></TableHeader>
              <TableBody>
                {(samples.data ?? []).map((sample) => <TableRow key={sample.id}><TableCell dir='ltr' className='text-start font-medium'>{sample.metricName}</TableCell><TableCell>{sample.metricKind === 'gauge' ? 'قياس لحظي' : 'عداد تراكمي'}</TableCell><TableCell className='tabular-nums'>{sample.value}</TableCell><TableCell>{sample.unit}</TableCell><TableCell className='whitespace-nowrap text-xs text-muted-foreground'>{formatDate(sample.observedAt)}</TableCell></TableRow>)}
                {!deviceId && <TableRow><TableCell colSpan={5} className='h-28 text-center text-muted-foreground'>اختر جهازاً لعرض بيانات القياس.</TableCell></TableRow>}
                {deviceId && samples.isLoading && <TableRow><TableCell colSpan={5} className='h-28 text-center text-muted-foreground'>جارٍ تحميل العينات...</TableCell></TableRow>}
                {deviceId && !samples.isLoading && !samples.error && !samples.data?.length && <TableRow><TableCell colSpan={5} className='h-28 text-center text-muted-foreground'>لا توجد عينات مخزنة لهذا الجهاز حتى الآن.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </PageShell>
  )
}
