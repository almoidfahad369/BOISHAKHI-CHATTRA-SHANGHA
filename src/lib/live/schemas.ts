import { z } from 'zod'
import { reason } from '@/lib/bpl/schemas'

const id = z.uuid(); const optionalId = z.union([id, z.literal('').transform(() => null), z.null()]).optional()
export const EVENT_KINDS = ['goal', 'penalty', 'own_goal', 'penalty_missed', 'yellow', 'red', 'substitution', 'period_start', 'period_end', 'clock_pause', 'clock_resume', 'stoppage', 'point', 'server'] as const
/** "at" is when it happened on the phone; an offline phone sends it later. */
export const event = z.object({ client_uuid: id, kind: z.enum(EVENT_KINDS), team_id: optionalId, player_id: optionalId, assist_id: optionalId, minute: z.coerce.number().int().min(0).max(130).optional(), period: z.coerce.number().int().min(1).max(15).optional(), value: z.coerce.number().int().min(0).max(60).optional(), at: z.iso.datetime({ offset: true }).optional() })
export const finish = z.object({ type: z.enum(['score', 'walkover', 'abandoned']).default('score'), winner_team_id: optionalId, mom_player_id: optionalId, reason: z.string().trim().max(300).optional() })

export const createLottery = z.object({ override: z.union([reason, z.literal('').transform(() => undefined)]).optional() })
export const reveal = z.object({ count: z.coerce.number().int().min(1).max(1000).default(1), key: z.string().trim().min(1).max(64).optional() })
export const resetLottery = z.object({ reason, phrase: z.literal('RESET') })
export const moveDraw = z.object({ team_id: id, reason })
/** The number of players every team must get from every category. */
export const setupLottery = z.object({ min: z.coerce.number().int().min(1).max(5) })
export const addDraw = z.object({ player_id: id, team_id: id, reason })
export const removeDraw = z.object({ reason })
export const saveCategories = z.object({ items: z.array(z.object({ id: optionalId, code: z.string().trim().regex(/^[A-Za-z0-9]{1,6}$/), label: z.string().trim().min(1).max(60), priority_order: z.coerce.number().int().min(0).max(50).optional(), is_active: z.coerce.boolean().optional() })).min(1).max(12) })
export const assignCategories = z.object({ player_ids: z.array(id).min(1).max(500), category_id: optionalId })
