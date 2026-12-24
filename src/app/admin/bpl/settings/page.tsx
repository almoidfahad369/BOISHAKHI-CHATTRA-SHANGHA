import { SettingsForm } from '@/components/bpl/admin-tools'
import { NoSeason } from '@/components/bpl/no-season'
import { PageHead, Panel } from '@/components/ui/display'
import { getSettings, openBpl } from '@/lib/bpl/data'
import { nameOf } from '@/lib/bpl/text'

export default async function Settings() {
  const { t, f, season, editable } = await openBpl('/admin/bpl/settings')
  if (!season) return <NoSeason />
  const s = await getSettings(season.id); const on = (v: boolean) => (v ? t('চালু', 'On') : t('বন্ধ', 'Off'))
  const list = [[t('জয়ে পয়েন্ট', 'Points for a win'), f.num(s.points_win)], [t('টাই বা ফলহীন ম্যাচে', 'Tie or no result'), f.num(s.points_tie)], [t('হারে', 'Loss'), f.num(s.points_loss)], [t('প্রতি ইনিংসে ওভার (নতুন টুর্নামেন্ট)', 'Overs per innings (new tournaments)'), f.num(s.overs_per_match)], [t('একাদশে খেলোয়াড়', 'Players per side'), f.num(s.players_per_side)], [t('নেট রান রেট', 'Net run rate'), on(s.nrr_enabled)], [t('স্ট্রাইক নিজে থেকে বদল', 'Automatic strike rotation'), on(s.auto_strike_rotation)], [t('ইনিংস নিজে থেকে শেষ', 'Automatic end of innings'), on(s.auto_end_innings)], [t('বল বাতিলের সময়সীমা', 'Time limit for undo'), s.undo_window_minutes ? t(`${f.num(s.undo_window_minutes)} মিনিট`, `${s.undo_window_minutes} minutes`) : t('সীমা নেই', 'No limit')], [t('সংশোধিত লক্ষ্য (DLS)', 'Revised target (DLS)'), on(s.dls_enabled)]]
  return (
    <>
      <PageHead title={t('BPL সেটিংস', 'BPL settings')} action={editable && <SettingsForm settings={s} season={season.id} />}>{t(`${nameOf(season, f)}-এর খেলার নিয়ম। প্রতিটি বদল অডিটে থাকে।`, `Playing rules for ${nameOf(season, f)}. Every change is audited.`)}</PageHead>
      <Panel flush className="max-w-2xl"><dl className="divide-y">{list.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-4 py-3 sm:px-5"><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl></Panel>
    </>
  )
}
