import { useRef, useState } from 'react';
import { MapPin, Plus, Trash2, Crosshair, ExternalLink, CalendarPlus, Building2, ImageUp, RotateCcw, FileSpreadsheet } from 'lucide-react';
import ImportDialog from '../../components/ImportDialog.jsx';
import { DefaultMark } from '../../components/Logo.jsx';
import { fileToLogo, splitName, DEFAULT_APP_NAME } from '../../components/Brand.jsx';
import { useApp } from '../../components/AppContext.jsx';
import { useAsync, getFreshPosition } from '../../components/hooks.js';
import { useToast } from '../../components/Toast.jsx';
import { PageHeader, TextInput, Field, Toggle, EmptyState, SkeletonRows } from '../../components/ui.jsx';
import Modal from '../../components/Modal.jsx';
import { api, friendlyError } from '../../data/api.js';
import { DAY_SHORT, fmtDate, dayName, todayIST } from '../../lib/dates.js';
import { isEmail } from '../../lib/validate.js';
import * as importers from '../../lib/importers.js';

const mapsUrl = (o) => `https://www.google.com/maps?q=${o.lat},${o.lng}`;

function OfficeForm({ office, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(office);
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));
  const useHere = async () => {
    setLocating(true);
    try { const p = await getFreshPosition(); setF((x) => ({ ...x, lat: p.lat.toFixed(6), lng: p.lng.toFixed(6) })); toast.info('Location filled in', { detail: `Accurate to about ${Math.round(p.accuracy)} m` }); }
    catch (e) { toast.error('Couldn’t get your location', { detail: e.message }); } finally { setLocating(false); }
  };
  const save = async (e) => {
    e.preventDefault();
    const v = {};
    if (!f.name?.trim()) v.name = 'Give the office a name, e.g. BKC Head Office.';
    if (!(Math.abs(Number(f.lat)) <= 90) || f.lat === '') v.lat = 'Latitude must be between −90 and 90.';
    if (!(Math.abs(Number(f.lng)) <= 180) || f.lng === '') v.lng = 'Longitude must be between −180 and 180.';
    if (!(Number(f.radius_m) >= 10 && Number(f.radius_m) <= 5000)) v.radius_m = 'Radius must be 10–5000 m. 100–200 m suits most offices.';
    setErr(v); if (Object.keys(v).length) return;
    setBusy(true);
    try { await api.saveOffice({ ...f, name: f.name.trim() }); toast.success(f.id ? 'Office updated' : 'Office added', { detail: f.name }); onSaved(); onClose(); }
    catch (x) { toast.error('Couldn’t save', { detail: friendlyError(x) }); } finally { setBusy(false); }
  };
  const valid = f.lat !== '' && f.lng !== '' && !Number.isNaN(Number(f.lat)) && !Number.isNaN(Number(f.lng));
  return (
    <Modal open onClose={onClose} title={f.id ? 'Edit office' : 'Add office'} subtitle="Employees can punch in within the radius (plus up to 100 m for GPS accuracy)."
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button><button form="office-form" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save office'}</button></>}>
      <form id="office-form" onSubmit={save} noValidate className="space-y-4 pb-2">
        <TextInput label="Name" name="name" value={f.name} onChange={set('name')} error={err.name} />
        <button type="button" className="btn-outline w-full" onClick={useHere} disabled={locating}><Crosshair className="w-4 h-4" />{locating ? 'Getting location…' : 'Use my current location'}</button>
        <div className="grid grid-cols-2 gap-3">
          <TextInput label="Latitude" name="lat" inputMode="decimal" value={f.lat} onChange={set('lat')} error={err.lat} placeholder="19.0654" />
          <TextInput label="Longitude" name="lng" inputMode="decimal" value={f.lng} onChange={set('lng')} error={err.lng} placeholder="72.8679" />
        </div>
        <TextInput label="Radius (metres)" name="radius_m" type="number" inputMode="numeric" value={f.radius_m} onChange={set('radius_m')} error={err.radius_m} />
        {valid && <a href={mapsUrl(f)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-cobalt dark:text-cobalt-300 font-medium min-h-[44px]"><ExternalLink className="w-4 h-4" />Check this spot on Google Maps</a>}
        <div className="rounded-2xl bg-surface-2 px-4 py-1"><Toggle checked={f.active !== false} onChange={set('active')} label="Active" hint="Inactive offices are ignored when punching." /></div>
      </form>
    </Modal>
  );
}

export default function Settings() {
  const { settings, reloadBase } = useApp();
  const toast = useToast();
  const [s, setS] = useState({ ...settings, app_name: settings.app_name || DEFAULT_APP_NAME, logo_data: settings.logo_data || '', week_offs: settings.week_offs || [0] });
  const fileRef = useRef(null);
  const pickLogo = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try { const logo = await fileToLogo(f); setS((x) => ({ ...x, logo_data: logo })); toast.info('Logo ready', { detail: 'Click “Save settings” to apply it everywhere.' }); }
    catch (x) { toast.error('Couldn’t use that image', { detail: x.message }); }
  };
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const [office, setOffice] = useState(null);
  const [hol, setHol] = useState({ date: '', name: '' });
  const [holImport, setHolImport] = useState(false);
  const offices = useAsync(() => api.listOffices(), []);
  const holidays = useAsync(() => api.listHolidays(), []);
  const set = (k) => (e) => setS((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));
  const toggleDay = (d) => setS((x) => ({ ...x, week_offs: x.week_offs.includes(d) ? x.week_offs.filter((y) => y !== d) : [...x.week_offs, d].sort() }));

  const save = async (e) => {
    e.preventDefault();
    const v = {};
    if (!(s.app_name?.trim().length >= 2 && s.app_name.trim().length <= 60)) v.app_name = 'Use 2–60 characters, e.g. Perpetual Capital HRMS.';
    if (!s.company_name?.trim()) v.company_name = 'Enter the company name — it’s printed on every payslip.';
    if (s.hr_email && !isEmail(s.hr_email)) v.hr_email = 'Enter a valid email, e.g. careers@perpetualcapital.in';
    if (!(Number(s.leave_per_month) >= 0 && Number(s.leave_per_month) <= 5)) v.leave_per_month = 'Use a number from 0 to 5.';
    if (!(Number(s.half_day_hours) > 0 && Number(s.half_day_hours) < Number(s.full_day_hours))) v.half_day_hours = 'Half-day hours must be above 0 and less than full-day hours.';
    if (!(Number(s.full_day_hours) > 0 && Number(s.full_day_hours) <= 16)) v.full_day_hours = 'Use a number from 1 to 16.';
    if (!/^\d{2}:\d{2}/.test(s.office_start || '') || !/^\d{2}:\d{2}/.test(s.office_end || '') || s.office_end <= s.office_start) v.office_end = 'Office closing time must be after opening time.';
    if (!(Number(s.late_buffer_minutes) >= 0 && Number(s.late_buffer_minutes) <= 240)) v.late_buffer_minutes = 'Use 0 to 240 minutes.';
    if (!(Number(s.late_marks_allowed) >= 0 && Number(s.late_marks_allowed) <= 31)) v.late_marks_allowed = 'Use 0 to 31.';
    if (!s.go_live_date) v.go_live_date = 'Pick the date you started using Perpetual Capital HRMS.';
    setErr(v); if (Object.keys(v).length) { toast.error('Please fix the highlighted fields'); return; }
    setBusy(true);
    try {
      await api.saveSettings({ app_name: s.app_name.trim(), logo_data: s.logo_data || '', company_name: s.company_name.trim(), company_address: s.company_address || '', hr_email: s.hr_email || '', leave_per_month: Number(s.leave_per_month), go_live_date: s.go_live_date, half_day_hours: Number(s.half_day_hours), full_day_hours: Number(s.full_day_hours), week_offs: s.week_offs, office_start: s.office_start.slice(0, 5), office_end: s.office_end.slice(0, 5), late_buffer_minutes: Number(s.late_buffer_minutes), late_marks_allowed: Number(s.late_marks_allowed) });
      await reloadBase(); toast.success('Settings saved');
    } catch (x) { toast.error('Couldn’t save settings', { detail: friendlyError(x) }); } finally { setBusy(false); }
  };

  const addHoliday = async (e) => {
    e.preventDefault();
    if (!hol.date || !hol.name.trim()) { toast.error('Add both a date and a name for the holiday'); return; }
    try { await api.saveHoliday({ date: hol.date, name: hol.name.trim() }); toast.success('Holiday added', { detail: `${hol.name} · ${fmtDate(hol.date)}` }); setHol({ date: '', name: '' }); holidays.reload(); reloadBase(); }
    catch (x) { toast.error('Couldn’t add holiday', { detail: friendlyError(x) }); }
  };
  const delHoliday = async (h) => {
    try { await api.deleteHoliday(h.date); toast.success('Holiday removed', { detail: h.name }); holidays.reload(); reloadBase(); }
    catch (x) { toast.error('Couldn’t remove holiday', { detail: friendlyError(x) }); }
  };
  const delOffice = async (o) => {
    if (!window.confirm(`Remove ${o.name}? Past punches stay, but nobody can punch in there any more.`)) return;
    try { await api.deleteOffice(o.id); toast.success('Office removed', { detail: o.name }); offices.reload(); reloadBase(); }
    catch (x) { toast.error('Couldn’t remove office', { detail: friendlyError(x) }); }
  };

  const today = todayIST();
  return (
    <div>
      <PageHeader title="Settings" subtitle="Company details, attendance and leave policy, office locations and holidays." />
      <div className="grid gap-5 xl:grid-cols-2">
        <form onSubmit={save} noValidate className="card p-5 sm:p-6 space-y-5 xl:row-span-2 self-start">
          <div>
            <h2 className="section-title">Branding</h2>
            <p className="hint !mt-0.5">Shown in the menu, sign-in screen, browser tab, payslips and payslip emails.</p>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <div className="w-[72px] h-[72px] rounded-2xl bg-surface-2 border border-line/70 flex items-center justify-center overflow-hidden shrink-0">
                {s.logo_data ? <img src={s.logo_data} alt="Company logo" className="w-full h-full object-contain bg-white" /> : <DefaultMark size={56} />}
              </div>
              <div className="flex flex-wrap gap-2">
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="hidden" onChange={pickLogo} />
                <button type="button" className="btn-outline" onClick={() => fileRef.current?.click()}><ImageUp className="w-4 h-4" />Upload logo</button>
                {s.logo_data && <button type="button" className="btn-ghost" onClick={() => setS((x) => ({ ...x, logo_data: '' }))}><RotateCcw className="w-4 h-4" />Use default</button>}
              </div>
            </div>
            <p className="hint">Square images look best. PNG, JPG, SVG or WebP; it’s resized to 256 × 256.</p>
            <TextInput label="App name" name="app_name" className="mt-4" value={s.app_name} onChange={set('app_name')} error={err.app_name} hint="The last word is shown in a lighter weight, e.g. Perpetual Capital HRMS." />
            <div className="mt-3 rounded-2xl bg-navy px-4 py-3.5" aria-label="Preview">
              <PreviewLogo name={s.app_name || DEFAULT_APP_NAME} logo={s.logo_data} />
            </div>
          </div>
          <div className="pt-5 border-t border-line/70">
            <h2 className="section-title">Company</h2>
            <div className="grid gap-4 mt-3">
              <TextInput label="Company name" name="company_name" value={s.company_name} onChange={set('company_name')} error={err.company_name} />
              <Field label="Address" htmlFor="company_address" hint="Printed under the name on salary slips."><textarea id="company_address" className="input py-2.5 min-h-[72px]" value={s.company_address || ''} onChange={set('company_address')} /></Field>
              <TextInput label="HR reply-to email" name="hr_email" type="email" value={s.hr_email || ''} onChange={set('hr_email')} error={err.hr_email} hint="Replies to payslip emails go here." />
            </div>
          </div>
          <div className="pt-5 border-t border-line/70">
            <h2 className="section-title">Attendance and leave</h2>
            <div className="grid sm:grid-cols-2 gap-4 mt-3">
              <TextInput label="Paid leave per month" name="leave_per_month" type="number" step="0.25" value={s.leave_per_month} onChange={set('leave_per_month')} error={err.leave_per_month} />
              <TextInput label="Go-live date" name="go_live_date" type="date" value={s.go_live_date} onChange={set('go_live_date')} error={err.go_live_date} hint="Leave accrues from here (or joining)." />
              <TextInput label="Half-day below (hours)" name="half_day_hours" type="number" step="0.25" value={s.half_day_hours} onChange={set('half_day_hours')} error={err.half_day_hours} hint="Fewer hours than this = half day." />
              <TextInput label="Full day (hours)" name="full_day_hours" type="number" step="0.25" value={s.full_day_hours} onChange={set('full_day_hours')} error={err.full_day_hours} hint="Fills the punch dial." />
            </div>
            <div className="grid sm:grid-cols-2 gap-4 mt-4">
              <TextInput label="Office opens" name="office_start" type="time" value={(s.office_start || '10:00').slice(0, 5)} onChange={set('office_start')} hint="Punching in after this is a late mark." />
              <TextInput label="Office closes" name="office_end" type="time" value={(s.office_end || '19:00').slice(0, 5)} onChange={set('office_end')} error={err.office_end} hint="Used for days before tracking started." />
              <TextInput label="Late buffer (minutes)" name="late_buffer_minutes" type="number" value={s.late_buffer_minutes ?? 60} onChange={set('late_buffer_minutes')} error={err.late_buffer_minutes} hint="Later than this always needs a reason." />
              <TextInput label="Late marks allowed a month" name="late_marks_allowed" type="number" value={s.late_marks_allowed ?? 3} onChange={set('late_marks_allowed')} error={err.late_marks_allowed} hint="After these, a reason and HR approval are needed." />
            </div>
            <Field label="Weekly offs" className="mt-4">
              <div className="flex flex-wrap gap-1.5">
                {DAY_SHORT.map((d, i) => (
                  <button key={d} type="button" onClick={() => toggleDay(i)} aria-pressed={s.week_offs.includes(i)}
                    className={`min-w-[52px] h-11 rounded-xl text-[14px] font-medium border transition-colors ${s.week_offs.includes(i) ? 'bg-navy text-white border-navy dark:bg-cobalt dark:border-cobalt' : 'bg-surface border-line text-muted hover:text-ink'}`}>{d}</button>
                ))}
              </div>
            </Field>
          </div>
          <button className="btn-primary w-full sm:w-auto" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
        </form>

        <section className="card overflow-hidden self-start">
          <div className="flex items-center justify-between px-5 pt-5 pb-2"><h2 className="section-title">Office locations</h2><button className="btn-outline !min-h-[40px] text-sm" onClick={() => setOffice({ name: '', lat: '', lng: '', radius_m: 150, active: true })}><Plus className="w-4 h-4" />Add</button></div>
          {!offices.data ? <div className="p-5"><SkeletonRows rows={2} /></div> : offices.data.length === 0 ? <EmptyState icon={Building2} title="No offices yet">Add at least one office so employees can punch in. Stand in the office and tap “Use my current location”.</EmptyState> : (
            <ul className="divide-y divide-line/60">
              {offices.data.map((o) => (
                <li key={o.id} className="flex items-center gap-3 px-5 py-3 min-h-[64px]">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${o.active ? 'bg-present/10 text-present' : 'bg-ink/5 text-muted'}`}><MapPin className="w-5 h-5" /></div>
                  <button className="flex-1 min-w-0 text-left" onClick={() => setOffice({ ...o })}>
                    <div className="font-medium truncate">{o.name}{!o.active && <span className="text-muted font-normal"> · inactive</span>}</div>
                    <div className="text-[13px] text-muted num truncate">{Number(o.lat).toFixed(4)}, {Number(o.lng).toFixed(4)} · {o.radius_m} m radius</div>
                  </button>
                  <a href={mapsUrl(o)} target="_blank" rel="noreferrer" className="btn-icon" aria-label={`Open ${o.name} in Google Maps`} title="Google Maps"><ExternalLink className="w-[18px] h-[18px]" /></a>
                  <button className="btn-icon hover:!text-absent" onClick={() => delOffice(o)} aria-label={`Remove ${o.name}`}><Trash2 className="w-[18px] h-[18px]" /></button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card overflow-hidden self-start">
          <div className="flex items-center justify-between px-5 pt-5 pb-3"><h2 className="section-title">Holidays</h2><button className="btn-outline !min-h-[40px] text-sm" onClick={() => setHolImport(true)}><FileSpreadsheet className="w-4 h-4" />Upload calendar</button></div>
          <form onSubmit={addHoliday} className="px-5 pb-4 grid grid-cols-[1fr_auto] sm:grid-cols-[150px_1fr_auto] gap-2 items-end">
            <TextInput label="Date" name="hol-date" type="date" value={hol.date} onChange={(e) => setHol((h) => ({ ...h, date: e.target.value }))} className="col-span-2 sm:col-span-1" />
            <TextInput label="Name" name="hol-name" value={hol.name} onChange={(e) => setHol((h) => ({ ...h, name: e.target.value }))} placeholder="e.g. Diwali" />
            <button className="btn-primary" aria-label="Add holiday"><CalendarPlus className="w-4 h-4" /><span className="hidden sm:inline">Add</span></button>
          </form>
          {!holidays.data ? <div className="p-5"><SkeletonRows rows={3} /></div> : holidays.data.length === 0 ? <EmptyState title="No holidays yet">Add this year’s holidays so they aren’t counted as absences.</EmptyState> : (
            <ul className="divide-y divide-line/60 max-h-[420px] overflow-y-auto border-t border-line/70">
              {holidays.data.map((h) => (
                <li key={h.date} className={`flex items-center gap-3 px-5 py-2.5 min-h-[56px] ${h.date < today ? 'opacity-55' : ''}`}>
                  <div className="w-24 shrink-0 num text-[14px]"><div className="font-medium">{fmtDate(h.date)}</div><div className="text-[12px] text-muted">{dayName(h.date)}</div></div>
                  <div className="flex-1 min-w-0 truncate">{h.name}</div>
                  <button className="btn-icon hover:!text-absent" onClick={() => delHoliday(h)} aria-label={`Remove ${h.name}`}><Trash2 className="w-[18px] h-[18px]" /></button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <ImportDialog open={holImport} onClose={() => setHolImport(false)} title="Upload holiday calendar" subtitle="Add a whole year of holidays from an Excel file." noun="holiday"
        templateName="Holiday-calendar-template.xlsx" makeTemplate={async () => (await import('../../lib/importers.js')).holidayTemplate(new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0))}
        parse={(rows) => importers.parseHolidays(rows)}
        columns={[{ label: 'Date', get: (d) => d.date && fmtDate(d.date) }, { label: 'Holiday', get: (d) => d.name }]}
        importRows={async (list) => { await api.saveHolidays(list); holidays.reload(); reloadBase(); return list.length; }} />
      {office && <OfficeForm office={office} onClose={() => setOffice(null)} onSaved={() => { offices.reload(); reloadBase(); }} />}
    </div>
  );
}

function PreviewLogo({ name, logo }) {
  const [main, last] = splitName(name);
  return (
    <span className="inline-flex items-center gap-2.5 min-w-0">
      {logo ? <img src={logo} alt="" className="w-9 h-9 rounded-[22%] bg-white object-contain" /> : <DefaultMark size={36} />}
      <span className="font-display text-[17px] text-white truncate"><b className="font-extrabold">{main}</b>{last && <> <span className="font-semibold text-cobalt-300">{last}</span></>}</span>
    </span>
  );
}
