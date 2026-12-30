import { Link } from '@tanstack/react-router'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AuthLayout } from '../auth-layout'
import { SignUpForm } from './components/sign-up-form'
export function SignUp() {
  return <AuthLayout><Card className='gap-5 border-border/70 shadow-xl shadow-black/5'><CardHeader className='text-start'><CardTitle className='text-xl'>إنشاء مساحة عمل</CardTitle><CardDescription>أنشئ مؤسسة جديدة وابدأ بإضافة مواقع الشبكة والموصلات.</CardDescription></CardHeader><CardContent className='space-y-4'><SignUpForm /><p className='text-center text-sm text-muted-foreground'>لديك حساب بالفعل؟ <Link to='/sign-in' className='font-semibold text-primary underline-offset-4 hover:underline'>تسجيل الدخول</Link></p></CardContent></Card></AuthLayout>
}
