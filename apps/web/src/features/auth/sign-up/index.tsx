import { Link } from '@tanstack/react-router'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AuthLayout } from '../auth-layout'

export function SignUp() {
  return (
    <AuthLayout>
      <Card className='gap-5 border-border/70 shadow-xl shadow-black/5'>
        <CardHeader className='text-start'>
          <CardTitle className='text-xl'>إنشاء الحساب</CardTitle>
          <CardDescription>لا يتوفر التسجيل الذاتي في MNM. يقوم مسؤول النظام بإنشاء حسابات العملاء.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className='text-center text-sm text-muted-foreground'>
            لديك حساب بالفعل؟ <Link to='/sign-in' className='font-semibold text-primary underline-offset-4 hover:underline'>تسجيل الدخول</Link>
          </p>
        </CardContent>
      </Card>
    </AuthLayout>
  )
}
