import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AuthLayout } from '../auth-layout'
import { UserAuthForm } from './components/user-auth-form'

export function SignIn() {
  return (
    <AuthLayout>
      <Card className='gap-5 border-border/70 shadow-xl shadow-black/5'>
        <CardHeader className='text-start'>
          <CardTitle className='text-xl'>تسجيل الدخول</CardTitle>
          <CardDescription>سجّل الدخول إلى حساب إدارة الشبكة باستخدام بريدك الإلكتروني وكلمة المرور.</CardDescription>
        </CardHeader>
        <CardContent className='space-y-4'>
          <UserAuthForm />
          <p className='text-center text-sm text-muted-foreground'>
            إنشاء الحسابات متاح لمسؤول النظام فقط. تواصل مع مسؤول MNM للحصول على حساب.
          </p>
        </CardContent>
      </Card>
    </AuthLayout>
  )
}
