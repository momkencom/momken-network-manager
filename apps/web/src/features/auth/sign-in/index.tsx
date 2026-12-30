import { Link } from '@tanstack/react-router'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AuthLayout } from '../auth-layout'
import { UserAuthForm } from './components/user-auth-form'
export function SignIn() {
  return <AuthLayout><Card className='gap-5 border-border/70 shadow-xl shadow-black/5'><CardHeader className='text-start'><CardTitle className='text-xl'>تسجيل الدخول</CardTitle><CardDescription>أدخل بيانات مساحة العمل للمتابعة إلى لوحة إدارة الشبكة.</CardDescription></CardHeader><CardContent className='space-y-4'><UserAuthForm /><p className='text-center text-sm text-muted-foreground'>ليس لديك مساحة عمل؟ <Link to='/sign-up' className='font-semibold text-primary underline-offset-4 hover:underline'>إنشاء مساحة عمل</Link></p></CardContent></Card></AuthLayout>
}
