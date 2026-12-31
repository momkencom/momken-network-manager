import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Router } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageShell } from './components/page-shell'
import { useAuthStore } from '@/stores/auth-store'
import { StatusBadge } from './components/status-badge'
import { apiRequest, errorMessage, type Device, type Site } from './api'
import { formatDate } from './status'

export function DevicesPage() {
  const role = useAuthStore((state) => state.auth.user?.role)
  const canManage = role === 'client_admin' || role === 'operator'
  const client = useQueryClient(); const [name, setName] = useState(''); const [siteId, setSiteId] = useState(''); const [vendor, setVendor] = useState('mikrotik'); const [model, setModel] = useState(''); const [protocol, setProtocol] = useState('manual'); const [address, setAddress] = useState('')
  const sites = useQuery({ queryKey: ['sites'], queryFn: () => apiRequest<Site[]>('/sites') })
  const query = useQuery({ queryKey: ['devices'], queryFn: () => apiRequest<Device[]>('/devices') })
  const mutation = useMutation({ mutationFn: () => apiRequest<Device>('/devices', { method: 'POST', body: JSON.stringify({ name, siteId, vendor, model: model || undefined, managementProtocol: protocol, managementAddress: address || undefined }) }), onSuccess: async () => { setName(''); setModel(''); setAddress(''); await client.invalidateQueries({ queryKey: ['devices'] }); toast.success('تم تسجيل الجهاز') }, onError: (e) => toast.error(errorMessage(e)) })
  function submit(event: FormEvent) { event.preventDefault(); mutation.mutate() }
  return <PageShell title='الأجهزة' description='جرد أجهزة الشبكة وإدارة بيانات الاتصال'><div className='grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]'>
    <Card><CardHeader><CardTitle>جرد الأجهزة</CardTitle><CardDescription>{query.data?.length ?? 0} جهاز مسجل</CardDescription></CardHeader><CardContent><Table><TableHeader><TableRow><TableHead>الجهاز</TableHead><TableHead>الشركة / الموديل</TableHead><TableHead>البروتوكول</TableHead><TableHead>الحالة</TableHead><TableHead>آخر ظهور</TableHead></TableRow></TableHeader><TableBody>{(query.data ?? []).map((device) => <TableRow key={device.id}><TableCell className='font-medium'>{device.name}</TableCell><TableCell>{device.vendor}{device.model ? ` · ${device.model}` : ''}</TableCell><TableCell dir='ltr' className='text-start'>{device.managementProtocol}</TableCell><TableCell><StatusBadge status={device.status} /></TableCell><TableCell className='text-xs text-muted-foreground'>{formatDate(device.lastSeenAt)}</TableCell></TableRow>)}{!query.isLoading && !query.data?.length && <TableRow><TableCell colSpan={5} className='h-24 text-center text-muted-foreground'>لا توجد أجهزة مسجلة بعد.</TableCell></TableRow>}</TableBody></Table></CardContent></Card>
    {canManage && <Card><CardHeader><CardTitle className='flex items-center gap-2'><Router className='size-4' /> إضافة جهاز</CardTitle><CardDescription>تُعرض الحالة كغير معروفة حتى وصول بيانات فعلية.</CardDescription></CardHeader><CardContent><form onSubmit={submit} className='grid gap-3'><div className='grid gap-2'><Label htmlFor='device-name'>اسم الجهاز</Label><Input id='device-name' value={name} onChange={(e) => setName(e.target.value)} required /></div><div className='grid gap-2'><Label htmlFor='device-site'>الموقع</Label><select id='device-site' className='h-9 rounded-md border border-input bg-background px-3 text-sm' value={siteId} onChange={(e) => setSiteId(e.target.value)} required><option value=''>اختر الموقع</option>{(sites.data ?? []).map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></div><div className='grid gap-2'><Label htmlFor='device-vendor'>الشركة المصنعة</Label><select id='device-vendor' className='h-9 rounded-md border border-input bg-background px-3 text-sm' value={vendor} onChange={(e) => setVendor(e.target.value)}><option value='mikrotik'>MikroTik</option><option value='ubiquiti'>Ubiquiti</option><option value='tp_link'>TP-Link</option><option value='totolink'>TOTOLINK</option><option value='generic_snmp'>Generic SNMP</option></select></div><div className='grid gap-2'><Label htmlFor='device-model'>الموديل</Label><Input id='device-model' value={model} onChange={(e) => setModel(e.target.value)} /></div><div className='grid gap-2'><Label htmlFor='device-protocol'>بروتوكول الإدارة</Label><select id='device-protocol' className='h-9 rounded-md border border-input bg-background px-3 text-sm' value={protocol} onChange={(e) => setProtocol(e.target.value)}><option value='manual'>يدوي</option><option value='routeros_api'>RouterOS API</option><option value='snmp_v2c'>SNMP v2c</option><option value='snmp_v3'>SNMP v3</option><option value='controller'>Controller</option></select></div><div className='grid gap-2'><Label htmlFor='device-address'>عنوان الإدارة</Label><Input id='device-address' dir='ltr' value={address} onChange={(e) => setAddress(e.target.value)} placeholder='192.0.2.1' /></div><Button disabled={mutation.isPending || !sites.data?.length}>{mutation.isPending ? 'جارٍ الحفظ...' : 'حفظ الجهاز'}</Button></form></CardContent></Card>}
  </div></PageShell>
}
