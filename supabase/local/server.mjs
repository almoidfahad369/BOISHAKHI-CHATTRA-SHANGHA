// Local development server that speaks the subset of the Supabase HTTP/WebSocket API this app uses.
// Production always talks to a real Supabase project; never expose this server publicly.
import { createServer } from 'node:http'
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { WebSocketServer } from 'ws'
import { asRole, checkPassword, createAuthUser, createDatabase, hashPassword } from './engine.mjs'

const PORT = Number(process.env.LOCAL_SUPABASE_PORT ?? 54321)
const SECRET = process.env.LOCAL_JWT_SECRET ?? 'local-development-secret-not-for-production'
const DIR = process.env.LOCAL_DB_DIR ?? '.local-db'
const fresh = !existsSync(DIR)
if (fresh) mkdirSync(DIR, { recursive: true })
const db = await createDatabase(DIR)

// ---------- jwt ----------
const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url')
const sign = (claims) => {
  const head = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}`
  return `${head}.${createHmac('sha256', SECRET).update(head).digest('base64url')}`
}
const verify = (token) => {
  const [h, p, s] = (token ?? '').split('.')
  if (!s) return null
  const good = createHmac('sha256', SECRET).update(`${h}.${p}`).digest()
  const given = Buffer.from(s, 'base64url')
  if (good.length !== given.length || !timingSafeEqual(good, given)) return null
  const claims = JSON.parse(Buffer.from(p, 'base64url'))
  return claims.exp && claims.exp < Date.now() / 1000 ? null : claims
}
const identify = (req) => {
  const bearer = (req.headers.authorization ?? '').replace(/^Bearer /, '')
  const key = bearer || req.headers.apikey
  if (key === 'local-service-role-key') return { role: 'service_role' }
  if (!key || key === 'local-anon-key') return { role: 'anon' }
  return verify(key) ?? { role: 'anon', invalid: true }
}
const asRequestRole = (who, fn) => asRole(db, who.role, who.sub, fn, who.session_id ?? '')

// ---------- helpers ----------
const ident = (v) => { if (!/^[a-z_][a-z0-9_]*$/i.test(v)) throw Object.assign(new Error(`bad identifier ${v}`), { code: '42601' }); return `"${v}"` }
const readBody = (req) => new Promise((ok, no) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => ok(Buffer.concat(c))); req.on('error', no) })
const json = (res, status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...headers }); res.end(body === undefined ? '' : JSON.stringify(body)) }
const userJson = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, user_metadata: u.raw_user_meta_data, app_metadata: { provider: 'email', ...(u.raw_app_meta_data ?? {}) }, identities: [], created_at: u.created_at })

async function session(user) {
  const refresh_token = randomUUID()
  await db.query('insert into auth.sessions (id, user_id) values ($1, $2)', [refresh_token, user.id])
  await db.query('insert into auth.refresh_tokens (token, user_id) values ($1, $2)', [refresh_token, user.id])
  const exp = Math.floor(Date.now() / 1000) + 3600
  return { access_token: sign({ sub: user.id, role: 'authenticated', aud: 'authenticated', email: user.email, exp, iat: exp - 3600, session_id: refresh_token }), token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token, user: userJson(user) }
}

// ---------- auth ----------
async function auth(req, res, path, url, who) {
  const body = ['POST', 'PUT'].includes(req.method) ? JSON.parse((await readBody(req)).toString() || '{}') : {}
  const one = async (sql, args) => (await db.query(sql, args)).rows[0]
  if (path === 'token') {
    if (url.searchParams.get('grant_type') === 'password') {
      const u = await one('select * from auth.users where email = lower($1)', [body.email])
      if (!u || !checkPassword(body.password, u.encrypted_password)) return json(res, 400, { code: 'invalid_credentials', msg: 'Invalid login credentials' })
      return json(res, 200, await session(u))
    }
    const u = await one('select u.* from auth.refresh_tokens t join auth.users u on u.id = t.user_id where t.token = $1', [body.refresh_token])
    return u ? json(res, 200, await session(u)) : json(res, 400, { code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' })
  }
  if (path === 'user') {
    if (!who.sub) return json(res, 401, { code: 'no_authorization', msg: 'Unauthorized' })
    if (req.method === 'PUT' && body.password) {
      await db.query('update auth.users set encrypted_password = $1 where id = $2', [hashPassword(body.password), who.sub])
      await db.query('delete from auth.refresh_tokens where user_id = $1', [who.sub])
      await db.query('delete from auth.sessions where user_id = $1', [who.sub])
    }
    const u = await one('select * from auth.users where id = $1', [who.sub])
    return u ? json(res, 200, userJson(u)) : json(res, 403, { code: 'user_not_found', msg: 'User not found' })
  }
  if (path === 'logout') {
    const scope = url.searchParams.get('scope') ?? 'global'
    if (scope === 'global' && who.sub) {
      await db.query('delete from auth.refresh_tokens where user_id = $1', [who.sub])
      await db.query('delete from auth.sessions where user_id = $1', [who.sub])
    } else if (who.session_id) {
      await db.query('delete from auth.refresh_tokens where token = $1', [who.session_id])
      await db.query('delete from auth.sessions where id = $1', [who.session_id])
    }
    return json(res, 204)
  }
  if (path === 'recover') { console.log(`[auth] password recovery requested for ${body.email}`); return json(res, 200, {}) }
  if (path.startsWith('admin/users')) {
    if (who.role !== 'service_role') return json(res, 403, { code: 'not_admin', msg: 'User not allowed' })
    const id = path.split('/')[2]
    if (req.method === 'POST') {
      try { return json(res, 200, userJson(await createAuthUser(db, body))) } catch (e) {
        const code = /users_email/.test(e.message) ? 'email_exists' : 'unexpected_failure'; return json(res, 422, { code, error_code: code, msg: e.message })
      }
    }
    if (req.method === 'DELETE') { await db.query('delete from auth.users where id = $1', [id]); return json(res, 200, {}) }
    if (req.method === 'PUT') {
      if (body.password) {
        await db.query('update auth.users set encrypted_password = $1 where id = $2', [hashPassword(body.password), id])
        await db.query('delete from auth.refresh_tokens where user_id = $1', [id])
        await db.query('delete from auth.sessions where user_id = $1', [id])
      }
      if (body.app_metadata) await db.query('update auth.users set raw_app_meta_data = $1 where id = $2', [JSON.stringify(body.app_metadata), id])
      return json(res, 200, userJson(await one('select * from auth.users where id = $1', [id])))
    }
    if (id) { const u = await one('select * from auth.users where id = $1', [id]); return json(res, u ? 200 : 404, u ? userJson(u) : { msg: 'User not found' }) }
  }
  return json(res, 404, { msg: 'not found' })
}

// ---------- rest ----------
const OPS = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }
function condition(column, raw, args) {
  let negate = ''
  if (raw.startsWith('not.')) { negate = 'not '; raw = raw.slice(4) }
  const dot = raw.indexOf('.'); const op = raw.slice(0, dot); const value = raw.slice(dot + 1); const c = ident(column)
  if (op === 'is') return `${negate}${c} is ${{ null: 'null', true: 'true', false: 'false' }[value]}`
  if (op === 'in') {
    const list = value.slice(1, -1).match(/"[^"]*"|[^,]+/g)?.map((v) => v.replace(/^"|"$/g, '')) ?? []
    args.push(list); return `${negate}${c}::text = any($${args.length}::text[])`
  }
  if (op === 'like' || op === 'ilike') { args.push(value.replaceAll('*', '%')); return `${negate}${c}::text ${op} $${args.length}` }
  if (!OPS[op]) throw Object.assign(new Error(`unsupported operator ${op}`), { code: 'PGRST100' })
  args.push(value); return `${negate}${c} ${OPS[op]} $${args.length}`
}
const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'])
function where(url, args) {
  const parts = []
  for (const [k, v] of url.searchParams) {
    if (RESERVED.has(k)) continue
    if (k === 'or') parts.push(`(${v.slice(1, -1).split(/,(?![^(]*\))/).map((p) => { const i = p.indexOf('.'); return condition(p.slice(0, i), p.slice(i + 1), args) }).join(' or ')})`)
    else parts.push(condition(k, v, args))
  }
  return parts.length ? ` where ${parts.join(' and ')}` : ''
}
const columns = (url) => { const s = url.searchParams.get('select'); return !s || s === '*' ? '*' : s.split(',').map((c) => (c === '*' ? '*' : ident(c.trim()))).join(', ') }

async function rest(req, res, path, url, who) {
  const prefer = req.headers.prefer ?? ''; const single = (req.headers.accept ?? '').includes('vnd.pgrst.object')
  const body = ['POST', 'PATCH'].includes(req.method) ? JSON.parse((await readBody(req)).toString() || '{}') : null
  const args = []
  const reply = (rows, status = 200, headers = {}) => {
    if (single) return rows.length === 1 ? json(res, status, rows[0], headers) : json(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${rows.length} rows`, hint: null })
    return json(res, status, rows, headers)
  }
  if (path.startsWith('rpc/')) {
    const fn = path.slice(4)
    const meta = (await db.query("select p.proretset, t.typtype, t.typname, p.proargnames, array(select format_type(x, null) from unnest(p.proargtypes) x) as types from pg_proc p join pg_type t on t.oid = p.prorettype where p.pronamespace = 'public'::regnamespace and p.proname = $1", [fn])).rows[0]
    if (!meta) return json(res, 404, { code: 'PGRST202', message: `Could not find the function public.${fn}` })
    const list = Object.entries(body ?? {}).map(([k, v]) => {
      const type = meta.types[meta.proargnames.indexOf(k)]
      if (!type) throw Object.assign(new Error(`unknown argument ${k}`), { code: 'PGRST202' })
      args.push(Array.isArray(v) && type.endsWith('[]') ? `{${v.map((x) => JSON.stringify(String(x))).join(',')}}` : v !== null && typeof v === 'object' ? JSON.stringify(v) : v === null ? null : String(v)); return `${ident(k)} => $${args.length}::text::${type}`
    })
    const out = await asRequestRole(who, (tx) => tx.query(`select to_jsonb(f) as value from public.${ident(fn)}(${list.join(', ')}) f`, args))
    if (meta.proretset) return reply(out.rows.map((r) => r.value))
    if (meta.typname === 'void') return json(res, 204)
    return json(res, 200, out.rows[0]?.value ?? null)
  }
  const table = `public.${ident(path)}`
  if (req.method === 'GET' || req.method === 'HEAD') {
    const w = where(url, args); let sql = `select ${columns(url)} from ${table}${w}`
    const order = url.searchParams.get('order')
    if (order) sql += ` order by ${order.split(',').map((o) => { const [c, ...m] = o.split('.'); return `${ident(c)}${m.includes('desc') ? ' desc' : ''}${m.includes('nullslast') ? ' nulls last' : m.includes('nullsfirst') ? ' nulls first' : ''}` }).join(', ')}`
    const limit = url.searchParams.get('limit'); const offset = Number(url.searchParams.get('offset') ?? 0)
    if (limit) sql += ` limit ${Number(limit)}`
    if (offset) sql += ` offset ${offset}`
    const { rows, total } = await asRequestRole(who, async (tx) => ({
      total: prefer.includes('count=exact') ? (await tx.query(`select count(*)::int as n from ${table}${w}`, args)).rows[0].n : null,
      rows: req.method === 'HEAD' ? [] : (await tx.query(`select to_jsonb(x) as r from (${sql}) x`, args)).rows.map((r) => r.r),
    }))
    const range = { 'content-range': `${rows.length ? `${offset}-${offset + rows.length - 1}` : '*'}/${total ?? '*'}` }
    if (req.method === 'HEAD') { res.writeHead(200, range); return res.end() }
    return reply(rows, 200, range)
  }
  let sql
  if (req.method === 'POST') {
    const list = Array.isArray(body) ? body : [body]; const cols = [...new Set(list.flatMap(Object.keys))].map(ident)
    args.push(JSON.stringify(list))
    sql = `insert into ${table} (${cols.join(', ')}) select ${cols.join(', ')} from jsonb_populate_recordset(null::${table}, $1::text::jsonb)`
    if (prefer.includes('resolution=')) {
      const keys = (url.searchParams.get('on_conflict') ?? 'id').split(',').map(ident); const rest = cols.filter((c) => !keys.includes(c))
      sql += ` on conflict (${keys.join(', ')}) do ${prefer.includes('ignore-duplicates') || !rest.length ? 'nothing' : `update set ${rest.map((c) => `${c} = excluded.${c}`).join(', ')}`}`
    }
  } else if (req.method === 'PATCH') {
    const cols = Object.keys(body).map(ident); args.push(JSON.stringify(body))
    sql = `update ${table} set (${cols.join(', ')}) = row(${cols.map((c) => `(jsonb_populate_record(null::${table}, $1::text::jsonb)).${c}`).join(', ')})${where(url, args)}`
  } else if (req.method === 'DELETE') sql = `delete from ${table}${where(url, args)}`
  else return json(res, 405, { message: 'method not allowed' })
  const wants = prefer.includes('return=representation')
  if (wants) sql += ` returning ${columns(url)}`
  const out = await asRequestRole(who, async (tx) => (wants ? (await tx.query(`with x as (${sql}) select to_jsonb(x) as r from x`, args)).rows.map((r) => r.r) : (await tx.query(sql, args), [])))
  return wants ? reply(out, req.method === 'POST' ? 201 : 200) : json(res, req.method === 'POST' ? 201 : 204)
}

// ---------- storage ----------
async function storage(req, res, path, url, who) {
  const parts = path.split('/').map(decodeURIComponent)
  if (parts[0] !== 'object') return json(res, 404, { message: 'not found' })
  const send = async (bucket, name) => {
    const row = (await db.query('select mime, data from storage.objects where bucket_id = $1 and name = $2', [bucket, name])).rows[0]
    if (!row) return json(res, 404, { error: 'not_found', message: 'Object not found' })
    res.writeHead(200, { 'content-type': row.mime, 'cache-control': 'private, max-age=300' }); res.end(Buffer.from(row.data))
  }
  if (req.method === 'GET') {
    if (parts[1] === 'public') {
      const b = (await db.query('select public from storage.buckets where id = $1', [parts[2]])).rows[0]
      return b?.public ? send(parts[2], parts.slice(3).join('/')) : json(res, 400, { message: 'Bucket not public' })
    }
    if (parts[1] === 'sign') { const c = verify(url.searchParams.get('token')); return c?.url === parts.slice(2).join('/') ? send(parts[2], parts.slice(3).join('/')) : json(res, 400, { message: 'InvalidJWT' }) }
  }
  const visible = (bucket, name) => asRequestRole(who, async (tx) => (await tx.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [bucket, name])).rows.length > 0)
  if (req.method === 'GET') {
    const [bucket, ...rest] = parts.slice(parts[1] === 'authenticated' ? 2 : 1); const name = rest.join('/')
    return (await visible(bucket, name)) ? send(bucket, name) : json(res, 400, { error: 'not_found', message: 'Object not found' })
  }
  if (req.method === 'POST' && parts[1] === 'sign') {
    const body = JSON.parse((await readBody(req)).toString()); const exp = Math.floor(Date.now() / 1000) + body.expiresIn
    const make = async (name) => ((await visible(parts[2], name)) ? `/object/sign/${parts[2]}/${name}?token=${sign({ url: `${parts[2]}/${name}`, exp })}` : null)
    if (body.paths) return json(res, 200, await Promise.all(body.paths.map(async (p) => { const signedURL = await make(p); return { path: p, signedURL, error: signedURL ? null : 'Either the object does not exist or you do not have access to it' } })))
    const signedURL = await make(parts.slice(3).join('/'))
    return signedURL ? json(res, 200, { signedURL }) : json(res, 400, { error: 'not_found', message: 'Object not found' })
  }
  if (req.method === 'POST' || req.method === 'PUT') {
    const name = parts.slice(2).join('/'); let data = await readBody(req); let mime = req.headers['content-type']
    if (mime.startsWith('multipart/form-data')) {
      const form = await new Response(data, { headers: { 'content-type': mime } }).formData(); const file = [...form.values()].find((v) => typeof v !== 'string')
      mime = file.type; data = Buffer.from(await file.arrayBuffer())
    }
    const bucket = (await db.query('select * from storage.buckets where id = $1', [parts[1]])).rows[0]
    if (!bucket) return json(res, 404, { message: 'Bucket not found' })
    if (data.length > bucket.file_size_limit) return json(res, 413, { message: 'The object exceeded the maximum allowed size' })
    if (!bucket.allowed_mime_types.includes(mime)) return json(res, 415, { message: `mime type ${mime} is not supported` })
    await asRequestRole(who, (tx) => tx.query('insert into storage.objects (bucket_id, name, mime, data) values ($1, $2, $3, $4)', [parts[1], name, mime, data]))
    return json(res, 200, { Key: `${parts[1]}/${name}`, Id: randomUUID() })
  }
  if (req.method === 'DELETE') { const { prefixes } = JSON.parse((await readBody(req)).toString()); await asRequestRole(who, (tx) => tx.query('delete from storage.objects where bucket_id = $1 and name = any($2)', [parts[1], prefixes])); return json(res, 200, []) }
  return json(res, 404, { message: 'not found' })
}

const STATUS = { 42501: 403, 23505: 409, 23503: 409, PGRST202: 404 }
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local'); const [, service, , ...rest_] = url.pathname.split('/'); const path = rest_.join('/')
  try {
    const who = identify(req)
    if (service === 'auth') return await auth(req, res, path, url, who)
    if (who.invalid) return json(res, 401, { code: 'PGRST301', message: 'JWT expired' })
    if (service === 'rest') return await rest(req, res, path, url, who)
    if (service === 'storage') return await storage(req, res, path, url, who)
    return json(res, 200, { status: 'ok' })
  } catch (e) {
    if (!e.code) console.error(e)
    return json(res, STATUS[e.code] ?? 400, { code: e.code ?? 'XX000', message: e.message, details: e.detail ?? null, hint: e.hint ?? null })
  }
})

// ---------- realtime (postgres_changes) ----------
const RT = ['auction_state', 'auction_bids', 'tournament_players', 'matches', 'innings', 'deliveries', 'match_events', 'notifications', 'bpl_matches', 'bpl_innings', 'bpl_balls']
await db.exec(`create or replace function auth.rt_notify() returns trigger language plpgsql as $$ declare r jsonb := to_jsonb(coalesce(new, old)); begin
  perform pg_notify('rt', jsonb_build_object('table', tg_table_name, 'type', tg_op, 'record', jsonb_build_object('id', r->'id', 'tournament_id', r->'tournament_id', 'match_id', r->'match_id', 'user_id', r->'user_id'))::text); return null; end $$;
  ${RT.map((t) => `drop trigger if exists zz_rt on public.${t}; create trigger zz_rt after insert or update or delete on public.${t} for each row execute function auth.rt_notify();`).join('\n')}`)
const channels = new Set()
const wss = new WebSocketServer({ server, path: '/realtime/v1/websocket' })
wss.on('connection', (ws) => {
  const v2 = (msg) => { const [join_ref, ref, topic, event, payload] = JSON.parse(msg); return { join_ref, ref, topic, event, payload } }
  ws.on('message', (raw) => {
    const text = raw.toString(); const array = text.startsWith('['); const m = array ? v2(text) : JSON.parse(text)
    const send = (o) => ws.send(JSON.stringify(array ? [o.join_ref ?? null, o.ref ?? null, o.topic, o.event, o.payload] : o))
    const ok = (response = {}) => send({ join_ref: m.join_ref, ref: m.ref, topic: m.topic, event: 'phx_reply', payload: { status: 'ok', response } })
    if (m.event === 'phx_join') {
      const changes = (m.payload.config?.postgres_changes ?? []).map((c, i) => ({ ...c, id: i + 1 }))
      channels.add({ ws, topic: m.topic, changes, send }); ok({ postgres_changes: changes })
      send({ topic: m.topic, event: 'system', payload: { status: 'ok', extension: 'postgres_changes', message: 'Subscribed to PostgreSQL', channel: m.topic } })
    } else if (m.event === 'phx_leave') { for (const c of channels) if (c.ws === ws && c.topic === m.topic) channels.delete(c); ok() } else if (m.event === 'heartbeat') ok()
  })
  ws.on('close', () => { for (const c of channels) if (c.ws === ws) channels.delete(c) })
})
await db.listen('rt', (payload) => {
  const { table, type, record } = JSON.parse(payload)
  for (const c of channels) {
    const ids = c.changes.filter((x) => x.table === table && (!x.filter || (([col, val]) => String(record[col]) === val)(x.filter.split('=eq.')))).map((x) => x.id)
    if (ids.length) c.send({ topic: c.topic, event: 'postgres_changes', payload: { ids, data: { schema: 'public', table, type, commit_timestamp: new Date().toISOString(), columns: [], record: type === 'DELETE' ? undefined : record, old_record: type === 'INSERT' ? undefined : record, errors: null } } })
  }
})

// ---------- demo data (local preview only) ----------
if (fresh && process.env.LOCAL_DEMO !== 'off') {
  const { seedDemo } = await import('./demo.mjs')
  await seedDemo(db)
  console.log('Demo data loaded (local only).')
}
server.listen(PORT, '127.0.0.1', () => console.log(`Local Supabase-compatible API on http://127.0.0.1:${PORT}`))
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => { await db.close(); process.exit(0) })
