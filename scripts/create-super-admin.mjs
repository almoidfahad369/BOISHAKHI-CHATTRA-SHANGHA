// Creates the first Super Admin, or restores the role for an existing account.
// Usage: npm run admin:create -- "Full Name" admin@example.com
// Reads NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_INTERNAL_URL) and SUPABASE_SERVICE_ROLE_KEY from .env.local.
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const [name, email] = process.argv.slice(2)
const url = process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!name || !/^\S+@\S+\.\S+$/.test(email ?? '')) { console.error('Usage: npm run admin:create -- "Full Name" admin@example.com'); process.exit(1) }
if (!url || !key) { console.error('Set the Supabase URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.'); process.exit(1) }

const client = createClient(url, key, { auth: { persistSession: false } })
const password = randomBytes(12).toString('base64url')
const { data, error } = await client.auth.admin.createUser({ email: email.toLowerCase(), password, email_confirm: true, user_metadata: { full_name: name, contact_email: email } })
let id = data?.user?.id
if (error) {
  if (error.code !== 'email_exists') { console.error(error.message); process.exit(1) }
  for (let page = 1; !id; page++) {
    const { data: list, error: failed } = await client.auth.admin.listUsers({ page, perPage: 1000 })
    if (failed || !list.users.length) { console.error('The account exists but could not be found.'); process.exit(1) }
    id = list.users.find((u) => u.email === email.toLowerCase())?.id
  }
}
const { data: role } = await client.from('roles').select('id').eq('key', 'super_admin').single()
const { error: failed } = await client.from('user_roles').upsert({ user_id: id, role_id: role.id })
if (failed) { console.error(failed.message); process.exit(1) }
console.log(error ? `Super Admin role given to the existing account ${email}.` : `Super Admin created.\n  Email:    ${email}\n  Password: ${password}\nLog in and change this password straight away.`)
