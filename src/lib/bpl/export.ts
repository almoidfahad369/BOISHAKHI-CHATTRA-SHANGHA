import 'server-only'
import writeXlsxFile from 'write-excel-file/node'
import { csvCell } from '@/lib/files-server'
import { todayInDhaka } from '@/lib/i18n'
import { label } from '@/lib/labels'
import type { Row } from '@/lib/utils'
import { ApiError, type Ctx } from './api'
import { getApplications, getAwards, getLeaders, getMatch, getMatches, getPlayers, getPoints, getTeams } from './data'
import { report, type Column } from './pdf'
import { rateOf, bowlerTakes, scorecard } from './scorecard'
import { bplResult, isDone, nameOf, sideName, versus } from './text'

const TYPES = { pdf: 'application/pdf', csv: 'text/csv; charset=utf-8', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
const file = (body: Buffer | string, kind: keyof typeof TYPES, name: string) => new Response(typeof body === 'string' ? body : new Uint8Array(body), { headers: { 'Content-Type': TYPES[kind], 'Content-Disposition': `attachment; filename="${name}-${todayInDhaka()}.${kind}"`, 'Cache-Control': 'no-store' } })
const open = (c: Ctx, title: string, subtitle: string, landscape = false) => report({ title, subtitle, landscape, club: c.t('বৈশাখী ছাত্র সংঘ, পূর্বধলা, নেত্রকোনা', 'Boishakhi Chhatra Shangha, Purbadhala, Netrokona'), pageLabel: (p, n) => c.t(`পৃষ্ঠা ${c.f.num(p)}/${c.f.num(n)}`, `Page ${p}/${n}`) })
type Doc = ReturnType<typeof open>

export async function exportFile(c: Ctx) {
  const format = c.query.get('format') ?? 'pdf'
  if (c.id === 'players' && ['csv', 'xlsx', 'pdf'].includes(format)) return players(c, format as keyof typeof TYPES)
  if (format !== 'pdf') throw new ApiError('NOT_FOUND')
  if (c.id === 'points-table') { const s = await c.season(); const doc = open(c, c.t('পয়েন্ট টেবিল', 'Points table'), nameOf(s, c.f)); await points(c, doc, s.id); return file(await doc.finish(), 'pdf', 'bpl-points') }
  if (c.id === 'scorecard') return card(c)
  if (c.id === 'season-report') return seasonReport(c)
  throw new ApiError('NOT_FOUND')
}

async function players(c: Ctx, format: keyof typeof TYPES) {
  const { t, f } = c; const season = await c.season(); const applications: Row[] = []
  for (let page = 1; ; page++) { const r = await getApplications(season.id, { status: 'approved', page, size: 1000 }); applications.push(...r.rows); if (applications.length >= r.total || !r.rows.length) break }
  const [list, teams] = await Promise.all([getPlayers(season.id), getTeams(season.id, true)])
  const app = new Map(applications.map((a) => [a.id, a])); const team = new Map(teams.map((x) => [x.id, nameOf(x, f)]))
  const sorted = [...list].sort((a, b) => (team.get(a.team_id) ?? '~').localeCompare(team.get(b.team_id) ?? '~', 'bn') || a.name_bn.localeCompare(b.name_bn, 'bn'))
  const head = [t('নাম', 'Name'), t('ইংরেজি নাম', 'English name'), t('সদস্য আইডি', 'Member ID'), t('মোবাইল', 'Mobile'), t('এলাকা', 'Area'), t('ভূমিকা', 'Role'), t('ব্যাটিং', 'Batting'), t('বোলিং', 'Bowling'), t('দল', 'Team'), t('জার্সি', 'Jersey'), t('মূল্য (টাকা)', 'Price (BDT)'), t('অবস্থা', 'Availability')]
  const lines = sorted.map((p) => { const a = app.get(p.application_id) ?? {}; return [p.name_bn, p.name_en, a.membership_id ?? '', a.mobile ?? '', f.pick(a, 'area'), label('bplRole', p.playing_role, t), label('batting', a.batting_style, t), label('bowling', a.bowling_style, t), team.get(p.team_id) ?? '', p.jersey_no ?? '', Number(p.price), label('availability', p.availability_status, t)] as (string | number)[] })
  if (format === 'csv') return file(`\uFEFF${[head, ...lines].map((r) => r.map(csvCell).join(',')).join('\r\n')}`, 'csv', 'bpl-players')
  if (format === 'xlsx') {
    const sheet = [head.map((value) => ({ value, fontWeight: 'bold' as const, backgroundColor: '#0B6E2E', textColor: '#FFFFFF' })), ...lines.map((r) => r.map((value) => ({ value, type: typeof value === 'number' ? Number : String })))]
    return file(await writeXlsxFile(sheet as never, { columns: head.map((_, i) => ({ width: [24, 24, 16, 15, 18, 16, 14, 20, 22, 9, 14, 16][i] })), stickyRowsCount: 1 } as never).toBuffer(), 'xlsx', 'bpl-players')
  }
  const doc = open(c, t('খেলোয়াড় তালিকা', 'Player list'), `${nameOf(season, f)}, ${t(`${f.num(lines.length)} জন`, `${lines.length} players`)}`, true); const keep = [0, 2, 3, 4, 5, 6, 7, 8, 9]
  const width = [150, 95, 85, 95, 85, 65, 110, 110, 45]
  doc.table(keep.map((k, i) => ({ label: head[k], width: width[i], bold: i === 0 })), lines.map((r) => keep.map((k) => (k === 9 && r[k] !== '' ? f.num(r[k]) : r[k]))), t('এখনো কোনো খেলোয়াড় অনুমোদিত হননি।', 'No players have been approved yet.'))
  return file(await doc.finish(), 'pdf', 'bpl-players')
}

async function points(c: Ctx, doc: Doc, season: string) {
  const { t, f } = c; const list = await getPoints(season); const right = (text: string, width = 48): Column => ({ label: text, width, align: 'right' })
  const groups = Map.groupBy(list, (r) => `${r.tournament_id}|${r.group_name ?? ''}`)
  if (!groups.size) return doc.text(t('এখনো কোনো গ্রুপ পর্বের ম্যাচ নেই।', 'There are no group matches yet.'))
  for (const g of groups.values()) {
    doc.heading(`${nameOf(g[0], f, 'tournament_name')}${g[0].group_name ? `, ${t('গ্রুপ', 'Group')} ${g[0].group_name}` : ''}`)
    doc.table([right('#', 24), { label: t('দল', 'Team'), width: 190, bold: true }, right(t('ম্যাচ', 'P')), right(t('জয়', 'W')), right(t('হার', 'L')), right(t('টাই/ফলহীন', 'T/NR'), 66), right(t('রান রেট', 'NRR'), 62), { ...right(t('পয়েন্ট', 'Pts'), 54), bold: true }],
      g.map((r) => [f.num(r.place), `${nameOf(r, f)}${r.is_manual_override ? ' *' : ''}`, f.num(r.played), f.num(r.won), f.num(r.lost), f.num(r.tie), `${Number(r.nrr) > 0 ? '+' : ''}${f.num(r.nrr, 3)}`, f.num(r.points)]))
    if (g.some((r) => r.is_manual_override)) doc.text(t('* কমিটির সিদ্ধান্তে হাতে বদলানো।', '* Changed by hand on the committee’s decision.'))
  }
}

async function card(c: Ctx) {
  const { t, f } = c; const d = await getMatch(c.query.get('match') ?? ''); if (!d) throw new ApiError('NOT_FOUND')
  const m = d.match; const who = new Map(d.players.map((p) => [p.id, f.pick(p)])); const name = (id: string | null) => who.get(id ?? '') ?? '—'
  const doc = open(c, versus(m, f, t), [nameOf(m, f, 'tournament_name'), t(`ম্যাচ ${f.num(m.match_no)}`, `Match ${m.match_no}`), m.venue, m.match_datetime && `${f.date(m.match_datetime)}, ${f.time(m.match_datetime)}`].filter(Boolean).join(', '))
  doc.text(bplResult(m, f, t) || label('bplMatch', m.status, t), true)
  const meta = [m.mom_bn && `${t('ম্যাচ সেরা', 'Man of the Match')}: ${f.pick(m, 'mom')}`, m.umpire_name && `${t('আম্পায়ার', 'Umpire')}: ${m.umpire_name}`, m.result_json?.note].filter(Boolean); if (meta.length) doc.text(meta.join('    '))
  if (!d.innings.length) doc.text(t('এই ম্যাচের বল-বাই-বল স্কোর নেই।', 'There is no ball-by-ball score for this match.'))
  const out = (o: Row | null) => !o ? t('অপরাজিত', 'not out') : [label('wicket', o.type, t), o.fielder_id && name(o.fielder_id), bowlerTakes(o.type) && `${t('বো', 'b')} ${name(o.bowler_id)}`].filter(Boolean).join(', ')
  const n = (text: string, width = 40): Column => ({ label: text, width, align: 'right' })
  for (const i of d.innings) {
    const s = scorecard(i, d.balls.filter((b) => b.innings_id === i.id)); const x = i.extras_json as Row; const extras = x.wide + x.noball + x.bye + x.legbye
    doc.heading(`${sideName(m, i.batting_team_id === m.team_a_id ? 'a' : 'b', f, t)}  ${f.num(i.total_runs)}/${f.num(i.wickets)} (${f.overs(i.legal_balls)} ${t('ওভার', 'overs')})`, i.target ? t(`লক্ষ্য ${f.num(i.target)}, ${f.num(i.overs_limit)} ওভারে`, `Target ${i.target} in ${i.overs_limit} overs`) : undefined)
    doc.table([{ label: t('ব্যাটার', 'Batter'), width: 130, bold: true }, { label: t('আউট', 'Dismissal'), width: 180 }, n(t('রান', 'R')), n(t('বল', 'B')), n('4s', 32), n('6s', 32), n(t('স্ট্রাইক রেট', 'SR'), 62)], s.batting.map((b) => [name(b.player_id), out(b.out), f.num(b.runs), f.num(b.balls), f.num(b.fours), f.num(b.sixes), b.balls ? f.num((b.runs * 100) / b.balls, 1) : '—']))
    doc.text(`${t('অতিরিক্ত', 'Extras')} ${f.num(extras)} (${t('ওয়াইড', 'wd')} ${f.num(x.wide)}, ${t('নো', 'nb')} ${f.num(x.noball)}, ${t('বাই', 'b')} ${f.num(x.bye)}, ${t('লেগ বাই', 'lb')} ${f.num(x.legbye)})`)
    if (s.fall.length) doc.text(`${t('উইকেট পতন', 'Fall of wickets')}: ${s.fall.map((w) => `${f.num(w.runs)}/${f.num(w.wicket)} ${name(w.player_id)} (${f.overs(w.balls)})`).join(', ')}`)
    doc.table([{ label: t('বোলার', 'Bowler'), width: 190, bold: true }, n(t('ওভার', 'O'), 50), n(t('মেডেন', 'M'), 50), n(t('রান', 'R'), 50), n(t('উইকেট', 'W'), 54), n(t('ইকোনমি', 'Econ'), 64)], s.bowling.map((b) => [name(b.player_id), f.overs(b.balls), f.num(b.maidens), f.num(b.runs), f.num(b.wickets), f.num(rateOf(b.runs, b.balls), 2)]))
  }
  return file(await doc.finish(), 'pdf', `bpl-scorecard-${m.match_no}`)
}

async function seasonReport(c: Ctx) {
  const { t, f } = c; const s = await c.season(); const [o, teams, matches, awards, players, runs, wickets] = await Promise.all([c.rpc<Row>('bpl_overview', { p_season: s.id }), getTeams(s.id, true), getMatches(s.id), getAwards(s.id), getPlayers(s.id), getLeaders(s.id, 'runs', { limit: 10 }), getLeaders(s.id, 'wickets', { limit: 10 })])
  const doc = open(c, t('সিজন রিপোর্ট', 'Season report'), nameOf(s, f)); const none = t('এখনো তথ্য নেই।', 'Nothing recorded yet.')
  doc.text(t(`আবেদন ${f.num(o.applications.total)}টি (অনুমোদিত ${f.num(o.applications.approved)}, প্রত্যাখ্যাত ${f.num(o.applications.rejected)}, অপেক্ষমাণ ${f.num(o.applications.pending)}), দল ${f.num(o.teams)}টি, খেলোয়াড় ${f.num(o.players)} জন, সমাপ্ত ম্যাচ ${f.num(o.matches.completed)}টি।`,
    `${o.applications.total} applications (${o.applications.approved} approved, ${o.applications.rejected} rejected, ${o.applications.pending} pending), ${o.teams} teams, ${o.players} players, ${o.matches.completed} matches completed.`))
  doc.heading(t('পুরস্কার', 'Awards')); doc.table([{ label: t('পুরস্কার', 'Award'), width: 200 }, { label: t('বিজয়ী', 'Winner'), width: 300, bold: true }], ['champion', 'runner_up', 'best_batsman', 'best_bowler', 'best_all_rounder'].flatMap((k) => { const a = awards.find((x) => x.award === k); return a ? [[label('bplAward', k, t), a.team_id ? nameOf(teams.find((x) => x.id === a.team_id), f) : f.pick(players.find((x) => x.id === a.player_id))]] : [] }), none)
  await points(c, doc, s.id)
  const n = (text: string, width = 60): Column => ({ label: text, width, align: 'right' }); const lead: Column[] = [{ label: t('খেলোয়াড়', 'Player'), width: 170, bold: true }, { label: t('দল', 'Team'), width: 140 }]
  doc.heading(t('সবচেয়ে বেশি রান', 'Most runs')); doc.table([...lead, n(t('রান', 'Runs')), n(t('ইনিংস', 'Inns')), n(t('স্ট্রাইক রেট', 'SR'), 70)], runs.map((p) => [f.pick(p), nameOf(p, f, 'team_name'), f.num(p.runs), f.num(p.innings), f.num(p.strike_rate, 1)]), none)
  doc.heading(t('সবচেয়ে বেশি উইকেট', 'Most wickets')); doc.table([...lead, n(t('উইকেট', 'Wkts')), n(t('ওভার', 'Overs')), n(t('ইকোনমি', 'Econ'), 70)], wickets.map((p) => [f.pick(p), nameOf(p, f, 'team_name'), f.num(p.wickets), f.overs(p.balls_bowled), f.num(p.economy, 2)]), none)
  doc.heading(t('ম্যাচের ফল', 'Match results')); doc.table([{ ...n('#', 26) }, { label: t('ম্যাচ', 'Match'), width: 230, bold: true }, { label: t('তারিখ', 'Date'), width: 90 }, { label: t('ফল', 'Result'), width: 220 }], matches.filter(isDone).map((m) => [f.num(m.match_no), versus(m, f, t), f.date(m.match_datetime), bplResult(m, f, t)]), none)
  return file(await doc.finish(), 'pdf', `bpl-season-${s.year}`)
}
