import { Activity, LayoutDashboard, MapPin, RadioTower, Router, Settings } from 'lucide-react'
import type { SidebarData } from '../types'

export const sidebarData: SidebarData = {
  user: { name: 'MNM User', email: '', avatar: '' },
  navGroups: [
    {
      title: 'الرئيسية',
      items: [{ title: 'نظرة عامة', url: '/', icon: LayoutDashboard }],
    },
    {
      title: 'إدارة الشبكة',
      items: [
        { title: 'المواقع', url: '/sites', icon: MapPin },
        { title: 'الموصلات الطرفية', url: '/connectors', icon: RadioTower },
        { title: 'الأجهزة', url: '/devices', icon: Router },
        { title: 'بيانات القياس', url: '/telemetry', icon: Activity },
      ],
    },
    {
      title: 'الحساب',
      items: [{ title: 'الإعدادات', url: '/settings', icon: Settings }],
    },
  ],
}
