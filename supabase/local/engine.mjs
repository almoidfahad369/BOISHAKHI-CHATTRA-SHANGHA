// Boots PostgreSQL (PGlite) with the real migrations and exposes a role-aware query helper.
import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, scryptSync } from 'node:crypto'

const here = dirname(fileURLToPath(import.meta.url))
export const hashPassword = (password, salt = randomBytes(12).toString('hex')) => `${salt}:${scryptSync(password, salt, 32).toString('hex')}`
export const checkPassword = (password, stored) => stored === hashPassword(password, stored.split(':')[0])

export async function createDatabase(dataDir) {
  const db = await PGlite.create(dataDir ? { dataDir } : {})
  const { rows } = await db.query("select 1 from pg_namespace where nspname = 'auth'")
  if (rows.length === 0) {
    await db.exec(readFileSync(join(here, 'bootstrap.sql'), 'utf8'))
    const dir = join(here, '../migrations')
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
      try {
        await db.exec(readFileSync(join(dir, file), 'utf8'))
      } catch (error) {
        throw new Error(`${file}: ${error.message}${error.where ? `\n${error.where}` : ''}`)
      }
    }
  }
  return db
}

/** Runs fn in a transaction as a Postgres role, exactly like PostgREST does. */
export const asRole = (db, role, sub, fn, sessionId = '') =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', $2, true), set_config('request.jwt.claim.session_id', $3, true)", [sub ?? '', role, sessionId])
    await tx.exec(`set local role ${role}`)
    return fn(tx)
  })

export async function createAuthUser(db, { email, password, user_metadata = {} }) {
  const { rows } = await db.query('insert into auth.users (email, encrypted_password, raw_user_meta_data) values (lower($1), $2, $3) returning *', [
    email, hashPassword(password), JSON.stringify(user_metadata),
  ])
  return rows[0]
}
