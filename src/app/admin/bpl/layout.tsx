import type { ReactNode } from 'react'
import { BplTabs, SeasonPicker } from '@/components/bpl/nav'
import { can, requirePage } from '@/lib/auth'
import { bplNeed } from '@/lib/bpl/access'
import { getSeason, getSeasons } from '@/lib/bpl/data'
import { getI18n } from '@/lib/i18n-server'

export default async function BplLayout({ children }: { children: ReactNode }) {
  const access = await requirePage('bpl.manage', 'bpl.score'); const [{ t }, seasons, season] = await Promise.all([getI18n(), getSeasons(), getSeason()])
  const tabs = ([['', t('সারসংক্ষেপ', 'Overview')], ['/seasons', t('সিজন', 'Seasons')], ['/applications', t('আবেদন', 'Applications')], ['/players', t('খেলোয়াড়', 'Players')], ['/teams', t('দল', 'Teams')], ['/lottery', t('লটারি', 'Lottery')], ['/tournaments', t('টুর্নামেন্ট', 'Tournaments')], ['/matches', t('ম্যাচ', 'Matches')], ['/scoring', t('স্কোরিং', 'Scoring')], ['/results', t('ফলাফল', 'Results')], ['/points-table', t('পয়েন্ট টেবিল', 'Points table')], ['/stats', t('পরিসংখ্যান', 'Statistics')], ['/scorers', t('স্কোরার', 'Scorers')], ['/settings', t('সেটিংস', 'Settings')], ['/audit', t('অডিট', 'Audit')]] as const)
    .map(([path, label]) => ({ href: `/admin/bpl${path}`, key: path || 'home', label })).filter((x) => can(access, ...bplNeed(x.href)!))
  return (
    <div className="bpl">
      <div className="no-print mb-4 overflow-hidden rounded-lg bg-[var(--bpl-green)]"><div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"><p className="font-display text-xl font-bold text-white">{t('বৈশাখী প্রিমিয়ার লিগ', 'Boishakhi Premier League')}</p>{season && can(access, 'bpl.manage') && <SeasonPicker seasons={seasons} current={season.id} />}</div><div className="bpl-stripe" /></div>
      {tabs.length > 1 && <BplTabs tabs={tabs} />}
      {season?.archived_at && <p className="mb-4 rounded-md bg-[#ffd166]/40 px-4 py-3 font-medium">{t('এই সিজন আর্কাইভ করা। সব তথ্য দেখা যাবে, কিন্তু বদলানো যাবে না।', 'This season is archived. Everything can be viewed but not changed.')}</p>}
      {children}
    </div>
  )
}
