import { createFileRoute } from '@tanstack/react-router'
import { ConnectorsPage } from '@/features/network/connectors-page'
export const Route = createFileRoute('/_authenticated/connectors/')({ component: ConnectorsPage })
