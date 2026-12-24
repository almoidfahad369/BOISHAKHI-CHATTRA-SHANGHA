import { z } from 'zod'
import { reason } from '@/lib/bpl/schemas'

const id = z.uuid(); const optionalId = z.union([id, z.literal('').transform(() => null), z.null()]).optional()
export const EVENT_KINDS = ['goal', 'penalty', 'own_goal', 'penalty_missed', 'yellow', 'red', 'substitution', 'period_start', 'period_end', 'clock_pause', 'clock_resume', 'stoppage', 'point', 'server'] as const
/** "at" is when it happened on the phone; an offline phone sends it later. */
export const event = z.object({ client_uuid: id, kind: z.enum(EVENT_KINDS), team_id: optionalId, player_id: optionalId, assist_id: optionalId, minute: z.coerce.number().int().min(0).max(130).optional(), period: z.coerce.number().int().min(1).max(15).optional(), value: z.coerce.number().int().min(0).max(60).optional(), at: z.iso.datetime({ offset: true }).optional() })
export const finish = z.object({ type: z.enum(['score', 'walkover', 'abandoned']).default('score'), winner_team_id: optionalId, mom_player_id: optionalId, reason: z.string().trim().max(300).optional() })

export const createLottery = z.object({ override: z.union([reason, z.literal('').transform(() => undefined)]).optional() })
export const reveal = z.object({ count: z.coerce.number().int().min(1).max(1000).default(1) })
export const resetLottery = z.object({ reason, phrase: z.literal('RESET') })
export const moveDraw = z.object({ team_id: id, reason })
