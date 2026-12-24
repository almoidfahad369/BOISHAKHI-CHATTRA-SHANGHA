import { auditApi } from '@/lib/live/admin-routes'

export const GET = (request: Request) => auditApi(request, { params: Promise.resolve({ path: [''] }) })
