// Admin-only Director Dashboard: daily, next-day expected, weekly, and monthly student & staff compliance overview.
let directorDate = typeof malaysiaToday === 'function' ? malaysiaToday() : new Date().toISOString().slice(0, 10);
let directorMonth = directorDate.slice(0, 7);
let directorTab = 'daily'; // 'daily' | 'weekly' | 'monthly'
let directorSort = 'time'; // 'time' | 'staff' | 'program'
let directorProgramFilter = 'all'; // 'all' | 'ot' | 'speech' | 'eip'
let directorCache = null;
let directorLoading = false;

function dirSortAndFilterBookings(list) {
 const filtered = (list || []).filter(b => directorProgramFilter === 'all' || b.mode === directorProgramFilter);
 const progRank = { ot: 0, speech: 1, eip: 2 };
 return [...filtered].sort((a, b) => {
  if (directorSort === 'staff') {
   const cmp = String(a.staff || '').localeCompare(String(b.staff || ''));
   if (cmp !== 0) return cmp;
   return String(a.time || '').localeCompare(String(b.time || ''));
  }
  if (directorSort === 'program') {
   const ra = progRank[a.mode] ?? 9, rb = progRank[b.mode] ?? 9;
   if (ra !== rb) return ra - rb;
   const tCmp = String(a.time || '').localeCompare(String(b.time || ''));
   if (tCmp !== 0) return tCmp;
   return String(a.staff || '').localeCompare(String(b.staff || ''));
  }
  const tCmp = String(a.time || '').localeCompare(String(b.time || ''));
  if (tCmp !== 0) return tCmp;
  return String(a.staff || '').localeCompare(String(b.staff || ''));
 });
}

function dirFormatTimeMY(iso) {
 if (!iso) return '—';
 const m = String(iso).match(/T(\d{2}:\d{2})/);
 if (m) return m[1];
 const d = new Date(iso);
 if (!Number.isFinite(+d)) return String(iso);
 return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
}

function dirBookingStudentStatus(b, studentId) {
 const direct = b?.attendance?.[studentId];
 if (direct === 'Hadir' || direct === 'Tidak hadir') return direct;
 if (b?.mode === 'eip') {
  const n = (data.classNotes || []).find(x => x.bookingKey === b.key);
  const att = n?.studentNotes?.[studentId]?.attendance;
  if (att === 'Hadir' || att === 'Tidak hadir') return att;
  if (n?.studentNotes?.[studentId]?.achievement === 'Tidak hadir') return 'Tidak hadir';
 } else if (b?.purpose === 'therapy') {
  const t = (data.therapyNotes || []).find(x => x.bookingKey === b.key);
  if (t?.attendance === 'Hadir' || t?.attendance === 'Tidak hadir') return t.attendance;
 }
 return 'Belum ditanda';
}

function dirBookingNoteStatus(b) {
 if (!b) return { status: 'Belum key in', label: 'Belum key in', color: 'red' };
 if (b.mode === 'eip') {
  const n = (data.classNotes || []).find(x => x.bookingKey === b.key);
  if (!n) return { status: 'Belum key in', label: 'Belum key in', color: 'red' };
  return n.status === 'Lengkap'
   ? { status: 'Lengkap', label: 'Lengkap', color: 'green' }
   : { status: 'Draf', label: 'Draf', color: 'amber' };
 }
 if (b.purpose === 'assessment') {
  const a = (data.assessments || []).find(x => x.bookingKey === b.key || (x.date === b.date && b.students.includes(x.studentId)));
  if (!a) return { status: 'Belum key in', label: 'Belum key in', color: 'red' };
  return a.status === 'Lengkap'
   ? { status: 'Lengkap', label: 'Lengkap', color: 'green' }
   : { status: 'Draf', label: 'Draf', color: 'amber' };
 }
 const t = (data.therapyNotes || []).find(x => x.bookingKey === b.key || (x.date === b.date && x.mode === b.mode && b.students.includes(x.studentId)));
 if (!t) return { status: 'Belum key in', label: 'Belum key in', color: 'red' };
 return t.status === 'Lengkap'
  ? { status: 'Lengkap', label: 'Lengkap', color: 'green' }
  : { status: 'Draf', label: 'Draf', color: 'amber' };
}

function dirStudentStats(bookings) {
 let scheduled = 0, present = 0, absent = 0, pending = 0;
 const uniqueStudents = new Set();
 const byMode = {
  eip: { label: 'EIP', scheduled: 0, present: 0, absent: 0, pending: 0 },
  speech: { label: 'Speech Therapy', scheduled: 0, present: 0, absent: 0, pending: 0 },
  ot: { label: 'Occupational Therapy', scheduled: 0, present: 0, absent: 0, pending: 0 }
 };
 for (const b of bookings) {
  const m = byMode[b.mode] || byMode.eip;
  for (const sid of (b.students || [])) {
   scheduled++;
   m.scheduled++;
   uniqueStudents.add(sid);
   const st = dirBookingStudentStatus(b, sid);
   if (st === 'Hadir') { present++; m.present++; }
   else if (st === 'Tidak hadir') { absent++; m.absent++; }
   else { pending++; m.pending++; }
  }
 }
 return { scheduled, present, absent, pending, uniqueCount: uniqueStudents.size, byMode };
}

function dirNotesStats(bookings) {
 let total = bookings.length, complete = 0, draft = 0, missing = 0;
 for (const b of bookings) {
  const ns = dirBookingNoteStatus(b);
  if (ns.status === 'Lengkap') complete++;
  else if (ns.status === 'Draf') draft++;
  else missing++;
 }
 return { total, complete, draft, missing };
}

function dirLeaveLabel(type) {
 return { annual: 'Cuti Tahunan', medical: 'MC (Cuti Sakit)', hospitalisation: 'Hospitalisasi', maternity: 'Cuti Bersalin' }[type] || type;
}

function dirEnumDates(startDate, endDate) {
 const out = [];
 let cur = startDate;
 let guard = 0;
 while (cur && cur <= endDate && guard < 40) {
  out.push(cur);
  cur = shiftPlannerDate(cur, 1);
  guard++;
 }
 return out;
}

function dirLeaveOverlapsDate(l, dateStr) {
 return l && l.start_date <= dateStr && l.end_date >= dateStr;
}

function dirComplianceIssues(records, staffRole, radiusMeters) {
 let late = 0, shortHours = 0, outOfFence = 0, desktopNonAdmin = 0;
 for (const r of records) {
  if (r.status === 'Cuti' || r.work_location === 'Cuti') continue;
  const st = String(r.status || '');
  if (st.startsWith('Lewat')) late++;
  if (st.includes('Kurang Jam')) shortHours++;
  const dist = Number(r.distance_meters) || 0;
  if (dist > radiusMeters) outOfFence++;
  if (r.device_type === 'Desktop' && staffRole !== 'admin') desktopNonAdmin++;
 }
 return { late, shortHours, outOfFence, desktopNonAdmin, total: late + shortHours + outOfFence + desktopNonAdmin };
}

async function loadDirectorDashboardData() {
 directorLoading = true;
 try {
  directorCache = await api(`admin_director_summary&date=${encodeURIComponent(directorDate)}&month=${encodeURIComponent(directorMonth)}`);
 } catch (err) {
  directorCache = { error: err?.message || 'Gagal memuatkan data Director Dashboard.' };
 } finally {
  directorLoading = false;
  if (page === 'director-dashboard') renderDirectorDashboard();
 }
}

function directorDashboard() {
 if (currentUser?.role !== 'admin') {
  location.hash = 'dashboard';
  return;
 }
 document.querySelector('#subtitle').textContent = 'Pemantauan harian, jangkaan esok, mingguan & bulanan kehadiran pelajar, staf, nota dan pematuhan.';
 renderDirectorDashboard();
 if (!directorLoading && (!directorCache || directorCache.date !== directorDate || directorCache.month !== directorMonth)) {
  loadDirectorDashboardData();
 }
}

function renderDirectorDashboard() {
 if (currentUser?.role !== 'admin') return;
 const todayBookingsList = plannerBookings().filter(b => b.date === directorDate);
 const nextDate = shiftPlannerDate(directorDate, 1);
 const nextBookingsList = plannerBookings().filter(b => b.date === nextDate);

 const headerHtml = `
  <section class="panel" style="margin-bottom:18px">
   <div class="panel-head" style="flex-wrap:wrap;gap:12px">
    <div>
     <h2>Director Dashboard</h2>
     <p>Kawalan operasi harian, semakan nota staf, jangkaan hari berikutnya, serta ringkasan mingguan &amp; bulanan.</p>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end">
     <label class="field" style="margin:0">Tarikh harian<input type="date" id="dir-date" value="${esc(directorDate)}"></label>
     <label class="field" style="margin:0">Bulan laporan<input type="month" id="dir-month" value="${esc(directorMonth)}"></label>
     <button type="button" class="secondary" id="dir-today">Hari Ini</button>
     <button type="button" class="secondary" id="dir-refresh">${icon('refresh')} Segarkan</button>
    </div>
   </div>
   <div class="tabs" role="group" aria-label="Paparan Director Dashboard" style="padding:0 20px 16px">
    ${[['daily', 'Harian & Jangkaan Esok'], ['weekly', 'Ringkasan Mingguan'], ['monthly', 'Bulanan & Ketidakpatuhan Staf']].map(([k, lbl]) =>
     `<button type="button" class="tab ${directorTab === k ? 'active' : ''}" data-dir-tab="${k}" aria-pressed="${directorTab === k}">${lbl}</button>`
    ).join('')}
   </div>
  </section>
 `;

 if (directorLoading && !directorCache) {
  content.innerHTML = headerHtml + `<section class="panel"><p class="empty">Memuatkan data kehadiran staf &amp; rekod pusat…</p></section>`;
  return;
 }
 if (directorCache?.error) {
  content.innerHTML = headerHtml + `<section class="panel"><p class="empty">${esc(directorCache.error)}</p></section>`;
  return;
 }

 const srv = directorCache || {
  date: directorDate,
  month: directorMonth,
  week_start: directorDate,
  week_end: directorDate,
  settings: { geofence_radius_meters: 100, shift_hours: 8.5 },
  staff_users: [],
  day_attendance: [],
  range_attendance: [],
  range_leaves: []
 };

 let bodyHtml = '';
 if (directorTab === 'daily') {
  bodyHtml = renderDirectorDaily(srv, todayBookingsList, nextDate, nextBookingsList);
 } else if (directorTab === 'weekly') {
  bodyHtml = renderDirectorWeekly(srv);
 } else {
  bodyHtml = renderDirectorMonthly(srv);
 }

 content.innerHTML = headerHtml + bodyHtml;
}

function renderDirectorDaily(srv, todayBookingsList, nextDate, nextBookingsList) {
 const stStats = dirStudentStats(todayBookingsList);
 const noteStats = dirNotesStats(todayBookingsList);
 const nextStats = dirStudentStats(nextBookingsList);

 const staffUsers = srv.staff_users || [];
 const dayAtt = srv.day_attendance || [];
 const dayLeaves = (srv.range_leaves || []).filter(l => l.status === 'Approved' && dirLeaveOverlapsDate(l, directorDate));
 const attByUser = new Map();
 for (const r of dayAtt) {
  if (!attByUser.has(r.user_id)) attByUser.set(r.user_id, r);
 }
 const leaveByUser = new Map();
 for (const l of dayLeaves) {
  if (!leaveByUser.has(l.user_id)) leaveByUser.set(l.user_id, l);
 }

 const clockedInCount = staffUsers.filter(u => {
  const rec = attByUser.get(u.id);
  return rec && rec.status !== 'Cuti' && rec.work_location !== 'Cuti';
 }).length;
 const onLeaveCount = staffUsers.filter(u => leaveByUser.has(u.id) || attByUser.get(u.id)?.status === 'Cuti').length;

 const kpiHtml = `
  <section class="stats" aria-label="KPI Harian">
   <article class="stat">
    <div class="stat-top">Pelajar Dijadualkan<span class="stat-icon">${icon('users')}</span></div>
    <strong>${stStats.scheduled}</strong>
    <small>${stStats.uniqueCount} murid unik · ${formatPlannerDate(directorDate)}</small>
   </article>
   <article class="stat">
    <div class="stat-top">Kehadiran Pelajar<span class="stat-icon">${icon('check')}</span></div>
    <strong>${stStats.present} / ${stStats.scheduled}</strong>
    <small><b>${stStats.absent} tidak hadir</b> · ${stStats.pending} belum ditanda</small>
   </article>
   <article class="stat">
    <div class="stat-top">Staf Hadir (Clock In)<span class="stat-icon">${icon('clock')}</span></div>
    <strong>${clockedInCount} / ${staffUsers.length}</strong>
    <small>${onLeaveCount} MC/Cuti · ${Math.max(0, staffUsers.length - clockedInCount - onLeaveCount)} belum clock in</small>
   </article>
   <article class="stat">
    <div class="stat-top">Nota Sesi Staf<span class="stat-icon">${icon('clipboard')}</span></div>
    <strong>${noteStats.complete} / ${noteStats.total}</strong>
    <small>${noteStats.draft} draf · <b>${noteStats.missing} belum key in</b></small>
   </article>
  </section>
 `;

 // Student attendance & notes table
 const sortedTodayBookings = dirSortAndFilterBookings(todayBookingsList);
 const sessionRowsHtml = sortedTodayBookings.length ? sortedTodayBookings.map(b => {
  const ns = dirBookingNoteStatus(b);
  const stuHtml = (b.students || []).map(sid => {
   const st = dirBookingStudentStatus(b, sid);
   const cls = st === 'Hadir' ? 'green' : st === 'Tidak hadir' ? 'red' : 'amber';
   return `<div style="margin-bottom:4px"><b>${esc(plannerStudentName(sid))}</b> <span class="badge ${cls}">${esc(st)}</span></div>`;
  }).join('');
  return `
   <tr>
    <td><b>${esc(slotLabel(b.mode, b.time))}</b><small style="display:block;color:var(--muted)">${esc(plannerPrograms[b.mode] || b.mode)}</small></td>
    <td>${stuHtml || '—'}</td>
    <td>${esc(b.staff || '—')}</td>
    <td><span class="badge ${ns.color}">${esc(ns.label)}</span></td>
    <td>${demoCanAccess(demoBookingModule(b)) ? `<button type="button" class="secondary mini-btn" data-booking-work="${esc(b.key)}">Buka</button>` : '—'}</td>
   </tr>
  `;
 }).join('') : `<tr><td colspan="5" class="empty">Tiada sesi sepadan pada ${formatPlannerDate(directorDate)}.</td></tr>`;

 // Staff attendance & location table
 const radius = Number(srv.settings?.geofence_radius_meters) || 100;
 const staffRowsHtml = staffUsers.length ? staffUsers.map(u => {
  const rec = attByUser.get(u.id);
  const lv = leaveByUser.get(u.id);
  if (lv || rec?.status === 'Cuti') {
   const lbl = lv ? dirLeaveLabel(lv.leave_type) : 'Cuti';
   return `
    <tr>
     <td><b>${esc(u.name)}</b><small style="display:block;color:var(--muted)">${esc(demoRoles[u.role] || u.role)}</small></td>
     <td>—</td>
     <td>—</td>
     <td>Cuti / MC</td>
     <td><span class="badge amber">${esc(lbl)}</span></td>
    </tr>
   `;
  }
  if (!rec) {
   return `
    <tr>
     <td><b>${esc(u.name)}</b><small style="display:block;color:var(--muted)">${esc(demoRoles[u.role] || u.role)}</small></td>
     <td>—</td>
     <td>—</td>
     <td>—</td>
     <td><span class="badge red">Belum Clock In</span></td>
    </tr>
   `;
  }
  const dist = Number(rec.distance_meters) || 0;
  const isLate = String(rec.status || '').startsWith('Lewat');
  const isShort = String(rec.status || '').includes('Kurang Jam');
  const outFence = dist > radius;
  const stBadgeCls = (isLate || isShort || outFence) ? 'red' : 'green';
  const locText = `${rec.work_location || 'Pusat'} · ${rec.device_type || 'Mobile'} (${dist}m${outFence ? ' - LUAR GEOFENCE' : ''})`;
  return `
   <tr>
    <td><b>${esc(u.name)}</b><small style="display:block;color:var(--muted)">${esc(demoRoles[u.role] || u.role)}</small></td>
    <td><b>${esc(dirFormatTimeMY(rec.clock_in))}</b></td>
    <td>${rec.clock_out ? esc(dirFormatTimeMY(rec.clock_out)) : '<span class="badge amber">Aktif</span>'}</td>
    <td>${esc(locText)}</td>
    <td><span class="badge ${stBadgeCls}">${esc(rec.status || 'Hadir')}</span></td>
   </tr>
  `;
 }).join('') : `<tr><td colspan="5" class="empty">Tiada staf tetap berdaftar.</td></tr>`;

 // Next day expected attendance
 const sortedNextBookings = dirSortAndFilterBookings(nextBookingsList);
 const nextRowsHtml = sortedNextBookings.length ? sortedNextBookings.map(b => `
  <div class="record">
   <div>
    <h3>${esc(slotLabel(b.mode, b.time))} · ${esc(plannerPrograms[b.mode] || b.mode)}</h3>
    <p>Pelajar: ${(b.students || []).map(sid => esc(plannerStudentName(sid))).join(', ') || '—'} · Staf: ${esc(b.staff || '—')}</p>
   </div>
   <span class="badge purple">${(b.students || []).length} murid</span>
  </div>
 `).join('') : `<p class="empty">Tiada sesi dijadualkan untuk esok (${formatPlannerDate(nextDate)}).</p>`;

 return `
  ${kpiHtml}
  <div class="columns">
   <div>
    <section class="panel">
     <div class="panel-head" style="flex-wrap:wrap;gap:12px">
      <div>
       <h2>Kehadiran Pelajar &amp; Status Nota Staf</h2>
       <p>${formatPlannerDate(directorDate)} · ${stStats.present} Hadir, ${stStats.absent} Tidak Hadir, ${stStats.pending} Belum Ditanda</p>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end">
       <label class="field" style="margin:0;min-width:160px">Susun ikut
        <select id="dir-sort" aria-label="Susun jadual">
         <option value="time" ${directorSort === 'time' ? 'selected' : ''}>Masa (Awal → Lewat)</option>
         <option value="staff" ${directorSort === 'staff' ? 'selected' : ''}>Terapis / Guru (A–Z)</option>
         <option value="program" ${directorSort === 'program' ? 'selected' : ''}>Program (OT / ST / EIP)</option>
        </select>
       </label>
       <label class="field" style="margin:0;min-width:130px">Program
        <select id="dir-prog-filter" aria-label="Tapis program">
         <option value="all" ${directorProgramFilter === 'all' ? 'selected' : ''}>Semua</option>
         <option value="ot" ${directorProgramFilter === 'ot' ? 'selected' : ''}>OT sahaja</option>
         <option value="speech" ${directorProgramFilter === 'speech' ? 'selected' : ''}>ST sahaja</option>
         <option value="eip" ${directorProgramFilter === 'eip' ? 'selected' : ''}>EIP sahaja</option>
        </select>
       </label>
       <button type="button" class="text-btn" data-go="attendance">Urus kehadiran →</button>
      </div>
     </div>
     <div class="hr-table-wrap">
      <table class="hr-table">
       <thead><tr><th>Masa &amp; Program</th><th>Pelajar &amp; Kehadiran</th><th>Guru / Terapis</th><th>Nota Sesi</th><th>Tindakan</th></tr></thead>
       <tbody>${sessionRowsHtml}</tbody>
      </table>
     </div>
    </section>
    <section class="panel">
     <div class="panel-head">
      <div>
       <h2>Kehadiran Staf, Waktu &amp; Lokasi</h2>
       <p>Rekod Clock In / Out GPS &amp; cuti/MC pada ${formatPlannerDate(directorDate)} (Had geofence: ${radius}m)</p>
      </div>
      <button type="button" class="text-btn" data-go="staff-attendance">Log penuh →</button>
     </div>
     <div class="hr-table-wrap">
      <table class="hr-table">
       <thead><tr><th>Staf</th><th>Masuk</th><th>Keluar</th><th>Lokasi &amp; Jarak</th><th>Status</th></tr></thead>
       <tbody>${staffRowsHtml}</tbody>
      </table>
     </div>
    </section>
   </div>
   <div class="right-stack">
    <section class="panel">
     <div class="panel-head">
      <div>
       <h2>Jangkaan Kehadiran Esok</h2>
       <p>${formatPlannerDate(nextDate)}</p>
      </div>
      <span class="mini-tag">${nextStats.scheduled}</span>
     </div>
     <div class="stats" style="grid-template-columns:repeat(2,1fr);margin:0 16px 12px">
      <article class="stat"><div class="stat-top">Dijangka Hadir</div><strong>${nextStats.scheduled}</strong><small>${nextStats.uniqueCount} murid unik</small></article>
      <article class="stat"><div class="stat-top">Slot Esok</div><strong>${nextBookingsList.length}</strong><small>EIP: ${nextStats.byMode.eip.scheduled} · ST: ${nextStats.byMode.speech.scheduled} · OT: ${nextStats.byMode.ot.scheduled}</small></article>
     </div>
     <div class="records">${nextRowsHtml}</div>
    </section>
   </div>
  </div>
 `;
}

function renderDirectorWeekly(srv) {
 const ws = srv.week_start, we = srv.week_end;
 const days = dirEnumDates(ws, we);
 const weekBookings = plannerBookings().filter(b => b.date >= ws && b.date <= we);
 const stu = dirStudentStats(weekBookings);
 const notes = dirNotesStats(weekBookings);
 const attRate = stu.scheduled ? Math.round((stu.present / stu.scheduled) * 100) : 0;

 const weekAtt = (srv.range_attendance || []).filter(r => r.work_date >= ws && r.work_date <= we);
 const radius = Number(srv.settings?.geofence_radius_meters) || 100;
 const staffComp = dirComplianceIssues(weekAtt, 'teacher', radius);
 const weekLeaves = (srv.range_leaves || []).filter(l => l.status === 'Approved' && l.start_date <= we && l.end_date >= ws);

 const dayRows = days.map(d => {
  const dBookings = weekBookings.filter(b => b.date === d);
  const ds = dirStudentStats(dBookings);
  const dn = dirNotesStats(dBookings);
  const dStaffIn = new Set(weekAtt.filter(r => r.work_date === d && r.status !== 'Cuti').map(r => r.user_id)).size;
  const dLeaves = weekLeaves.filter(l => dirLeaveOverlapsDate(l, d)).length;
  return `
   <tr>
    <td><button type="button" class="text-btn" data-dir-jump-date="${esc(d)}"><b>${formatPlannerDate(d)}</b></button></td>
    <td>${ds.scheduled}</td>
    <td><span class="badge green">${ds.present}</span></td>
    <td><span class="badge ${ds.absent ? 'red' : ''}">${ds.absent}</span></td>
    <td>${ds.pending}</td>
    <td>${dn.total ? `<span class="badge ${dn.missing ? 'amber' : 'green'}">${dn.complete}/${dn.total} lengkap</span>` : '—'}</td>
    <td>${dStaffIn} hadir${dLeaves ? ` · ${dLeaves} cuti/MC` : ''}</td>
   </tr>
  `;
 }).join('');

 return `
  <section class="stats" aria-label="KPI Mingguan">
   <article class="stat"><div class="stat-top">Pelajar Mingguan</div><strong>${stu.scheduled}</strong><small>${stu.uniqueCount} murid unik (${ws} – ${we})</small></article>
   <article class="stat"><div class="stat-top">Kadar Kehadiran</div><strong>${attRate}%</strong><small>${stu.present} hadir · ${stu.absent} tidak hadir · ${stu.pending} belum tanda</small></article>
   <article class="stat"><div class="stat-top">Nota Sesi Mingguan</div><strong>${notes.complete} / ${notes.total}</strong><small>${notes.draft} draf · ${notes.missing} belum key in</small></article>
   <article class="stat"><div class="stat-top">Pematuhan Staf</div><strong>${staffComp.total} isu</strong><small>${staffComp.late} lewat · ${staffComp.shortHours} kurang jam · ${staffComp.outOfFence} luar geofence</small></article>
  </section>
  <section class="panel">
   <div class="panel-head">
    <div>
     <h2>Ringkasan Hari Demi Hari (${esc(ws)} hingga ${esc(we)})</h2>
     <p>Pecahan kehadiran pelajar, kelengkapan nota staf dan kehadiran staf sepanjang minggu.</p>
    </div>
   </div>
   <div class="hr-table-wrap">
    <table class="hr-table">
     <thead><tr><th>Tarikh</th><th>Dijadualkan</th><th>Hadir</th><th>Tidak Hadir</th><th>Belum Tanda</th><th>Nota Staf</th><th>Staf Hadir</th></tr></thead>
     <tbody>${dayRows}</tbody>
    </table>
   </div>
  </section>
 `;
}

function renderDirectorMonthly(srv) {
 const ym = srv.month || directorMonth;
 const monthBookings = plannerBookings().filter(b => b.date.startsWith(ym));
 const stu = dirStudentStats(monthBookings);
 const notes = dirNotesStats(monthBookings);
 const attRate = stu.scheduled ? Math.round((stu.present / stu.scheduled) * 100) : 0;

 const monthAtt = (srv.range_attendance || []).filter(r => String(r.work_date || '').startsWith(ym));
 const monthLeaves = (srv.range_leaves || []).filter(l => String(l.start_date || '').startsWith(ym) || String(l.end_date || '').startsWith(ym));
 const radius = Number(srv.settings?.geofence_radius_meters) || 100;
 const staffUsers = srv.staff_users || [];

 const staffComplianceRows = staffUsers.length ? staffUsers.map(u => {
  const recs = monthAtt.filter(r => r.user_id === u.id);
  const workRecs = recs.filter(r => r.status !== 'Cuti' && r.work_location !== 'Cuti');
  const comp = dirComplianceIssues(workRecs, u.role, radius);
  const uLeaves = monthLeaves.filter(l => l.user_id === u.id && l.status === 'Approved');
  const mcDays = uLeaves.filter(l => l.leave_type === 'medical' || l.leave_type === 'hospitalisation').reduce((s, l) => s + Number(l.days_count || 0), 0);
  const annualDays = uLeaves.filter(l => l.leave_type === 'annual' || l.leave_type === 'maternity').reduce((s, l) => s + Number(l.days_count || 0), 0);
  const pendingLeaves = monthLeaves.filter(l => l.user_id === u.id && l.status === 'Pending').length;

  const issues = [];
  if (comp.late) issues.push(`${comp.late}x Lewat`);
  if (comp.shortHours) issues.push(`${comp.shortHours}x Kurang Jam`);
  if (comp.outOfFence) issues.push(`${comp.outOfFence}x Luar Geofence`);
  if (comp.desktopNonAdmin) issues.push(`${comp.desktopNonAdmin}x Desktop`);

  return `
   <tr>
    <td><button type="button" class="text-btn" data-dir-staff-detail="${esc(u.id)}" data-dir-staff-filter="all"><b>${esc(u.name)}</b></button><small style="display:block;color:var(--muted)">${esc(demoRoles[u.role] || u.role)}</small></td>
    <td><button type="button" class="text-btn" data-dir-staff-detail="${esc(u.id)}" data-dir-staff-filter="all">${workRecs.length} hari</button></td>
    <td><button type="button" class="text-btn" data-dir-staff-detail="${esc(u.id)}" data-dir-staff-filter="late">${comp.late ? `<span class="badge red">${comp.late}</span>` : '0'}</button></td>
    <td><button type="button" class="text-btn" data-dir-staff-detail="${esc(u.id)}" data-dir-staff-filter="short">${comp.shortHours ? `<span class="badge amber">${comp.shortHours}</span>` : '0'}</button></td>
    <td><button type="button" class="text-btn" data-dir-staff-detail="${esc(u.id)}" data-dir-staff-filter="fence">${(comp.outOfFence + comp.desktopNonAdmin) ? `<span class="badge red">${comp.outOfFence + comp.desktopNonAdmin}</span>` : '0'}</button></td>
    <td><button type="button" class="text-btn" data-dir-staff-detail="${esc(u.id)}" data-dir-staff-filter="mc">${mcDays} hari</button></td>
    <td><button type="button" class="text-btn" data-dir-staff-detail="${esc(u.id)}" data-dir-staff-filter="leave">${annualDays} hari${pendingLeaves ? ` (${pendingLeaves} pending)` : ''}</button></td>
    <td><button type="button" class="text-btn" data-dir-staff-detail="${esc(u.id)}" data-dir-staff-filter="${issues.length ? 'issues' : 'all'}">${issues.length ? `<span class="badge red">${esc(issues.join(', '))}</span>` : '<span class="badge green">Patuh</span>'}</button></td>
   </tr>
  `;
 }).join('') : `<tr><td colspan="8" class="empty">Tiada rekod staf tetap.</td></tr>`;

 const leaveRows = monthLeaves.length ? monthLeaves.map(l => {
  const cls = l.status === 'Approved' ? 'green' : l.status === 'Rejected' ? 'red' : 'amber';
  return `
   <tr>
    <td><b>${esc(l.user_name)}</b></td>
    <td>${esc(dirLeaveLabel(l.leave_type))}</td>
    <td>${esc(l.start_date)} → ${esc(l.end_date)}</td>
    <td>${Number(l.days_count || 0)} hari</td>
    <td>${esc(l.reason || '—')}</td>
    <td><span class="badge ${cls}">${esc(l.status)}</span></td>
   </tr>
  `;
 }).join('') : `<tr><td colspan="6" class="empty">Tiada permohonan MC atau cuti pada bulan ${esc(ym)}.</td></tr>`;

 const progRows = Object.entries(stu.byMode).map(([modeKey, m]) => {
  const rate = m.scheduled ? Math.round((m.present / m.scheduled) * 100) : 0;
  return `<tr>
   <td><button type="button" class="text-btn" data-dir-prog-detail="${esc(modeKey)}" data-dir-status="all"><b>${esc(m.label)}</b></button></td>
   <td><button type="button" class="text-btn" data-dir-prog-detail="${esc(modeKey)}" data-dir-status="all">${m.scheduled}</button></td>
   <td><button type="button" class="text-btn" data-dir-prog-detail="${esc(modeKey)}" data-dir-status="Hadir"><span class="badge green">${m.present}</span></button></td>
   <td><button type="button" class="text-btn" data-dir-prog-detail="${esc(modeKey)}" data-dir-status="Tidak hadir"><span class="badge ${m.absent ? 'red' : ''}">${m.absent}</span></button></td>
   <td><button type="button" class="text-btn" data-dir-prog-detail="${esc(modeKey)}" data-dir-status="Belum ditanda">${m.pending}</button></td>
   <td>${rate}%</td>
  </tr>`;
 }).join('');

 return `
  <section class="stats" aria-label="KPI Bulanan">
   <article class="stat"><div class="stat-top">Kehadiran Pelajar (${esc(ym)})</div><strong>${attRate}%</strong><small>${stu.present} hadir daripada ${stu.scheduled} sesi (${stu.uniqueCount} murid)</small></article>
   <article class="stat"><div class="stat-top">Ketidakhadiran Pelajar</div><strong>${stu.absent}</strong><small>${stu.pending} sesi masih belum ditanda</small></article>
   <article class="stat"><div class="stat-top">Nota Sesi Bulanan</div><strong>${notes.complete} / ${notes.total}</strong><small>${notes.draft} draf · ${notes.missing} belum key in</small></article>
   <article class="stat"><div class="stat-top">Rekod MC &amp; Cuti Staf</div><strong>${monthLeaves.length}</strong><small>${monthLeaves.filter(l => l.status === 'Pending').length} menunggu kelulusan</small></article>
  </section>
  <section class="panel">
   <div class="panel-head">
    <div>
     <h2>Kehadiran Pelajar Mengikut Program (${esc(ym)})</h2>
     <p>Ringkasan kehadiran dan ketidakhadiran pelajar bulanan.</p>
    </div>
   </div>
   <div class="hr-table-wrap">
    <table class="hr-table">
     <thead><tr><th>Program</th><th>Dijadualkan</th><th>Hadir</th><th>Tidak Hadir</th><th>Belum Tanda</th><th>Kadar Hadir</th></tr></thead>
     <tbody>${progRows}</tbody>
    </table>
   </div>
  </section>
  <section class="panel">
   <div class="panel-head">
    <div>
     <h2>Kehadiran Staf &amp; Sorotan Ketidakpatuhan (${esc(ym)})</h2>
     <p>Mengesan kelewatan, jam syif tidak mencukupi, clock-in luar geofence (${radius}m) serta jumlah MC &amp; cuti.</p>
    </div>
   </div>
   <div class="hr-table-wrap">
    <table class="hr-table">
     <thead><tr><th>Staf</th><th>Hadir</th><th>Lewat</th><th>Kurang Jam</th><th>Luar Geofence/PC</th><th>MC / Hosp</th><th>Cuti</th><th>Status Pematuhan</th></tr></thead>
     <tbody>${staffComplianceRows}</tbody>
    </table>
   </div>
  </section>
  <section class="panel">
   <div class="panel-head">
    <div>
     <h2>Senarai MC &amp; Cuti Staf (${esc(ym)})</h2>
     <p>Rekod cuti sakit (MC), hospitalisasi dan cuti tahunan bulan ini.</p>
    </div>
    <button type="button" class="text-btn" data-go="leaves">Urus cuti &amp; MC →</button>
   </div>
   <div class="hr-table-wrap">
    <table class="hr-table">
     <thead><tr><th>Staf</th><th>Jenis</th><th>Tarikh</th><th>Bil. Hari</th><th>Sebab</th><th>Status</th></tr></thead>
     <tbody>${leaveRows}</tbody>
    </table>
   </div>
  </section>
 `;
}

document.addEventListener('change', e => {
 if (e.target.id === 'dir-date' && parsePlannerDate(e.target.value)) {
  directorDate = e.target.value;
  directorMonth = directorDate.slice(0, 7);
  directorCache = null;
  loadDirectorDashboardData();
 }
 if (e.target.id === 'dir-month' && /^\d{4}-\d{2}$/.test(e.target.value)) {
  directorMonth = e.target.value;
  directorCache = null;
  loadDirectorDashboardData();
 }
 if (e.target.id === 'dir-sort') {
  directorSort = e.target.value || 'time';
  renderDirectorDashboard();
 }
 if (e.target.id === 'dir-prog-filter') {
  directorProgramFilter = e.target.value || 'all';
  renderDirectorDashboard();
 }
});

document.addEventListener('click', e => {
 const b = e.target.closest('button');
 if (!b) return;
 if (b.dataset.dirTab) {
  directorTab = b.dataset.dirTab;
  renderDirectorDashboard();
 }
 if (b.id === 'dir-today') {
  directorDate = typeof malaysiaToday === 'function' ? malaysiaToday() : new Date().toISOString().slice(0, 10);
  directorMonth = directorDate.slice(0, 7);
  directorCache = null;
  loadDirectorDashboardData();
 }
 if (b.id === 'dir-refresh') {
  directorCache = null;
  loadDirectorDashboardData();
 }
 if (b.dataset.dirJumpDate) {
  directorDate = b.dataset.dirJumpDate;
  directorMonth = directorDate.slice(0, 7);
  directorTab = 'daily';
  directorCache = null;
  loadDirectorDashboardData();
 }
 if (b.dataset.dirProgDetail) {
  openDirectorProgramDetail(b.dataset.dirProgDetail, b.dataset.dirStatus || 'all');
 }
 if (b.dataset.dirStaffDetail) {
  openDirectorStaffDetail(b.dataset.dirStaffDetail, b.dataset.dirStaffFilter || 'all');
 }
});

function openDirectorProgramDetail(modeKey, statusFilter = 'all') {
 const ym = directorCache?.month || directorMonth;
 const progLabel = plannerPrograms[modeKey] || modeKey;
 const bookings = plannerBookings()
  .filter(b => b.date.startsWith(ym) && b.mode === modeKey)
  .sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || '')));

 const perStudent = new Map();
 const entries = [];
 for (const b of bookings) {
  const ns = dirBookingNoteStatus(b);
  for (const sid of (b.students || [])) {
   const st = dirBookingStudentStatus(b, sid);
   const name = plannerStudentName(sid);
   if (!perStudent.has(sid)) perStudent.set(sid, { name, total: 0, present: 0, absent: 0, pending: 0 });
   const ps = perStudent.get(sid);
   ps.total++;
   if (st === 'Hadir') ps.present++;
   else if (st === 'Tidak hadir') ps.absent++;
   else ps.pending++;
   entries.push({ date: b.date, time: slotLabel(b.mode, b.time), staff: b.staff || '—', studentName: name, status: st, note: ns });
  }
 }

 const filteredEntries = entries.filter(e => statusFilter === 'all' || e.status === statusFilter);
 const studentRows = [...perStudent.values()]
  .sort((a, b) => a.name.localeCompare(b.name))
  .map(s => {
   const rate = s.total ? Math.round((s.present / s.total) * 100) : 0;
   return `<tr><td><b>${esc(s.name)}</b></td><td>${s.total}</td><td><span class="badge green">${s.present}</span></td><td><span class="badge ${s.absent ? 'red' : ''}">${s.absent}</span></td><td>${s.pending}</td><td>${rate}%</td></tr>`;
  }).join('') || '<tr><td colspan="6" class="empty">Tiada rekod murid.</td></tr>';

 const entryRows = filteredEntries.map(e => {
  const cls = e.status === 'Hadir' ? 'green' : e.status === 'Tidak hadir' ? 'red' : 'amber';
  return `<tr><td>${esc(e.date)}</td><td>${esc(e.time)}</td><td><b>${esc(e.studentName)}</b></td><td>${esc(e.staff)}</td><td><span class="badge ${cls}">${esc(e.status)}</span></td><td><span class="badge ${e.note.color}">${esc(e.note.label)}</span></td></tr>`;
 }).join('') || '<tr><td colspan="6" class="empty">Tiada sesi sepadan.</td></tr>';

 const filterTabs = [['all', 'Semua', entries.length], ['Hadir', 'Hadir', entries.filter(e => e.status === 'Hadir').length], ['Tidak hadir', 'Tidak Hadir', entries.filter(e => e.status === 'Tidak hadir').length], ['Belum ditanda', 'Belum Tanda', entries.filter(e => e.status === 'Belum ditanda').length]]
  .map(([k, lbl, cnt]) => `<button type="button" class="tab ${statusFilter === k ? 'active' : ''}" data-dir-prog-detail="${esc(modeKey)}" data-dir-status="${esc(k)}">${lbl}<span>${cnt}</span></button>`).join('');

 open(`${progLabel} · Butiran Bulanan (${ym})`, `
  <div class="tabs" role="group" aria-label="Tapis status kehadiran">${filterTabs}</div>
  <h3 style="margin:14px 0 8px">Ringkasan Mengikut Murid</h3>
  <div class="hr-table-wrap"><table class="hr-table">
   <thead><tr><th>Murid</th><th>Dijadualkan</th><th>Hadir</th><th>Tidak Hadir</th><th>Belum Tanda</th><th>Kadar</th></tr></thead>
   <tbody>${studentRows}</tbody>
  </table></div>
  <h3 style="margin:18px 0 8px">Senarai Sesi (${filteredEntries.length})</h3>
  <div class="hr-table-wrap"><table class="hr-table">
   <thead><tr><th>Tarikh</th><th>Masa</th><th>Murid</th><th>Guru / Terapis</th><th>Kehadiran</th><th>Nota</th></tr></thead>
   <tbody>${entryRows}</tbody>
  </table></div>
  <div class="dialog-actions"><button type="button" class="primary" data-cancel>Tutup</button></div>
 `);
}

function openDirectorStaffDetail(userId, filter = 'all') {
 const srv = directorCache;
 if (!srv) return;
 const ym = srv.month || directorMonth;
 const u = (srv.staff_users || []).find(x => x.id === userId);
 if (!u) return;
 const radius = Number(srv.settings?.geofence_radius_meters) || 100;
 const reqHours = Number(srv.settings?.shift_hours) || 8.5;
 const recs = (srv.range_attendance || []).filter(r => r.user_id === userId && String(r.work_date || '').startsWith(ym));
 const leaves = (srv.range_leaves || []).filter(l => l.user_id === userId && (String(l.start_date || '').startsWith(ym) || String(l.end_date || '').startsWith(ym)));

 const annotatedRecs = recs.map(r => {
  const isLeave = r.status === 'Cuti' || r.work_location === 'Cuti';
  const dist = Number(r.distance_meters) || 0;
  const isLate = !isLeave && String(r.status || '').startsWith('Lewat');
  const isShort = !isLeave && String(r.status || '').includes('Kurang Jam');
  const outFence = !isLeave && dist > radius;
  const isDesktop = !isLeave && r.device_type === 'Desktop' && u.role !== 'admin';
  const hasIssue = isLate || isShort || outFence || isDesktop;
  return { r, isLeave, dist, isLate, isShort, outFence, isDesktop, hasIssue };
 });

 const filteredRecs = annotatedRecs.filter(x => {
  if (filter === 'issues') return x.hasIssue;
  if (filter === 'late') return x.isLate;
  if (filter === 'short') return x.isShort;
  if (filter === 'fence') return x.outFence || x.isDesktop;
  if (filter === 'mc' || filter === 'leave') return false;
  return true;
 });

 const filteredLeaves = leaves.filter(l => {
  if (filter === 'mc') return l.leave_type === 'medical' || l.leave_type === 'hospitalisation';
  if (filter === 'leave') return l.leave_type === 'annual' || l.leave_type === 'maternity';
  return true;
 });

 const fmtDur = mins => {
  const m = Number(mins) || 0;
  if (!m) return '—';
  const h = Math.floor(m / 60), rem = m % 60;
  return `${h}j ${rem}m`;
 };

 const attRows = filteredRecs.map(({ r, isLeave, dist, outFence, isDesktop, hasIssue }) => {
  const cls = isLeave ? 'amber' : hasIssue ? 'red' : 'green';
  const flags = [];
  if (outFence) flags.push('LUAR GEOFENCE');
  if (isDesktop) flags.push('DESKTOP');
  const extra = [r.adjustment_reason ? 'Pelarasan: ' + r.adjustment_reason : '', r.note || ''].filter(Boolean).join(' · ');
  return `<tr>
   <td>${esc(r.work_date)}</td>
   <td>${esc(dirFormatTimeMY(r.clock_in))}</td>
   <td>${r.clock_out ? esc(dirFormatTimeMY(r.clock_out)) : '—'}<small style="display:block;color:var(--muted)">${esc(fmtDur(r.duration_minutes))}</small></td>
   <td>${esc(r.work_location || 'Pusat')} · ${esc(r.device_type || 'Mobile')} (${dist}m${flags.length ? ' - ' + flags.join(', ') : ''})${extra ? `<small style="display:block;color:var(--muted)">${esc(extra)}</small>` : ''}</td>
   <td><span class="badge ${cls}">${esc(r.status || 'Hadir')}</span></td>
  </tr>`;
 }).join('') || '<tr><td colspan="5" class="empty">Tiada rekod kehadiran sepadan.</td></tr>';

 const leaveRows = filteredLeaves.map(l => {
  const cls = l.status === 'Approved' ? 'green' : l.status === 'Rejected' ? 'red' : 'amber';
  return `<tr><td>${esc(dirLeaveLabel(l.leave_type))}</td><td>${esc(l.start_date)} → ${esc(l.end_date)}</td><td>${Number(l.days_count || 0)} hari</td><td>${esc(l.reason || '—')}</td><td><span class="badge ${cls}">${esc(l.status)}</span></td></tr>`;
 }).join('') || '<tr><td colspan="5" class="empty">Tiada rekod MC atau cuti sepadan.</td></tr>';

 const tabs = [
  ['all', 'Semua', recs.length],
  ['issues', 'Isu Pematuhan', annotatedRecs.filter(x => x.hasIssue).length],
  ['late', 'Lewat', annotatedRecs.filter(x => x.isLate).length],
  ['short', 'Kurang Jam', annotatedRecs.filter(x => x.isShort).length],
  ['fence', 'Luar Geofence/PC', annotatedRecs.filter(x => x.outFence || x.isDesktop).length],
  ['mc', 'MC / Hosp', leaves.filter(l => l.leave_type === 'medical' || l.leave_type === 'hospitalisation').length],
  ['leave', 'Cuti', leaves.filter(l => l.leave_type === 'annual' || l.leave_type === 'maternity').length]
 ].map(([k, lbl, cnt]) => `<button type="button" class="tab ${filter === k ? 'active' : ''}" data-dir-staff-detail="${esc(u.id)}" data-dir-staff-filter="${k}">${lbl}<span>${cnt}</span></button>`).join('');

 open(`${u.name} · Rekod Bulanan (${ym})`, `
  <p class="dialog-copy">${esc(demoRoles[u.role] || u.role)} · Syif: ${reqHours} jam · Had geofence: ${radius}m</p>
  <div class="tabs" role="group" aria-label="Tapis rekod staf">${tabs}</div>
  ${(filter !== 'mc' && filter !== 'leave') ? `
   <h3 style="margin:12px 0 8px">Log Kehadiran &amp; Pematuhan (${filteredRecs.length})</h3>
   <div class="hr-table-wrap"><table class="hr-table">
    <thead><tr><th>Tarikh</th><th>Masuk</th><th>Keluar &amp; Tempoh</th><th>Lokasi, Jarak &amp; Catatan</th><th>Status</th></tr></thead>
    <tbody>${attRows}</tbody>
   </table></div>
  ` : ''}
  <h3 style="margin:18px 0 8px">MC &amp; Cuti (${filteredLeaves.length})</h3>
  <div class="hr-table-wrap"><table class="hr-table">
   <thead><tr><th>Jenis</th><th>Tarikh</th><th>Bil. Hari</th><th>Sebab</th><th>Status</th></tr></thead>
   <tbody>${leaveRows}</tbody>
  </table></div>
  <div class="dialog-actions"><button type="button" class="primary" data-cancel>Tutup</button></div>
 `);
}

