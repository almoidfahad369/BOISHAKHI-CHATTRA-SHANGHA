import { notFound } from 'next/navigation'
import { RecordManager } from '@/components/admin/record-manager'
import { SearchForm } from '@/components/admin/search-form'
import { PageHead } from '@/components/ui/display'
import { Pager } from '@/components/ui/pager'
import { PAGE, loadChoices, loadRecords } from '@/lib/admin-data'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { RESOURCES } from '@/lib/resources'

export default async function Manage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ page?: string; q?: string }> }) {
  const { key } = await params; const r = Object.hasOwn(RESOURCES, key) ? RESOURCES[key] : null
  if (!r?.page) notFound()
  await requirePage(...r.permission)
  const [{ t, f }, q] = await Promise.all([getI18n(), searchParams]); const page = Math.max(1, Number(q.page) || 1)
  const [{ rows, total }, choices] = await Promise.all([loadRecords(key, { page, q: q.q }), loadChoices([...r.fields, ...r.columns].map((x) => x.relation), f, t)])
  return <><PageHead title={t(...r.title)}>{r.intro && t(...r.intro)}</PageHead>{r.search && <SearchForm q={q.q} />}<RecordManager key={key} resource={key} rows={rows} choices={choices} /><Pager page={page} size={PAGE} total={total} base={`/admin/manage/${key}${q.q ? `?q=${encodeURIComponent(q.q)}` : ''}`} /></>
}
