import type { Metadata } from 'next'
import Link from 'next/link'
import { LiveList } from '@/components/live/live-home'
import { Button } from '@/components/ui/button'
import { Empty, PageHead } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'
import { getActive } from '@/lib/live/data'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('লাইভ ম্যাচ', 'Live matches') } }
export default async function LiveNow() {
  const [{ t }, active] = await Promise.all([getI18n(), getActive()])
  return <div className="stadium min-h-[70dvh]"><div className="shell py-10"><PageHead title={t('এখন লাইভ', 'Live now')} /><LiveList initial={active} empty={<Empty title={t('এখন কোনো ম্যাচ চলছে না', 'No match is live right now')} className="rounded-lg border" action={<div className="flex flex-wrap justify-center gap-3"><Button asChild><Link href="/bpl">{t('BPL সূচি', 'BPL fixtures')}</Link></Button><Button asChild variant="outline"><Link href="/tournaments">{t('টুর্নামেন্ট', 'Tournaments')}</Link></Button></div>}>{t('ম্যাচ শুরু হলে এই পাতায় নিজে থেকে দেখা যাবে।', 'A match shows up here by itself when it starts.')}</Empty>} /></div></div>
}
