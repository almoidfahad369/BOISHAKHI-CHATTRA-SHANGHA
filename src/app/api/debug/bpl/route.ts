import { NextResponse } from 'next/server'
import {
  getActive,
  getActiveLottery,
  getBplAwards,
  getBplSeasons,
  getBplTournaments,
  getCompetition,
  getFixtures,
  getGallery,
  getLeaderboards,
  getSponsors,
  getSquads,
  getStandings,
} from '@/lib/live/data'

export const dynamic = 'force-dynamic'

type Probe = { name: string; ok: boolean; count?: number; error?: string; code?: string }

async function probe(name: string, read: () => Promise<unknown>): Promise<Probe> {
  try {
    const value = await read()
    return { name, ok: true, count: Array.isArray(value) ? value.length : value && typeof value === 'object' ? Object.keys(value).length : undefined }
  } catch (error) {
    const e = error as { message?: string; code?: string }
    return { name, ok: false, error: e.message ?? String(error), code: e.code }
  }
}

/** Temporary diagnostic: public counts and error codes only, never deployment secrets. */
export async function GET(request: Request) {
  if (process.env.VERCEL_ENV !== 'production') return NextResponse.json({ ok: false }, { status: 404 })
  const season = new URL(request.url).searchParams.get('season') ?? 'cf88e9a2-6229-4018-a630-5da3d92aca62'
  const tournament = 'a82084fd-26b4-4b83-8cbd-d8ef7b5b45e5'
  const probes = await Promise.all([
    probe('seasons', getBplSeasons),
    probe('tournaments', () => getBplTournaments()),
    probe('active', getActive),
    probe('lottery', getActiveLottery),
    probe('season', () => getCompetition('bpl', season)),
    probe('tournament', () => getCompetition('bpl', tournament)),
    probe('seasonFixtures', () => getFixtures('bpl', season)),
    probe('seasonStandings', () => getStandings('bpl', season)),
    probe('seasonSquads', () => getSquads('bpl', season)),
    probe('seasonLeaders', () => getLeaderboards('bpl', season)),
    probe('tournamentFixtures', () => getFixtures('bpl', tournament)),
    probe('tournamentStandings', () => getStandings('bpl', tournament)),
    probe('tournamentSquads', () => getSquads('bpl', tournament)),
    probe('tournamentLeaders', () => getLeaderboards('bpl', tournament)),
    probe('sponsors', () => getSponsors('bpl')),
    probe('gallery', () => getGallery('bpl')),
    probe('awards', () => getBplAwards(season)),
  ])
  return NextResponse.json({ ok: true, probes }, { headers: { 'Cache-Control': 'no-store' } })
}
