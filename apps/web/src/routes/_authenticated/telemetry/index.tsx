import { createFileRoute } from '@tanstack/react-router'
import { TelemetryPage } from '@/features/network/telemetry-page'
export const Route = createFileRoute('/_authenticated/telemetry/')({ component: TelemetryPage })
