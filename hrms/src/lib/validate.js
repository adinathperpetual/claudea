export const isAadhaar = (s) => /^\d{12}$/.test(String(s || '').replace(/\s/g, ''));
export const isPAN = (s) => /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(String(s || '').toUpperCase());
export const isMobile = (s) => /^\d{10}$/.test(String(s || '').replace(/[\s-]/g, ''));
export const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || ''));
export const maskAadhaar = (s) => { const d = String(s || '').replace(/\D/g, ''); return d ? 'XXXX XXXX ' + d.slice(-4) : '—'; };

/** Returns { field: message } for anything wrong with an employee record. */
export function validateEmployee(e) {
  const err = {};
  if (!e.emp_code?.trim()) err.emp_code = 'Enter an employee ID, e.g. PC014.';
  if (!e.full_name?.trim()) err.full_name = 'Enter the full name.';
  if (!isEmail(e.email)) err.email = 'Enter a valid work email — this is what they sign in with.';
  if (e.mobile && !isMobile(e.mobile)) err.mobile = 'Mobile must be 10 digits, without +91.';
  if (e.aadhaar && !isAadhaar(e.aadhaar)) err.aadhaar = 'Aadhaar must be exactly 12 digits.';
  if (e.pan && !isPAN(e.pan)) err.pan = 'PAN must look like ABCDE1234F (5 letters, 4 digits, 1 letter).';
  if (!e.joining_date) err.joining_date = 'Enter the joining date.';
  if (e.monthly_salary === '' || e.monthly_salary == null || Number(e.monthly_salary) < 0) err.monthly_salary = 'Enter the monthly salary in rupees.';
  return err;
}
