import { useState, type FormEvent } from 'react'
import { KeyRound, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { apiRequest, errorMessage, type UserRole } from '@/features/network/api'
import { useAuthStore } from '@/stores/auth-store'
import { ContentSection } from '../components/content-section'

const roleLabels: Record<UserRole, string> = {
  global_admin: 'مسؤول النظام',
  client_admin: 'مدير الحساب',
  operator: 'مشغّل',
  viewer: 'مشاهد',
}

export function SettingsAccount() {
  const user = useAuthStore((state) => state.auth.user)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)

  async function changePassword(event: FormEvent) {
    event.preventDefault()
    if (newPassword !== confirmPassword) {
      toast.error('كلمتا المرور غير متطابقتين')
      return
    }
    if (newPassword.length < 12) {
      toast.error('كلمة المرور الجديدة يجب ألا تقل عن 12 حرفاً')
      return
    }
    setLoading(true)
    try {
      await apiRequest<{ updated: boolean }>('/auth/me/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      toast.success('تم تحديث كلمة المرور')
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setLoading(false)
    }
  }

  return (
    <ContentSection title='الحساب' desc='بيانات حساب المستخدم المستقل وإعدادات الأمان.'>
      <div className='grid gap-5'>
        <Card>
          <CardHeader><CardTitle>هوية الحساب</CardTitle><CardDescription>هذا المستخدم هو حساب العميل ومالك موارده داخل MNM.</CardDescription></CardHeader>
          <CardContent className='grid gap-4 sm:grid-cols-2'>
            <div className='grid gap-1'><span className='text-sm text-muted-foreground'>البريد الإلكتروني</span><span dir='ltr' className='text-start font-medium'>{user?.email ?? '—'}</span></div>
            <div className='grid gap-1'><span className='text-sm text-muted-foreground'>الدور</span><span className='font-medium'>{user ? roleLabels[user.role] : '—'}</span></div>
            <div className='grid gap-1 sm:col-span-2'><span className='text-sm text-muted-foreground'>معرّف الحساب</span><code dir='ltr' className='break-all text-xs'>{user?.id ?? '—'}</code></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className='flex items-center gap-2'><KeyRound className='size-4' /> تغيير كلمة المرور</CardTitle><CardDescription>استخدم كلمة مرور فريدة لا تقل عن 12 حرفاً.</CardDescription></CardHeader>
          <CardContent>
            <form onSubmit={changePassword} className='grid max-w-xl gap-4'>
              <div className='grid gap-2'><Label htmlFor='current-password'>كلمة المرور الحالية</Label><Input id='current-password' type='password' dir='ltr' autoComplete='current-password' required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></div>
              <div className='grid gap-2'><Label htmlFor='new-password'>كلمة المرور الجديدة</Label><Input id='new-password' type='password' dir='ltr' autoComplete='new-password' minLength={12} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></div>
              <div className='grid gap-2'><Label htmlFor='confirm-password'>تأكيد كلمة المرور الجديدة</Label><Input id='confirm-password' type='password' dir='ltr' autoComplete='new-password' minLength={12} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></div>
              <Button type='submit' disabled={loading || !currentPassword || newPassword.length < 12 || !confirmPassword}>
                {loading && <Loader2 className='me-2 size-4 animate-spin' />} تحديث كلمة المرور
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </ContentSection>
  )
}
