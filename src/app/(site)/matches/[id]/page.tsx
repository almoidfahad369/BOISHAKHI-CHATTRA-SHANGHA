import { notFound, permanentRedirect } from 'next/navigation'
import { publicDb } from '@/lib/supabase/server'

/** Links shared before the live pages existed keep working. */
export default async function OldMatch({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { data } = await publicDb().from('match_list').select('public_slug').eq('id', id).maybeSingle(); if (!data) notFound()
  permanentRedirect(`/live/${data.public_slug}`)
}
