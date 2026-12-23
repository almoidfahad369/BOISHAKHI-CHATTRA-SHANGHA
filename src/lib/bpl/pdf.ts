import 'server-only'
import path from 'node:path'
import PDFDocument from 'pdfkit'

type Doc = InstanceType<typeof PDFDocument>
export type Column = { label: string; width: number; align?: 'left' | 'right' | 'center'; bold?: boolean }
const font = (name: string) => path.join(process.cwd(), 'node_modules/@expo-google-fonts/hind-siliguri', name)
const GREEN = '#0b6e2e'; const RED = '#d90429'; const GOLD = '#ffd166'; const INK = '#10231a'; const SOFT = '#4c6056'; const LINE = '#d8e1db'

/** Printable A4 reports. Hind Siliguri carries both Bengali and Latin, and conjuncts are shaped while drawing. */
export function report({ title, subtitle, club, pageLabel, landscape = false }: { title: string; subtitle: string; club: string; pageLabel: (page: number, total: number) => string; landscape?: boolean }) {
  const doc: Doc = new PDFDocument({ size: 'A4', layout: landscape ? 'landscape' : 'portrait', margin: 40, bufferPages: true, font: font('400Regular/HindSiliguri_400Regular.ttf'), info: { Title: title, Author: club } })
  doc.registerFont('body', font('400Regular/HindSiliguri_400Regular.ttf')); doc.registerFont('bold', font('700Bold/HindSiliguri_700Bold.ttf'))
  const chunks: Buffer[] = []; doc.on('data', (c: Buffer) => chunks.push(c)); const finished = new Promise<Buffer>((ok, no) => { doc.on('end', () => ok(Buffer.concat(chunks))); doc.on('error', no) })
  const left = 40; const width = doc.page.width - 80; const bottom = () => doc.page.height - 56
  const line = (value: string, x: number, y: number, w: number, { size = 10, bold = false, color = INK, align = 'left' }: { size?: number; bold?: boolean; color?: string; align?: 'left' | 'right' | 'center' } = {}) => {
    doc.font(bold ? 'bold' : 'body').fontSize(size).fillColor(color); let s = value
    while (s.length > 1 && doc.widthOfString(s) > w) s = `${s.replace(/…$/, '').slice(0, -1)}…`
    doc.text(s, x, y, { width: w + 1, align, lineBreak: false })
  }
  doc.rect(0, 0, doc.page.width, 84).fill(GREEN); doc.rect(0, 84, doc.page.width, 3).fill(RED); doc.rect(0, 87, doc.page.width, 2).fill(GOLD)
  doc.image(path.join(process.cwd(), 'public/images/logo.png'), left, 14, { fit: [56, 56] })
  line(title, left + 70, 16, width - 70, { size: 18, bold: true, color: '#ffffff' }); line(subtitle, left + 70, 46, width - 70, { size: 11, color: '#ffffff' })
  let y = 106
  const room = (h: number) => { if (y + h > bottom()) { doc.addPage(); y = 44 } }
  const api = {
    heading(value: string, note?: string) { room(64); y += 6; line(value, left, y, width, { size: 14, bold: true, color: GREEN }); y += 24; if (note) { line(note, left, y, width, { size: 10, color: SOFT }); y += 18 } },
    text(value: string, bold = false) { doc.font(bold ? 'bold' : 'body').fontSize(10.5); const h = doc.heightOfString(value, { width }); room(h + 6); doc.fillColor(INK).text(value, left, y, { width }); y += h + 6 },
    table(columns: Column[], data: (string | number)[][], empty = '') {
      const sum = columns.reduce((s, c) => s + c.width, 0); const w = columns.map((c) => (c.width / sum) * width)
      const cells = (values: (string | number)[], head: boolean) => { let x = left; values.forEach((v, i) => { line(String(v), x + 5, y + 4, w[i] - 10, { size: 9.5, bold: head || columns[i].bold, color: head ? SOFT : INK, align: columns[i].align }); x += w[i] }) }
      const head = () => { doc.rect(left, y, width, 21).fill('#f1f5f2'); cells(columns.map((c) => c.label), true); y += 21 }
      room(48); head()
      if (!data.length) { line(empty, left + 5, y + 5, width - 10, { color: SOFT }); y += 24 }
      for (const r of data) { if (y + 21 > bottom()) { doc.addPage(); y = 44; head() } cells(r, false); y += 21; doc.moveTo(left, y).lineTo(left + width, y).lineWidth(0.5).strokeColor(LINE).stroke() }
      y += 12
    },
    async finish() {
      const { count } = doc.bufferedPageRange()
      for (let i = 0; i < count; i++) { doc.switchToPage(i); doc.page.margins.bottom = 0; line(club, left, doc.page.height - 36, width / 2, { size: 9, color: SOFT }); line(pageLabel(i + 1, count), left + width / 2, doc.page.height - 36, width / 2, { size: 9, color: SOFT, align: 'right' }) }
      doc.end(); return finished
    },
  }
  return api
}
