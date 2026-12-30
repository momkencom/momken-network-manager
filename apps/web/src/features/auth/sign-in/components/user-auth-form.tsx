import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, LogIn } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/password-input'
import { apiRequest, errorMessage, type AuthResponse } from '@/features/network/api'
import { useAuthStore } from '@/stores/auth-store'

const schema = z.object({ tenantSlug: z.string().min(2, 'أدخل معرّف المؤسسة.'), email: z.email('أدخل بريداً إلكترونياً صحيحاً.'), password: z.string().min(1, 'أدخل كلمة المرور.') })
export function UserAuthForm() {
  const [loading, setLoading] = useState(false)
  const setSession = useAuthStore((state) => state.auth.setSession)
  const navigate = useNavigate()
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { tenantSlug: '', email: '', password: '' } })
  async function onSubmit(data: z.infer<typeof schema>) {
    setLoading(true)
    try {
      const session = await apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(data) }, false)
      setSession(session)
      toast.success('تم تسجيل الدخول بنجاح')
      await navigate({ to: '/' })
    } catch (error) { toast.error(errorMessage(error)) } finally { setLoading(false) }
  }
  return <Form {...form}><form onSubmit={form.handleSubmit(onSubmit)} className='grid gap-4'>
    <FormField control={form.control} name='tenantSlug' render={({ field }) => <FormItem><FormLabel>معرّف المؤسسة</FormLabel><FormControl><Input dir='ltr' placeholder='company-name' autoComplete='organization' {...field} /></FormControl><FormMessage /></FormItem>} />
    <FormField control={form.control} name='email' render={({ field }) => <FormItem><FormLabel>البريد الإلكتروني</FormLabel><FormControl><Input dir='ltr' type='email' placeholder='name@company.com' autoComplete='username' {...field} /></FormControl><FormMessage /></FormItem>} />
    <FormField control={form.control} name='password' render={({ field }) => <FormItem><FormLabel>كلمة المرور</FormLabel><FormControl><PasswordInput dir='ltr' autoComplete='current-password' placeholder='••••••••' {...field} /></FormControl><FormMessage /></FormItem>} />
    <Button className='mt-1 w-full' disabled={loading}>{loading ? <Loader2 className='animate-spin' /> : <LogIn />} دخول إلى مساحة العمل</Button>
  </form></Form>
}
