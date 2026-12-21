// Basit ve bağımlılıksız CSV okuma/yazma.

const BOM = '\uFEFF';

export interface Table {
  headers: string[];
  records: Record<string, string>[];
}

/** İlk satırda, tırnak dışında en sık geçen ayracı bulur (virgül, noktalı virgül ya da sekme). */
export function detectDelimiter(text: string): string {
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  let fieldStart = true;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      // "" tırnak içinde kaçışlı tırnaktır; tek " alanı kapatır.
      if (ch === '"') {
        if (text[i + 1] === '"') i += 1;
        else inQuotes = false;
      }
      continue;
    }
    if (ch === '\n' || ch === '\r') break;
    if (ch === '"' && fieldStart) {
      inQuotes = true;
      continue;
    }
    fieldStart = ch in counts;
    if (fieldStart) counts[ch] += 1;
  }
  const [best, count] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return count > 0 ? best : ',';
}

export function parseCSV(input: string): string[][] {
  const text = input.startsWith(BOM) ? input.slice(1) : input;
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 1; } else { inQuotes = false; }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field === '') {
      // Tırnak yalnızca alanın başında açılır (RFC 4180); alan ortasındaki " karakteri metne aittir.
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field); rows.push(row); row = []; field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export function toTable(rows: string[][]): Table {
  if (!rows.length) return { headers: [], records: [] };
  const headers = rows[0].map((h, i) => h.trim() || `sütun_${i + 1}`);
  const records = rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? '').trim()])));
  return { headers, records };
}

const GUESSES = {
  text: /^(sentiment_?text|text|tweet|tweet_?text|comment|content|message|body|yorum|metin)$/i,
  date: /(date|time|created|timestamp|tarih)/i,
  platform: /(platform|source|channel|kaynak)/i,
} as const;

export function guessColumn(headers: string[], kind: keyof typeof GUESSES): string {
  return headers.find((h) => GUESSES[kind].test(h.trim())) ?? '';
}

// Excel bu karakterlerle başlayan hücreyi formül sanar: "@support ..." #NAME? olur,
// "=HYPERLINK(...)" gibi bir yorum ise çalıştırılabilir (CSV injection).
const FORMULA_START = /^[=+\-@\t\r]/;

function escapeCell(value: unknown, delimiter: string): string {
  let s = String(value ?? '');
  if (typeof value === 'string' && FORMULA_START.test(s)) s = `'${s}`;
  const needsQuotes = s.includes(delimiter) || /["\n\r]/.test(s);
  return needsQuotes ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Excel'de doğrudan açılacak CSV üretir.
 * - Ayraç ";": Türkçe bölge ayarlı Excel virgül yerine noktalı virgül bekler.
 * - Başa BOM eklenir: Excel Türkçe karakterleri UTF-8 olarak tanır.
 * Sayıları virgüllü yazmak çağıranın işidir (bkz. fmtDecimal).
 */
export function toCSV(headers: string[], rows: unknown[][], delimiter = ';'): string {
  return BOM + [headers, ...rows].map((r) => r.map((cell) => escapeCell(cell, delimiter)).join(delimiter)).join('\r\n');
}

export function downloadText(filename: string, content: string, type = 'text/csv;charset=utf-8'): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
