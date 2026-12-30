import { createFileRoute } from '@tanstack/react-router'
import { SitesPage } from '@/features/network/sites-page'
export const Route = createFileRoute('/_authenticated/sites/')({ component: SitesPage })
