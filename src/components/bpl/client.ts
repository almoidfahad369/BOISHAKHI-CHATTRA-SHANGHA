'use client'
import type { ActionResult, Row } from '@/lib/utils'

/** Calls the BPL API. A lost connection or a server fault throws, so that the caller can keep the entry and try again. */
export async function bplApi<D = unknown>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: object): Promise<ActionResult<D>> {
  const response = await fetch(path.startsWith('/') ? path : `/api/admin/bpl/${path}`, { method, cache: 'no-store', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
  if (response.status >= 500) throw new Error(`HTTP ${response.status}`)
  return response.json() as Promise<ActionResult<D>>
}

/** Form values by name. A checkbox is true or false; checkboxes marked data-list are collected into an array. */
export function readForm(form: HTMLFormElement): Row {
  const out: Row = {}
  for (const el of Array.from(form.elements) as HTMLInputElement[]) {
    if (!el.name) continue
    if (el.type === 'checkbox' && el.dataset.list) { out[el.name] ??= []; if (el.checked) out[el.name].push(el.value) }
    else out[el.name] = el.type === 'checkbox' ? el.checked : el.value
  }
  return out
}
