import type { Permission } from '@/lib/auth'

/** One table decides who may open each competition path. The proxy, the pages and the API all read it; the database checks again. */
const RULES: [prefix: string, need: Permission[]][] = [
  // Anyone with bpl.view may watch a live draw; only lottery.manage may run it, and the database checks again.
  ['/admin/bpl/lottery', ['bpl.view', 'lottery.manage']], ['/api/admin/bpl/lottery', ['bpl.view', 'lottery.manage']], ['/api/admin/tournaments/lottery', ['lottery.manage']],
  ['/api/admin/tournaments', ['tournaments.manage']], ['/api/admin/matches', ['bpl.manage', 'tournaments.manage']], ['/api/admin/audit-logs', ['audit.view', 'bpl.manage', 'tournaments.manage']],
  ['/admin/bpl/settings', ['bpl.settings']], ['/admin/bpl/scorers', ['bpl.settings']], ['/admin/bpl/scoring', ['bpl.manage', 'bpl.score']], ['/admin/bpl', ['bpl.manage']],
  ['/api/admin/bpl/settings', ['bpl.settings']], ['/api/admin/bpl/scorers', ['bpl.settings']], ['/api/admin/bpl', ['bpl.manage']], ['/api/scorer', ['bpl.manage', 'bpl.score', 'scoring.manage', 'matches.score']],
]
export const bplNeed = (path: string): Permission[] | null => RULES.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1] ?? null
export const SEASON_COOKIE = 'bpl-season'
