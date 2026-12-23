import { SeasonActions, SeasonForm } from '@/components/bpl/season-tools'
import { Button } from '@/components/ui/button'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { getSeasons, openBpl } from '@/lib/bpl/data'
import { nameOf } from '@/lib/bpl/text'
import { todayInDhaka } from '@/lib/i18n'
import type { Row } from '@/lib/utils'

export default async function Seasons() {
  const { t, f } = await openBpl('/admin/bpl/seasons'); const seasons = await getSeasons(); const year = Number(todayInDhaka().slice(0, 4))
  return (
    <>
      <PageHead title={t('সিজন', 'Seasons')} action={<SeasonForm year={year} />}>{t('একসঙ্গে একটি সিজনই সক্রিয় থাকে। শেষ হওয়া সিজন আর্কাইভ করলে তা শুধু দেখা যায়।', 'Only one season is active at a time. An archived season can be viewed but not changed.')}</PageHead>
      <Panel flush>{seasons.length ? <ul className="divide-y">{seasons.map((s) => { const c = s.settings_json as Row; return (
        <li key={s.id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-5">
          <div><p className="flex flex-wrap items-center gap-2"><span className="font-display text-xl font-bold">{nameOf(s, f)}</span><Badge tone={s.is_active ? 'green' : 'neutral'}>{s.is_active ? t('সক্রিয়', 'Active') : s.archived_at ? t('আর্কাইভ', 'Archived') : t('সক্রিয় নয়', 'Not active')}</Badge></p>
            <p className="text-muted-foreground">{f.digits(s.year)}, {s.is_active && c.registration_open ? t('আবেদন খোলা', 'applications open') : t('আবেদন বন্ধ', 'applications closed')}{c.registration_deadline && `, ${t('শেষ তারিখ', 'deadline')} ${f.date(c.registration_deadline)}`}, {t('দলের বাজেট', 'team budget')} {f.money(c.team_budget)}</p></div>
          <div className="flex flex-wrap gap-2"><SeasonActions season={s} year={year} /><Button asChild size="sm" variant="outline"><a href={`/api/admin/bpl/export/season-report?season=${s.id}`}>{t('রিপোর্ট PDF', 'Report PDF')}</a></Button></div>
        </li>) })}</ul> : <Empty title={t('এখনো কোনো সিজন নেই', 'No seasons yet')}>{t('“নতুন সিজন” চেপে শুরু করুন, তারপর সিজনটি সক্রিয় করুন।', 'Start with “New season”, then set it active.')}</Empty>}</Panel>
    </>
  )
}
