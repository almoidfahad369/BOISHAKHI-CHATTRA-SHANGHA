'use client'
import type { ReactNode } from 'react'
import { Trash2 } from 'lucide-react'
import { useI18n } from '@/components/i18n-provider'
import { bplApi } from './client'
import { ReasonButton } from './forms'

/**
 * Removes a record for good. The row leaves the database, it is not marked withdrawn or hidden,
 * and the reason of the removal stays in the audit log. Every BPL section that holds records uses this one button.
 */
export function DeleteRecord({ path, id, name, title, body, quick, label, onDone, children }: { path: string; id: string; name?: string; title?: string; body?: string; quick?: string[]; label?: string; onDone?: () => void; children?: ReactNode }) {
  const { t } = useI18n()
  const who = name ? `${name} ` : ''
  return (
    <ReasonButton
      variant="ghost"
      title={title ?? t(`${who}মুছবেন?`, `Delete ${name ?? 'this record'}?`)}
      body={body ?? t(`${who}রেকর্ডটি ডাটাবেস থেকে পুরোপুরি মুছে যাবে। কারণটি অডিট লগে থাকবে।`, `${name ? `${name}: ` : ''}the record is removed from the database for good. The reason stays in the audit log.`)}
      confirm={t('মুছুন', 'Delete')}
      success={t('মুছে ফেলা হয়েছে', 'Deleted')}
      quick={quick}
      send={(reason) => bplApi('DELETE', `${path}/${id}`, { reason })}
      onDone={onDone}
      aria-label={label ?? t(`${who}মুছুন`, `Delete ${name ?? 'record'}`)}
    >
      {children ?? <Trash2 aria-hidden />}
    </ReasonButton>
  )
}
