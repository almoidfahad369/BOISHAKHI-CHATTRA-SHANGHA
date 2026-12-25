'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowLeftRight, Check, FastForward, Pause, Play, Plus, Printer, Trash2, TriangleAlert, Volume2, VolumeX } from 'lucide-react'
import { toast } from 'sonner'
import { bplApi } from '@/components/bpl/client'
import { DeleteRecord } from '@/components/bpl/delete'
import { Choose, FormDialog, Text } from '@/components/bpl/forms'
import { ConfirmButton } from '@/components/confirm-button'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Badge, Panel, TeamMark } from '@/components/ui/display'
import { useAction } from '@/components/use-action'
import { mediaUrl } from '@/lib/env'
import { label } from '@/lib/labels'
import { cn, type Row } from '@/lib/utils'

export type Draw = { id: string; draw_no: number; player_id: string; team_id: string; name_bn: string; name_en: string; role: string; category?: string | null; photo?: string | null; changed_reason?: string | null }
export type Category = { id: string; code: string; label: string; priority_order: number; is_active: boolean }
export type PoolPlayer = { id: string; name_bn: string; name_en: string; role: string; category: string | null; availability: string; experience: string; in_team?: boolean }
export type LotteryView = {
  teams: Row[]; pool: number; deadline: string | null; deadline_passed: boolean; session: Row | null; assignments: Draw[]; audit: Row[]
  categories: Category[]; pool_by_cat: { code: string; n: number }[]; offenders: string[]; pool_players: PoolPlayer[]; all_players?: PoolPlayer[]; history: Row[]; category_log: Row[]
}
const SPEEDS = [1, 2, 0] as const
type Speed = (typeof SPEEDS)[number]

/** The whole lottery: the categories, the checks, the draw, the preview, the confirmation. The database makes every draw; this page only shows it. */
export function LotteryRoom({ view, base, query, teamsHref, canManage = true }: { view: LotteryView; base: string; query: string; teamsHref: string; canManage?: boolean }) {
  const { t, f } = useI18n(); const { run, pending } = useAction(); const s = view.session
  const post = (path: string, body: object = {}) => bplApi('POST', `${base}/${path}${query}`, body)
  const missing = view.teams.filter((x) => !x.captain_bn || !x.admin_bn); const room = view.teams.reduce((n, x) => n + Math.max(0, x.cap - x.size), 0)
  const cats = view.categories.filter((c) => c.is_active); const min = Number(s?.min_per_category ?? 1)
  const [minValue, setMinValue] = useState(min); const [seenMin, setSeenMin] = useState(min)
  if (min !== seenMin) { setSeenMin(min); setMinValue(min) }
  const need = cats.length * minValue * view.teams.length
  const checks: [boolean, string, boolean?][] = [
    [view.deadline_passed, view.deadline ? (view.deadline_passed ? t(`আবেদনের সময় শেষ হয়েছে (${f.dateTime(view.deadline)})`, `Applications closed on ${f.dateTime(view.deadline)}`) : t(`আবেদন চলবে ${f.dateTime(view.deadline)} পর্যন্ত`, `Applications stay open until ${f.dateTime(view.deadline)}`)) : t('আবেদনের শেষ তারিখ দেওয়া নেই', 'No application deadline is set'), true],
    [view.teams.length >= 2, t(`${f.num(view.teams.length)}টি দল আছে`, `${view.teams.length} teams`)], [!missing.length, missing.length ? t(`টিম অ্যাডমিন বা অধিনায়ক নেই: ${missing.map((x) => f.pick(x)).join(', ')}`, `Team Admin or captain missing: ${missing.map((x) => f.pick(x)).join(', ')}`) : t('সব দলে টিম অ্যাডমিন ও অধিনায়ক আছে', 'Every team has a Team Admin and a captain')],
    [view.pool >= Math.max(2, view.teams.length), t(`${f.num(view.pool)} জন অনুমোদিত খেলোয়াড় দলের অপেক্ষায়`, `${view.pool} approved players are waiting for a team`)],
    ...(cats.length ? [[!view.offenders.length, view.offenders.length ? t(`ক্যাটাগরি নেই এমন ${f.num(view.offenders.length)} জন: ${view.offenders.join(', ')}`, `${view.offenders.length} players have no category: ${view.offenders.join(', ')}`) : t('প্রত্যেক খেলোয়াড়ের একটি ক্যাটাগরি আছে', 'Every player has exactly one category')]] as [boolean, string][] : []),
    ...(cats.length ? [[view.pool_by_cat.every((c) => c.n >= view.teams.length * min), cats.length ? t(`প্রতিটি দল প্রতিটি ক্যাটাগরি থেকে ${f.num(min)} জন পেতে হলে প্রতি ক্যাটাগরিতে ${f.num(view.teams.length * min)} জন লাগবে`, `Every team needs ${min} from each category, so each category needs ${view.teams.length * min} players`) : '']] as [boolean, string][] : []),
    ...(view.pool > room ? [[false, t(`জায়গা আছে ${f.num(room)} জনের। বাকি ${f.num(view.pool - room)} জন দল পাবেন না।`, `There is room for ${room}. The other ${view.pool - room} will stay without a team.`), true] as [boolean, string, boolean]] : []),
  ]
  const ready = checks.every(([ok, , soft]) => ok || soft) && (!cats.length || view.pool_by_cat.every((c) => c.n >= view.teams.length * min))
  return (
    <div className="grid grid-cols-1 gap-5">
      {(!s || s.status === 'draft') && <Panel title={t('লটারির আগে', 'Before the draw')}>
        <ul className="grid gap-2.5">{checks.map(([ok, text, soft]) => <li key={text} className="flex items-start gap-3">{ok ? <Check className="mt-1 size-5 shrink-0 text-brand" aria-label={t('ঠিক আছে', 'Ready')} /> : <TriangleAlert className={cn('mt-1 size-5 shrink-0', soft ? 'text-[#a06a00]' : 'text-red')} aria-label={soft ? t('খেয়াল করুন', 'Note') : t('ঠিক করতে হবে', 'Must be fixed')} />}{text}</li>)}</ul>
        <p className="mt-4 max-w-[70ch] text-muted-foreground">{t('প্রতিটি দল প্রতিটি ক্যাটাগরি থেকে নির্ধারিত সংখ্যক খেলোয়াড় পাবে, বাকিরা ছোট স্কোয়াডের দলে যাবে। টিম অ্যাডমিন ও অধিনায়ক লটারিতে থাকেন না, কিন্তু স্কোয়াডের সংখ্যায় ধরা হয়।', 'Every team receives the set number of players from every category. The rest go to the smallest squads. Team Admins and captains are not in the draw, but count towards the squad size.')}</p>
        {canManage && cats.length > 0 && <div className="mt-5 flex flex-wrap items-end gap-3">
            <label className="grid gap-1.5 font-semibold">{t('প্রতিটি দল প্রতিটি ক্যাটাগরি থেকে যে সংখ্যক পাবে', 'How many from each category every team gets')}
              <input type="number" min={1} max={5} value={minValue} disabled={!s} onChange={(e) => setMinValue(Math.max(1, Math.min(5, Number(e.target.value) || 1)))} className="tnum min-h-11 w-24 rounded-md border bg-background px-3 text-lg" />
            </label>
            {s && <Button variant="outline" loading={pending} disabled={minValue === min} onClick={() => run(() => post(`sessions/${s.id}/setup`, { min: minValue }), { success: t('সেটআপ সংরক্ষিত হয়েছে', 'Setup saved') })}>{t('সেটআপ সংরক্ষণ', 'Save the setup')}</Button>}
            <p className="text-muted-foreground">{t(`প্রয়োজন ${f.num(need)} জন (${f.num(cats.length)} ক্যাটাগরি × ${f.num(view.teams.length)} দল × ${f.num(minValue)})`, `Needs ${need} players (${cats.length} categories × ${view.teams.length} teams × ${minValue})`)}</p>
          </div>}
        {canManage && <div className="mt-5 flex flex-wrap gap-3">
            {!s ? (view.deadline_passed ? <Button disabled={!ready} loading={pending} onClick={() => run(() => post('sessions'), { success: t('লটারি প্রস্তুত', 'Lottery ready') })}>{t('লটারি প্রস্তুত করুন', 'Prepare the lottery')}</Button>
              : <FormDialog danger disabled={!ready} title={t('শেষ তারিখের আগে লটারি', 'Lottery before the deadline')} description={t('আবেদনের সময় শেষ হয়নি। এখন লটারি করলে পরে আসা আবেদন বাদ পড়বে। কারণটি অডিটে থাকবে।', 'Applications are still open. Players who apply later will be left out. The reason is kept in the audit trail.')} submit={t('তবু প্রস্তুত করুন', 'Prepare anyway')} success={t('লটারি প্রস্তুত', 'Lottery ready')} send={(v) => post('sessions', v)} trigger={<Button disabled={!ready} variant="danger">{t('আগেই লটারি করুন', 'Run the lottery early')}</Button>}><Text name="override" label={t('কারণ', 'Reason')} required minLength={5} maxLength={300} className="sm:col-span-2" /></FormDialog>)
              : <><ConfirmButton size="lg" variant="primary" danger={false} disabled={!ready} title={t('লটারি শুরু করবেন?', 'Start the lottery?')} body={t(`সার্ভার এখনই ${f.num(view.pool)} জন খেলোয়াড়কে এলোমেলোভাবে ভাগ করবে। এরপর একে একে নাম দেখা যাবে।`, `The server now divides ${view.pool} players at random. The names are then revealed one by one.`)} confirm={t('শুরু করুন', 'Start')} action={() => post(`sessions/${s.id}/start`)}>{t('লটারি শুরু করুন', 'Start the lottery')}</ConfirmButton><Reset id={s.id} post={post} /><DeleteSession id={s.id} base={base} /></>}
            {!!missing.length && <Button asChild variant="outline"><a href={teamsHref}>{t('দল ঠিক করুন', 'Fix the teams')}</a></Button>}
          </div>}
        {!canManage && <p className="mt-4 text-muted-foreground">{t('আপনি দেখতে পাচ্ছেন। লটারি চালাতে সুপার অ্যাডমিনের দরকার।', 'You are watching. Only a Super Admin can run the draw.')}</p>}
      </Panel>}
      {(s?.status === 'running' || s?.status === 'paused') && <Stage key={s.id} view={view} base={base} canManage={canManage} reveal={(count, key) => post(`sessions/${s.id}/reveal`, { count, key })} pause={() => post(`sessions/${s.id}/pause`)} resume={() => post(`sessions/${s.id}/resume`)} />}
      {(s?.status === 'preview' || s?.status === 'confirmed') && <Panel className={s.status === 'preview' ? 'border-gold' : ''} title={s.status === 'preview' ? t('ফল দেখে নিন', 'Check the result') : t('লটারি নিশ্চিত হয়েছে', 'The lottery is confirmed')}>
        <p className="max-w-[70ch] text-muted-foreground">{s.status === 'preview' ? t('এখনো কোনো দল বদলায়নি। নিশ্চিত করলে খেলোয়াড়রা দলে যোগ হবেন, ফল লক হবে এবং সবাইকে জানানো হবে।', 'No team has changed yet. After you confirm, players join their teams, the result is locked and everyone is notified.') : t(`${f.dateTime(s.confirmed_at)}-এ লক করা হয়েছে। দল বদলাতে কারণ লাগবে।`, `Locked on ${f.dateTime(s.confirmed_at)}. Changing a team needs a reason.`)}{s.unassigned > 0 && ` ${t(`জায়গা না থাকায় ${f.num(s.unassigned)} জন দল পাননি।`, `${s.unassigned} players got no team because the squads were full.`)}`}</p>
        {canManage && <div className="no-print mt-4 flex flex-wrap gap-3">{s.status === 'preview' && <ConfirmButton size="lg" variant="primary" danger={false} title={t('নিশ্চিত করে লক করবেন?', 'Confirm and lock?')} body={t(`${f.num(s.total)} জন খেলোয়াড় দলে যোগ হবেন এবং বিজ্ঞপ্তি পাবেন।`, `${s.total} players join their teams and receive a notification.`)} confirm={t('নিশ্চিত করুন', 'Confirm')} success={t('লটারি নিশ্চিত হয়েছে', 'Lottery confirmed')} action={() => post(`sessions/${s.id}/confirm`)}>{t('নিশ্চিত করে লক করুন', 'Confirm and lock')}</ConfirmButton>}<Button variant="outline" onClick={() => window.print()}><Printer aria-hidden />{t('প্রিন্ট', 'Print')}</Button><Reset id={s.id} post={post} confirmed={s.status === 'confirmed'} /><DeleteSession id={s.id} base={base} /></div>}
        <dl className="mt-5 grid gap-2 border-t pt-4 text-[0.95rem]"><div><dt className="text-muted-foreground">{t('লটারির সিল (SHA-256)', 'Seal of the draw (SHA-256)')}</dt><dd className="break-all font-mono text-sm">{s.seed_hash}</dd></div>{s.seed && <div><dt className="text-muted-foreground">{t('গোপন বীজ। এর SHA-256 মিললে প্রমাণ হয় ফল পরে বদলানো হয়নি।', 'Secret seed. If its SHA-256 matches the seal, the draw was not changed afterwards.')}</dt><dd className="break-all font-mono text-sm">{s.seed}</dd></div>}</dl>
      </Panel>}
      {s?.status !== 'running' && s?.status !== 'paused' && <Teams view={view} draws={view.assignments} canManage={canManage} base={base} />}
      {!!view.audit.length && <Panel title={t('লটারির ইতিহাস', 'Lottery history')} className="no-print"><ul className="divide-y">{view.audit.map((a, n) => <li key={n} className="py-2.5"><span className="font-semibold">{ACTIONS[a.action] ? ACTIONS[a.action](t) : a.action}</span><span className="text-muted-foreground"> · {a.by}, {f.dateTime(a.created_at)}{a.reason && ` · ${a.reason}`}</span></li>)}</ul></Panel>}
    </div>
  )
}

const ACTIONS: Record<string, (t: (bn: string, en: string) => string) => string> = {
  created: (t) => t('প্রস্তুত করা হয়েছে', 'Prepared'), created_early: (t) => t('শেষ তারিখের আগে প্রস্তুত', 'Prepared before the deadline'),
  setup: (t) => t('সেটআপ বদলানো হয়েছে', 'Setup changed'), started: (t) => t('শুরু হয়েছে', 'Started'), paused: (t) => t('বিরতি দেওয়া হয়েছে', 'Paused'), resumed: (t) => t('আবার শুরু করা হয়েছে', 'Resumed'),
  reveal: (t) => t('নাম দেখানো হয়েছে', 'Names revealed'), confirmed: (t) => t('নিশ্চিত হয়েছে', 'Confirmed'), moved: (t) => t('খেলোয়াড় সরানো হয়েছে', 'Player moved'),
  added: (t) => t('হাতে খেলোয়াড় যোগ হয়েছে', 'Player added by hand'), removed: (t) => t('হাতে খেলোয়াড় সরানো হয়েছে', 'Player removed by hand'), reset: (t) => t('বাতিল করা হয়েছে', 'Reset'),
  category_saved: (t) => t('ক্যাটাগরি সংরক্ষিত হয়েছে', 'Categories saved'), category_assigned: (t) => t('খেলোয়াড়ের ক্যাটাগরি বদলানো হয়েছে', 'Player categories changed'), category_cleared: (t) => t('ক্যাটাগরি মুছে ফেলা হয়েছে', 'Category cleared'),
}

/** The categories of the season, and the players who carry them. */export function Categories({ view, base, query, canManage }: { view: LotteryView; base: string; query: string; canManage?: boolean }) {
  const { t } = useI18n(); const { run, pending } = useAction()
  const post = (path: string, body: object = {}) => bplApi('POST', `${base}/${path}${query}`, body)
  const [items, setItems] = useState<Category[]>(view.categories); const [seenCats, setSeenCats] = useState(view.categories)
  const [picked, setPicked] = useState<string[]>([])
  const [target, setTarget] = useState('')
  const [role, setRole] = useState(''); const [search, setSearch] = useState('')
  if (view.categories !== seenCats) { setSeenCats(view.categories); setItems(view.categories) }
  const byCode = new Map(view.categories.map((c) => [c.code, c]))
  const everyone = view.all_players?.length ? view.all_players : view.pool_players
  const players = everyone.filter((p) => (!role || p.role === role) && (!search || `${p.name_bn} ${p.name_en} ${p.experience}`.toLowerCase().includes(search.toLowerCase())))
  const roles = [...new Set(everyone.map((p) => p.role))]
  const save = () => run(() => post('categories', { items: items.map((c, n) => ({ id: c.id, code: c.code, label: c.label, priority_order: n, is_active: c.is_active })) }), { success: t('ক্যাটাগরি সংরক্ষিত হয়েছে', 'Categories saved') })
  const assign = () => run(() => post('categories/assign', { player_ids: picked, category_id: target || null }), { success: t('ক্যাটাগরি বদলানো হয়েছে', 'Categories changed'), onSuccess: () => setPicked([]) })
  return (
    <Panel title={t('ক্যাটাগরি', 'Categories')} action={canManage ? <Button size="sm" loading={pending} onClick={save} disabled={!items.length}>{t('সংরক্ষণ', 'Save')}</Button> : undefined}>
      <p className="max-w-[70ch] text-muted-foreground">{t('প্রতিটি খেলোয়াড়ের একটি ক্যাটাগরি থাকতে হবে। কোড ছোট অক্ষরে লেখা হয়, যেমন A, B, C।', 'Every player needs exactly one category. Keep the code short, like A, B or C.')}</p>
      {canManage && <div className="mt-4 grid gap-2">
        {items.map((c, n) => <div key={c.id ?? c.code} className="flex flex-wrap items-end gap-3 rounded-md border p-3">
          <label className="grid gap-1 text-sm font-semibold">{t('কোড', 'Code')}<input value={c.code} maxLength={6} onChange={(e) => setItems((v) => v.map((x, i) => i === n ? { ...x, code: e.target.value.toUpperCase() } : x))} className="min-h-10 w-24 rounded-md border bg-background px-2 uppercase" /></label>
          <label className="grid min-w-48 flex-1 gap-1 text-sm font-semibold">{t('নাম', 'Name')}<input value={c.label} maxLength={60} onChange={(e) => setItems((v) => v.map((x, i) => i === n ? { ...x, label: e.target.value } : x))} className="min-h-10 rounded-md border bg-background px-2" /></label>
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={c.is_active} onChange={(e) => setItems((v) => v.map((x, i) => i === n ? { ...x, is_active: e.target.checked } : x))} className="size-5 accent-brand" />{t('চালু', 'Active')}</label>
          {c.id ? <DeleteRecord path={`${base}/categories`} id={c.id} name={`${c.code} · ${c.label}`} title={t(`ক্যাটাগরি ${c.code} মুছবেন?`, `Delete the category ${c.code}?`)} body={t('ক্যাটাগরিটি ডাটাবেস থেকে পুরোপুরি মুছে যাবে। যে খেলোয়াড়রা এই ক্যাটাগরিতে ছিলেন, তাঁরা ক্যাটাগরি ছাড়া অবস্থায় থাকবেন। কারণটি অডিট লগে থাকবে।', 'The category is removed from the database for good. The players who carried it stay in the squad without a category. The reason stays in the audit log.')} onDone={() => setItems((v) => v.filter((x) => x.id !== c.id))} />
            : <Button size="sm" variant="ghost" onClick={() => setItems((v) => v.filter((_, i) => i !== n))} aria-label={t('মুছুন', 'Remove')}><Trash2 aria-hidden /></Button>}
        </div>)}
        <Button size="sm" variant="outline" onClick={() => setItems((v) => [...v, { id: '', code: '', label: '', priority_order: v.length, is_active: true }])}><Plus aria-hidden />{t('ক্যাটাগরি যোগ', 'Add a category')}</Button>
      </div>}
      <div className="mt-5 border-t pt-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1.5 text-sm font-semibold">{t('খেলোয়াড় খুঁজুন', 'Find a player')}<input value={search} onChange={(e) => setSearch(e.target.value)} className="min-h-10 rounded-md border bg-background px-3" placeholder={t('নাম বা অভিজ্ঞতা', 'Name or experience')} /></label>
          <label className="grid gap-1.5 text-sm font-semibold">{t('ভূমিকা', 'Role')}<select value={role} onChange={(e) => setRole(e.target.value)} className="min-h-10 rounded-md border bg-background px-2"><option value="">{t('সবাই', 'Everyone')}</option>{roles.map((r) => <option key={r} value={r}>{label('playerRole', r, t)}</option>)}</select></label>
          {canManage && <>
            <label className="grid gap-1.5 text-sm font-semibold">{t('ক্যাটাগরি', 'Category')}<select value={target} onChange={(e) => setTarget(e.target.value)} className="min-h-10 rounded-md border bg-background px-2"><option value="">{t('ক্যাটাগরি ছাড়া', 'No category')}</option>{items.map((c) => <option key={c.code} value={c.id || c.code}>{c.code} · {c.label}</option>)}</select></label>
            <Button size="sm" loading={pending} disabled={!picked.length} onClick={assign}>{t('বাছাই করা খেলোয়াড়দের ক্যাটাগরি বদলান', 'Set the category of the chosen players')}</Button>
          </>}
        </div>
        <ul className="mt-4 grid gap-2 md:grid-cols-2">
          {players.map((p) => {
            const cat = p.category ? byCode.get(p.category) : null
            return <li key={p.id} className="flex items-center gap-3 rounded-md border p-2.5">
              {canManage && <input type="checkbox" checked={picked.includes(p.id)} onChange={(e) => setPicked((v) => e.target.checked ? [...v, p.id] : v.filter((x) => x !== p.id))} className="size-5 shrink-0 accent-brand" aria-label={p.name_bn} />}
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.name_bn || p.name_en}</span><span className="block truncate text-[0.9rem] text-muted-foreground">{label('playerRole', p.role, t)}{p.experience ? ` · ${p.experience.slice(0, 40)}` : ''}</span></span>
              {cat ? <Badge tone="gold">{cat.code}</Badge> : <Badge tone="red">{t('ক্যাটাগরি নেই', 'No category')}</Badge>}
              {p.in_team && <Badge tone="neutral">{t('দলে আছেন', 'In a team')}</Badge>}
            </li>
          })}
          {!players.length && <li className="text-muted-foreground">{t('কোনো খেলোয়াড় নেই।', 'No players match.')}</li>}
        </ul>
      </div>
    </Panel>
  )
}

/** Removes the draw of this session for good. The history of the session stays in the audit. */
function DeleteSession({ id, base }: { id: string; base: string }) {
  const { t } = useI18n()
  return <DeleteRecord path={`${base}/sessions`} id={id} title={t('লটারির রেকর্ড মুছবেন?', 'Delete this lottery record?')} body={t('এই লটারির রেকর্ড ডাটাবেস থেকে পুরোপুরি মুছে যাবে। খেলোয়াড়দের দল যেমন আছে তেমনই থাকবে। কারণটি অডিট লগে থাকবে।', 'The record of this lottery is removed from the database for good. The teams of the players stay as they are. The reason stays in the audit log.')} />
}

function Reset({ id, post, confirmed }: { id: string; post: (path: string, body?: object) => ReturnType<typeof bplApi>; confirmed?: boolean }) {  const { t } = useI18n(); const { run, pending } = useAction(); const [open, setOpen] = useState(false); const [reason, setReason] = useState(''); const [sure, setSure] = useState(false); const [phrase, setPhrase] = useState(''); const field = 'min-h-11 w-full rounded-md border bg-background px-3'
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setReason(''); setSure(false); setPhrase('') } }} title={sure ? t('শেষবার নিশ্চিত করুন', 'Confirm once more') : t('লটারি বাতিল করবেন?', 'Reset the lottery?')} trigger={<Button variant="outline">{t('লটারি বাতিল', 'Reset lottery')}</Button>}>
      {!sure ? <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); setSure(true) }}><p>{confirmed ? t('সব খেলোয়াড় দল থেকে বেরিয়ে আবার অপেক্ষায় ফিরবেন। এই দলে কেউ খেলে ফেললে বাতিল করা যাবে না।', 'Every drawn player leaves their team and returns to the pool. It is refused once any of them has played.') : t('এই লটারির ফল মুছে যাবে। নতুন করে শুরু করতে হবে।', 'This draw is thrown away and has to start again.')}</p><label className="grid gap-1.5 font-semibold">{t('কারণ (কমপক্ষে ৫ অক্ষর)', 'Reason (at least 5 characters)')}<input className={field} required minLength={5} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></label><Button type="submit" variant="danger" disabled={reason.trim().length < 5}>{t('পরের ধাপ', 'Next step')}</Button></form>
        : <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run(() => post(`sessions/${id}/reset`, { reason, phrase }), { success: t('লটারি বাতিল হয়েছে', 'Lottery reset'), onSuccess: () => setOpen(false) }) }}><label className="grid gap-1.5 font-semibold">{t('নিশ্চিত করতে RESET লিখুন', 'Type RESET to confirm')}<input className={cn(field, 'font-mono')} autoComplete="off" value={phrase} onChange={(e) => setPhrase(e.target.value)} /></label><Button type="submit" variant="danger" loading={pending} disabled={phrase !== 'RESET'}>{t('লটারি বাতিল করুন', 'Reset the lottery')}</Button></form>}
    </Dialog>
  )
}

/** Squads with the drawn players, in the order they were drawn, and the count of every category. */
function Teams({ view, draws, canManage, base }: { view: LotteryView; draws: Draw[]; canManage: boolean; base: string }) {
  const { t, f } = useI18n(); const locked = view.session?.status === 'confirmed'
  return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{view.teams.map((x) => {
    const own = draws.filter((d) => d.team_id === x.id); const codes = [...new Set(own.map((d) => d.category).filter(Boolean))] as string[]
    return (
      <section key={x.id} className="break-inside-avoid rounded-lg border bg-card p-4"><div className="flex items-center gap-3"><TeamMark name={f.pick(x)} short={x.short_name} color={x.color} logo={mediaUrl(x.logo_url)} /><h3 className="min-w-0 flex-1 truncate text-xl">{f.pick(x)}</h3><span className="tnum font-bold" title={t('স্কোয়াড', 'Squad')}>{f.num(x.size + (locked ? 0 : own.length))}/{f.num(x.cap)}</span></div>
        {codes.length > 0 && <ul className="mt-3 flex flex-wrap gap-1.5">{codes.map((c) => <li key={c} className="rounded bg-muted px-2 py-0.5 text-xs font-bold">{c} · {f.num(own.filter((d) => d.category === c).length)}</li>)}</ul>}
        <ul className="mt-3 divide-y border-t">
          <li className="flex flex-wrap items-center gap-2 py-2"><Badge tone="green">{t('টিম অ্যাডমিন', 'Team Admin')}</Badge>{f.pick(x, 'admin') || <span className="text-red">{t('দেওয়া হয়নি', 'Not set')}</span>}</li>
          <li className="flex flex-wrap items-center gap-2 py-2"><Badge tone="gold">{t('অধিনায়ক', 'Captain')}</Badge>{f.pick(x, 'captain') || <span className="text-red">{t('দেওয়া হয়নি', 'Not set')}</span>}</li>
          {canManage && <li className="no-print py-2">
            <FormDialog danger={false} title={t(`${f.pick(x)}-এ হাতে খেলোয়াড় যোগ করুন`, `Add a player to ${f.pick(x)} by hand`)} description={t('লটারির ফল হাতে বদলালে ন্যায্যতা নিয়ে প্রশ্ন উঠতে পারে। কারণ ও আপনার নাম অডিটে থাকবে।', 'Adding a player by hand can raise questions about fairness. The reason and your name are kept in the audit trail.')} submit={t('যোগ করুন', 'Add the player')} success={t('খেলোয়াড় যোগ হয়েছে', 'Player added')} send={(v) => bplApi('POST', `${base}/sessions/${view.session!.id}/assignments`, v)} trigger={<Button size="sm" variant="outline"><Plus aria-hidden />{t('হাতে যোগ', 'Add by hand')}</Button>}>
              <Choose name="player_id" label={t('খেলোয়াড়', 'Player')} required empty={t('খেলোয়াড় বাছাই করুন', 'Choose a player')} options={view.pool_players.filter((p) => !draws.some((d) => d.player_id === p.id)).map((p) => ({ value: p.id, label: `${p.name_bn || p.name_en}${p.category ? ` (${p.category})` : ''}` }))} />
              <Text name="reason" label={t('কারণ', 'Reason')} required minLength={5} maxLength={300} />
            </FormDialog>
          </li>}
          {own.map((d) => <li key={d.id} className="flex items-center gap-3 py-2"><span className="tnum w-7 shrink-0 text-muted-foreground">{f.num(d.draw_no)}</span><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{f.pick(d)}</span><span className="block text-[0.9rem] text-muted-foreground">{label('playerRole', d.role, t)}{d.category ? ` · ${d.category}` : ''}{d.changed_reason && `, ${t('হাতে বদলানো', 'moved by hand')}: ${d.changed_reason}`}</span></span>
            {canManage && <FormDialog danger title={t(`${f.pick(d)}-এর দল বদলান`, `Move ${f.pick(d)}`)} description={t('লটারির ফল হাতে বদলালে ন্যায্যতা নিয়ে প্রশ্ন উঠতে পারে। কারণ ও আপনার নাম অডিটে থাকবে।', 'Changing a drawn result by hand can raise questions about fairness. The reason and your name are kept in the audit trail.')} submit={t('দল বদলান', 'Move player')} success={t('দল বদলানো হয়েছে', 'Player moved')} send={(v) => bplApi('PATCH', `${base}/assignments/${d.id}`, v)} trigger={<Button size="sm" variant="ghost" className="no-print"><ArrowLeftRight aria-hidden /><span className="sr-only">{t('দল বদলান', 'Move')}</span></Button>}><Choose name="team_id" label={t('নতুন দল', 'New team')} required options={view.teams.filter((y) => y.id !== x.id).map((y) => ({ value: y.id, label: f.pick(y) }))} /><Text name="reason" label={t('কারণ', 'Reason')} required minLength={5} maxLength={300} /></FormDialog>}
            {canManage && <FormDialog danger title={t(`${f.pick(d)}-কে সরান`, `Remove ${f.pick(d)}`)} description={t('খেলোয়াড়টি ড্রয় থেকে সরে যাবেন। কারণ অডিটে থাকবে।', 'The player leaves the draw. The reason is kept in the audit trail.')} submit={t('সরিয়ে দিন', 'Remove')} success={t('খেলোয়াড় সরানো হয়েছে', 'Player removed')} send={(v) => bplApi('DELETE', `${base}/assignments/${d.id}`, v)} trigger={<Button size="sm" variant="ghost" className="no-print text-red"><Trash2 aria-hidden /><span className="sr-only">{t('সরান', 'Remove')}</span></Button>}><Text name="reason" label={t('কারণ', 'Reason')} required minLength={5} maxLength={300} /></FormDialog>}
          </li>)}
        </ul></section>) })}</div>
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** The draw as a show. Each name is asked from the server only when its turn comes, so a reload continues at the same place. */
function Stage({ view, base, canManage, reveal, pause, resume }: { view: LotteryView; base: string; canManage: boolean; reveal: (count: number, key: string) => ReturnType<typeof bplApi>; pause: () => ReturnType<typeof bplApi>; resume: () => ReturnType<typeof bplApi> }) {
  const { t, f } = useI18n(); const router = useRouter(); const calm = useReducedMotion(); const total = view.session!.total as number; const paused = view.session!.status === 'paused'
  const [draws, setDraws] = useState<Draw[]>(view.assignments); const [now, setNow] = useState<{ draw: Draw; team: Row; landed: boolean } | null>(null)
  const [playing, setPlaying] = useState(false); const [speed, setSpeed] = useState<Speed>(1); const [sound, setSound] = useState(false); const [done, setDone] = useState(false)
  const live = useRef({ playing: false, speed: 1 as Speed, sound: false }); const audio = useRef<AudioContext | null>(null); const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false; void audio.current?.close(); audio.current = null } }, [])
  const beep = useCallback((hz: number, ms: number) => { const a = audio.current; if (!live.current.sound || !a) return; const o = a.createOscillator(); const g = a.createGain(); o.frequency.value = hz; o.type = 'triangle'; g.gain.setValueAtTime(0.12, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + ms / 1000); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + ms / 1000) }, [])
  const finish = () => { setDone(true); live.current.playing = false; setPlaying(false); [523, 659, 784, 1047].forEach((hz, n) => setTimeout(() => beep(hz, 350), n * 130)); setTimeout(() => alive.current && router.refresh(), calm ? 800 : 3200) }
  const ask = async (count: number) => { const key = crypto.randomUUID(); try { const r = await reveal(count, key); if (r.ok) return r.data as { revealed: Draw[]; finished: boolean }; toast.error(r.error) } catch { toast.error(t('সংযোগ নেই। আবার চালু করলে একই জায়গা থেকে চলবে।', 'No connection. Press play to go on from the same place.')) } return null }
  const play = async () => {
    if (paused) return
    if (live.current.playing) { live.current.playing = false; setPlaying(false); return }
    live.current.playing = true; setPlaying(true)
    while (live.current.playing && alive.current) {
      const r = await ask(1); if (!r || !alive.current) { live.current.playing = false; setPlaying(false); return }
      const draw = r.revealed[0]; if (!draw) { finish(); return } const team = view.teams.find((x) => x.id === draw.team_id)!
      if (live.current.speed !== 0 && !calm) for (let n = 0; n < 9 && alive.current; n++) { setNow({ draw, team: view.teams[n % view.teams.length], landed: false }); beep(300 + n * 35, 60); await wait((70 + n * 14) / live.current.speed) }
      if (!alive.current) return
      setNow({ draw, team, landed: true }); setDraws((d) => (d.some((x) => x.id === draw.id) ? d : [...d, draw])); beep(880, 260)
      if (live.current.speed !== 0) await wait(1300 / live.current.speed)
      if (r.finished) { finish(); return }
    }
  }
  const all = async () => { live.current.playing = false; setPlaying(false); const r = await ask(1000); if (r) { setDraws((d) => [...d, ...r.revealed.filter((x) => !d.some((y) => y.id === x.id))]); finish() } }
  const noise = () => { const on = !sound; setSound(on); live.current.sound = on; if (on) { audio.current ??= new AudioContext(); void audio.current.resume() } }
  const codes = [...new Set(draws.map((d) => d.category).filter(Boolean))] as string[]
  return (
    <>
      <section className="stadium relative overflow-hidden rounded-lg">
        <div className="bpl-stripe" aria-hidden />{done && !calm && <Confetti />}
        <div className="grid justify-items-center gap-5 bg-[linear-gradient(160deg,#0b6e2e,#06351a_50%,#04170d)] px-4 py-8 text-center">
          <p className="tnum text-lg font-semibold text-gold">{f.num(draws.length)} / {f.num(total)}</p>
          <div className="grid min-h-56 content-center justify-items-center gap-4" aria-live="polite">{done ? <p className="font-display text-4xl font-extrabold text-gold sm:text-6xl">{t('লটারি সম্পূর্ণ!', 'The draw is complete!')}</p> : paused ? <p className="font-display text-3xl font-extrabold text-gold sm:text-5xl">{t('লটারি বিরতিতে', 'The draw is paused')}</p> : now ? <>
            <AnimatePresence mode="popLayout"><motion.p key={now.draw.id} initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.25 }} className="font-display text-[clamp(2rem,7vw,4.2rem)] font-extrabold leading-tight">{f.pick(now.draw)}</motion.p></AnimatePresence>
            <p className="-mt-2 text-white/80">{label('playerRole', now.draw.role, t)}{now.draw.category ? ` · ${now.draw.category}` : ''}</p>
            <motion.div animate={{ scale: now.landed ? 1 : 0.92, opacity: now.landed ? 1 : 0.7 }} transition={{ type: 'spring', stiffness: 380, damping: 20 }} style={{ background: now.team.color }} className={cn('flex items-center gap-3 rounded-lg px-6 py-3 font-display text-2xl font-bold sm:text-3xl', now.landed && 'ring-4 ring-gold')}><span aria-hidden={!now.landed}>{f.pick(now.team)}</span></motion.div></>
            : <p className="max-w-[34ch] text-xl text-white/90">{draws.length ? t('আগের জায়গা থেকে লটারি চালিয়ে যান।', 'Continue the draw from where it stopped.') : t('সব প্রস্তুত। চালু করলে একে একে নাম আসবে।', 'All set. Press play to draw the names one by one.')}</p>}</div>
          {canManage && <div className="flex flex-wrap items-center justify-center gap-2">
            <Button size="lg" variant="gold" disabled={done || paused} onClick={play}>{playing ? <><Pause aria-hidden />{t('থামান', 'Pause')}</> : <><Play aria-hidden />{draws.length ? t('চালিয়ে যান', 'Continue') : t('চালু করুন', 'Play')}</>}</Button>
            <div role="group" aria-label={t('গতি', 'Speed')} className="flex rounded-md border">{SPEEDS.map((x) => <button key={x} type="button" aria-pressed={speed === x} onClick={() => { setSpeed(x); live.current.speed = x }} className={cn('tnum min-h-11 px-4 font-bold first:rounded-l-md last:rounded-r-md', speed === x ? 'bg-gold text-[#10231a]' : 'hover:bg-white/10')}>{x === 0 ? t('সাথে সাথে', 'Instant') : `${f.num(x)}×`}</button>)}</div>
            <Button variant="onDark" aria-pressed={sound} onClick={noise}>{sound ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}{t('শব্দ', 'Sound')}</Button>
            <Button variant="onDark" disabled={done || paused} onClick={all}><FastForward aria-hidden />{t('সব একসঙ্গে দেখান', 'Reveal all')}</Button>
            {paused ? <Button variant="onDark" onClick={() => resume()}><Play aria-hidden />{t('আবার চালু', 'Resume')}</Button> : <Button variant="onDark" onClick={() => pause()}><Pause aria-hidden />{t('বিরতি', 'Pause')}</Button>}
          </div>}
          {!canManage && <p className="max-w-[42ch] text-white/80">{t('আপনি দেখছেন। সুপার অ্যাডমিন লটারি চালাচ্ছেন।', 'You are watching. A Super Admin is running the draw.')}</p>}
          {codes.length > 0 && <ul className="flex flex-wrap justify-center gap-2">{codes.map((c) => <li key={c} className="rounded bg-white/15 px-2 py-1 text-xs font-bold text-white">{c} · {f.num(draws.filter((d) => d.category === c).length)}</li>)}</ul>}
          <p className="max-w-full break-all font-mono text-xs text-white/60"><span className="font-sans">{t('সিল', 'Seal')}</span> {view.session!.seed_hash}</p>
        </div>
      </section>
      <Teams view={view} draws={draws} canManage={canManage} base={base} />
    </>
  )
}
function Confetti() {
  const [bits] = useState(() => Array.from({ length: 70 }, (_, n) => ({ left: Math.random() * 100, delay: Math.random() * 0.8, turn: Math.random() * 720 - 360, time: 1.8 + Math.random() * 1.4, color: ['#ffd166', '#d90429', '#4fd07d', '#ffffff'][n % 4] })))
  return <div className="pointer-events-none absolute inset-0 z-10" aria-hidden>{bits.map((b, n) => <motion.i key={n} className="absolute -top-4 h-3.5 w-2" style={{ left: `${b.left}%`, background: b.color }} initial={{ y: 0, rotate: 0 }} animate={{ y: 620, rotate: b.turn }} transition={{ duration: b.time, delay: b.delay, ease: 'easeIn' }} />)}</div>
}
