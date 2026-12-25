'use client'
import { useState } from 'react'
import { CalendarPlus, Lock, LockOpen, Pencil, Plus, Trophy, UserCheck } from 'lucide-react'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Field, Input, Textarea } from '@/components/ui/form'
import type { Choice } from '@/lib/admin-data'
import { nameOf, sideName, versus } from '@/lib/bpl/text'
import { toLocalInput } from '@/lib/i18n'
import { OPTIONS, type Option } from '@/lib/labels'
import type { Row } from '@/lib/utils'
import { bplApi } from './client'
import { DeleteRecord } from './delete'
import { Choose, FormDialog, ReasonButton, Search, Text } from './forms'

export function TournamentForm({ tournament: x, season, overs, fixed }: { tournament?: Row; season: string; overs: number; fixed?: boolean }) {
  const { t } = useI18n()
  return (
    <FormDialog title={x ? t('টুর্নামেন্ট সম্পাদনা', 'Edit tournament') : t('নতুন টুর্নামেন্ট', 'New tournament')} submit={t('সংরক্ষণ করুন', 'Save')} success={x ? t('টুর্নামেন্ট হালনাগাদ হয়েছে', 'Tournament updated') : t('টুর্নামেন্ট তৈরি হয়েছে', 'Tournament created')} send={(v) => bplApi(x ? 'PATCH' : 'POST', x ? `tournaments/${x.id}` : `tournaments?season=${season}`, fixed ? { ...v, format: x!.format } : v)}
      trigger={x ? <Button size="sm" variant="outline"><Pencil aria-hidden />{t('সম্পাদনা', 'Edit')}</Button> : <Button><Plus aria-hidden />{t('নতুন টুর্নামেন্ট', 'New tournament')}</Button>}>
      <Text name="name" label={t('নাম (বাংলা)', 'Name (Bengali)')} value={x?.name} required minLength={2} maxLength={120} /><Text name="name_en" label={t('নাম (ইংরেজি)', 'Name (English)')} value={x?.name_en} maxLength={120} />
      {fixed ? <p className="self-center text-muted-foreground">{t('সূচি তৈরি হয়ে যাওয়ায় ফরম্যাট বদলানো যাবে না।', 'The format is fixed because fixtures exist.')}</p> : <Choose name="format" label={t('ফরম্যাট', 'Format')} from="bplFormat" value={x?.format ?? 'round_robin'} />}
      <Text name="overs_per_match" label={t('প্রতি ইনিংসে ওভার', 'Overs per innings')} type="number" min={1} max={50} value={x?.overs_per_match ?? overs} required />
      <Text name="slot_minutes" label={t('এক ম্যাচের সময় (মিনিট)', 'Length of a match (minutes)')} type="number" min={30} max={600} value={x?.settings_json?.slot_minutes ?? 180} required hint={t('এই সময়ের মধ্যে একই ভেন্যু বা দলের দুটি ম্যাচ রাখা যায় না', 'No venue or team can have two matches within this time')} />
    </FormDialog>
  )
}

/** Teams are listed in seed order: the higher seeds meet later in a knockout. */
export function FixtureForm({ tournament: x, teams, existing, today }: { tournament: Row; teams: Row[]; existing: number; today: string }) {
  const { t, f } = useI18n(); const minutes = x.settings_json?.slot_minutes ?? 180; const digits = (list: number[]) => list.map((n) => ({ value: String(n), label: f.num(n) }))
  return (
    <FormDialog wide title={t(`${nameOf(x, f)}: সূচি তৈরি`, `${nameOf(x, f)}: generate fixtures`)} submit={existing ? t('আগের সূচি বাদ দিয়ে তৈরি করুন', 'Replace fixtures') : t('সূচি তৈরি করুন', 'Generate fixtures')} danger={!!existing} success={t('সূচি তৈরি হয়েছে', 'Fixtures generated')} disabled={teams.length < 2}
      description={existing ? t(`আগের ${f.num(existing)}টি ম্যাচ মুছে নতুন সূচি হবে। কোনো ম্যাচ শুরু হয়ে থাকলে তা সম্ভব নয়।`, `The ${existing} existing matches are deleted first. This is refused once any match has started.`) : t('একই সময়ে একই ভেন্যু বা দলের দুটি ম্যাচ পড়বে না।', 'No venue or team is ever used twice at the same time.')}
      send={(v) => bplApi('POST', `tournaments/${x.id}/generate-fixtures`, { ...v, venues: String(v.venues).split('\n').map((s) => s.trim()).filter(Boolean), replace: !!existing })}
      trigger={<Button size="sm" variant={existing ? 'outline' : 'primary'}><CalendarPlus aria-hidden />{existing ? t('সূচি আবার তৈরি', 'Regenerate fixtures') : t('সূচি তৈরি', 'Generate fixtures')}</Button>}>
      <fieldset className="sm:col-span-2"><legend className="mb-2 font-medium">{t('অংশ নেওয়া দল (শক্তির ক্রমে)', 'Teams taking part (in seed order)')}</legend>{teams.length < 2 ? <p className="font-semibold">{t('আগে কমপক্ষে দুটি দল তৈরি করুন।', 'Create at least two teams first.')}</p> : <div className="grid gap-2 sm:grid-cols-2">{teams.map((y) => <label key={y.id} className="flex min-h-11 items-center gap-3 rounded-md border px-3"><input type="checkbox" name="team_ids" data-list="1" value={y.id} defaultChecked className="size-5 accent-brand" />{nameOf(y, f)}</label>)}</div>}</fieldset>
      <Text name="start_date" label={t('প্রথম দিন', 'First day')} type="date" value={today} required /><Text name="time" label={t('প্রথম ম্যাচের সময়', 'First match time')} type="time" value="09:00" required />
      <Text name="per_day" label={t('দিনে কয়টি সময়', 'Time slots per day')} type="number" min={1} max={8} value={2} required /><Text name="gap_minutes" label={t('দুই সময়ের ব্যবধান (মিনিট)', 'Minutes between slots')} type="number" min={Math.min(minutes, 600)} max={600} value={minutes} required />
      <Field label={t('ভেন্যু (প্রতি লাইনে একটি)', 'Venues (one per line)')} required className="sm:col-span-2" hint={t('একাধিক ভেন্যু দিলে একই সময়ে আলাদা মাঠে ম্যাচ হবে', 'With several venues, matches run side by side')}>{(p) => <Textarea {...p} name="venues" rows={2} required defaultValue={t('কলেজ মাঠ, পূর্বধলা', 'College Ground, Purbadhala')} />}</Field>
      {x.format !== 'knockout' && <Choose name="legs" label={t('প্রতি জোড়া কতবার খেলবে', 'Each pair plays')} options={[{ value: '1', label: t('একবার', 'Once') }, { value: '2', label: t('দুইবার', 'Twice') }]} value="1" />}
      {x.format === 'group_knockout' && <><Choose name="groups" label={t('গ্রুপ', 'Groups')} options={digits([2, 4])} value="2" /><Choose name="qualifiers" label={t('প্রতি গ্রুপ থেকে নকআউটে', 'Qualify from each group')} options={digits([1, 2, 4])} value="2" /></>}
    </FormDialog>
  )
}
export function DeleteTournament({ tournament: x }: { tournament: Row }) {
  const { t, f } = useI18n(); const name = nameOf(x, f)
  return <DeleteRecord path="tournaments" id={x.id as string} name={name} title={t(`${name} মুছবেন?`, `Delete ${name}?`)} body={t(`${name} ও এর সব ম্যাচ, ইনিংস ও স্কোরকার্ড ডাটাবেস থেকে মুছে যাবে। কারণটি অডিট লগে থাকবে।`, `${name}, its matches, innings and scorecards are removed from the database for good. The reason stays in the audit log.`)} />
}

export function MatchForm({ match: m, tournaments, teams, umpires }: { match?: Row; tournaments: Row[]; teams: Choice[]; umpires: Choice[] }) {
  const { t, f } = useI18n(); const [tour, setTour] = useState<string>(tournaments[0]?.id ?? ''); const cup = tournaments.find((x) => x.id === tour)?.format === 'knockout'; const started = !!m && m.status !== 'scheduled'
  const stages = (OPTIONS.matchStage as Option[]).filter(([k]) => k !== 'third_place' && !(cup && k === 'group')).map(([value, bn, en]) => ({ value, label: t(bn, en) })); const none = m ? t('নির্ধারিত হয়নি', 'To be decided') : undefined
  return (
    <FormDialog title={m ? t('ম্যাচ সম্পাদনা', 'Edit match') : t('নতুন ম্যাচ', 'New match')} description={m && versus(m, f, t)} submit={t('সংরক্ষণ করুন', 'Save')} success={m ? t('ম্যাচ হালনাগাদ হয়েছে', 'Match updated') : t('ম্যাচ তৈরি হয়েছে', 'Match created')} send={(v) => bplApi(m ? 'PATCH' : 'POST', m ? `matches/${m.id}` : 'matches', v)}
      trigger={m ? <Button size="sm" variant="outline"><Pencil aria-hidden />{started ? t('আম্পায়ার', 'Umpire') : t('সময় ও ভেন্যু', 'Time and venue')}</Button> : <Button disabled={!tournaments.length || teams.length < 2}><Plus aria-hidden />{t('নতুন ম্যাচ', 'New match')}</Button>}>
      {!m && <><Choose name="tournament_id" label={t('টুর্নামেন্ট', 'Tournament')} options={tournaments.map((x) => ({ value: x.id, label: nameOf(x, f) }))} value={tour} onChange={setTour} className="sm:col-span-2" /><Choose key={tour} name="stage" label={t('পর্ব', 'Stage')} options={stages} value={cup ? 'round' : 'group'} /><Text name="group_name" label={t('গ্রুপ', 'Group')} maxLength={1} placeholder="A" hint={t('কেবল গ্রুপ পর্বের জন্য', 'Group stage only')} /></>}
      {!started && <><Choose name="team_a_id" label={t('প্রথম দল', 'First team')} options={teams} value={m?.team_a_id} required={!m} empty={none} /><Choose name="team_b_id" label={t('দ্বিতীয় দল', 'Second team')} options={teams} value={m?.team_b_id} required={!m} empty={none} />
        <Text name="match_datetime" label={t('তারিখ ও সময়', 'Date and time')} type="datetime-local" value={toLocalInput(m?.match_datetime)} /><Text name="venue" label={t('ভেন্যু', 'Venue')} value={m?.venue} maxLength={120} /></>}
      <Search name="umpire_id" label={t('আম্পায়ার (ক্লাবের সদস্য)', 'Umpire (club member)')} options={umpires} value={m?.umpire_id} className="sm:col-span-2" />
    </FormDialog>
  )
}
export type MatchScorer = { id: string; name: string; level: string }
export function AssignScorer({ match: m, scorers }: { match: Row; scorers: MatchScorer[] }) {
  const { t, f } = useI18n(); const now = scorers.filter((s) => s.level !== 'none'); const primary = now.find((s) => s.level === 'primary')
  const people = now.map((s) => `${s.name} (${s.level === 'primary' ? t('প্রধান', 'primary') : t('শুধু দেখা', 'view only')})`).join(', ')
  return (
    <FormDialog title={t('স্কোরারের দায়িত্ব', 'Assign scorer')} description={`${versus(m, f, t)}. ${people ? `${t('এখন', 'Now')}: ${people}` : t('এখনো কেউ নেই।', 'Nobody yet.')}`} submit={t('সংরক্ষণ করুন', 'Save')} success={t('স্কোরার হালনাগাদ হয়েছে', 'Scorer updated')} disabled={!scorers.length} send={(v) => bplApi('POST', `matches/${m.id}/scorer`, v)}
      trigger={<Button size="sm" variant="outline"><UserCheck aria-hidden />{primary ? `${t('স্কোরার', 'Scorer')}: ${primary.name}` : t('স্কোরার দিন', 'Assign scorer')}</Button>}>
      {scorers.length ? <><Choose name="user_id" label={t('স্কোরার', 'Scorer')} options={scorers.map((s) => ({ value: s.id, label: s.name }))} required value={primary?.id} /><Choose name="level" label={t('অনুমতি', 'Permission')} options={[{ value: 'primary', label: t('প্রধান স্কোরার (স্কোর দেবেন)', 'Primary (enters scores)') }, { value: 'read_only', label: t('শুধু দেখা', 'View only') }, { value: 'none', label: t('দায়িত্ব থেকে সরান', 'Remove from match') }]} value="primary" hint={t('এক ম্যাচে একজনই প্রধান স্কোরার', 'One primary scorer per match')} /></> : <p className="sm:col-span-2">{t('কোনো স্কোরার নেই। সুপার অ্যাডমিন “স্কোরার” পাতায় আগে যুক্ত করবেন।', 'There are no scorers. The Super Admin adds them on the “Scorers” page first.')}</p>}
    </FormDialog>
  )
}
export function LockButton({ match: m }: { match: Row }) {
  const { t, f } = useI18n(); const live = m.status === 'live'; const name = versus(m, f, t)
  if (m.is_locked) return <ReasonButton danger={false} title={t('ম্যাচ আনলক করবেন?', 'Unlock this match?')} body={t(`${name}: স্কোর ও ফল আবার বদলানো যাবে।`, `${name}: scores and the result can be changed again.`)} confirm={t('আনলক করুন', 'Unlock')} quick={[t('ভুল সংশোধন করতে হবে', 'A mistake must be corrected')]} success={t('ম্যাচ আনলক হয়েছে', 'Match unlocked')} send={(reason) => bplApi('POST', `matches/${m.id}/lock`, { locked: false, reason })}><LockOpen aria-hidden />{t('আনলক', 'Unlock')}</ReasonButton>
  return <ReasonButton title={t('ম্যাচ লক করবেন?', 'Lock this match?')} body={live ? t(`${name}: আনলক না করা পর্যন্ত স্কোরার আর কোনো বল দিতে পারবেন না।`, `${name}: the scorer cannot record anything until it is unlocked.`) : t(`${name}: আনলক না করা পর্যন্ত কিছুই বদলানো যাবে না।`, `${name}: nothing can be changed until it is unlocked.`)} confirm={t('লক করুন', 'Lock')} quick={live ? [t('স্কোর যাচাই চলছে', 'The score is being checked'), t('মাঠে গোলযোগ', 'Trouble on the ground')] : [t('ফল চূড়ান্ত', 'The result is final')]} success={t('ম্যাচ লক হয়েছে', 'Match locked')} send={(reason) => bplApi('POST', `matches/${m.id}/lock`, { locked: true, reason })}><Lock aria-hidden />{live ? t('জরুরি লক', 'Emergency lock') : t('লক', 'Lock')}</ReasonButton>
}
export function DeleteMatch({ match: m }: { match: Row }) {
  const { t, f } = useI18n()
  return <DeleteRecord path="matches" id={m.id as string} name={t(`ম্যাচ ${f.num(m.match_no)}`, `Match ${m.match_no}`)} title={t(`ম্যাচ ${f.num(m.match_no)} মুছবেন?`, `Delete match ${m.match_no}?`)} body={t(`${versus(m, f, t)}: ম্যাচ, ইনিংস ও সব বল ডাটাবেস থেকে মুছে যাবে। কারণটি অডিট লগে থাকবে।`, `${versus(m, f, t)}: the match, its innings and every ball are removed from the database for good. The reason stays in the audit log.`)} label={t(`ম্যাচ ${f.num(m.match_no)} মুছুন`, `Delete match ${m.match_no}`)} />
}

export function ResultForm({ match: m, players }: { match: Row; players: Row[] }) {
  const { t, f } = useI18n(); const r = (m.result_json ?? {}) as Row; const done = m.status === 'completed'; const [type, setType] = useState<string>(r.type ?? 'runs')
  const teams = (['a', 'b'] as const).map((s) => ({ value: m[`team_${s}_id`] as string, label: sideName(m, s, f, t) }))
  return (
    <FormDialog title={done ? t('ফল ও ম্যাচ সেরা', 'Result and Man of the Match') : t('ফল ঘোষণা', 'Declare result')} description={versus(m, f, t)} submit={t('ফল সংরক্ষণ করুন', 'Save result')} success={t('ফল সংরক্ষণ হয়েছে, পয়েন্ট ও পরিসংখ্যান হালনাগাদ', 'Result saved. Points and statistics are updated.')} send={(v) => bplApi('POST', `matches/${m.id}/result`, v)}
      trigger={<Button size="sm" variant={done ? 'outline' : 'primary'}><Trophy aria-hidden />{done ? t('ফল ও ম্যাচ সেরা', 'Result and MoM') : t('ফল দিন', 'Enter result')}</Button>}>
      <Choose name="type" label={t('কীভাবে শেষ হলো', 'How it ended')} from="bplResult" value={type} onChange={setType} className="sm:col-span-2" />
      {type !== 'tie' && type !== 'no_result' && <Choose name="winner_team_id" label={t('বিজয়ী দল', 'Winner')} options={teams} value={r.winner_team_id} required />}
      {(type === 'runs' || type === 'wickets') && <Field label={type === 'runs' ? t('কত রানে', 'Margin in runs') : t('কত উইকেটে', 'Margin in wickets')} required>{(p) => <Input {...p} name="margin" type="number" min={1} max={type === 'runs' ? 999 : 10} required defaultValue={r.margin ?? ''} />}</Field>}
      <Choose name="mom_player_id" label={t('ম্যাচ সেরা', 'Man of the Match')} options={players.map((p) => ({ value: p.id, label: f.pick(p) }))} value={r.mom_player_id} empty={t('এখনো নয়', 'Not yet')} /><Text name="note" label={t('মন্তব্য', 'Note')} value={r.note} maxLength={300} />
      {done && <Text name="reason" label={t('ফল বদলালে কারণ', 'Reason, if the result changes')} maxLength={300} className="sm:col-span-2" hint={t('শুধু ম্যাচ সেরা দিলে কারণ লাগবে না', 'Not needed when only naming the Man of the Match')} />}
    </FormDialog>
  )
}
export function AwardsForm({ season, awards, teams, players, suggest }: { season: string; awards: Row[]; teams: Choice[]; players: Choice[]; suggest: Record<string, string | null | undefined> }) {
  const { t } = useI18n()
  return (
    <FormDialog title={t('সিজনের পুরস্কার', 'Season awards')} description={t('ফাইনাল ও পরিসংখ্যান থেকে প্রস্তাব দেওয়া আছে। দেখে নিশ্চিত করুন।', 'Suggestions come from the final and the statistics. Check them and confirm.')} submit={t('ঘোষণা করুন', 'Declare')} success={t('পুরস্কার ঘোষণা হয়েছে', 'Awards declared')} send={(v) => bplApi('POST', `seasons/${season}/awards`, v)} trigger={<Button size="sm"><Trophy aria-hidden />{awards.length ? t('পুরস্কার বদলান', 'Change awards') : t('পুরস্কার ঘোষণা', 'Declare awards')}</Button>}>
      {(OPTIONS.bplAward as Option[]).map(([k, bn, en]) => { const a = awards.find((x) => x.award === k); return <Choose key={k} name={k} label={t(bn, en)} options={k === 'champion' || k === 'runner_up' ? teams : players} value={a?.team_id ?? a?.player_id ?? suggest[k]} empty={t('ঘোষণা হয়নি', 'Not declared')} /> })}
    </FormDialog>
  )
}
