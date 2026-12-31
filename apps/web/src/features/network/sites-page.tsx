import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageShell } from './components/page-shell'
import { useAuthStore } from '@/stores/auth-store'
import { StatusBadge } from './components/status-badge'
import { apiRequest, errorMessage, type Site } from './api'

export function SitesPage() {
  const role = useAuthStore((state) => state.auth.user?.role)
  const canManage = role === 'client_admin' || role === 'operator'
  const client = useQueryClient(); const [name, setName] = useState(''); const [slug, setSlug] = useState('')
  const query = useQuery({ queryKey: ['sites'], queryFn: () => apiRequest<Site[]>('/sites') })
  const mutation = useMutation({ mutationFn: () => apiRequest<Site>('/sites', { method: 'POST', body: JSON.stringify({ name, slug }) }), onSuccess: async () => { setName(''); setSlug(''); await client.invalidateQueries({ queryKey: ['sites'] }); toast.success('تم إنشاء الموقع') }, onError: (e) => toast.error(errorMessage(e)) })
  function submit(event: FormEvent) { event.preventDefault(); mutation.mutate() }
  return <PageShell title='المواقع' description='إدارة مواقع الشبكة وربط الموصلات الطرفية بها'><div className='grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]'>
    <Card><CardHeader><CardTitle>المواقع المسجلة</CardTitle><CardDescription>{query.data?.length ?? 0} موقع</CardDescription></CardHeader><CardContent><Table><TableHeader><TableRow><TableHead>اسم الموقع</TableHead><TableHead>المعرّف</TableHead><TableHead>الموقع الجغرافي</TableHead><TableHead>الحالة</TableHead></TableRow></TableHeader><TableBody>{(query.data ?? []).map((site) => <TableRow key={site.id}><TableCell className='font-medium'>{site.name}</TableCell><TableCell dir='ltr' className='text-start'>{site.slug}</TableCell><TableCell>{site.location || '—'}</TableCell><TableCell><StatusBadge status={site.status ?? 'active'} /></TableCell></TableRow>)}{!query.isLoading && !query.data?.length && <TableRow><TableCell colSpan={4} className='h-24 text-center text-muted-foreground'>لا توجد مواقع بعد.</TableCell></TableRow>}</TableBody></Table></CardContent></Card>
    {canManage && <Card><CardHeader><CardTitle className='flex items-center gap-2'><Plus className='size-4' /> إضافة موقع</CardTitle><CardDescription>أضف موقعاً تابعاً لمساحة العمل الحالية.</CardDescription></CardHeader><CardContent><form onSubmit={submit} className='grid gap-4'><div className='grid gap-2'><Label htmlFor='site-name'>اسم الموقع</Label><Input id='site-name' value={name} onChange={(e) => setName(e.target.value)} minLength={2} required /></div><div className='grid gap-2'><Label htmlFor='site-slug'>المعرّف</Label><Input id='site-slug' dir='ltr' value={slug} onChange={(e) => setSlug(e.target.value)} pattern='[a-z0-9]+(?:-[a-z0-9]+)*' placeholder='north-site' required /></div><Button disabled={mutation.isPending}>{mutation.isPending ? 'جارٍ الحفظ...' : 'إنشاء الموقع'}</Button></form></CardContent></Card>}
  </div></PageShell>
}
