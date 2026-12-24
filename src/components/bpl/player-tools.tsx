'use client'
import { useState } from 'react'
import { Pencil, Plus, Trash2, UserMinus } from 'lucide-react'
import { ImageInput } from '@/components/admin/image-input'
import { ConfirmButton } from '@/components/confirm-button'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import type { Choice } from '@/lib/admin-data'
import { nameOf } from '@/lib/bpl/text'
import { label } from '@/lib/labels'
import type { Row } from '@/lib/utils'
import { bplApi } from './client'
import { Check, Choose, FormDialog, ReasonButton, Search, Text } from './forms'

/** Puts an approved member straight into the season, without waiting for an application. */
export function AddPlayer({ season, members, teams }: { season: string; members: Choice[]; teams: Choice[] }) {
  const { t } = useI18n()
  return (
    <FormDialog title={t('খেলোয়াড় যোগ করুন', 'Add a player')} description={t('যে সদস্য নিজে আবেদন করেননি, তাঁকে সরাসরি যোগ করুন।', 'Add a member who has not applied.')} submit={t('যোগ করুন', 'Add')} success={t('খেলোয়াড় যোগ হয়েছে', 'Player added')} send={(v) => bplApi('POST', `players?season=${season}`, v)} trigger={<Button><Plus aria-hidden />{t('খেলোয়াড় যোগ করুন', 'Add player')}</Button>}>
      <Search name="member_id" label={t('সদস্য', 'Member')} options={members} required className="sm:col-span-2" /><Choose name="playing_role" label={t('ভূমিকা', 'Role')} from="bplRole" required /><Choose name="team_id" label={t('দল', 'Team')} options={teams} empty={t('দলহীন', 'No team')} />
    </FormDialog>
  )
}
export function RemovePlayer({ player: p }: { player: Row }) {
  const { t, f } = useI18n()
  return <ReasonButton variant="ghost" title={t(`${f.pick(p)}: সিজন থেকে সরান`, `Remove ${f.pick(p)} from the season`)} body={t('ম্যাচ খেলে থাকলে রেকর্ড থাকবে এবং তিনি "প্রত্যাহার" হিসেবে থাকবেন। না খেলে থাকলে তিনি আবার আবেদন করতে পারবেন।', 'A player with match records is kept as withdrawn. Otherwise the member can apply again.')} confirm={t('সরান', 'Remove')} success={t('খেলোয়াড় সরানো হয়েছে', 'Player removed')} send={(reason) => bplApi('DELETE', `players/${p.id}`, { reason })} aria-label={t(`${f.pick(p)}: সরান`, `Remove ${f.pick(p)}`)}><Trash2 aria-hidden /></ReasonButton>
}

export function PlayerForm({ player: p, teams }: { player: Row; teams: Choice[] }) {
  const { t, f } = useI18n()
  return (
    <FormDialog title={f.pick(p)} submit={t('সংরক্ষণ করুন', 'Save')} success={t('খেলোয়াড়ের তথ্য হালনাগাদ হয়েছে', 'Player updated')} send={(v) => bplApi('PATCH', `players/${p.id}`, v)} trigger={<Button size="sm" variant="outline" aria-label={t(`${f.pick(p)}: সম্পাদনা`, `Edit ${f.pick(p)}`)}><Pencil aria-hidden />{t('সম্পাদনা', 'Edit')}</Button>}>
      <Choose name="team_id" label={t('দল', 'Team')} options={teams} value={p.team_id} empty={t('দলহীন', 'No team')} /><Text name="price" label={t('মূল্য (টাকা)', 'Price (BDT)')} type="number" min={0} value={Number(p.price)} hint={t('দলের বাজেট থেকে কাটা হবে', 'Taken from the team budget')} />
      <Text name="jersey_no" label={t('জার্সি নম্বর', 'Jersey number')} type="number" min={0} max={999} value={p.jersey_no} /><Choose name="availability_status" label={t('অবস্থা', 'Availability')} from="availability" value={p.availability_status} />
      <div className="sm:col-span-2"><Check name="is_wicketkeeper" label={t('উইকেটরক্ষক', 'Wicket-keeper')} value={p.is_wicketkeeper} /></div>
    </FormDialog>
  )
}

export function TeamForm({ team: x, squad = [], season, budget, members = [] }: { team?: Row; squad?: Row[]; season: string; budget: number; members?: Choice[] }) {
  const { t, f } = useI18n(); const [logo, setLogo] = useState<string>(x?.logo_url ?? '')
  return (
    <FormDialog title={x ? t('দল সম্পাদনা', 'Edit team') : t('নতুন দল', 'New team')} submit={t('সংরক্ষণ করুন', 'Save')} success={x ? t('দল হালনাগাদ হয়েছে', 'Team updated') : t('দল তৈরি হয়েছে', 'Team created')}
      send={async (v) => { const r = await bplApi(x ? 'PATCH' : 'POST', x ? `teams/${x.id}` : `teams?season=${season}`, { ...v, logo_url: logo }); if (r.ok && !x) setLogo(''); return r }}
      trigger={x ? <Button size="sm" variant="outline"><Pencil aria-hidden />{t('সম্পাদনা', 'Edit')}</Button> : <Button><Plus aria-hidden />{t('নতুন দল', 'New team')}</Button>}>
      <Text name="name" label={t('দলের নাম (বাংলা)', 'Team name (Bengali)')} value={x?.name} required minLength={2} maxLength={80} /><Text name="name_en" label={t('দলের নাম (ইংরেজি)', 'Team name (English)')} value={x?.name_en} maxLength={80} />
      <Text name="short_name" label={t('সংক্ষিপ্ত নাম', 'Short name')} value={x?.short_name} maxLength={5} hint={t('সর্বোচ্চ ৫ অক্ষর', 'Up to 5 characters')} /><Text name="color" label={t('জার্সির রঙ', 'Team colour')} type="color" value={x?.color ?? '#0b6e2e'} />
      <Text name="purse_budget" label={t('বাজেট (টাকা)', 'Budget (BDT)')} type="number" min={0} value={x ? Number(x.purse_budget) : budget} required />
      {x && <Choose name="captain_player_id" label={t('অধিনায়ক', 'Captain')} options={squad.map((p) => ({ value: p.id, label: f.pick(p) }))} value={x.captain_player_id} empty={squad.length ? t('ঠিক হয়নি', 'Not decided') : t('আগে খেলোয়াড় যোগ করুন', 'Add players first')} />}
      <Text name="max_squad_size" label={t('সর্বোচ্চ খেলোয়াড়', 'Largest squad')} type="number" min={2} max={40} value={x?.max_squad_size} hint={t('খালি রাখলে সিজনের নিয়ম খাটবে। টিম অ্যাডমিন ও অধিনায়কও এর মধ্যে।', 'Empty uses the season rule. The team admin and captain count towards it.')} />
      <Search name="team_admin_id" label={t('টিম অ্যাডমিন', 'Team admin')} options={members} value={x?.team_admin_id} hint={t('অনুমোদিত সদস্য। তিনি দলের পরিবর্তনের প্রস্তাব দিতে পারবেন।', 'An approved member. They can propose changes to the team.')} className="sm:col-span-2" />
      <Field label={t('লোগো', 'Logo')} className="sm:col-span-2">{(p) => <ImageInput id={p.id} value={logo} onChange={setLogo} />}</Field>
    </FormDialog>
  )
}

export function SquadDialog({ team: x, squad, pool, max }: { team: Row; squad: Row[]; pool: Row[]; max: number }) {
  const { t, f } = useI18n(); const { run, pending } = useAction(); const [q, setQ] = useState(''); const [price, setPrice] = useState('0'); const term = q.trim().toLowerCase()
  const hits = pool.filter((p) => !term || `${p.name_bn} ${p.name_en}`.toLowerCase().includes(term)).slice(0, 40)
  return (
    <Dialog wide title={t(`${nameOf(x, f)}: স্কোয়াড`, `${nameOf(x, f)}: squad`)} description={t(`${f.num(squad.length)}/${f.num(max)} জন, বাজেট বাকি ${f.money(x.remaining_budget)}`, `${squad.length} of ${max} players, ${f.money(x.remaining_budget)} left`)} trigger={<Button size="sm">{t('স্কোয়াড সাজান', 'Manage squad')}</Button>}>
      <div className="grid gap-6 md:grid-cols-2">
        <section><h3 className="mb-2 text-lg">{t('দলে আছেন', 'In the squad')}</h3>{squad.length ? <ul className="divide-y border-y">{squad.map((p) => <li key={p.id} className="flex items-center gap-2 py-1.5"><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{f.pick(p)}{p.is_captain && t(' (অধি.)', ' (c)')}</span><span className="text-[0.95rem] text-muted-foreground">{label('bplRole', p.playing_role, t)}, {f.money(p.price)}</span></span><Button size="icon" variant="ghost" disabled={pending} aria-label={t(`${f.pick(p)}: দল থেকে বাদ দিন`, `Remove ${f.pick(p)}`)} onClick={() => run(() => bplApi('PATCH', `players/${p.id}`, { team_id: null }), { success: t('দল থেকে বাদ দেওয়া হয়েছে', 'Removed from the squad') })}><UserMinus aria-hidden /></Button></li>)}</ul> : <p className="text-muted-foreground">{t('এখনো কেউ নেই।', 'Nobody yet.')}</p>}</section>
        <section><h3 className="mb-2 text-lg">{t('দলহীন খেলোয়াড়', 'Players without a team')}</h3>
          <div className="mb-3 grid grid-cols-[1fr_7rem] gap-2"><Field label={t('খুঁজুন', 'Search')}>{(p) => <Input {...p} type="search" value={q} onChange={(e) => setQ(e.target.value)} />}</Field><Field label={t('মূল্য', 'Price')}>{(p) => <Input {...p} type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} />}</Field></div>
          {hits.length ? <ul className="max-h-80 divide-y overflow-y-auto border-y">{hits.map((p) => <li key={p.id} className="flex items-center gap-2 py-1.5"><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{f.pick(p)}</span><span className="text-[0.95rem] text-muted-foreground">{label('bplRole', p.playing_role, t)}</span></span><Button size="sm" variant="outline" disabled={pending} aria-label={t(`${f.pick(p)}: দলে যোগ করুন`, `Add ${f.pick(p)}`)} onClick={() => run(() => bplApi('PATCH', `players/${p.id}`, { team_id: x.id, price: price || 0 }), { success: t('দলে যুক্ত হয়েছেন', 'Added to the squad') })}>{t('যোগ করুন', 'Add')}</Button></li>)}</ul> : <p className="text-muted-foreground">{t('কোনো খেলোয়াড় মেলেনি।', 'No players match.')}</p>}</section>
      </div>
    </Dialog>
  )
}
export function DeleteTeam({ team: x }: { team: Row }) {
  const { t, f } = useI18n(); const name = nameOf(x, f)
  return <ConfirmButton title={t('দলটি মুছবেন?', 'Delete this team?')} body={t(`${name}: ম্যাচ থাকলে দলের রেকর্ড থেকে যাবে, শুধু তালিকা থেকে সরবে। ম্যাচ না থাকলে পুরো মুছে যাবে এবং খেলোয়াড়েরা দলহীন হবেন।`, `${name}: a team with matches is only hidden and its record is kept. Without matches it is deleted and its players are released.`)} confirm={t('মুছুন', 'Delete')} success={t('দল সরানো হয়েছে', 'Team removed')} action={() => bplApi('DELETE', `teams/${x.id}`)}><Trash2 aria-hidden />{t('মুছুন', 'Delete')}</ConfirmButton>
}
