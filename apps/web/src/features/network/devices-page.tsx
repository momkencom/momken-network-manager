import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, RefreshCw, Router, Search } from 'lucide-react'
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
import { apiRequest, errorMessage, type Connector, type Device, type Site } from './api'
import { formatDate } from './status'

export function DevicesPage() {
  const role = useAuthStore((state) => state.auth.user?.role)
  const canManage = role === 'client_admin' || role === 'operator'
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [name, setName] = useState('')
  const [siteId, setSiteId] = useState('')
  const [connectorId, setConnectorId] = useState('')
  const [vendor, setVendor] = useState('mikrotik')
  const [model, setModel] = useState('')
  const [protocol, setProtocol] = useState('manual')
  const [address, setAddress] = useState('')
  const sites = useQuery({ queryKey: ['sites'], queryFn: () => apiRequest<Site[]>('/sites') })
  const connectors = useQuery({ queryKey: ['connectors'], queryFn: () => apiRequest<Connector[]>('/edge/connectors') })
  const availableConnectors = (connectors.data ?? []).filter((connector) => connector.siteId === siteId && connector.status === 'active')
  const query = useQuery({ queryKey: ['devices'], queryFn: () => apiRequest<Device[]>('/devices') })
  const rows = useMemo(() => (query.data ?? []).filter((device) => `${device.name} ${device.vendor} ${device.model ?? ''} ${device.managementAddress ?? ''}`.toLowerCase().includes(search.toLowerCase())), [query.data, search])
  const mutation = useMutation({
    mutationFn: () => apiRequest<Device>(editingId ? `/devices/${editingId}` : '/devices', { method: editingId ? 'PATCH' : 'POST', body: JSON.stringify(editingId ? { name: name.trim(), model: model.trim() || null, managementProtocol: protocol, managementAddress: address.trim() || null } : { name: name.trim(), siteId, connectorId: connectorId || undefined, vendor, model: model.trim() || undefined, managementProtocol: protocol, managementAddress: address.trim() || undefined }) }),
    onSuccess: async () => { setOpen(false); setEditingId(null); setName(''); setModel(''); setAddress(''); setSiteId(''); setConnectorId(''); await client.invalidateQueries({ queryKey: ['devices'] }); toast.success(editingId ? 'تم تحديث الجهاز بنجاح' : 'تم تسجيل الجهاز بنجاح') },
    onError: (error) => toast.error(errorMessage(error)),
  })
  function submit(event: FormEvent) { event.preventDefault(); mutation.mutate() }
  function editDevice(device: Device) { setEditingId(device.id); setName(device.name); setModel(device.model ?? ''); setAddress(device.managementAddress ?? ''); setSiteId(device.siteId); setConnectorId(''); setVendor(device.vendor); setProtocol(device.managementProtocol); setOpen(true) }

  return (
    <PageShell title='الأجهزة' description='جرد أجهزة الشبكة ومتابعة حالتها وبروتوكولات إدارتها.'
      actions={<>{canManage && <Button onClick={() => { setEditingId(null); setName(''); setModel(''); setAddress(''); setSiteId(''); setConnectorId(''); setVendor('mikrotik'); setProtocol('manual'); setOpen(true) }} disabled={!sites.data?.length}><Plus className='me-2 size-4' /> إضافة جهاز</Button>}<Button variant='outline' size='icon' aria-label='تحديث الأجهزة' onClick={() => void query.refetch()} disabled={query.isFetching}><RefreshCw className={`size-4 ${query.isFetching ? 'animate-spin' : ''}`} /></Button></>}
    >
      <div className='grid gap-3 sm:grid-cols-3'>
        {[{label:'إجمالي الأجهزة',value:query.data?.length ?? 0},{label:'متصلة',value:(query.data ?? []).filter((x) => x.status === 'online').length},{label:'غير متصلة',value:(query.data ?? []).filter((x) => x.status === 'offline').length}].map((item) => <Card key={item.label}><CardContent className='p-4'><p className='text-xs text-muted-foreground'>{item.label}</p><p className='mt-1 text-2xl font-bold tabular-nums'>{query.isLoading ? '—' : item.value}</p></CardContent></Card>)}
      </div>
      <Card>
        <CardHeader className='gap-3 sm:flex-row sm:items-center sm:justify-between'><div><CardTitle>جرد الأجهزة</CardTitle><CardDescription>{query.data?.length ?? 0} جهاز مسجل ضمن حسابك</CardDescription></div><div className='relative w-full sm:max-w-xs'><Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' /><Input aria-label='البحث في الأجهزة' placeholder='ابحث بالاسم أو الشركة...' className='ps-9' value={search} onChange={(e) => setSearch(e.target.value)} /></div></CardHeader>
        <CardContent>
          <div className='grid gap-2 md:hidden'>
            {rows.map((device) => <div key={device.id} className='rounded-lg border p-3'>
              <div className='flex items-start justify-between gap-3'><div className='min-w-0'><p className='truncate font-semibold'>{device.name}</p><p className='mt-1 text-xs text-muted-foreground'>{device.vendor.replace(/_/g, ' ')}{device.model ? ` · ${device.model}` : ''}</p></div><div className='flex items-center gap-2'><StatusBadge status={device.status} />{canManage && <Button variant='ghost' size='icon' aria-label={`تعديل ${device.name}`} onClick={() => editDevice(device)}><Pencil className='size-4' /></Button>}</div></div>
              <div className='mt-3 flex items-center justify-between gap-2'><code dir='ltr' className='text-xs text-muted-foreground'>{device.managementProtocol}</code><span className='text-xs text-muted-foreground'>{formatDate(device.lastSeenAt)}</span></div>
            </div>)}
            {query.isLoading && <p className='py-6 text-center text-sm text-muted-foreground'>جارٍ تحميل الأجهزة...</p>}
            {!query.isLoading && rows.length === 0 && <p className='py-6 text-center text-sm text-muted-foreground'>{search ? 'لا توجد نتائج مطابقة.' : 'لا توجد أجهزة في الجرد بعد.'}</p>}
          </div>
          <div className='hidden overflow-x-auto md:block'><Table><TableHeader><TableRow><TableHead>الجهاز</TableHead><TableHead>الشركة / الموديل</TableHead><TableHead>بروتوكول الإدارة</TableHead><TableHead>الحالة</TableHead><TableHead>آخر ظهور</TableHead><TableHead className='w-16'>إجراءات</TableHead></TableRow></TableHeader><TableBody>
          {rows.map((device) => <TableRow key={device.id}><TableCell><div className='flex items-center gap-2'><span className='flex size-8 items-center justify-center rounded-lg bg-muted'><Router className='size-4' /></span><span className='font-medium'>{device.name}</span></div></TableCell><TableCell><span className='capitalize'>{device.vendor.replace(/_/g, ' ')}</span>{device.model && <span className='text-muted-foreground'> · {device.model}</span>}</TableCell><TableCell dir='ltr' className='text-start text-xs'>{device.managementProtocol}</TableCell><TableCell><StatusBadge status={device.status} /></TableCell><TableCell className='whitespace-nowrap text-xs text-muted-foreground'>{formatDate(device.lastSeenAt)}</TableCell><TableCell>{canManage && <Button variant='ghost' size='icon' aria-label={`تعديل ${device.name}`} onClick={() => editDevice(device)}><Pencil className='size-4' /></Button>}</TableCell></TableRow>)}
          {query.isLoading && <TableRow><TableCell colSpan={6} className='h-24 text-center text-muted-foreground'>جارٍ تحميل الأجهزة...</TableCell></TableRow>}
          {query.error && <TableRow><TableCell colSpan={6} className='h-24 text-center text-destructive'>{errorMessage(query.error)}</TableCell></TableRow>}
          {!query.isLoading && !query.error && rows.length === 0 && <TableRow><TableCell colSpan={6} className='h-28 text-center text-muted-foreground'>{search ? 'لا توجد نتائج مطابقة.' : 'لا توجد أجهزة في الجرد بعد.'}</TableCell></TableRow>}
        </TableBody></Table></div></CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}><DialogContent className='max-h-[90svh] overflow-y-auto'><DialogHeader><DialogTitle>{editingId ? 'تعديل بيانات الجهاز' : 'إضافة جهاز إلى الشبكة'}</DialogTitle><DialogDescription>{editingId ? 'يمكن تعديل البيانات الوصفية وبروتوكول الإدارة دون تغيير ارتباط الجهاز بالموقع أو الموصل.' : 'سجّل بيانات الجهاز الأساسية. ستظهر حالته كغير معروفة حتى وصول بيانات فعلية.'}</DialogDescription></DialogHeader>
        <form id='create-device-form' onSubmit={submit} className='grid gap-4'>
          <div className='grid gap-2'><Label htmlFor='device-name'>اسم الجهاز</Label><Input id='device-name' autoFocus value={name} onChange={(e) => setName(e.target.value)} required placeholder='مثال: راوتر التوزيع الرئيسي' /></div>
          <div className='grid gap-2'><Label htmlFor='device-site'>الموقع</Label><select id='device-site' disabled={!!editingId} className='h-10 rounded-md border border-input bg-background px-3 text-sm' value={siteId} onChange={(e) => { setSiteId(e.target.value); setConnectorId('') }} required><option value=''>اختر الموقع</option>{(sites.data ?? []).map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></div>
          <div className='grid gap-2'><Label htmlFor='device-connector'>الموصل الطرفي <span className='font-normal text-muted-foreground'>(اختياري)</span></Label><select id='device-connector' disabled={!!editingId || !siteId || availableConnectors.length === 0} className='h-10 rounded-md border border-input bg-background px-3 text-sm' value={connectorId} onChange={(e) => setConnectorId(e.target.value)}><option value=''>بدون موصل مرتبط</option>{availableConnectors.map((connector) => <option key={connector.id} value={connector.id}>{connector.name}</option>)}</select><p className='text-xs text-muted-foreground'>تظهر الموصلات النشطة المرتبطة بالموقع المختار فقط.</p></div>
          <div className='grid gap-2 sm:grid-cols-2'><div className='grid gap-2'><Label htmlFor='device-vendor'>الشركة المصنعة</Label><select id='device-vendor' disabled={!!editingId} className='h-10 rounded-md border border-input bg-background px-3 text-sm' value={vendor} onChange={(e) => setVendor(e.target.value)}><option value='mikrotik'>MikroTik</option><option value='ubiquiti'>Ubiquiti</option><option value='tp_link'>TP-Link</option><option value='totolink'>TOTOLINK</option><option value='generic_snmp'>Generic SNMP</option></select></div><div className='grid gap-2'><Label htmlFor='device-model'>الموديل</Label><Input id='device-model' value={model} onChange={(e) => setModel(e.target.value)} placeholder='اختياري' /></div></div>
          <div className='grid gap-2'><Label htmlFor='device-protocol'>بروتوكول الإدارة</Label><select id='device-protocol' className='h-10 rounded-md border border-input bg-background px-3 text-sm' value={protocol} onChange={(e) => setProtocol(e.target.value)}><option value='manual'>يدوي</option><option value='routeros_api'>RouterOS API</option><option value='snmp_v2c'>SNMP v2c</option><option value='snmp_v3'>SNMP v3</option><option value='controller'>Controller</option></select></div>
          <div className='grid gap-2'><Label htmlFor='device-address'>عنوان الإدارة <span className='font-normal text-muted-foreground'>(اختياري)</span></Label><Input id='device-address' dir='ltr' value={address} onChange={(e) => setAddress(e.target.value)} placeholder='192.0.2.1' /></div>
        </form>
        <DialogFooter><Button variant='outline' onClick={() => setOpen(false)}>إلغاء</Button><Button type='submit' form='create-device-form' disabled={mutation.isPending || !name.trim() || !siteId}>{mutation.isPending ? 'جارٍ الحفظ...' : editingId ? 'حفظ التعديلات' : 'حفظ الجهاز'}</Button></DialogFooter>
      </DialogContent></Dialog>
    </PageShell>
  )
}
