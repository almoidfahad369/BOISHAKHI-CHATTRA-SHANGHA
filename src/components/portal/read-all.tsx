'use client'
import { markNotificationsRead } from '@/actions/portal'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { useAction } from '@/components/use-action'

export function ReadAll() { const { t } = useI18n(); const { run, pending } = useAction(); return <Button variant="outline" loading={pending} onClick={() => run(markNotificationsRead)}>{t('সব পড়া হয়েছে', 'Mark all as read')}</Button> }
