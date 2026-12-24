'use server'
import { z } from 'zod'
import { callRpc, failCode } from '@/lib/action'
import type { ActionResult } from '@/lib/utils'

const proposal = z.object({ scope: z.enum(['bpl', 'tournament']), team: z.uuid(), captain_player_id: z.union([z.uuid(), z.literal('')]).default(''), short_name: z.string().trim().max(5).default(''), color: z.union([z.string().regex(/^#[0-9a-fA-F]{6}$/), z.literal('')]).default(''), note: z.string().trim().max(500).default('') })
/** A Team Admin proposes; the database checks that the team is theirs. */
export async function proposeTeamChange(input: unknown): Promise<ActionResult<string>> {
  const v = proposal.safeParse(input); if (!v.success) return failCode('INVALID_INPUT')
  const { scope, team, note, ...changes } = v.data
  return callRpc<string>('propose_team_change', { p_scope: scope, p_team: team, p: changes, p_note: note })
}
export async function reviewTeamChange(id: string, approve: boolean, note = ''): Promise<ActionResult> {
  return callRpc('review_team_change', { p_id: id, p_approve: approve, p_note: note })
}
