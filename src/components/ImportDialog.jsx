import { useRef, useState } from 'react';
import { FileDown, Upload, CheckCircle2, AlertTriangle } from 'lucide-react';
import Modal from './Modal.jsx';
import { useToast } from './Toast.jsx';
import { friendlyError } from '../data/api.js';

/**
 * Template download → upload → preview with errors → import the valid rows.
 * parse(rows) returns [{ line, data, errors }]; columns: [{ label, get(data) }].
 */
export default function ImportDialog({ open, onClose, title, subtitle, templateName, makeTemplate, parse, columns, importRows, noun }) {
  const toast = useToast();
  const input = useRef(null);
  const [items, setItems] = useState(null);
  const [file, setFile] = useState('');
  const [busy, setBusy] = useState(false);

  const download = async () => {
    const XLSX = await import('xlsx');
    XLSX.writeFile(await makeTemplate(), templateName);
    toast.success('Template downloaded', { detail: `Fill in ${templateName}, then upload it here.` });
  };
  const pick = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try {
      const { readFirstSheet } = await import('../lib/importers.js');
      const parsed = parse(await readFirstSheet(f));
      if (!parsed.length) throw new Error('No rows found. Fill in the first sheet of the template and keep its column headings.');
      setItems(parsed); setFile(f.name);
    } catch (x) { toast.error('Couldn’t read that file', { detail: friendlyError(x) }); }
  };
  const ok = items?.filter((i) => !i.errors.length) || [];
  const bad = items?.filter((i) => i.errors.length) || [];
  const run = async () => {
    setBusy(true);
    try {
      const n = await importRows(ok.map((i) => i.data));
      toast.success(`Imported ${n ?? ok.length} ${noun}${(n ?? ok.length) === 1 ? '' : 's'}`, { detail: bad.length ? `${bad.length} row${bad.length === 1 ? '' : 's'} with errors were skipped.` : undefined });
      setItems(null); setFile(''); onClose();
    } catch (x) { toast.error('Import stopped', { detail: friendlyError(x) }); } finally { setBusy(false); }
  };
  const close = () => { setItems(null); setFile(''); onClose(); };

  return (
    <Modal open={open} onClose={close} wide title={title} subtitle={subtitle}
      footer={items && <><button className="btn-ghost" onClick={() => { setItems(null); setFile(''); }}>Choose another file</button><button className="btn-primary" disabled={busy || !ok.length} onClick={run}>{busy ? 'Importing…' : `Import ${ok.length} ${noun}${ok.length === 1 ? '' : 's'}`}</button></>}>
      <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={pick} />
      {!items ? (
        <div className="grid sm:grid-cols-2 gap-3 pb-4">
          <button className="card p-5 text-left hover:bg-surface-2 transition-colors" onClick={download}>
            <FileDown className="w-6 h-6 text-cobalt" /><div className="font-semibold mt-3">1. Download the template</div><div className="text-[14px] text-muted mt-1">An Excel file with the right columns, an example row and instructions.</div>
          </button>
          <button className="card p-5 text-left hover:bg-surface-2 transition-colors" onClick={() => input.current?.click()}>
            <Upload className="w-6 h-6 text-cobalt" /><div className="font-semibold mt-3">2. Upload the filled file</div><div className="text-[14px] text-muted mt-1">Excel or CSV. You’ll see every row before anything is saved.</div>
          </button>
        </div>
      ) : (
        <div className="pb-4">
          <p className="text-[14px] text-muted mb-3">{file}: <b className="text-present">{ok.length} ready</b>{bad.length ? <>, <b className="text-absent">{bad.length} with errors</b> (skipped — fix them in the file and upload again)</> : ''}.</p>
          <div className="rounded-2xl border border-line/70 overflow-auto max-h-[46dvh]">
            <table className="w-full text-[13px]">
              <thead className="sticky top-0 bg-surface-2"><tr className="text-left text-muted"><th className="font-medium px-3 py-2">Row</th><th className="font-medium px-3 py-2">Check</th>{columns.map((c) => <th key={c.label} className="font-medium px-3 py-2 whitespace-nowrap">{c.label}</th>)}</tr></thead>
              <tbody className="divide-y divide-line/60">
                {items.map((i) => (
                  <tr key={i.line} className={i.errors.length ? 'bg-absent/[0.04]' : ''}>
                    <td className="px-3 py-2 text-muted num">{i.line}</td>
                    <td className="px-3 py-2 min-w-[240px] max-w-[320px]">{i.errors.length ? <span className="flex gap-1.5 text-absent"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />{i.errors.join(' ')}</span> : <span className="flex gap-1.5 text-present"><CheckCircle2 className="w-4 h-4" />Ready</span>}</td>
                    {columns.map((c) => <td key={c.label} className="px-3 py-2 whitespace-nowrap">{c.get(i.data) || '—'}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}
