import { RecordManager } from '@/components/admin/record-manager'
import { Empty, PageHead, Panel } from '@/components/ui/display'
import { TabLinks } from '@/components/ui/tabs'
import { loadChoices, loadRecords } from '@/lib/admin-data'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'

export default async function Committee({ searchParams }: { searchParams: Promise<{ tab?: string; term?: string }> }) {
  await requirePage('committee.manage'); const [{ t, f }, q] = await Promise.all([getI18n(), searchParams]); const tab = ['terms', 'positions'].includes(q.tab ?? '') ? q.tab! : 'people'
  const terms = await loadRecords('terms', { size: 50 }); const term = terms.rows.find((x) => x.id === q.term) ?? terms.rows.find((x) => x.is_current) ?? terms.rows[0]
  const choices = await loadChoices(tab === 'people' ? ['positions', 'members'] : ['committees'], f, t)
  return (
    <><PageHead title={t('কমিটি', 'Committee')}>{t('প্রতি মেয়াদের দায়িত্বপ্রাপ্তদের আলাদা করে রাখুন। পুরোনো মেয়াদ ওয়েবসাইটে ইতিহাস হিসেবে থাকবে।', 'Keep office holders by term. Past terms stay on the website as history.')}</PageHead>
      <TabLinks label={t('কমিটি', 'Committee')} current={tab} tabs={[{ key: 'people', href: '/admin/committee', label: t('দায়িত্বপ্রাপ্তরা', 'Office holders') }, { key: 'terms', href: '/admin/committee?tab=terms', label: t('মেয়াদ', 'Terms') }, { key: 'positions', href: '/admin/committee?tab=positions', label: t('পদ ও দায়িত্ব', 'Positions') }]} />
      {tab === 'terms' && <RecordManager resource="terms" rows={terms.rows} choices={{}} />}
      {tab === 'positions' && <RecordManager resource="positions" rows={(await loadRecords('positions', { size: 200 })).rows} choices={choices} />}
      {tab === 'people' && (term ? <>{terms.rows.length > 1 && <TabLinks label={t('মেয়াদ', 'Terms')} current={term.id} tabs={terms.rows.map((x) => ({ key: x.id, href: `/admin/committee?term=${x.id}`, label: f.pick(x) }))} />}<RecordManager key={term.id} heading={f.pick(term)} resource="assignments" fixed={{ term_id: term.id }} rows={(await loadRecords('assignments', { size: 200, fixed: { term_id: term.id } })).rows} choices={choices} /></> : <Panel><Empty title={t('আগে একটি মেয়াদ যোগ করুন', 'Add a term first')}>{t('“মেয়াদ” ট্যাবে গিয়ে বর্তমান কমিটির শুরু ও শেষের তারিখ দিন।', 'Open the Terms tab and enter when the current committee starts and ends.')}</Empty></Panel>)}</>
  )
}
