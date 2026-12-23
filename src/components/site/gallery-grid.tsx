'use client'
import { useState } from 'react'
import { Play } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'

type Item = { id: string; kind: string; title: string; date: string; url: string }
const youtubeId = (url: string) => url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/)?.[1]

export function GalleryGrid({ items }: { items: Item[] }) {
  const [open, setOpen] = useState<Item | null>(null)
  const video = open?.kind === 'video' ? youtubeId(open.url) : null
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {items.map((g) => (
          <li key={g.id}>
            <button type="button" className="group block w-full text-left" onClick={() => (g.kind === 'video' && !youtubeId(g.url) ? window.open(g.url, '_blank', 'noopener') : setOpen(g))}>
              <span className="relative block overflow-hidden rounded-lg bg-muted"><img src={g.kind === 'video' ? `https://i.ytimg.com/vi/${youtubeId(g.url)}/hqdefault.jpg` : g.url} alt="" loading="lazy" className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />{g.kind === 'video' && <span className="absolute inset-0 grid place-items-center"><span className="grid size-14 place-items-center rounded-full bg-[#d90429] text-white"><Play className="size-6 fill-current" aria-hidden /></span></span>}</span>
              <span className="mt-1.5 block font-medium leading-snug">{g.title}</span><span className="text-[0.95rem] text-muted-foreground">{g.date}</span>
            </button>
          </li>
        ))}
      </ul>
      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)} title={open?.title ?? ''} wide>
        {open && (video ? <iframe src={`https://www.youtube-nocookie.com/embed/${video}`} title={open.title} allowFullScreen className="aspect-video w-full rounded-md" /> : <img src={open.url} alt={open.title} className="max-h-[70dvh] w-full rounded-md object-contain" />)}
      </Dialog>
    </>
  )
}
