import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Activity } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageShell } from './components/page-shell'
import { apiRequest, type Device, type TelemetrySample } from './api'
import { formatDate } from './status'

export function TelemetryPage() {
  const [deviceId, setDeviceId] = useState('')
  const devices = useQuery({ queryKey: ['devices'], queryFn: () => apiRequest<Device[]>('/devices') })
  const samples = useQuery({ queryKey: ['telemetry', deviceId], queryFn: () => apiRequest<TelemetrySample[]>(`/devices/${deviceId}/telemetry?limit=100`), enabled: !!deviceId })
  return <PageShell title='بيانات القياس' description='قراءة عينات Telemetry التي وصلت فعلياً من الأجهزة'><Card><CardHeader><CardTitle className='flex items-center gap-2'><Activity className='size-4' /> سجل القياسات</CardTitle><CardDescription>اختر جهازاً لعرض أحدث العينات المخزنة.</CardDescription><select aria-label='الجهاز' className='mt-3 h-9 max-w-sm rounded-md border border-input bg-background px-3 text-sm' value={deviceId} onChange={(e) => setDeviceId(e.target.value)}><option value=''>اختر الجهاز</option>{(devices.data ?? []).map((device) => <option key={device.id} value={device.id}>{device.name}</option>)}</select></CardHeader><CardContent><Table><TableHeader><TableRow><TableHead>المقياس</TableHead><TableHead>النوع</TableHead><TableHead>القيمة</TableHead><TableHead>الوحدة</TableHead><TableHead>وقت الرصد</TableHead></TableRow></TableHeader><TableBody>{(samples.data ?? []).map((sample) => <TableRow key={sample.id}><TableCell className='font-medium' dir='ltr'>{sample.metricName}</TableCell><TableCell>{sample.metricKind}</TableCell><TableCell className='tabular-nums'>{sample.value}</TableCell><TableCell>{sample.unit}</TableCell><TableCell className='text-xs text-muted-foreground'>{formatDate(sample.observedAt)}</TableCell></TableRow>)}{deviceId && !samples.isLoading && !samples.data?.length && <TableRow><TableCell colSpan={5} className='h-24 text-center text-muted-foreground'>لا توجد عينات مخزنة لهذا الجهاز حتى الآن.</TableCell></TableRow>}{!deviceId && <TableRow><TableCell colSpan={5} className='h-24 text-center text-muted-foreground'>اختر جهازاً لعرض بيانات القياس.</TableCell></TableRow>}</TableBody></Table></CardContent></Card></PageShell>
}
