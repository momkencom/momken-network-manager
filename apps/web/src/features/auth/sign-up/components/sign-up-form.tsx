import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/password-input'
import { apiRequest, errorMessage, type AuthResponse } from '@/features/network/api'
import { useAuthStore } from '@/stores/auth-store'

const schema = z.object({ organizationName: z.string().min(2, 'اسم المؤسسة مطلوب.'), tenantSlug: z.string().min(2).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'استخدم أحرفاً صغيرة وأرقاماً وشرطات فقط.'), email: z.email('أدخل بريداً إلكترونياً صحيحاً.'), password: z.string().min(12, 'كلمة المرور يجب ألا تقل عن 12 حرفاً.'), confirmPassword: z.string().min(1) }).refine((data) => data.password === data.confirmPassword, { message: 'كلمتا المرور غير متطابقتين.', path: ['confirmPassword'] })
export function SignUpForm() {
  const [loading, setLoading] = useState(false)
  const setSession = useAuthStore((state) => state.auth.setSession)
  const navigate = useNavigate()
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { organizationName: '', tenantSlug: '', email: '', password: '', confirmPassword: '' } })
  async function onSubmit(data: z.infer<typeof schema>) {
    setLoading(true)
    try {
      const payload = { organizationName: data.organizationName, tenantSlug: data.tenantSlug, email: data.email, password: data.password }
      const session = await apiRequest<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(payload) }, false)
      setSession(session)
      toast.success('تم إنشاء مساحة العمل')
      await navigate({ to: '/' })
    } catch (error) { toast.error(errorMessage(error)) } finally { setLoading(false) }
  }
  return <Form {...form}><form onSubmit={form.handleSubmit(onSubmit)} className='grid gap-3'>
    <FormField control={form.control} name='organizationName' render={({ field }) => <FormItem><FormLabel>اسم المؤسسة</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>} />
    <FormField control={form.control} name='tenantSlug' render={({ field }) => <FormItem><FormLabel>معرّف المؤسسة</FormLabel><FormControl><Input dir='ltr' placeholder='company-name' {...field} /></FormControl><FormMessage /></FormItem>} />
    <FormField control={form.control} name='email' render={({ field }) => <FormItem><FormLabel>البريد الإلكتروني</FormLabel><FormControl><Input dir='ltr' type='email' autoComplete='email' {...field} /></FormControl><FormMessage /></FormItem>} />
    <FormField control={form.control} name='password' render={({ field }) => <FormItem><FormLabel>كلمة المرور</FormLabel><FormControl><PasswordInput dir='ltr' autoComplete='new-password' {...field} /></FormControl><FormMessage /></FormItem>} />
    <FormField control={form.control} name='confirmPassword' render={({ field }) => <FormItem><FormLabel>تأكيد كلمة المرور</FormLabel><FormControl><PasswordInput dir='ltr' autoComplete='new-password' {...field} /></FormControl><FormMessage /></FormItem>} />
    <Button className='mt-1 w-full' disabled={loading}>{loading ? <Loader2 className='animate-spin' /> : <UserPlus />} إنشاء مساحة العمل</Button>
  </form></Form>
}
