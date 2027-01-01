import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MapPin, Pencil, Plus, RefreshCw, Search } from 'lucide-react'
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
import { apiRequest, errorMessage, type Site } from './api'

export function SitesPage() {
  const role = useAuthStore((state) => state.auth.user?.role)
  const canManage = role === 'client_admin' || role === 'operator'
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [location, setLocation] = useState('')
  const [search, setSearch] = useState('')
  const query = useQuery({ queryKey: ['sites'], queryFn: () => apiRequest<Site[]>('/sites') })
  const rows = useMemo(() => (query.data ?? []).filter((site) => `${site.name} ${site.slug} ${site.location ?? ''}`.toLowerCase().includes(search.toLowerCase())), [query.data, search])
  const mutation = useMutation({
    mutationFn: () => apiRequest<Site>(editingId ? `/sites/${editingId}` : '/sites', { method: editingId ? 'PATCH' : 'POST', body: JSON.stringify({ name: name.trim(), slug: slug.trim(), location: location.trim() || null }) }),
    onSuccess: async () => {
      setOpen(false); setEditingId(null); setName(''); setSlug(''); setLocation('')
      await client.invalidateQueries({ queryKey: ['sites'] })
      toast.success(editingId ? 'تم تحديث الموقع بنجاح' : 'تم إنشاء الموقع بنجاح')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  function submit(event: FormEvent) { event.preventDefault(); mutation.mutate() }
  function editSite(site: Site) { setEditingId(site.id); setName(site.name); setSlug(site.slug); setLocation(site.location ?? ''); setOpen(true) }

  return (
    <PageShell title='المواقع' description='نظّم مواقع الشبكة ونقاط الخدمة واربط كل موقع بموصلاته وأجهزته.'
      actions={<>{canManage && <Button onClick={() => { setEditingId(null); setName(''); setSlug(''); setLocation(''); setOpen(true) }}><Plus className='me-2 size-4' /> إضافة موقع</Button>}<Button variant='outline' size='icon' aria-label='تحديث المواقع' onClick={() => void query.refetch()} disabled={query.isFetching}><RefreshCw className={`size-4 ${query.isFetching ? 'animate-spin' : ''}`} /></Button></>}
    >
      <Card>
        <CardHeader className='gap-3 sm:flex-row sm:items-center sm:justify-between'>
          <div><CardTitle>قائمة المواقع</CardTitle><CardDescription>{query.data?.length ?? 0} موقع ضمن الحساب الحالي</CardDescription></div>
          <div className='relative w-full sm:max-w-xs'><Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' /><Input aria-label='البحث في المواقع' placeholder='ابحث بالاسم أو المعرّف...' className='ps-9' value={search} onChange={(event) => setSearch(event.target.value)} /></div>
        </CardHeader>
        <CardContent>
          {query.error && <div role='alert' className='mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive'>{errorMessage(query.error)} <Button size='sm' variant='ghost' onClick={() => void query.refetch()}>إعادة المحاولة</Button></div>}
          <div className='grid gap-2 md:hidden'>
            {rows.map((site) => <div key={site.id} className='rounded-lg border p-3'>
              <div className='flex items-start justify-between gap-3'><div className='min-w-0'><p className='truncate font-semibold'>{site.name}</p><code dir='ltr' className='mt-1 block text-xs text-muted-foreground'>{site.slug}</code></div><div className='flex items-center gap-2'><StatusBadge status={site.status ?? 'active'} />{canManage && <Button variant='ghost' size='icon' aria-label={`تعديل ${site.name}`} onClick={() => editSite(site)}><Pencil className='size-4' /></Button>}</div></div>
              {site.location && <p className='mt-2 text-xs text-muted-foreground'>{site.location}</p>}
            </div>)}
            {query.isLoading && <p className='py-6 text-center text-sm text-muted-foreground'>جارٍ تحميل المواقع...</p>}
            {!query.isLoading && rows.length === 0 && <p className='py-6 text-center text-sm text-muted-foreground'>{search ? 'لا توجد نتائج مطابقة.' : 'لا توجد مواقع بعد.'}</p>}
          </div>
          <div className='hidden overflow-x-auto md:block'>
            <Table>
              <TableHeader><TableRow><TableHead>الموقع</TableHead><TableHead>المعرّف</TableHead><TableHead>الموقع الجغرافي</TableHead><TableHead>الحالة</TableHead><TableHead className='w-16'>إجراءات</TableHead></TableRow></TableHeader>
              <TableBody>
                {rows.map((site) => <TableRow key={site.id}><TableCell><div className='flex items-center gap-2'><span className='flex size-8 items-center justify-center rounded-lg bg-muted'><MapPin className='size-4' /></span><span className='font-medium'>{site.name}</span></div></TableCell><TableCell dir='ltr' className='text-start'>{site.slug}</TableCell><TableCell>{site.location || '—'}</TableCell><TableCell><StatusBadge status={site.status ?? 'active'} /></TableCell><TableCell>{canManage && <Button variant='ghost' size='icon' aria-label={`تعديل ${site.name}`} onClick={() => editSite(site)}><Pencil className='size-4' /></Button>}</TableCell></TableRow>)}
                {query.isLoading && <TableRow><TableCell colSpan={5} className='h-28 text-center text-muted-foreground'>جارٍ تحميل المواقع...</TableCell></TableRow>}
                {!query.isLoading && rows.length === 0 && <TableRow><TableCell colSpan={5} className='h-32 text-center'><div className='mx-auto grid max-w-xs justify-items-center gap-2'><MapPin className='size-7 text-muted-foreground' /><p className='font-medium'>{search ? 'لا توجد نتائج مطابقة' : 'لا توجد مواقع بعد'}</p><p className='text-xs text-muted-foreground'>{search ? 'جرّب كلمة بحث أخرى.' : 'أضف أول موقع لتبدأ تنظيم شبكة الحساب.'}</p></div></TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingId ? 'تعديل بيانات الموقع' : 'إضافة موقع جديد'}</DialogTitle><DialogDescription>تُحفظ التغييرات ضمن حسابك الحالي فقط.</DialogDescription></DialogHeader>
          <form id='create-site-form' onSubmit={submit} className='grid gap-4'>
            <div className='grid gap-2'><Label htmlFor='site-name'>اسم الموقع</Label><Input id='site-name' autoFocus value={name} onChange={(event) => setName(event.target.value)} minLength={2} required placeholder='مثال: فرع صنعاء' /></div>
            <div className='grid gap-2'><Label htmlFor='site-slug'>المعرّف الفريد</Label><Input id='site-slug' dir='ltr' value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase().replace(/\s+/g, '-'))} pattern='[a-z0-9]+(?:-[a-z0-9]+)*' required placeholder='sanaa-branch' /><p className='text-xs text-muted-foreground'>أحرف إنجليزية صغيرة وأرقام وشرطة فقط.</p></div>
            <div className='grid gap-2'><Label htmlFor='site-location'>الوصف الجغرافي <span className='font-normal text-muted-foreground'>(اختياري)</span></Label><Input id='site-location' minLength={2} value={location} onChange={(event) => setLocation(event.target.value)} placeholder='المدينة أو الحي' /></div>
          </form>
          <DialogFooter><Button variant='outline' type='button' onClick={() => setOpen(false)}>إلغاء</Button><Button type='submit' form='create-site-form' disabled={mutation.isPending || name.trim().length < 2 || !slug.trim()}>{mutation.isPending ? 'جارٍ الحفظ...' : editingId ? 'حفظ التعديلات' : 'حفظ الموقع'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  )
}
