import { Badge } from '@/components/ui/badge'
import { formatDeviceStatus } from '../status'
export function StatusBadge({ status }: { status: string }) {
  const variant = status === 'online' || status === 'active' ? 'default' : status === 'offline' || status === 'revoked' ? 'destructive' : 'secondary'
  return <Badge variant={variant}>{formatDeviceStatus(status)}</Badge>
}
