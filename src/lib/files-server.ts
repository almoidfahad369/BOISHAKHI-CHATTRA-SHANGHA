/** A leading apostrophe stops spreadsheets from running user text as a formula. */
export const csvCell = (v: unknown) => { const s = v === null || v === undefined ? '' : String(v); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"` }
