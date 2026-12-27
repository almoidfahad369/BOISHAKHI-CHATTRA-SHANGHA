import 'server-only'
import { NextResponse } from 'next/server'
import { adminDb } from '@/lib/supabase/server'
import { KINDS, getActive, getActiveLottery, getCompetition, getCompetitions, getFixtures, getLeaderboards, getLive, getLotteryResult, getSquads, getStandings, type Kind } from './data'

/** Fresh enough for a live score, and one database read serves everyone who asks in the same moment. */
const LIVE = 'public, max-age=0, s-maxage=2, stale-while-revalidate=4'; const SLOW = 'public, max-age=0, s-maxage=20, stale-while-revalidate=60'
const fail = (status: number, code: string, error: string) => NextResponse.json({ ok: false, code, error }, { status, headers: { 'Cache-Control': 'no-store', ...(status === 429 ? { 'Retry-After': '10' } : {}) } })
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** Many phones share one address on mobile networks, so the limit stops scripts and not a crowd. */
async function allowed(request: Request) {
  const ip = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown'
  const { data } = await adminDb().rpc('hit_rate_limit', { p_key: `public-api:${ip}`, p_max: 600, p_seconds: 60 })
  return data !== false
}

/** Read-only and the same for every visitor: no cookies are read, and no member, scorer or application data is selected. */
export async function publicLiveApi(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params; const [area, one, two, three, four] = path
  const reply = (data: unknown, cache: string) => NextResponse.json({ ok: true, data }, { headers: { 'Cache-Control': cache } })
  try {
    if (!(await allowed(request))) return fail(429, 'RATE_LIMITED', 'Too many requests. Try again in a moment.')
    if (area === 'live' && path.length === 2) {
      if (one === 'active') return reply(await getActive(), LIVE)
      const view = await getLive(one); return view ? reply(view, LIVE) : fail(404, 'NOT_FOUND', 'No match has this address.')
    }
    if (area === 'bpl' && one === 'lottery') {
      if (path.length === 3 && two === 'active') return reply(await getActiveLottery(), LIVE)
      if (path.length === 4 && two === 'sessions' && UUID.test(three ?? '')) {
        const result = await getLotteryResult(three); return result ? reply(result, SLOW) : fail(404, 'NOT_FOUND', 'No finished lottery has this address.')
      }
    }
    if (area === 'competitions' && KINDS.includes(one as Kind) && path.length === 2) return reply(await getCompetitions(one as Kind), SLOW)
    if (area === 'competitions' && KINDS.includes(one as Kind) && UUID.test(two ?? '')) {
      const kind = one as Kind; const competition = await getCompetition(kind, two); if (!competition) return fail(404, 'NOT_FOUND', 'No competition has this address.')
      if (path.length === 3) return reply(competition, SLOW)
      if (path.length === 4 && three === 'standings') return reply(await getStandings(kind, two), SLOW)
      if (path.length === 4 && three === 'fixtures') return reply(await getFixtures(kind, two), LIVE)
      if (path.length === 4 && three === 'teams') return reply(await getSquads(kind, two), SLOW)
      if (path.length === 5 && three === 'stats' && four === 'leaders') return reply(await getLeaderboards(kind, two), SLOW)
    }
    return fail(404, 'NOT_FOUND', 'That address does not exist.')
  } catch (error) { console.error('Public API', error); return fail(500, 'ERROR', 'Could not load. Try again.') }
}
