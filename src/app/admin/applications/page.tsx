import Link from 'next/link'
import { ArrowLeft, FileText } from 'lucide-react'
import { ChangeActions, ReviewActions } from '@/components/admin/review-actions'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { TabLinks } from '@/components/ui/tabs'
import { can, requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { privateUrl } from '@/lib/member-card'
import { db } from '@/lib/supabase/server'
import { cn, type Row } from '@/lib/utils'

export default async function Applications({ searchParams }: { searchParams: Promise<{ tab?: string; id?: string }> }) {
  const access = await requirePage('members.review', 'members.approve'); const [{ t, f }, client, q] = await Promise.all([getI18n(), db(), searchParams])
  const tab = ['pending', 'area_verified', 'changes', 'rejected'].includes(q.tab ?? '') ? q.tab! : can(access, 'members.review') ? 'pending' : 'area_verified'
  const count = (s: string) => client.from('members').select('id', { count: 'exact', head: true }).eq('verification_status', s)
  const [{ data: list }, { data: changes }, { data: areas }, a, b] = await Promise.all([
    client.from('members').select('*').eq('verification_status', tab === 'changes' ? 'pending' : tab).order(tab === 'rejected' ? 'updated_at' : 'created_at', { ascending: tab !== 'rejected' }).limit(100),
    client.from('member_change_requests').select('*').eq('status', 'pending').order('created_at'), client.from('areas').select('*'), count('pending'), count('area_verified')])
  const area = (id: string) => areas?.find((x) => x.id === id)
  const people = changes?.length ? (await client.from('members').select('*').in('id', changes.map((x) => x.member_id))).data : []
  const m = tab === 'changes' ? null : list?.find((x) => x.id === q.id) ?? null; const shown = m ?? (tab === 'changes' ? null : list?.[0] ?? null)
  const [photo, proof] = shown ? await Promise.all([privateUrl(shown.photo_url), privateUrl(shown.nid_or_birth_cert_url)]) : [null, null]
  const names: Record<string, string> = { full_name_bn: t('নাম (বাংলা)', 'Name (Bengali)'), full_name_en: t('নাম (ইংরেজি)', 'Name (English)'), dob: t('জন্ম তারিখ', 'Date of birth'), area_id: t('এলাকা', 'Area'), custom_locality: t('এলাকার নাম', 'Locality'), full_address: t('ঠিকানা', 'Address'), mobile: t('মোবাইল', 'Mobile'), membership_type: t('সদস্যপদের ধরন', 'Membership type') }
  const show = (k: string, v: string) => (k === 'area_id' ? f.pick(area(v)) : k === 'membership_type' ? label('membershipType', v, t) : v || '—')
  const fact = (k: string, v: React.ReactNode) => <div className="grid grid-cols-[7.5rem_1fr] gap-2 py-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 break-words font-medium">{v || '—'}</dd></div>
  return (
    <><PageHead title={t('আবেদন অনুমোদন', 'Applications')} />
      <TabLinks label={t('আবেদনের ধাপ', 'Stages')} current={tab} tabs={[{ key: 'pending', href: '/admin/applications?tab=pending', label: t('এলাকা যাচাই বাকি', 'Area check'), count: f.num(a.count) }, { key: 'area_verified', href: '/admin/applications?tab=area_verified', label: t('চূড়ান্ত অনুমোদন', 'Final approval'), count: f.num(b.count) }, { key: 'changes', href: '/admin/applications?tab=changes', label: t('তথ্য পরিবর্তন', 'Profile changes'), count: f.num(changes?.length ?? 0) }, { key: 'rejected', href: '/admin/applications?tab=rejected', label: t('প্রত্যাখ্যাত', 'Rejected') }]} />
      {tab === 'changes' ? (changes?.length ? <div className="grid gap-4">{changes.map((r) => { const p = people?.find((x) => x.id === r.member_id); return (
        <Panel key={r.id} title={`${f.pick(p, 'full_name')}, ${p?.membership_id ?? ''}`}><p className="mb-3">{t('কারণ', 'Reason')}: {r.reason || '—'}</p><dl className="mb-4 divide-y border-y">{Object.entries(r.changes as Record<string, string>).map(([k, v]) => <div key={k} className="grid gap-1 py-2.5 sm:grid-cols-[9rem_1fr_1fr]"><dt className="text-muted-foreground">{names[k] ?? k}</dt><dd className="text-muted-foreground line-through">{show(k, String(p?.[k] ?? ''))}</dd><dd className="font-semibold">{show(k, v)}</dd></div>)}</dl>{can(access, 'members.review') && <ChangeActions id={r.id} />}</Panel>) })}</div> : <Panel><Empty title={t('কোনো পরিবর্তনের অনুরোধ নেই', 'No change requests')} /></Panel>)
        : !list?.length ? <Panel><Empty title={t('এই ধাপে কোনো আবেদন নেই', 'Nothing at this stage')}>{t('নতুন আবেদন এলে মেনুতে সংখ্যা দেখা যাবে।', 'The menu shows a count when new applications arrive.')}</Empty></Panel> : (
        <div className="grid items-start gap-5 xl:grid-cols-[20rem_1fr]">
          <ul className={cn('overflow-hidden rounded-lg border bg-card', m && 'hidden xl:block')}>{list.map((x) => <li key={x.id} className="border-b last:border-0"><Link href={`/admin/applications?tab=${tab}&id=${x.id}`} scroll={false} aria-current={x.id === shown?.id ? 'true' : undefined} className={cn('block px-4 py-3 hover:bg-muted', x.id === shown?.id && 'xl:bg-[#0b6e2e]/10')}><span className="flex items-center justify-between gap-2"><span className="truncate font-semibold">{f.pick(x, 'full_name')}</span>{x.needs_strict_review && <Badge tone="red">{t('বিশেষ যাচাই', 'Strict')}</Badge>}</span><span className="text-[0.95rem] text-muted-foreground">{f.pick(area(x.area_id))}, {f.date(x.created_at)}</span></Link></li>)}</ul>
          {shown && <div className={cn(!m && 'hidden xl:block')}><Link href={`/admin/applications?tab=${tab}`} className="mb-3 inline-flex items-center gap-2 font-semibold text-brand xl:hidden"><ArrowLeft className="size-4" aria-hidden />{t('তালিকায় ফিরুন', 'Back to the list')}</Link>
            <Panel title={f.pick(shown, 'full_name')} action={<Badge tone={TONE[shown.verification_status]}>{label('memberStatus', shown.verification_status, t)}</Badge>}>
              {shown.needs_strict_review && <p className="mb-4 rounded-md bg-[#d90429]/10 px-4 py-3 font-medium text-[#b00321]">{t('আবেদনকারী তালিকার বাইরের এলাকা দিয়েছেন। যাচাইয়ের বিবরণ লেখা বাধ্যতামূলক।', 'The applicant chose an area outside the list. A verification note is required.')}</p>}
              <div className="grid gap-4 md:grid-cols-2">
                <figure>{photo ? <a href={photo} target="_blank" rel="noopener"><img src={photo} alt={t('আবেদনকারীর ছবি', 'Applicant photo')} className="aspect-[4/3] w-full rounded-md border bg-muted object-contain" /></a> : <div className="grid aspect-[4/3] place-items-center rounded-md bg-muted">{t('ছবি খোলা যায়নি', 'Photo unavailable')}</div>}<figcaption className="mt-1 text-muted-foreground">{t('ছবি', 'Photo')}</figcaption></figure>
                <figure>{proof ? shown.nid_or_birth_cert_url.endsWith('.pdf') ? <a href={proof} target="_blank" rel="noopener" className="grid aspect-[4/3] place-content-center justify-items-center gap-2 rounded-md border bg-muted font-semibold text-brand"><FileText className="size-10" aria-hidden />{t('PDF খুলুন', 'Open PDF')}</a> : <a href={proof} target="_blank" rel="noopener"><img src={proof} alt={t('প্রমাণপত্র', 'Proof document')} className="aspect-[4/3] w-full rounded-md border bg-muted object-contain" /></a> : <div className="grid aspect-[4/3] place-items-center rounded-md bg-muted p-4 text-center text-muted-foreground">{t('প্রমাণপত্র দেওয়া হয়নি', 'No proof was uploaded')}</div>}<figcaption className="mt-1 text-muted-foreground">{t('এনআইডি বা প্রমাণপত্র', 'NID or proof')}</figcaption></figure>
              </div>
              <div className="mt-5 grid gap-x-8 md:grid-cols-2">
                <dl className="divide-y">{fact(t('এলাকা', 'Area'), <span className="text-brand">{f.pick(area(shown.area_id))}{shown.custom_locality && `: ${shown.custom_locality}`}</span>)}{fact(t('স্থায়ী ঠিকানা', 'Address'), shown.full_address)}{fact(t('পিতা', 'Father'), shown.father_name)}{fact(t('মাতা', 'Mother'), shown.mother_name)}{fact(t('জন্ম তারিখ', 'Born'), f.date(shown.dob))}</dl>
                <dl className="divide-y">{fact(t('আবেদন নম্বর', 'Application'), shown.application_no)}{fact(t('মোবাইল', 'Mobile'), <a href={`tel:${shown.mobile}`} className="text-brand">{shown.mobile}</a>)}{fact(t('ইমেইল', 'Email'), shown.email)}{fact(t('ধরন', 'Type'), label('membershipType', shown.membership_type, t))}{fact(t('পেশা / রক্ত', 'Work / blood'), [shown.profession, shown.blood_group].filter(Boolean).join(', '))}</dl>
              </div>
              {shown.verification_note && <p className="mt-4 rounded-md bg-muted px-4 py-3"><strong>{t('যাচাইয়ের বিবরণ', 'Verification note')}</strong>: {shown.verification_note}</p>}
              {shown.rejection_reason && tab === 'rejected' && <p className="mt-4 rounded-md bg-muted px-4 py-3"><strong>{t('প্রত্যাখ্যানের কারণ', 'Rejection reason')}</strong>: {shown.rejection_reason}</p>}
              {tab !== 'rejected' && <ReviewActions key={shown.id} member={{ id: shown.id, name: f.pick(shown, 'full_name'), status: shown.verification_status, strict: shown.needs_strict_review } as Row} review={can(access, 'members.review')} approve={can(access, 'members.approve')} />}
            </Panel></div>}
        </div>)}</>
  )
}
