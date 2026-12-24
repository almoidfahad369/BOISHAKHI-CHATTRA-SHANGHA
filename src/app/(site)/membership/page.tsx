import type { Metadata } from 'next'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { getAccess } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('সদস্যপদ', 'Membership') } }

export default async function Membership() {
  const [{ t, f }, access] = await Promise.all([getI18n(), getAccess()])
  const kinds = [[t('সাধারণ সদস্য', 'General member'), t('ক্লাবের কার্যক্রম, সভা ও অনুষ্ঠানে অংশ নিন।', 'Take part in the club’s work, meetings and events.')], [t('খেলোয়াড়', 'Player'), t('BPL ও ক্লাবের টুর্নামেন্টে খেলার জন্য আবেদন করতে পারবেন।', 'Apply to play in BPL and the club’s tournaments.')], [t('সদস্য ও খেলোয়াড়', 'Member and player'), t('দুটিই একসঙ্গে।', 'Both together.')]]
  const steps = [[t('আবেদন', 'Apply'), t('মোবাইল নম্বর, ঠিকানা ও একটি ছবি দিয়ে ফর্ম জমা দিন।', 'Send the form with your mobile number, address and a photo.')], [t('এলাকা যাচাই', 'Area check'), t('মেম্বার অ্যাডমিন আপনার ঠিকানা মিলিয়ে দেখেন।', 'A member admin checks your address.')], [t('অনুমোদন', 'Approval'), t('সুপার অ্যাডমিন অনুমোদন দিলে সদস্য নম্বর তৈরি হয়।', 'After the Super Admin approves, you receive a member number.')], [t('সদস্য কার্ড', 'Member card'), t('পোর্টাল থেকে কিউআর কোডসহ কার্ড নামিয়ে নিন।', 'Download your card with a QR code from the portal.')]]
  return (
    <>
      <section className="bg-brand-deep text-white"><div className="shell py-12 md:py-16"><h1 className="max-w-[16ch] text-4xl sm:text-6xl">{t('ক্লাবের সদস্য হোন', 'Become a member')}</h1><p className="mt-4 max-w-[55ch] text-lg text-white/90">{t('পূর্বধলা ও আশপাশের যে কেউ আবেদন করতে পারেন। পুরো কাজ মোবাইল থেকেই হয়।', 'Anyone from Purbadhala and nearby can apply. Everything works from a phone.')}</p>
        <div className="mt-7 flex flex-wrap gap-3">{access ? <Button asChild size="lg" variant="gold"><Link href="/portal">{t('আমার পোর্টাল', 'My portal')}</Link></Button> : <><Button asChild size="lg" variant="gold"><Link href="/register">{t('আবেদন করুন', 'Apply now')}</Link></Button><Button asChild size="lg" variant="onDark"><Link href="/register/status">{t('আবেদনের অবস্থা দেখুন', 'Check an application')}</Link></Button></>}</div></div></section>
      <div className="shell grid gap-12 py-14 lg:grid-cols-[1fr_1.2fr]">
        <section><h2 className="text-3xl">{t('সদস্যপদের ধরন', 'Kinds of membership')}</h2><dl className="mt-4 divide-y border-y">{kinds.map(([h, b]) => <div key={h} className="py-4"><dt className="font-display text-xl font-bold">{h}</dt><dd className="mt-1 text-muted-foreground">{b}</dd></div>)}</dl></section>
        <section><h2 className="text-3xl">{t('যেভাবে হয়', 'How it works')}</h2><ol className="mt-4 border-l-3 border-brand">{steps.map(([h, b], n) => <li key={h} className="relative pb-7 pl-8 last:pb-0"><span className="tnum absolute -left-[1.05rem] top-0 grid size-8 place-items-center rounded-full bg-brand font-bold text-white" aria-hidden>{f.num(n + 1)}</span><h3 className="text-xl">{h}</h3><p className="mt-1 text-muted-foreground">{b}</p></li>)}</ol></section>
      </div>
    </>
  )
}
