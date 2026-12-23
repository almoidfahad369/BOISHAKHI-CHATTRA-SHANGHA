import 'server-only'
const SIGNATURES: [string, string, (b: Uint8Array) => boolean][] = [
  ['image/jpeg', 'jpg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/png', 'png', (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47],
  ['image/webp', 'webp', (b) => String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP'],
  ['application/pdf', 'pdf', (b) => String.fromCharCode(...b.slice(0, 5)) === '%PDF-'],
]
/** Checks the real file content instead of trusting the browser-supplied type. */
export async function inspectFile(value: FormDataEntryValue | null, allowPdf = true) {
  if (!(value instanceof File) || value.size === 0) return null
  const bytes = new Uint8Array(await value.arrayBuffer())
  const hit = SIGNATURES.find(([, , test]) => test(bytes))
  if (!hit || value.size > 3 * 1024 * 1024 || (!allowPdf && hit[1] === 'pdf')) throw Object.assign(new Error('FILE_INVALID'))
  return { bytes, type: hit[0], extension: hit[1] }
}
