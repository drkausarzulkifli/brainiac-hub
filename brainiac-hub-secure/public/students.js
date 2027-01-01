// Independent student directory; existing demo students retain their booking identities.
function validBirthDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;const d=new Date(value+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value}
function birthDateFromIc(ic,today=malaysiaToday()){const digits=String(ic||'').replace(/[\s-]/g,'');if(!/^\d{12}$/.test(digits))return '';const current=Number(today.slice(0,4)),yy=Number(digits.slice(0,2)),year=Math.floor(current/100)*100+yy-(yy>current%100?100:0),date=year+'-'+digits.slice(2,4)+'-'+digits.slice(4,6);return validBirthDate(date)&&date<=today?date:''}
function studentBirthDate(student){return student?.dob||birthDateFromIc(student?.ic)}
function birthAge(dob,date){if(!validBirthDate(dob)||!validBirthDate(date)||dob>date)return '';const a=new Date(dob+'T12:00:00Z'),b=new Date(date+'T12:00:00Z');let months=(b.getUTCFullYear()-a.getUTCFullYear())*12+b.getUTCMonth()-a.getUTCMonth();if(b.getUTCDate()<a.getUTCDate())months--;return `${Math.floor(months/12)} tahun ${months%12} bulan`}
function studentBirthFields(s){const dob=studentBirthDate(s);return `<div class="form-grid"><label class="field">Tarikh lahir<input type="date" name="dob" value="${esc(dob)}" max="${malaysiaToday()}" data-auto-dob="${s.dob?'false':'true'}"></label><label class="field">Umur hari ini<output id="student-birth-age">${esc(birthAge(dob,malaysiaToday())||'Isi tarikh lahir')}</output></label></div><p class="field-hint" id="student-birth-hint">IC 12 digit: YYMMDD di awal IC mencadangkan tarikh lahir. Tahun dua digit sehingga ${malaysiaToday().slice(2,4)} dianggap abad semasa; selebihnya abad sebelumnya. Sila semak dan betulkan tarikh jika perlu.</p><button type="button" class="secondary" id="derive-student-dob">Isi semula daripada IC</button>`}
function updateStudentBirth(form,derive=false,force=false){const dob=form.elements.dob,ic=form.elements.ic;if(derive&&(force||dob.dataset.autoDob!=='false')){const value=birthDateFromIc(ic.value);dob.value=value;dob.dataset.autoDob='true';form.querySelector('#student-birth-hint').textContent=value?'Tarikh dicadangkan daripada IC. Sila semak; tarikh boleh dibetulkan secara manual.':'IC tidak lengkap atau tarikh tidak sah. Isi tarikh lahir secara manual.'}form.querySelector('#student-birth-age').textContent=birthAge(dob.value,malaysiaToday())||'Isi tarikh lahir'}
document.addEventListener('input',e=>{const form=e.target.closest('#student-form');if(!form)return;if(e.target.name==='dob')e.target.dataset.autoDob='false';if(['dob','ic'].includes(e.target.name))updateStudentBirth(form,e.target.name==='ic')});
document.addEventListener('click',e=>{if(e.target.closest('button')?.id==='derive-student-dob')updateStudentBirth(document.querySelector('#student-form'),true,true)});
// Populate the selected student's DOB before existing form collectors run.
document.addEventListener('input',e=>{const form=e.target.closest('#assessment-form,#progress-form');if(!form||e.target.name!=='studentId')return;const state=form.id==='assessment-form'?assessmentActive:progressActive;if(state?.studentId!==e.target.value)form.elements.dob.value=studentBirthDate(studentRoster().find(s=>s.id===e.target.value))},true);
document.addEventListener('change',e=>{const form=e.target.closest('#assessment-form,#progress-form');if(!form||e.target.name!=='studentId')return;const state=form.id==='assessment-form'?assessmentActive:progressActive;if(state?.studentId!==e.target.value)e.target.dispatchEvent(new Event('input',{bubbles:true}))});
const studentFields=[['name','Nama murid'],['ic','IC murid'],['dob','Tarikh lahir'],['okuCard','No. kad OKU'],['okuType','Jenis OKU'],['guardianName','Nama penjaga'],['guardianIc','No. IC penjaga'],['address','Alamat'],['guardianPhone','No. tel penjaga'],['motherJob','Pekerjaan ibu'],['fatherJob','Pekerjaan ayah']];
let editingStudentId=null,studentQuery='',editingStudentPackages=[],editingStudentLedger=[];
function studentRoster(){const profiles=Array.isArray(data.studentProfiles)?data.studentProfiles:[];const known=new Set(profiles.map(s=>s.id));const seeds=[...new Map(data.sessions.map(s=>[s.name,s])).values()].filter(s=>!known.has(s.name)).map(s=>({id:s.name,name:s.name,legacy:true}));return [...profiles,...seeds];}
function studentField(key,label,value='',required=false){const extra=key==='name'?'maxlength="120"':key==='address'?'maxlength="1000"':'maxlength="160"';return `<label class="field">${label}${required?' <span class="student-required">*</span>':''}${key==='address'?`<textarea name="${key}" rows="3" ${extra}>${esc(value)}</textarea>`:`<input name="${key}" type="${key==='guardianPhone'?'tel':'text'}" value="${esc(value)}" ${extra} ${required?'required':''} autocomplete="off">`}</label>`;}
function studentDirectory(){
 const roster=studentRoster();
 const isAdmin=typeof currentUser!=='undefined'&&currentUser?.role==='admin';
 const resetDueStudents=isAdmin&&typeof StudentPackages!=='undefined'
  ?roster.filter(s=>StudentPackages.getStudentBalanceSummary(s).resetDuePackages.length>0)
  :[];
 const resetBanner=resetDueStudents.length?`<div style="margin-bottom:14px;padding:12px 14px;border-radius:10px;border:1px solid #f59e0b;background:#fffbeb;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><div><b style="color:#92400e">⏳ Kelulusan Reset Baki Carry Forward (2 Bulan)</b><p style="margin:2px 0 0;font-size:12px;color:#78350f">${resetDueStudents.length} pelajar mempunyai baki sesi carry forward melebihi 2 bulan dan menunggu kelulusan Admin untuk reset.</p></div><button type="button" class="primary mini-btn" id="btn-approve-all-carryover-reset" style="background:#b45309">✓ Luluskan Semua Reset (${resetDueStudents.length})</button></div>`:'';
 document.querySelector('#subtitle').textContent='Urus maklumat murid dan penjaga, kemudian atur penempatan kelas.';
 content.innerHTML=`<section class="panel"><div class="panel-head"><div><h2>Daftar pelajar</h2><p>${roster.length} murid · Rekod pelajar berdaftar</p></div><span class="badge green">Profil murid & penjaga</span></div>${resetBanner}<div class="student-directory-tools"><label class="search">${icon('search')}<input id="student-search" aria-label="Cari nama murid atau penjaga" placeholder="Cari nama murid atau penjaga…" value="${esc(studentQuery)}"></label><p>Profil disimpan pada server dan boleh dicapai oleh pasukan.</p></div><div class="records" id="student-directory-rows">${studentDirectoryRows()}</div></section>`;
}
function studentDirectoryRows(){
 const q=studentQuery.trim().toLowerCase(),rows=studentRoster().filter(s=>[s.name,s.guardianName].some(v=>(v||'').toLowerCase().includes(q)));
 const isAdmin=typeof currentUser!=='undefined'&&currentUser?.role==='admin';
 return rows.length?rows.map(s=>{
  const hasResetDue=isAdmin&&typeof StudentPackages!=='undefined'&&StudentPackages.getStudentBalanceSummary(s).resetDuePackages.length>0;
  return `<div class="record student-record"><div class="person"><span class="avatar">${esc(s.name[0]||'?')}</span><div><h3>${esc(s.name)}</h3><p>${s.guardianName?'Penjaga: '+esc(s.guardianName):'Maklumat penjaga belum diisi'}</p><p>Umur: ${esc(birthAge(studentBirthDate(s),malaysiaToday())||'Belum diisi')}</p><small>${s.legacy?'Pelajar sedia ada':'Pelajar berdaftar'} · Sedia untuk dijadualkan</small>${typeof StudentPackages!=='undefined'?`<div class="pkg-balance-row">${StudentPackages.formatBalancePillsHtml(s)}</div>`:''}</div></div><div class="record-actions">${hasResetDue?`<button class="secondary" data-approve-student-reset="${esc(s.id)}" style="border-color:#d97706;color:#92400e">✓ Luluskan Reset Baki</button>`:''}<button class="secondary" data-view-student="${esc(s.id)}">Lihat profil</button><button class="text-btn" data-edit-student="${esc(s.id)}">Edit</button></div></div>`;
 }).join(''):'<p class="empty">Tiada murid sepadan. Cuba nama lain atau tambah pelajar baharu.</p>';
}
function refreshStudentPackageFieldset(){const el=document.querySelector('#student-packages-fieldset');if(el&&typeof StudentPackages!=='undefined')el.outerHTML=StudentPackages.renderPackageManagerFieldset({packages:editingStudentPackages,sessionLedger:editingStudentLedger});}
function openStudentForm(id=null){const profile=id?studentRoster().find(s=>s.id===id):null;if(id&&!profile)return;editingStudentId=id;editingStudentPackages=structuredClone(Array.isArray(profile?.packages)?profile.packages:[]);editingStudentLedger=structuredClone(Array.isArray(profile?.sessionLedger)?profile.sessionLedger:[]);const s=profile||{};open(id?'Edit pelajar':'Tambah pelajar',`<form id="student-form"><div class="student-form-note">${icon('shield')}<p>Medan bertanda * wajib; butiran lain boleh dilengkapkan kemudian.</p></div><fieldset class="student-fieldset"><legend>Maklumat murid</legend>${studentField('name','Nama murid',s.name||'',true)}<div class="form-grid">${studentField('ic','IC murid',s.ic||'')}${studentField('okuCard','No. kad OKU',s.okuCard||'')}</div>${studentBirthFields(s)}${studentField('okuType','Jenis OKU',s.okuType||'')}<p class="field-hint">Kad dan jenis OKU boleh dikosongkan jika tiada atau belum tersedia.</p></fieldset><fieldset class="student-fieldset"><legend>Maklumat penjaga</legend>${studentField('guardianName','Nama penjaga',s.guardianName||'')}<div class="form-grid">${studentField('guardianIc','No. IC penjaga',s.guardianIc||'')}${studentField('guardianPhone','No. tel penjaga',s.guardianPhone||'')}</div>${studentField('address','Alamat',s.address||'')}</fieldset><fieldset class="student-fieldset"><legend>Pekerjaan ibu / ayah</legend><div class="form-grid">${studentField('motherJob','Pekerjaan ibu',s.motherJob||'')}${studentField('fatherJob','Pekerjaan ayah',s.fatherJob||'')}</div></fieldset>${typeof StudentPackages!=='undefined'?StudentPackages.renderPackageManagerFieldset({packages:editingStudentPackages,sessionLedger:editingStudentLedger}):''}<p id="student-form-error" role="alert"></p><div class="dialog-actions"><button class="secondary" type="button" data-cancel>Batal</button><button class="primary" type="submit">${id?'Simpan perubahan':'Simpan pelajar'}</button></div></form>`);}
function viewStudentProfile(id){const s=studentRoster().find(s=>s.id===id);if(!s)return;open('Profil pelajar',`<div class="student-profile-title"><span class="avatar">${esc(s.name[0]||'?')}</span><div><h3>${esc(s.name)}</h3><p class="field-hint">Profil pelajar</p></div></div><p><b>Umur hari ini:</b> ${esc(birthAge(studentBirthDate(s),malaysiaToday())||'Belum diisi')}</p>${typeof StudentPackages!=='undefined'?`<div class="pkg-balance-row" style="margin-bottom:16px">${StudentPackages.formatBalancePillsHtml(s)}</div>`:''}<dl class="student-profile-details">${studentFields.filter(([key])=>key!=='name').map(([key,label])=>`<div><dt>${label}</dt><dd>${esc((key==='dob'?studentBirthDate(s):s[key])||'Belum diisi')}</dd></div>`).join('')}</dl><div class="dialog-actions"><button class="secondary" data-cancel>Tutup</button><button class="primary" data-edit-student="${esc(s.id)}">Edit maklumat</button></div>`);}
function validateStudentProfile(s,profiles,editingId){if(!s.name.trim())return 'Sila isi nama murid.';if(s.dob&&(!validBirthDate(s.dob)||s.dob>malaysiaToday()))return 'Tarikh lahir mesti sah dan tidak pada masa hadapan.';const normalize=v=>String(v||'').replace(/[\s-]/g,'').toUpperCase();if(s.ic&&profiles.some(p=>p.id!==editingId&&normalize(p.ic)&&normalize(p.ic)===normalize(s.ic)))return 'IC murid ini sudah digunakan oleh profil lain. Semak profil sedia ada sebelum menambah rekod.';return '';}
function upsertStudentProfile(profiles,profile,id){return id?profiles.map(s=>s.id===id?{...s,...profile,id}:s):[...profiles,profile];}
document.addEventListener('input',e=>{if(e.target.id==='student-search'){studentQuery=e.target.value;document.querySelector('#student-directory-rows').innerHTML=studentDirectoryRows()}if(e.target.closest('#student-form'))document.querySelector('#student-form-error').textContent='';});
document.addEventListener('change',e=>{if(e.target.id==='pkg-template-select'){const box=document.querySelector('#pkg-custom-fields');if(box)box.hidden=e.target.value!=='custom';}});
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.viewStudent)viewStudentProfile(b.dataset.viewStudent);if(b.dataset.editStudent)openStudentForm(b.dataset.editStudent);
 if(b.id==='pkg-add-btn'&&typeof StudentPackages!=='undefined'){
  const tpl=document.querySelector('#pkg-template-select')?.value;if(!tpl){notify('Pilih pakej daripada senarai dahulu.');return}
  let pkg;
  if(tpl==='custom'){
   const label=document.querySelector('#pkg-custom-label')?.value?.trim()||'Pakej Tersuai';
   const billingCycle=document.querySelector('#pkg-custom-cycle')?.value||'one_off';
   const quotas={eip:Number(document.querySelector('#pkg-custom-eip')?.value||0),ot:Number(document.querySelector('#pkg-custom-ot')?.value||0),speech:Number(document.querySelector('#pkg-custom-speech')?.value||0)};
   if(quotas.eip+quotas.ot+quotas.speech<=0){notify('Masukkan sekurang-kurangnya 1 sesi dalam pakej tersuai.');return}
   pkg=StudentPackages.createPackageFromTemplate('custom',{label,billingCycle,quotas});
  }else{
   pkg=StudentPackages.createPackageFromTemplate(tpl);
  }
  editingStudentPackages.push(pkg);
  for(const prog of ['eip','ot','speech']){if((pkg.quotas[prog]||0)>0){const cb=document.querySelector(`#student-form input[name="programs"][value="${prog}"]`);if(cb)cb.checked=true;}}
  refreshStudentPackageFieldset();
  notify('Pakej ditambah. Tekan Simpan perubahan untuk mengesahkan.');
 }
 if(b.dataset.pkgToggle&&typeof StudentPackages!=='undefined'){
  const p=editingStudentPackages.find(x=>x.id===b.dataset.pkgToggle);
  if(p){if(p.status==='stopped'){p.status='active';p.stoppedMonth=null;}else{p.status='stopped';p.stoppedMonth=StudentPackages.currentMonthMY();}refreshStudentPackageFieldset();}
 }
 if(b.dataset.pkgApproveReset&&typeof StudentPackages!=='undefined'){
  if(typeof currentUser==='undefined'||currentUser?.role!=='admin'){notify('Hanya Admin boleh meluluskan reset baki.');return}
  const p=editingStudentPackages.find(x=>x.id===b.dataset.pkgApproveReset);
  if(p&&StudentPackages.approveCarryoverReset(p,StudentPackages.currentMonthMY(),currentUser?.name||'Admin')){
   refreshStudentPackageFieldset();
   notify('Reset baki diluluskan. Tekan Simpan perubahan untuk mengesahkan.');
  }
 }
 if(b.dataset.approveStudentReset&&typeof StudentPackages!=='undefined'){
  if(typeof currentUser==='undefined'||currentUser?.role!=='admin'){notify('Hanya Admin boleh meluluskan reset baki.');return}
  const sid=b.dataset.approveStudentReset;
  const ym=StudentPackages.currentMonthMY();
  const prev=structuredClone(data.studentProfiles);
  const st=(data.studentProfiles||[]).find(x=>x.id===sid);
  if(st){
   const due=StudentPackages.getStudentBalanceSummary(st,ym).resetDuePackages;
   due.forEach(p=>StudentPackages.approveCarryoverReset(p,ym,currentUser?.name||'Admin'));
   b.disabled=true;
   if(!(await save())){data.studentProfiles=prev;b.disabled=false;notify('Gagal menyimpan kelulusan reset baki.');return}
   studentDirectory();
   notify(`Reset baki carry forward untuk ${st.name} telah diluluskan.`);
  }
 }
 if(b.id==='btn-approve-all-carryover-reset'&&typeof StudentPackages!=='undefined'){
  if(typeof currentUser==='undefined'||currentUser?.role!=='admin'){notify('Hanya Admin boleh meluluskan reset baki.');return}
  const ym=StudentPackages.currentMonthMY();
  const prev=structuredClone(data.studentProfiles);
  let count=0;
  for(const st of (data.studentProfiles||[])){
   const due=StudentPackages.getStudentBalanceSummary(st,ym).resetDuePackages;
   if(due.length){due.forEach(p=>StudentPackages.approveCarryoverReset(p,ym,currentUser?.name||'Admin'));count++;}
  }
  if(!count)return;
  b.disabled=true;
  if(!(await save())){data.studentProfiles=prev;b.disabled=false;notify('Gagal menyimpan kelulusan reset baki.');return}
  studentDirectory();
  notify(`Reset baki carry forward untuk ${count} pelajar telah diluluskan.`);
 }
 if(b.dataset.pkgRemove){
  editingStudentPackages=editingStudentPackages.filter(x=>x.id!==b.dataset.pkgRemove);
  refreshStudentPackageFieldset();
 }
});
document.addEventListener('submit',async e=>{if(e.target.id!=='student-form')return;e.preventDefault();const f=new FormData(e.target),profile=Object.fromEntries(studentFields.map(([key])=>[key,String(f.get(key)||'').trim()])),profiles=studentRoster(),error=validateStudentProfile(profile,profiles,editingStudentId);if(error){document.querySelector('#student-form-error').textContent=error;return}const previous=data.studentProfiles;const id=editingStudentId||'student-'+crypto.randomUUID();data.studentProfiles=upsertStudentProfile(profiles,{...profile,id,programs:f.getAll('programs'),packages:editingStudentPackages,sessionLedger:editingStudentLedger},editingStudentId);if(!(await save())){data.studentProfiles=previous;document.querySelector('#student-form-error').textContent='Profil tidak dapat disimpan. Jangan tutup borang; sila cuba lagi.';return}dialog.close();studentQuery='';studentDirectory();notify(editingStudentId?'Maklumat pelajar dikemas kini.':'Pelajar ditambah dan tersedia dalam pilihan jadual.');});
