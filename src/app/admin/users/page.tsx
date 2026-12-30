import { SearchForm } from '@/components/admin/search-form'
import { RoleEditor, StaffForm } from '@/components/admin/user-tools'
import { Badge, PageHead, Panel, Table } from '@/components/ui/display'
import { Pager } from '@/components/ui/pager'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'

const SIZE = 30

export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const access = await requirePage('roles.manage')
  const [{ t, f }, client, q] = await Promise.all([getI18n(), db(), searchParams]); const page = Math.max(1, Number(q.page) || 1); const term = (q.q ?? '').replace(/[%,()*\\"]/g, ' ').trim()
  const { data: roles } = await client.from('roles').select('*').order('id'); const staffRoles = (roles ?? []).filter((r) => r.key !== 'member')
  const { data: staff } = await client.from('user_roles').select('user_id').in('role_id', staffRoles.map((r) => r.id))
  let query = client.from('users').select('*', { count: 'exact' })
  query = term ? query.or(['full_name', 'email', 'mobile'].map((c) => `${c}.ilike.%${term}%`).join(',')) : query.in('id', [access.id, ...(staff ?? []).map((x) => x.user_id as string)])
  const { data: users, count } = await query.order('full_name').range((page - 1) * SIZE, page * SIZE - 1)
  const { data: links } = await client.from('user_roles').select('*').in('user_id', users?.length ? users.map((u) => u.id) : [access.id])
  const has = (user: string) => (links ?? []).filter((l) => l.user_id === user).map((l) => l.role_id as number)
  return (
    <>
      <PageHead title={t('অ্যাডমিন ও রোল', 'Admins and roles')} action={<StaffForm roles={staffRoles} />}>{t('সদস্যকে অ্যাডমিন বানাতে নাম বা মোবাইল দিয়ে খুঁজে রোল দিন।', 'To make a member an admin, search by name or mobile and give a role.')}</PageHead>
      <SearchForm q={q.q} placeholder={t('নাম, ইমেইল বা মোবাইল', 'Name, email or mobile')} />
      <Panel flush title={term ? t('খোঁজার ফল', 'Search results') : t('বর্তমান অ্যাডমিন', 'Current admins')} className="mb-5"><Table caption={t('অ্যাডমিন', 'Admins')} head={[t('নাম', 'Name'), t('রোল', 'Roles'), '']}>
        {(users ?? []).map((u) => <tr key={u.id}><td className="min-w-44"><span className="font-semibold">{u.full_name || '—'}</span>{!u.is_active && <Badge tone="red" className="ml-2">{t('বন্ধ', 'Disabled')}</Badge>}<span className="block text-[0.95rem] text-muted-foreground">{u.email ?? u.mobile}</span></td><td><span className="flex flex-wrap gap-1.5">{roles?.filter((r) => has(u.id).includes(r.id)).map((r) => <Badge key={r.id} tone={r.key === 'super_admin' ? 'gold' : r.key === 'member' ? 'neutral' : 'green'}>{f.pick(r)}</Badge>)}</span></td><td className="text-right"><RoleEditor user={{ id: u.id, name: u.full_name, active: u.is_active, self: u.id === access.id }} roles={staffRoles} has={has(u.id)} canResetPassword={access.roles.includes('super_admin')} /></td></tr>)}
      </Table></Panel>
      <Pager page={page} size={SIZE} total={count ?? 0} base={`/admin/users${term ? `?q=${encodeURIComponent(term)}` : ''}`} />
      <Panel title={t('কোন রোল কী করতে পারে', 'What each role can do')}><dl className="grid gap-x-8 gap-y-3 md:grid-cols-2">{roles?.map((r) => <div key={r.id}><dt className="font-semibold">{f.pick(r)}</dt><dd className="text-muted-foreground">{f.pick(r, 'description')}</dd></div>)}</dl></Panel>
    </>
  )
}
