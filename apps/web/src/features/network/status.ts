const labels: Record<string, string> = {
  online: 'متصل', offline: 'غير متصل', unknown: 'غير معروف', degraded: 'أداء متدهور',
  active: 'نشط', offline: 'غير متصل', expired: 'شهادة منتهية', certificate_issued: 'تم إصدار الشهادة - بانتظار الاتصال', awaiting_certificate: 'بانتظار الشهادة', pending_enrollment: 'بانتظار التسجيل', revoked: 'ملغى',
}
export function formatDeviceStatus(status: string): string { return labels[status] ?? status }
export function formatDate(value?: string | null): string { return value ? new Intl.DateTimeFormat('ar', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—' }
