import { useMemo, useState } from 'react';
import { Search, Plus, Download, Users, ChevronRight, FileSpreadsheet } from 'lucide-react';
import ImportDialog from '../../components/ImportDialog.jsx';
import * as importers from '../../lib/importers.js';
import { useApp } from '../../components/AppContext.jsx';
import { useAsync } from '../../components/hooks.js';
import { useToast } from '../../components/Toast.jsx';
import { PageHeader, Avatar, ErrorNote, SkeletonRows, EmptyState, TextInput, Select, Toggle, Segmented } from '../../components/ui.jsx';
import Modal from '../../components/Modal.jsx';
import { api, friendlyError } from '../../data/api.js';
import { validateEmployee, maskAadhaar } from '../../lib/validate.js';
import { saveWorkbook } from '../../components/download.js';
import { inr } from '../../lib/money.js';
import { fmtDate, todayIST } from '../../lib/dates.js';

const BLANK = { emp_code: '', full_name: '', email: '', mobile: '', dob: '', joining_date: todayIST(), aadhaar: '', pan: '', address: '', department: '', designation: '', monthly_salary: '', opening_leave: 0, role: 'employee', active: true };

function EmployeeForm({ open, initial, onClose, onSaved, existing }) {
  const toast = useToast();
  const { me, reloadBase } = useApp();
  const [f, setF] = useState(initial);
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));
  const depts = [...new Set(existing.map((e) => e.department).filter(Boolean))];

  const submit = async (e) => {
    e.preventDefault();
    const v = validateEmployee(f);
    if (existing.some((x) => x.id !== f.id && x.emp_code.toLowerCase() === f.emp_code.trim().toLowerCase())) v.emp_code = 'Another employee already has this ID.';
    if (existing.some((x) => x.id !== f.id && x.email.toLowerCase() === f.email.trim().toLowerCase())) v.email = 'Another employee already uses this email.';
    setErr(v);
    if (Object.keys(v).length) { toast.error('Please fix the highlighted fields'); return; }
    setBusy(true);
    try {
      await api.saveEmployee({ ...f, emp_code: f.emp_code.trim(), full_name: f.full_name.trim(), monthly_salary: Number(f.monthly_salary), opening_leave: Number(f.opening_leave || 0) });
      toast.success(f.id ? 'Employee updated' : 'Employee added', { detail: f.id ? f.full_name : `${f.full_name} can now create a login with ${f.email.trim().toLowerCase()} (“First time” on the sign-in screen).` });
      if (f.id === me.id) reloadBase();
      onSaved(); onClose();
    } catch (x) { toast.error('Couldn’t save', { detail: friendlyError(x) }); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} wide title={f.id ? `Edit ${initial.full_name}` : 'Add employee'} subtitle={f.id ? `Employee ID ${initial.emp_code}` : 'They’ll be able to create a login with the work email below.'}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button form="emp-form" className="btn-primary min-w-[140px]" disabled={busy}>{busy ? 'Saving…' : f.id ? 'Save changes' : 'Add employee'}</button></>}>
      <form id="emp-form" onSubmit={submit} noValidate className="grid sm:grid-cols-2 gap-4">
        <TextInput label="Employee ID" name="emp_code" value={f.emp_code} onChange={set('emp_code')} error={err.emp_code} placeholder="PC014" />
        <TextInput label="Full name" name="full_name" value={f.full_name} onChange={set('full_name')} error={err.full_name} autoComplete="off" />
        <TextInput label="Work email" name="email" type="email" inputMode="email" autoCapitalize="none" value={f.email} onChange={set('email')} error={err.email} hint="Used to sign in." className="sm:col-span-2" />
        <TextInput label="Mobile" name="mobile" inputMode="numeric" maxLength={10} value={f.mobile || ''} onChange={(e) => set('mobile')(e.target.value.replace(/\D/g, ''))} error={err.mobile} placeholder="10 digits" />
        <TextInput label="Date of birth" name="dob" type="date" value={f.dob || ''} onChange={set('dob')} />
        <TextInput label="Joining date" name="joining_date" type="date" value={f.joining_date || ''} onChange={set('joining_date')} error={err.joining_date} />
        <TextInput label="Monthly salary (₹)" name="monthly_salary" type="number" inputMode="decimal" min="0" value={f.monthly_salary} onChange={set('monthly_salary')} error={err.monthly_salary} />
        <TextInput label="Aadhaar" name="aadhaar" inputMode="numeric" maxLength={14} value={f.aadhaar || ''} onChange={(e) => set('aadhaar')(e.target.value.replace(/[^\d ]/g, ''))} error={err.aadhaar} placeholder="12 digits" />
        <TextInput label="PAN" name="pan" maxLength={10} autoCapitalize="characters" value={f.pan || ''} onChange={(e) => set('pan')(e.target.value.toUpperCase())} error={err.pan} placeholder="ABCDE1234F" />
        <div>
          <TextInput label="Department" name="department" list="depts" value={f.department || ''} onChange={set('department')} />
          <datalist id="depts">{depts.map((d) => <option key={d} value={d} />)}</datalist>
        </div>
        <TextInput label="Designation" name="designation" value={f.designation || ''} onChange={set('designation')} />
        <TextInput label="Address" name="address" value={f.address || ''} onChange={set('address')} className="sm:col-span-2" />
        <TextInput label="Opening paid leave balance" name="opening_leave" type="number" step="0.5" min="0" value={f.opening_leave} onChange={set('opening_leave')} hint="Days carried over from before go-live." />
        <Select label="Role" name="role" value={f.role} onChange={set('role')} hint={f.role === 'hr' ? 'Can see and change everyone’s data.' : 'Sees only their own data.'}>
          <option value="employee">Employee</option><option value="hr">HR</option>
        </Select>
        <div className="sm:col-span-2 rounded-2xl bg-surface-2 px-4 py-1">
          <Toggle checked={f.active} onChange={set('active')} label="Active" hint="Inactive employees can’t sign in and get no payslip." />
        </div>
      </form>
    </Modal>
  );
}

export default function Employees() {
  const toast = useToast();
  const emps = useAsync(() => api.listEmployees(), []);
  const [q, setQ] = useState('');
  const [show, setShow] = useState('active');
  const [edit, setEdit] = useState(null);
  const [imp, setImp] = useState(false);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (emps.data || []).filter((e) => (show === 'all' || (show === 'active') === e.active) && (!s || [e.full_name, e.emp_code, e.email, e.department, e.designation, e.mobile].some((x) => x?.toLowerCase().includes(s))));
  }, [emps.data, q, show]);

  const exportX = async () => { await saveWorkbook((await import('../../lib/report.js')).employeesWorkbook(list), `Employees-${todayIST()}.xlsx`); toast.success('Employee list exported', { detail: `${list.length} people` }); };

  return (
    <div>
      <PageHeader title="Employees" subtitle={emps.data ? `${emps.data.filter((e) => e.active).length} active · only these emails can create a login` : ' '}
        actions={<><button className="btn-outline" onClick={() => setImp(true)}><FileSpreadsheet className="w-4 h-4" />Import</button><button className="btn-outline" onClick={exportX} disabled={!list.length}><Download className="w-4 h-4" />Excel</button><button className="btn-primary" onClick={() => setEdit(BLANK)}><Plus className="w-4 h-4" />Add employee</button></>} />
      <div className="flex flex-wrap gap-3 mb-4">
        <label className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted" />
          <input className="input !pl-10" type="search" placeholder="Search name, ID, email, department…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search employees" />
        </label>
        <Segmented id="emp-show" value={show} onChange={setShow} options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'all', label: 'All' }]} />
      </div>
      <ErrorNote error={emps.error} onRetry={emps.reload} />
      <section className="card overflow-hidden">
        {!emps.data ? <div className="p-5"><SkeletonRows rows={6} /></div> : list.length === 0 ? (
          <EmptyState icon={Users} title={q ? 'No one matches your search' : 'No employees yet'} action={!q && <button className="btn-primary" onClick={() => setEdit(BLANK)}><Plus className="w-4 h-4" />Add the first employee</button>}>
            {q ? 'Try a different name, ID or department.' : 'Add people here first — only emails in this list can create a login.'}
          </EmptyState>
        ) : (
          <>
            <table className="hidden md:table w-full text-[15px]">
              <thead><tr className="text-left text-[13px] text-muted bg-surface-2 border-b border-line/70"><th className="font-medium px-5 py-3">Employee</th><th className="font-medium px-3">Department</th><th className="font-medium px-3">Joined</th><th className="font-medium px-3">Aadhaar</th><th className="font-medium px-3 text-right">Salary</th><th className="px-3" /></tr></thead>
              <tbody className="divide-y divide-line/60">
                {list.map((e) => (
                  <tr key={e.id} className="hover:bg-surface-2 cursor-pointer" onClick={() => setEdit(e)}>
                    <td className="px-5 py-3"><div className="flex items-center gap-3"><Avatar name={e.full_name} size={36} /><div className="min-w-0"><div className="font-medium flex items-center gap-2">{e.full_name}{e.role === 'hr' && <span className="pill bg-cobalt-50 text-cobalt dark:bg-cobalt/15 dark:text-cobalt-300 !py-0.5">HR</span>}{!e.active && <span className="pill bg-ink/5 text-muted !py-0.5">Inactive</span>}</div><div className="text-[13px] text-muted">{e.emp_code} · {e.email}</div></div></div></td>
                    <td className="px-3"><div>{e.department || '—'}</div><div className="text-[13px] text-muted">{e.designation}</div></td>
                    <td className="px-3 num whitespace-nowrap">{fmtDate(e.joining_date)}</td>
                    <td className="px-3 num text-muted whitespace-nowrap">{maskAadhaar(e.aadhaar)}</td>
                    <td className="px-3 text-right num font-medium">{inr(e.monthly_salary)}</td>
                    <td className="px-3 text-right"><button className="btn-ghost !min-h-[36px] text-sm text-cobalt dark:text-cobalt-300" onClick={(ev) => { ev.stopPropagation(); setEdit(e); }}>Edit</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="md:hidden divide-y divide-line/60">
              {list.map((e) => (
                <li key={e.id}><button className="w-full flex items-center gap-3 px-4 py-3 text-left min-h-[64px]" onClick={() => setEdit(e)}>
                  <Avatar name={e.full_name} size={40} />
                  <div className="flex-1 min-w-0"><div className="font-medium truncate">{e.full_name}{e.role === 'hr' && <span className="text-cobalt text-[13px] ml-1.5">HR</span>}</div><div className="text-[13px] text-muted truncate">{e.emp_code} · {e.designation || e.department}</div></div>
                  <ChevronRight className="w-5 h-5 text-muted" />
                </button></li>
              ))}
            </ul>
          </>
        )}
      </section>
      <ImportDialog open={imp} onClose={() => setImp(false)} title="Import employees" subtitle="Add many employees at once from an Excel file. Each can then create a login with their work email." noun="employee"
        templateName="Employee-import-template.xlsx" makeTemplate={async () => importers.employeeTemplate()}
        parse={(rows) => importers.parseEmployees(rows, emps.data || [])}
        columns={[{ label: 'ID', get: (d) => d.emp_code }, { label: 'Name', get: (d) => d.full_name }, { label: 'Email', get: (d) => d.email }, { label: 'Joined', get: (d) => d.joining_date && fmtDate(d.joining_date) }, { label: 'Salary', get: (d) => d.monthly_salary !== '' && inr(d.monthly_salary) }, { label: 'Role', get: (d) => (d.role === 'hr' ? 'HR' : 'Employee') }]}
        importRows={async (list) => { let n = 0; try { for (const e of list) { await api.saveEmployee(e); n++; } } finally { emps.reload(); } return n; }} />
      {edit && <EmployeeForm open={!!edit} initial={edit} existing={emps.data || []} onClose={() => setEdit(null)} onSaved={emps.reload} />}
    </div>
  );
}
