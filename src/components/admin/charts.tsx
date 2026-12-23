'use client'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useI18n } from '@/components/i18n-provider'
import type { Row } from '@/lib/utils'

const axis = { stroke: '#4c6056', fontSize: 14, tickLine: false, axisLine: false } as const
const box = { borderRadius: 6, border: '1px solid #d8e1db', fontFamily: 'inherit' }
const useMonth = () => { const { f } = useI18n(); return (m: unknown) => f.month(`${String(m)}-15`) + ' ' + f.digits(String(m).slice(2, 4)) }

export function GrowthChart({ data }: { data: Row[] }) {
  const { t, f } = useI18n(); const month = useMonth()
  return <div className="h-72" role="img" aria-label={t('সদস্য বৃদ্ধির চার্ট', 'Member growth chart')}><ResponsiveContainer><AreaChart data={data} margin={{ left: -18, right: 8, top: 8 }}><CartesianGrid vertical={false} stroke="#d8e1db" /><XAxis dataKey="month" tickFormatter={month} {...axis} minTickGap={24} /><YAxis tickFormatter={(v) => f.num(v)} allowDecimals={false} {...axis} /><Tooltip contentStyle={box} labelFormatter={month} formatter={(v) => f.num(Number(v))} /><Area type="monotone" dataKey="total" name={t('মোট সদস্য', 'Total members')} stroke="#0b6e2e" strokeWidth={3} fill="#0b6e2e" fillOpacity={0.14} /></AreaChart></ResponsiveContainer></div>
}
export function MoneyChart({ data }: { data: Row[] }) {
  const { t, f } = useI18n(); const month = useMonth()
  return <div className="h-72" role="img" aria-label={t('মাসিক আয়-ব্যয়ের চার্ট', 'Monthly income and expense chart')}><ResponsiveContainer><BarChart data={data} margin={{ left: 0, right: 8, top: 8 }}><CartesianGrid vertical={false} stroke="#d8e1db" /><XAxis dataKey="month" tickFormatter={month} {...axis} /><YAxis tickFormatter={(v) => f.num(v)} width={64} {...axis} /><Tooltip contentStyle={box} labelFormatter={month} formatter={(v) => f.money(Number(v))} cursor={{ fill: '#f1f5f2' }} /><Legend /><Bar dataKey="income" name={t('আয়', 'Income')} fill="#0b6e2e" radius={[3, 3, 0, 0]} /><Bar dataKey="expense" name={t('ব্যয়', 'Expense')} fill="#d90429" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div>
}
/** Horizontal bars in plain HTML: long Bengali area names stay readable on phones. */
export function BarList({ rows, money, color = '#0b6e2e' }: { rows: { label: string; value: number; note?: string }[]; money?: boolean; color?: string }) {
  const { f } = useI18n(); const max = Math.max(1, ...rows.map((r) => r.value))
  return <ul className="grid gap-3">{rows.map((r) => <li key={r.label}><div className="flex justify-between gap-3"><span>{r.label}{r.note && <span className="text-muted-foreground"> {r.note}</span>}</span><strong className="tnum">{money ? f.money(r.value) : f.num(r.value)}</strong></div><div className="mt-1 h-2.5 rounded-sm bg-muted"><div className="h-full rounded-sm" style={{ width: `${(r.value / max) * 100}%`, background: color }} /></div></li>)}</ul>
}
