import type { Metadata } from 'next'
import { Avatar, Empty, PageHead } from '@/components/ui/display'
import { TabLinks } from '@/components/ui/tabs'
import { mediaUrl } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('কমিটি', 'Committee') } }

export default async function Committee({ searchParams }: { searchParams: Promise<{ term?: string }> }) {
  const { t, f } = await getI18n()
  const client = await db()
  const [{ data: terms }, { data: committees }, { data: positions }] = await Promise.all([
    client.from('committee_terms').select('*').order('start_date', { ascending: false }), client.from('committees').select('*').order('sort_order'), client.from('committee_positions').select('*').order('rank'),
  ])
  const term = terms?.find((x) => x.is_current) ?? terms?.[0]
  const wanted = (await searchParams).term
  const selected = terms?.find((x) => x.id === wanted) ?? term
  const { data: people } = selected ? await client.from('committee_directory').select('*').eq('term_id', selected.id).order('rank') : { data: [] as Row[] }
  const executive = committees?.find((c) => c.kind === 'executive')
  const holders = (id: string) => (people ?? []).filter((p) => p.position_id === id)
  const lead = (positions ?? []).filter((p) => p.committee_id === executive?.id)
  return (
    <div className="shell py-10">
      <PageHead title={t('কমিটি', 'Committee')}>{selected ? f.pick(selected) : t('পদ ও দায়িত্বের তালিকা। নতুন মেয়াদের নাম শিগগিরই যোগ হবে।', 'Positions and responsibilities. Names for the new term will follow.')}</PageHead>
      {(terms?.length ?? 0) > 1 && <TabLinks label={t('মেয়াদ', 'Terms')} current={selected?.id} tabs={terms!.map((x) => ({ key: x.id, href: `/committee?term=${x.id}`, label: f.pick(x) }))} />}
      <h2 className="mb-4 text-2xl">{f.pick(executive)}</h2>
      <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {lead.flatMap((p) => (holders(p.id).length ? holders(p.id) : [null]).map((h, i) => (
          <li key={`${p.id}${i}`} className="flex gap-4 border-t py-5">
            <Avatar src={mediaUrl(h?.photo_url)} name={h ? f.pick(h) : '?'} color={h ? undefined : '#b9c6be'} className="size-20 text-2xl" />
            <div className="min-w-0"><p className="font-semibold text-brand">{f.pick(p, 'title')}</p><p className="font-display text-xl font-bold leading-snug">{h ? f.pick(h) : <span className="text-muted-foreground">{t('পদ শূন্য', 'Vacant')}</span>}</p><p className="mt-0.5 text-[0.95rem] leading-snug text-muted-foreground">{f.pick(p, 'duties')}</p></div>
          </li>
        )))}
      </ul>
      <h2 className="mb-4 mt-12 text-2xl">{t('ক্রীড়া উপ-কমিটি', 'Sports sub-committees')}</h2>
      {!committees?.length ? <Empty title={t('কমিটির তথ্য নেই', 'No committees yet')} /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {committees.filter((c) => c.kind === 'sub').map((c) => {
            const members = (people ?? []).filter((p) => p.committee_id === c.id)
            return (
              <section key={c.id} className="rounded-lg border p-5"><h3 className="text-xl">{f.pick(c)}</h3><p className="text-muted-foreground">{f.pick(c, 'description')}</p>
                {members.length ? <ul className="mt-3 grid gap-2.5">{members.map((m) => <li key={m.id} className="flex items-center gap-3"><Avatar src={mediaUrl(m.photo_url)} name={f.pick(m)} /><span><span className="block font-semibold leading-tight">{f.pick(m)}</span><span className="text-[0.95rem] text-muted-foreground">{f.pick(m, 'title')}</span></span></li>)}</ul>
                  : <p className="mt-3 text-muted-foreground">{t('দায়িত্বপ্রাপ্তদের নাম এখনো যোগ হয়নি।', 'Members have not been added yet.')}</p>}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
