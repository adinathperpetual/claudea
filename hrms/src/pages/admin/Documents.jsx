import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Eye, Download, RotateCcw, FolderOpen } from 'lucide-react';
import { useApp } from '../../components/AppContext.jsx';
import { useAsync } from '../../components/hooks.js';
import { useToast } from '../../components/Toast.jsx';
import { useBrand } from '../../components/Brand.jsx';
import { PageHeader, Segmented, Select, TextInput, Field, ErrorNote, SkeletonRows, EmptyState, Avatar } from '../../components/ui.jsx';
import Modal from '../../components/Modal.jsx';
import { api, friendlyError } from '../../data/api.js';
import { LETTER_TYPES, letterType, letterSubject, refNo } from '../../lib/letters.js';
import { todayIST, fmtDate } from '../../lib/dates.js';
import { saveBytes, pdfUrl } from '../../components/download.js';

const fileName = (letter) => `${letter.title.replace(/[^\w]+/g, '-')}-${letter.to.emp_code}-${letter.date}.pdf`;

export default function Documents() {
  const { me, settings } = useApp();
  const brand = useBrand();
  const toast = useToast();
  const emps = useAsync(() => api.listEmployees(), []);
  const docs = useAsync(() => api.listDocuments(), []);
  const [tab, setTab] = useState('new');
  const [typeId, setTypeId] = useState('performance');
  const [empId, setEmpId] = useState('');
  const [fields, setFields] = useState({});
  const [date, setDate] = useState(todayIST());
  const [sign, setSign] = useState({ name: me.full_name, designation: 'HR' });
  const [body, setBody] = useState('');
  const [edited, setEdited] = useState(false);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const urlRef = useRef(null);

  const type = letterType(typeId);
  const people = (emps.data || []).filter((e) => e.active || e.id === empId);
  const emp = people.find((e) => e.id === empId);
  const company = { name: settings.company_name || 'Perpetual Capital', address: settings.company_address || '' };

  // Defaults when the type or employee changes
  useEffect(() => {
    const f = {};
    for (const fd of type.fields) f[fd.key] = fd.default ?? (fd.fromEmployee && emp ? emp[fd.fromEmployee] : '') ?? '';
    setFields(f); setEdited(false);
  }, [typeId, empId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Regenerate the text from the template until HR edits it by hand
  useEffect(() => { if (emp && !edited) setBody(type.body(emp, fields, company.name)); }, [fields, emp, typeId, edited]); // eslint-disable-line react-hooks/exhaustive-deps

  const letter = useMemo(() => emp && ({
    title: type.name, type: type.id, refNo: refNo(type, emp, date), date, subject: letterSubject(type, fields), body,
    to: { full_name: emp.full_name, designation: emp.designation || '', department: emp.department || '', emp_code: emp.emp_code },
    signatory: sign,
  }), [emp, type, date, fields, body, sign]);

  const render = async (l) => (await import('../../lib/letterPdf.js')).letterPdf({ letter: l, company, brand });
  const doPreview = async () => {
    try {
      const bytes = await render(letter);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = pdfUrl(bytes); setPreview({ url: urlRef.current, bytes });
    } catch (e) { toast.error('Couldn’t create the PDF', { detail: friendlyError(e) }); }
  };
  const issue = async () => {
    if (!emp) return toast.error('Choose an employee first');
    setBusy(true);
    try {
      const bytes = await render(letter);
      await api.saveDocument({ employee_id: emp.id, doc_type: type.id, title: `${type.name} — ${letter.subject}`, issued_on: date, data: { letter, fields } });
      saveBytes(bytes, fileName(letter));
      toast.success(`${type.name} saved and downloaded`, { detail: emp.full_name });
      setPreview(null); docs.reload();
    } catch (e) { toast.error('Couldn’t save the document', { detail: friendlyError(e) }); } finally { setBusy(false); }
  };
  const redownload = async (d) => {
    try { saveBytes(await render(d.data.letter), fileName(d.data.letter)); toast.success('Document downloaded'); }
    catch (e) { toast.error('Couldn’t create the PDF', { detail: friendlyError(e) }); }
  };

  const setF = (k) => (e) => setFields((f) => ({ ...f, [k]: e.target.value }));
  const byId = new Map((emps.data || []).map((e) => [e.id, e]));

  return (
    <div>
      <PageHeader title="Documents" subtitle="Create letters on the company letterhead. Each one is saved here so you can download it again." />
      <Segmented id="doc-tab" value={tab} onChange={setTab} className="mb-4" options={[{ value: 'new', label: 'New document' }, { value: 'issued', label: 'Issued', badge: docs.data?.length || null }]} />
      <ErrorNote error={emps.error || docs.error} onRetry={() => { emps.reload(); docs.reload(); }} />

      {tab === 'new' ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <section className="card p-5 sm:p-6 space-y-4 self-start">
            <div>
              <div className="label">Document</div>
              <div className="grid grid-cols-2 gap-2">
                {LETTER_TYPES.map((t) => (
                  <button key={t.id} type="button" onClick={() => setTypeId(t.id)} aria-pressed={typeId === t.id}
                    className={`min-h-[48px] px-3 py-2 rounded-xl border text-left text-[14px] font-medium transition-colors ${typeId === t.id ? 'border-cobalt bg-cobalt-50 text-cobalt dark:bg-cobalt/15 dark:text-cobalt-300' : 'border-line hover:bg-surface-2'}`}>{t.name}</button>
                ))}
              </div>
            </div>
            <Select label="Employee" name="doc-emp" value={empId} onChange={(e) => setEmpId(e.target.value)}>
              <option value="">Choose…</option>
              {people.map((e) => <option key={e.id} value={e.id}>{e.full_name} ({e.emp_code})</option>)}
            </Select>
            {emp && (
              <>
                <div className="grid sm:grid-cols-2 gap-4">
                  {type.fields.map((fd) => fd.type === 'select' ? (
                    <Select key={fd.key} label={fd.label} name={fd.key} value={fields[fd.key] ?? ''} onChange={setF(fd.key)}>{fd.options.map((o) => <option key={o}>{o}</option>)}</Select>
                  ) : fd.type === 'textarea' ? (
                    <Field key={fd.key} label={fd.label} htmlFor={fd.key} className="sm:col-span-2"><textarea id={fd.key} className="input py-2.5 min-h-[72px]" value={fields[fd.key] ?? ''} onChange={setF(fd.key)} placeholder={fd.placeholder} /></Field>
                  ) : (
                    <TextInput key={fd.key} label={fd.label} name={fd.key} type={fd.type} inputMode={fd.type === 'number' ? 'decimal' : undefined} value={fields[fd.key] ?? ''} onChange={setF(fd.key)} placeholder={fd.placeholder} />
                  ))}
                  <TextInput label="Letter date" name="doc-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </div>
                <div className="grid sm:grid-cols-2 gap-4 pt-4 border-t border-line/70">
                  <TextInput label="Signed by" name="sign-name" value={sign.name} onChange={(e) => setSign((x) => ({ ...x, name: e.target.value }))} />
                  <TextInput label="Signatory designation" name="sign-des" value={sign.designation} onChange={(e) => setSign((x) => ({ ...x, designation: e.target.value }))} />
                </div>
              </>
            )}
          </section>

          <section className="card p-5 sm:p-6 self-start">
            {!emp ? <EmptyState icon={FileText} title="Choose an employee">Pick a document type and an employee. The letter text is filled in for you, and you can edit it before downloading.</EmptyState> : (
              <>
                <div className="flex items-center justify-between gap-3 mb-2">
                  <h2 className="section-title">Letter text</h2>
                  {edited && <button className="btn-ghost !min-h-[36px] text-sm" onClick={() => setEdited(false)}><RotateCcw className="w-4 h-4" />Refill from template</button>}
                </div>
                <p className="hint !mt-0 mb-3">Edit freely. A line starting with “## ” becomes a heading. Subject: <b className="text-ink">{letter.subject}</b> · Ref {letter.refNo}</p>
                <textarea aria-label="Letter text" className="input py-3 min-h-[420px] text-[15px] leading-relaxed font-sans" value={body} onChange={(e) => { setBody(e.target.value); setEdited(true); }} />
                <div className="flex flex-wrap gap-2 justify-end mt-4">
                  <button className="btn-outline" onClick={doPreview}><Eye className="w-4 h-4" />Preview</button>
                  <button className="btn-primary" onClick={issue} disabled={busy}><Download className="w-4 h-4" />{busy ? 'Saving…' : 'Save & download PDF'}</button>
                </div>
              </>
            )}
          </section>
        </div>
      ) : (
        <section className="card overflow-hidden">
          {!docs.data ? <div className="p-5"><SkeletonRows rows={4} /></div> : docs.data.length === 0 ? (
            <EmptyState icon={FolderOpen} title="No documents yet" action={<button className="btn-primary" onClick={() => setTab('new')}>Create a document</button>}>Letters you create are kept here so you can download them again.</EmptyState>
          ) : (
            <ul className="divide-y divide-line/60">
              {docs.data.map((d) => { const e = byId.get(d.employee_id); return (
                <li key={d.id} className="flex items-center gap-3 px-5 py-3 min-h-[64px]">
                  <Avatar name={e?.full_name || '?'} size={36} />
                  <div className="flex-1 min-w-0"><div className="font-medium truncate">{d.title}</div><div className="text-[13px] text-muted truncate">{e?.full_name} · {fmtDate(d.issued_on)} · Ref {d.data?.letter?.refNo}</div></div>
                  <button className="btn-icon" onClick={() => redownload(d)} aria-label={`Download ${d.title}`}><Download className="w-5 h-5" /></button>
                </li>
              ); })}
            </ul>
          )}
        </section>
      )}

      <Modal open={!!preview} onClose={() => setPreview(null)} wide title={`${type.name} — preview`} subtitle={emp?.full_name}
        footer={<><button className="btn-ghost" onClick={() => setPreview(null)}>Keep editing</button><button className="btn-primary" onClick={issue} disabled={busy}><Download className="w-4 h-4" />{busy ? 'Saving…' : 'Save & download'}</button></>}>
        {preview && <iframe title="Document preview" src={preview.url} className="w-full h-[62dvh] rounded-xl border border-line bg-white" />}
      </Modal>
    </div>
  );
}
