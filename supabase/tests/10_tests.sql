-- Behaviour tests for schema.sql. Run by scripts/test-sql.sh. Any failed assertion aborts.
\set ON_ERROR_STOP on
set client_min_messages = warning;

-- Freeze "today" so the numbers below are stable.
create or replace function public.today_ist() returns date language sql stable as $$ select date '2026-12-03' $$;

update settings set go_live_date = '2026-04-01', leave_per_month = 1.5, week_offs = '{0}', company_name = 'Perpetual Capital',
       office_start = '23:59:59' where id = 1;   -- nobody is late in the main tests
insert into holidays values ('2026-12-25', 'Christmas') on conflict do nothing;
insert into office_locations (name, lat, lng, radius_m) values ('Head Office', 19.0760, 72.8777, 150);
insert into employees (emp_code, full_name, email, joining_date, role, opening_leave, monthly_salary, dob, aadhaar, pan, mobile)
values ('PC001', 'Hema Rao',   'HR@pc.test', '2025-01-10', 'hr', 2, 90000, '1990-12-12', '123412341234', 'ABCDE1234F', '9876543210'),
       ('PC002', 'Arjun Mehta','a@pc.test', '2026-06-10', 'employee', 0, 60000, null, null, null, null),
       ('PC003', 'Bina Shah',  'b@pc.test', '2026-06-20', 'employee', 0, 45000, null, null, null, null);

-- Validation constraints
do $$ begin
  begin insert into employees (emp_code, full_name, email, joining_date, pan) values ('X1','x','x@pc.test','2026-01-01','abcde1234f');
        raise exception 'FAIL: bad PAN accepted';
  exception when check_violation then null; end;
  begin insert into employees (emp_code, full_name, email, joining_date, aadhaar) values ('X2','x','x2@pc.test','2026-01-01','12345');
        raise exception 'FAIL: bad Aadhaar accepted';
  exception when check_violation then null; end;
  begin insert into employees (emp_code, full_name, email, joining_date, mobile) values ('X3','x','x3@pc.test','2026-01-01','98765');
        raise exception 'FAIL: bad mobile accepted';
  exception when check_violation then null; end;
end $$;
select 'ok: Aadhaar / PAN / mobile validation' as test;

-- Sign-up guard: unknown email rejected, known email linked (case-insensitive)
do $$ begin
  begin insert into auth.users (email) values ('stranger@gmail.com'); raise exception 'FAIL: unknown email signed up';
  exception when others then if sqlerrm not like 'EMAIL_NOT_REGISTERED%' then raise; end if; end;
end $$;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'hr@pc.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'A@PC.TEST'),
  ('00000000-0000-0000-0000-0000000000a3', 'b@pc.test');
do $$ begin
  assert (select count(*) from employees where user_id is not null) = 3, 'FAIL: logins not linked';
  assert (select email from employees where emp_code = 'PC001') = 'hr@pc.test', 'FAIL: email not normalised';
end $$;
select 'ok: sign-up guard and auto-link' as test;

-- working_days: 1–31 Dec 2026 has 4 Sundays and Christmas → 31 − 4 − 1 = 26
do $$ begin
  assert working_days('2026-12-01', '2026-12-31') = 26, 'FAIL: working_days December';
  assert working_days('2026-12-21', '2026-12-27') = 5, 'FAIL: working_days Christmas week';
  assert working_days('2026-12-06', '2026-12-06') = 0, 'FAIL: Sunday counted';
end $$;
select 'ok: working_days' as test;

-- leave_balance (as service role / no user): accrual rules
do $$ declare b json; begin
  b := leave_balance((select id from employees where emp_code = 'PC001'));   -- joined before go-live: Apr–Dec = 9 × 1.5 + 2 opening
  assert (b->>'earned')::numeric = 15.5, 'FAIL: HR earned ' || b::text;
  b := leave_balance((select id from employees where emp_code = 'PC002'));   -- joined 10 Jun: Jun–Dec = 7 × 1.5
  assert (b->>'earned')::numeric = 10.5, 'FAIL: A earned ' || b::text;
  b := leave_balance((select id from employees where emp_code = 'PC003'));   -- joined 20 Jun: Jul–Dec = 6 × 1.5
  assert (b->>'earned')::numeric = 9, 'FAIL: B earned ' || b::text;
end $$;
select 'ok: leave accrual (15th rule, go-live, opening balance)' as test;

-- ---------- as employee A ----------
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
do $$ declare r json; n int; begin
  assert (select count(*) from employees) = 1, 'FAIL: employee sees other employees';
  update employees set monthly_salary = 999999;
  get diagnostics n = row_count;
  assert n = 0, 'FAIL: employee changed own salary';
  begin insert into attendance (employee_id, work_date, in_time) values (current_employee_id(), '2026-12-01', now());
        raise exception 'FAIL: direct attendance insert allowed';
  exception when insufficient_privilege then null; end;

  -- punch: ~111 m away with 20 m accuracy, radius 150 → allowed
  r := punch(19.0770, 72.8777, 20);
  assert r->>'action' = 'in', 'FAIL: punch in ' || r::text;
  assert (r->>'distance_m')::int between 105 and 118, 'FAIL: distance ' || r::text;
  -- 333 m away with 500 m accuracy → tolerance capped at 100 → 250 m limit → rejected
  begin perform punch(19.0790, 72.8777, 500); raise exception 'FAIL: far punch accepted';
  exception when others then if sqlerrm not like 'You are 33_ m from Head Office%' then raise; end if; end;
  -- 230 m away with 90 m accuracy → limit 240 m → allowed (punch out)
  r := punch(19.07807, 72.8777, 90);
  assert r->>'action' = 'out', 'FAIL: punch out ' || r::text;
  begin perform punch(19.0760, 72.8777, 5); raise exception 'FAIL: third punch accepted';
  exception when others then if sqlerrm not like 'You have already punched out%' then raise; end if; end;
  assert (select count(*) from attendance where in_distance_m is not null and out_distance_m is not null) = 1, 'FAIL: punch not stored';

  -- leave: 10.5 available
  perform apply_leave('2026-12-07', '2026-12-11', false, true, 'Family trip');     -- 5 days
  perform apply_leave('2026-12-21', '2026-12-27', false, true, 'Year end');        -- 5 days (Sun + Christmas skipped)
  r := leave_balance();
  assert (r->>'pending')::numeric = 10 and (r->>'available')::numeric = 0.5, 'FAIL: balance after apply ' || r::text;
  begin perform apply_leave('2026-12-14', '2026-12-14', false, true, ''); raise exception 'FAIL: overdrawn paid leave accepted';
  exception when others then if sqlerrm not like 'You have 0.50 paid leave day(s) available but asked for 1%' then raise; end if; end;
  perform apply_leave('2026-12-14', '2026-12-14', true, true, 'Doctor');           -- half day fits
  begin perform apply_leave('2026-12-10', '2026-12-15', false, false, ''); raise exception 'FAIL: overlap accepted';
  exception when others then if sqlerrm not like 'You already have a pending request%' then raise; end if; end;
  begin perform apply_leave('2026-12-13', '2026-12-13', false, false, ''); raise exception 'FAIL: Sunday leave accepted';
  exception when others then if sqlerrm not like 'Those dates are all holidays%' then raise; end if; end;
  perform apply_leave('2026-12-15', '2026-12-16', false, false, 'Unpaid');         -- unpaid is not limited by balance
  begin perform decide_leave((select max(id) from leave_requests), true); raise exception 'FAIL: employee approved leave';
  exception when others then if sqlerrm not like 'Only HR%' then raise; end if; end;
end $$;
commit;
select 'ok: employee RLS, punch geofence, apply_leave rules' as test;

-- ---------- as employee B ----------
select set_config('test.a_id', id::text, false) from employees where emp_code = 'PC002' \g /dev/null
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a3';
do $$ begin
  assert (select count(*) from attendance) = 0, 'FAIL: B sees A''s attendance';
  assert (select count(*) from leave_requests) = 0, 'FAIL: B sees A''s leave';
  begin perform cancel_leave((select min(id) from leave_requests)); raise exception 'FAIL: B cancelled A''s leave';
  exception when others then if sqlerrm not like 'Only your own%' then raise; end if; end;
  begin perform leave_balance(current_setting('test.a_id')::uuid); raise exception 'FAIL: B read A''s balance';
  exception when others then if sqlerrm not like 'You can only%' then raise; end if; end;
  assert (select count(*) from team_birthdays()) = 1, 'FAIL: birthdays';
end $$;
commit;
select 'ok: employee B isolated from A' as test;

-- ---------- as HR ----------
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$ declare r leave_requests; begin
  assert (select count(*) from employees) = 3, 'FAIL: HR cannot see everyone';
  r := decide_leave((select min(id) from leave_requests), true);
  assert r.status = 'approved', 'FAIL: approve';
  assert (leave_balance((select id from employees where emp_code='PC002'))->>'taken')::numeric = 5, 'FAIL: taken after approval';
  begin insert into attendance (employee_id, work_date, override_status) values ((select id from employees where emp_code='PC003'), '2026-12-02', 'present');
        raise exception 'FAIL: correction without reason';
  exception when check_violation then null; end;
  insert into attendance (employee_id, work_date, override_status, override_reason, override_by, override_at)
  values ((select id from employees where emp_code='PC003'), '2026-12-02', 'present', 'Client visit — confirmed by manager', auth.uid(), now());
  update settings set half_day_hours = 4.5;
end $$;
commit;
select 'ok: HR sees all, approves leave, corrects attendance with reason' as test;

-- ---------- as employee A again: cancel own pending ----------
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
do $$ declare r json; begin
  perform cancel_leave((select id from leave_requests where from_date = '2026-12-21'));
  r := leave_balance();
  assert (r->>'earned')::numeric = 10.5 and (r->>'taken')::numeric = 5 and (r->>'pending')::numeric = 0.5
     and (r->>'available')::numeric = 5 and (r->>'unpaid_taken')::numeric = 0, 'FAIL: final balance ' || r::text;
  begin update settings set leave_per_month = 10; exception when others then null; end;
  assert (select leave_per_month from settings) = 1.5, 'FAIL: employee changed settings';
end $$;
commit;
select 'ok: cancel own leave, final balance 10.5 − 5 − 0.5 = 5' as test;

-- ---------- signed-out visitor ----------
begin;
set local role anon;
do $$ begin
  begin perform 1 from employees; raise exception 'FAIL: anon read employees';
  exception when insufficient_privilege then null; end;
  begin perform punch(19.076, 72.8777, 5); raise exception 'FAIL: anon punched';
  exception when insufficient_privilege then null; end;
end $$;
commit;
select 'ok: signed-out visitors blocked' as test;

-- ---------- late arrivals ----------
create or replace function public.today_ist() returns date language sql stable as $$ select date '2026-12-10' $$;
-- office opened 30 minutes ago (IST), so punching now is 30 minutes late
update settings set office_start = ((now() at time zone 'Asia/Kolkata') - interval '30 minutes')::time, late_buffer_minutes = 60, late_marks_allowed = 3;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a3';
do $$ declare r json; begin
  r := punch(19.0760, 72.8777, 10);                      -- 1st late mark this month, within the hour: accepted
  assert (r->>'late_minutes')::int between 29 and 31 and r->>'late_status' is null, 'FAIL: first late mark ' || r::text;
end $$;
commit;
-- give B three earlier late marks this month, then try again as a fresh day
delete from attendance where employee_id = (select id from employees where emp_code = 'PC003') and work_date = '2026-12-10';
insert into attendance (employee_id, work_date, in_time, out_time, late_minutes)
select id, d, now(), now(), 20 from employees, (values (date '2026-12-07'), (date '2026-12-08'), (date '2026-12-09')) v(d) where emp_code = 'PC003';
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a3';
do $$ declare r json; begin
  begin perform punch(19.0760, 72.8777, 10); raise exception 'FAIL: 4th late mark without reason accepted';
  exception when others then if sqlerrm not like 'LATE_REASON_REQUIRED: You are 3_ min late%' then raise; end if; end;
  r := punch(19.0760, 72.8777, 10, 'Train delayed at Dadar');
  assert r->>'late_status' = 'pending', 'FAIL: 4th late mark not pending ' || r::text;
  begin perform decide_late((r->'row'->>'id')::bigint, true); raise exception 'FAIL: employee decided own late';
  exception when others then if sqlerrm not like 'Only HR%' then raise; end if; end;
end $$;
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$ declare r attendance; begin
  r := decide_late((select id from attendance where late_status = 'pending'), false);
  assert r.late_status = 'rejected', 'FAIL: HR reject late';
  assert (select count(*) from hr_documents) = 0, 'FAIL: documents not readable by HR';
end $$;
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
do $$ begin
  begin insert into hr_documents (employee_id, doc_type, title, data) values (current_employee_id(), 'x', 'x', '{}');
        raise exception 'FAIL: employee wrote a document';
  exception when insufficient_privilege then null; end;
end $$;
commit;
-- more than an hour late needs a reason even with no earlier late marks
update settings set office_start = ((now() at time zone 'Asia/Kolkata') - interval '90 minutes')::time;
create or replace function public.today_ist() returns date language sql stable as $$ select date '2026-12-11' $$;
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
do $$ begin
  begin perform punch(19.0760, 72.8777, 10); raise exception 'FAIL: 90 min late without reason accepted';
  exception when others then if sqlerrm not like 'LATE_REASON_REQUIRED: You are 9_ min late%' then raise; end if; end;
end $$;
commit;
select 'ok: late marks — buffer, 3 a month, reason, HR decision; documents HR-only' as test;
