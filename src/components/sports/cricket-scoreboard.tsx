import { Table } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'
import { label } from '@/lib/labels'
import { rate } from '@/lib/match'
import type { MatchData } from '@/lib/scoring'
import type { Row } from '@/lib/utils'
import { Ball } from './ball'

export async function CricketScoreboard({ data }: { data: MatchData }) {
  const { t, f } = await getI18n(); const { innings, batting, bowling, balls, match } = data
  const who = new Map(data.players.map((p) => [p.id as string, f.pick(p)])); const name = (id?: string | null) => (id ? who.get(id) ?? '—' : '—')
  const side = (id: string) => f.pick(match, id === match.team_a_id ? 'a' : 'b')
  const live = match.status === 'live' ? innings.at(-1) : undefined
  const bat = (id: string | null) => batting.find((b) => b.innings_id === live?.id && b.player_id === id); const bowl = bowling.find((b) => b.innings_id === live?.id && b.player_id === live?.bowler_id)
  const out = (b: Row) => !b.wicket_type ? t('অপরাজিত', 'not out') : b.wicket_type === 'caught' ? `${t('ক্যাচ', 'c')} ${name(b.fielder_id)}, ${t('বোলার', 'b')} ${name(b.bowler_id)}` : b.wicket_type === 'run_out' ? `${t('রান আউট', 'run out')}${b.fielder_id ? ` (${name(b.fielder_id)})` : ''}` : `${label('wicket', b.wicket_type, t)}, ${name(b.bowler_id)}`
  const overs = live ? [...Map.groupBy(balls.filter((b) => b.innings_id === live.id), (b) => b.over_no as number)].reverse().slice(0, 4) : []
  const need = live?.target ? live.target - live.runs : null; const left = live ? live.overs_limit * 6 - live.legal_balls : 0
  return (
    <div className="grid gap-6">
      {live && (
        <section className="grid gap-5 rounded-lg border bg-card p-5 *:min-w-0 lg:grid-cols-[1.2fr_1fr]" aria-label={t('বর্তমান অবস্থা', 'Current state')}>
          <div>
            <Table caption={t('ক্রিজে', 'At the crease')} className="tnum" head={[t('ব্যাটার', 'Batter'), t('রান', 'R'), t('বল', 'B'), t('৪', '4s'), t('৬', '6s'), t('স্ট্রা. রেট', 'SR')]}>
              {[live.striker_id, live.non_striker_id].filter(Boolean).map((id, i) => { const b = bat(id); return <tr key={id}><td className="font-semibold">{name(id)}{i === 0 && <span className="ml-1 text-primary" title={t('স্ট্রাইকে', 'On strike')}>*</span>}</td><td className="text-xl font-bold">{f.num(b?.runs ?? 0)}</td><td>{f.num(b?.balls ?? 0)}</td><td>{f.num(b?.fours ?? 0)}</td><td>{f.num(b?.sixes ?? 0)}</td><td>{b?.balls ? f.num((b.runs * 100) / b.balls, 1) : '—'}</td></tr> })}
            </Table>
            <p className="mt-3 border-t pt-3 sm:px-5">{t('বোলার', 'Bowler')} <strong>{name(live.bowler_id)}</strong>{bowl && <span className="tnum text-muted-foreground"> {f.num(bowl.wickets)}/{f.num(bowl.runs)} ({f.overs(bowl.balls)})</span>}</p>
          </div>
          <div className="grid content-between gap-4">
            <dl className="grid grid-cols-3 gap-3">{[[t('রান রেট', 'Run rate'), f.num(rate(live.runs, live.legal_balls), 2)], ...(need !== null ? [[t('লক্ষ্য', 'Target'), f.num(live.target)], [t('প্রয়োজনীয় রেট', 'Required rate'), left > 0 && need > 0 ? f.num(rate(need, left), 2) : '—']] : [[t('সম্ভাব্য স্কোর', 'Projected'), live.legal_balls ? f.num(Math.round(rate(live.runs, live.legal_balls) * live.overs_limit)) : '—']])].map(([k, v]) => <div key={k}><dt className="text-[0.95rem] text-muted-foreground">{k}</dt><dd className="tnum text-3xl font-bold">{v}</dd></div>)}</dl>
            <div className="grid gap-2">{overs.map(([o, list]) => <div key={o} className="flex items-center gap-3"><span className="w-20 shrink-0 text-[0.95rem] text-muted-foreground">{t(`${f.num(o + 1)} ওভার`, `Over ${o + 1}`)}</span><span className="flex flex-wrap gap-1.5">{list.map((b) => <Ball key={b.id} ball={b} f={f} />)}</span></div>)}</div>
          </div>
        </section>
      )}
      {innings.map((i) => { const fall: Row[] = []; let runs = 0; for (const b of balls.filter((y) => y.innings_id === i.id)) { runs += b.runs_bat + b.runs_extra; if (b.wicket_type) fall.push({ ...b, at: runs }) } return (
        <section key={i.id} className="overflow-hidden rounded-lg border bg-card">
          <header className="flex flex-wrap items-baseline justify-between gap-2 border-b px-5 py-3"><h2 className="text-2xl">{side(i.batting_team_id)}</h2><p className="tnum text-2xl font-extrabold">{f.num(i.runs)}/{f.num(i.wickets)} <span className="text-base font-medium text-muted-foreground">({f.overs(i.legal_balls)} {t('ওভার', 'overs')})</span></p></header>
          <Table caption={t('ব্যাটিং', 'Batting')} className="tnum" head={[t('ব্যাটার', 'Batter'), t('রান', 'R'), t('বল', 'B'), t('৪', '4s'), t('৬', '6s'), t('স্ট্রা. রেট', 'SR')]}>{batting.filter((b) => b.innings_id === i.id).map((b) => <tr key={b.player_id}><td><span className="block min-w-40 font-semibold">{name(b.player_id)}</span><span className="text-[0.95rem] text-muted-foreground">{out(b)}</span></td><td className="text-lg font-bold">{f.num(b.runs)}</td><td>{f.num(b.balls)}</td><td>{f.num(b.fours)}</td><td>{f.num(b.sixes)}</td><td>{b.balls ? f.num((b.runs * 100) / b.balls, 1) : '—'}</td></tr>)}</Table>
          <p className="border-t px-5 py-3 text-muted-foreground">{t('অতিরিক্ত', 'Extras')} <strong className="text-foreground">{f.num(i.extras)}</strong>{fall.length > 0 && <>. {t('উইকেট পতন', 'Fall of wickets')} {fall.map((w, n) => `${f.num(n + 1)}-${f.num(w.at)} (${name(w.dismissed_id)}, ${f.digits(`${w.over_no}.${w.ball_no}`)})`).join(', ')}</>}</p>
          <Table caption={t('বোলিং', 'Bowling')} className="tnum border-t" head={[t('বোলার', 'Bowler'), t('ওভার', 'O'), t('রান', 'R'), t('উইকেট', 'W'), t('ইকোনমি', 'Econ'), t('ওয়াইড', 'Wd'), t('নো', 'Nb')]}>{bowling.filter((b) => b.innings_id === i.id).map((b) => <tr key={b.player_id}><td className="min-w-40 font-semibold">{name(b.player_id)}</td><td>{f.overs(b.balls)}</td><td>{f.num(b.runs)}</td><td className="text-lg font-bold">{f.num(b.wickets)}</td><td>{f.num(rate(b.runs, b.balls), 2)}</td><td>{f.num(b.wides)}</td><td>{f.num(b.noballs)}</td></tr>)}</Table>
        </section>) })}
    </div>
  )
}
