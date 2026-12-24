'use client';

import { ArrowRight, Check, FileText, TriangleAlert, Upload, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/page-header';
import { analyzeBatch } from '@/lib/api';
import { LIMITS } from '@/lib/config';
import { guessColumn, parseCSV, type Table, toTable } from '@/lib/csv';
import { fmtInt } from '@/lib/sentiment';
import { newId, saveAnalysis } from '@/lib/storage';
import type { ColumnMapping } from '@/lib/types';

function fmtBytes(n: number): string {
  return n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

function Steps({ step }: { step: number }) {
  const items = ['Veri ekle', 'Sütunları eşle', 'Analiz'];
  return (
    <ol className="steps">
      {items.map((label, i) => {
        const n = i + 1;
        const state = n < step ? 'done' : n === step ? 'current' : 'todo';
        return (
          <li key={label} className={`step step-${state}`}>
            <span className="step-dot">{state === 'done' ? <Check size={13} strokeWidth={3} /> : n}</span>{label}
          </li>
        );
      })}
    </ol>
  );
}

const EMPTY_COLUMNS: ColumnMapping = { text: '', date: '', platform: '' };

export function BatchUploadView() {
  const router = useRouter();
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [table, setTable] = useState<Table>({ headers: [], records: [] });
  const [cols, setCols] = useState<ColumnMapping>(EMPTY_COLUMNS);
  const [pasteText, setPasteText] = useState('');
  const [dedupe, setDedupe] = useState(true);
  const [status, setStatus] = useState<'setup' | 'running'>('setup');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);

  const loadFile = async (f: File | undefined) => {
    setError('');
    if (!f) return;
    const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
    if (ext === 'xlsx' || ext === 'xls') {
      setError('Excel dosyaları backend bağlandığında desteklenecek. Şimdilik dosyayı Excel’de “Farklı Kaydet › CSV UTF-8” ile kaydedip yükle.');
      return;
    }
    if (!['csv', 'txt', 'tsv'].includes(ext)) { setError('Yalnızca CSV veya TXT dosyası yükleyebilirsin.'); return; }
    if (f.size > LIMITS.fileMaxBytes) { setError(`Dosya çok büyük (${fmtBytes(f.size)}). En fazla ${fmtBytes(LIMITS.fileMaxBytes)} olabilir.`); return; }
    const content = await f.text();
    const parsed: Table = ext === 'txt'
      ? { headers: ['text'], records: content.split(/\r?\n/).filter((l) => l.trim()).map((l) => ({ text: l.trim() })) }
      : toTable(parseCSV(content));
    if (!parsed.records.length) { setError('Dosyada okunabilir satır bulunamadı.'); return; }
    setFile({ name: f.name, size: f.size });
    setTable(parsed);
    setCols({
      text: guessColumn(parsed.headers, 'text') || parsed.headers[parsed.headers.length - 1],
      date: guessColumn(parsed.headers, 'date'),
      platform: guessColumn(parsed.headers, 'platform'),
    });
  };

  const clearFile = () => { setFile(null); setTable({ headers: [], records: [] }); setCols(EMPTY_COLUMNS); };

  const prepared = useMemo(() => {
    let rows: { text: string; date: string; platform: string }[];
    if (mode === 'file') {
      rows = cols.text
        ? table.records.map((r) => ({ text: r[cols.text] ?? '', date: cols.date ? r[cols.date] : '', platform: cols.platform ? r[cols.platform] : '' }))
        : [];
    } else {
      rows = pasteText.split(/\r?\n/).map((l) => ({ text: l, date: '', platform: '' }));
    }
    // Boş satırlar her zaman atlanır; tekrar edenler yalnızca kutu işaretliyse.
    const nonEmpty = rows.map((r) => ({ ...r, text: r.text.trim() })).filter((r) => r.text);
    const empty = rows.length - nonEmpty.length;
    rows = nonEmpty;
    if (dedupe) {
      const seen = new Set<string>();
      rows = rows.filter((r) => { const k = r.text.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
    }
    const duplicates = nonEmpty.length - rows.length;
    const truncated = rows.length > LIMITS.batchMaxRows;
    return { rows: rows.slice(0, LIMITS.batchMaxRows), empty, duplicates, truncated };
  }, [mode, table, cols, pasteText, dedupe]);

  const step = status === 'running' ? 3 : prepared.rows.length ? 2 : 1;

  const start = async () => {
    if (!prepared.rows.length) return;
    setStatus('running');
    setError('');
    setProgress({ done: 0, total: prepared.rows.length });
    try {
      const results = await analyzeBatch(prepared.rows.map((r) => r.text), { onProgress: (done, total) => setProgress({ done, total }) });
      const fromFile = mode === 'file' && file !== null;
      const saved = await saveAnalysis({
        id: newId(),
        type: 'batch',
        title: fromFile ? file.name : 'Yapıştırılan yorumlar',
        source: fromFile ? 'file' : 'paste',
        createdAt: new Date().toISOString(),
        model: results[0]?.model ?? null,
        columns: fromFile ? cols : { text: 'text', date: '', platform: '' },
        items: prepared.rows.map((r, i) => ({ text: r.text, date: r.date, platform: r.platform, p: results[i].prob_positive })),
        tags: [],
      });
      router.push(`/toplu/${saved.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Beklenmeyen bir hata oluştu.');
      setStatus('setup');
    }
  };

  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const fileInput = <input type="file" accept=".csv,.txt,.tsv,.xlsx" hidden onChange={(e) => loadFile(e.target.files?.[0])} />;

  return (
    <>
      <PageHeader
        eyebrow="TOPLU ANALİZ"
        title="Yorumları toplu analiz et"
        description="Bir CSV dosyası yükle ya da İngilizce yorumları alt alta yapıştır; hepsi tek seferde sınıflandırılsın."
        actions={<Steps step={step} />}
      />

      <section className="panel stack">
        <div className="segmented" role="tablist" aria-label="Veri kaynağı">
          <button type="button" role="tab" aria-selected={mode === 'file'} className={mode === 'file' ? 'on' : ''} onClick={() => setMode('file')}><Upload size={15} />Dosya yükle</button>
          <button type="button" role="tab" aria-selected={mode === 'paste'} className={mode === 'paste' ? 'on' : ''} onClick={() => setMode('paste')}><FileText size={15} />Metin yapıştır</button>
        </div>

        {mode === 'file' && (
          <>
            {file ? (
              <div className="file-row">
                <span className="file-icon"><FileText size={20} /></span>
                <div className="file-meta"><strong>{file.name}</strong><span>{fmtInt(table.records.length)} satır · {table.headers.length} sütun · {fmtBytes(file.size)}</span></div>
                <label className="btn-secondary">Başka dosya seç{fileInput}</label>
                <button type="button" className="icon-btn" aria-label="Dosyayı kaldır" onClick={clearFile}><X size={18} /></button>
              </div>
            ) : (
              <label
                className={`dropzone ${dragging ? 'drag' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); loadFile(e.dataTransfer.files[0]); }}
              >
                <span className="file-icon"><Upload size={20} /></span>
                <strong>Dosyayı buraya sürükle ya da seç</strong>
                <span className="muted small">CSV veya TXT · en fazla {fmtBytes(LIMITS.fileMaxBytes)} ve {fmtInt(LIMITS.batchMaxRows)} satır</span>
                {fileInput}
              </label>
            )}
            {!file && <a className="link" href="/ornek_yorumlar.csv" download>Örnek CSV dosyasını indir (30 yorum, tarih ve platform sütunlu)</a>}

            {file && (
              <>
                <div className="grid-3">
                  <div className="field">
                    <label htmlFor="col-text" className="field-label">YORUM SÜTUNU · ZORUNLU</label>
                    <select id="col-text" className="strong" value={cols.text} onChange={(e) => setCols({ ...cols, text: e.target.value })}>
                      {table.headers.map((h) => <option key={h}>{h}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="col-date" className="field-label">TARİH SÜTUNU · İSTEĞE BAĞLI</label>
                    <select id="col-date" value={cols.date} onChange={(e) => setCols({ ...cols, date: e.target.value })}>
                      <option value="">Yok</option>
                      {table.headers.map((h) => <option key={h}>{h}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="col-platform" className="field-label">PLATFORM SÜTUNU · İSTEĞE BAĞLI</label>
                    <select id="col-platform" value={cols.platform} onChange={(e) => setCols({ ...cols, platform: e.target.value })}>
                      <option value="">Yok</option>
                      {table.headers.map((h) => <option key={h}>{h}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="field-label">ÖN İZLEME · İLK 5 SATIR</div>
                  <div className="table-wrap">
                    <table className="table">
                      <thead><tr>{table.headers.map((h) => <th key={h} className={h === cols.text ? 'col-selected' : ''}>{h}</th>)}</tr></thead>
                      <tbody>
                        {table.records.slice(0, 5).map((r, i) => (
                          <tr key={i}>{table.headers.map((h) => <td key={h} className={h === cols.text ? 'col-selected' : 'muted'}>{r[h]}</td>)}</tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {mode === 'paste' && (
          <div className="field">
            <label htmlFor="paste" className="field-label">YORUMLAR · HER SATIRA BİR YORUM</label>
            <textarea id="paste" rows={10} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder={'Loving the new update, great job!\nStill waiting for my refund...\nIs the sale over already?'} />
          </div>
        )}

        <label className="check">
          <input type="checkbox" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} />
          Tekrar eden yorumları çıkar{dedupe && prepared.duplicates > 0 && <span className="muted"> ({fmtInt(prepared.duplicates)} yorum)</span>}
        </label>
        {prepared.empty > 0 && <div className="muted small">{fmtInt(prepared.empty)} boş satır atlandı.</div>}
        {prepared.truncated && <div className="inline-error">İlk {fmtInt(LIMITS.batchMaxRows)} yorum analiz edilecek; geri kalanı alınmayacak.</div>}
        {error && <div className="error-box" role="alert"><div className="error-title"><TriangleAlert size={18} />İşlem yapılamadı</div><p>{error}</p></div>}

        <div className="panel-footer spread">
          <div><strong>{fmtInt(prepared.rows.length)} yorum</strong> analiz edilecek</div>
          <button type="button" className="btn-primary" disabled={!prepared.rows.length || status === 'running'} onClick={start}>
            {status === 'running' ? 'Analiz ediliyor…' : 'Analizi başlat'}<ArrowRight size={16} className="accent" />
          </button>
        </div>
      </section>

      {status === 'running' && (
        <section className="panel stack-sm" aria-live="polite">
          <div className="spread"><strong>Analiz sürüyor</strong><span className="muted">{fmtInt(progress.done)} / {fmtInt(progress.total)} yorum · %{pct}</span></div>
          <div className="progress"><span style={{ width: `${pct}%` }} /></div>
          <div className="muted small">Bittiğinde sonuçlar açılacak ve analiz Geçmiş’e kaydedilecek.</div>
        </section>
      )}
    </>
  );
}
