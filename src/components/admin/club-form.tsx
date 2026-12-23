'use client'
import { saveClub } from '@/actions/admin'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Field, Input, Textarea } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import type { Row } from '@/lib/utils'

export function ClubForm({ value }: { value: Row }) {
  const { t } = useI18n(); const { run, pending } = useAction()
  const fields: [string, string, string, ('area' | 'number' | 'email' | 'url' | 'tel')?][] = [['name_bn', 'ক্লাবের নাম', 'Club name (Bengali)'], ['name_en', 'ক্লাবের নাম (ইংরেজি)', 'Club name (English)'], ['motto_bn', 'মূলমন্ত্র', 'Motto (Bengali)'], ['motto_en', 'মূলমন্ত্র (ইংরেজি)', 'Motto (English)'], ['address_bn', 'ঠিকানা', 'Address (Bengali)'], ['address_en', 'ঠিকানা (ইংরেজি)', 'Address (English)'], ['founded_year', 'প্রতিষ্ঠার সাল', 'Founded', 'number'], ['phone', 'ফোন', 'Phone', 'tel'], ['email', 'ইমেইল', 'Email', 'email'], ['facebook_url', 'ফেসবুক লিংক', 'Facebook link', 'url'], ['youtube_url', 'ইউটিউব লিংক', 'YouTube link', 'url'], ['history_bn', 'ইতিহাস', 'History (Bengali)', 'area'], ['history_en', 'ইতিহাস (ইংরেজি)', 'History (English)', 'area'], ['mission_bn', 'লক্ষ্য', 'Mission (Bengali)', 'area'], ['mission_en', 'লক্ষ্য (ইংরেজি)', 'Mission (English)', 'area'], ['vision_bn', 'স্বপ্ন', 'Vision (Bengali)', 'area'], ['vision_en', 'স্বপ্ন (ইংরেজি)', 'Vision (English)', 'area']]
  return <form className="grid gap-4 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.currentTarget)); run(() => saveClub(v), { success: t('সংরক্ষণ হয়েছে', 'Saved') }) }}>{fields.map(([k, bn, en, type]) => <Field key={k} label={t(bn, en)}>{(p) => (type === 'area' ? <Textarea {...p} name={k} defaultValue={value[k] ?? ''} rows={5} /> : <Input {...p} name={k} type={type ?? 'text'} defaultValue={value[k] ?? ''} required={!type || type === 'number'} />)}</Field>)}<div className="md:col-span-2"><Button type="submit" loading={pending}>{t('সংরক্ষণ করুন', 'Save')}</Button></div></form>
}
