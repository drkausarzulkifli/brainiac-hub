// Brainiac Hub — Leave Management, Medical Claims & Payroll Modules
// Permanent Staff: Admin & Teachers (Therapists excluded)

let myLeaveData={balance:null,leaves:[]};
let adminLeaveData={leaves:[],balances:[],users:[]};
let leaveActiveTab='my_leaves';

let myClaimData={allowance:null,claims:[]};
let adminClaimData={claims:[],allowances:[],users:[]};
let claimActiveTab='my_claims';

let adminPayrollDataState={users:[],profiles:[],runs:[],payslips:[],approvedClaims:[],settings:null};
let myPayslipsData=[];
let payrollActiveTab='runs';
let selectedPayrollMonth='';

function formatRM(num){
  const n=Number(num)||0;
  return 'RM '+n.toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2});
}

function formatMyMonthYear(ym){
  if(!ym)return '';
  const parts=ym.split('-');
  if(parts.length!==2)return ym;
  const mIndex=parseInt(parts[1],10)-1;
  const mName=(typeof myMonths!=='undefined'&&myMonths[mIndex])?myMonths[mIndex]:parts[1];
  return `${mName} ${parts[0]}`;
}

let _activeLightboxBlobUrl=null;

function isPdfAttachment(src,fileName=''){
  return /^data:application\/pdf/i.test(String(src||''))||/\.pdf$/i.test(String(fileName||'').trim());
}

function validateAttachmentFile(file){
  if(!file)return '';
  const mime=(file.type||'').toLowerCase();
  const name=(file.name||'').toLowerCase();
  const isPdf=mime==='application/pdf'||/\.pdf$/.test(name);
  const isImg=mime.startsWith('image/')||/\.(jpe?g|png|webp|gif|heic|heif)$/.test(name);
  if(!isPdf&&!isImg)throw new Error('Format fail tidak disokong. Sila pilih foto (JPG/PNG) atau dokumen PDF sahaja.');
  if(isPdf&&file.size>6*1024*1024)throw new Error('Saiz dokumen PDF terlalu besar (maksimum 6 MB).');
  if(isImg&&file.size>15*1024*1024)throw new Error('Saiz foto terlalu besar (maksimum 15 MB).');
  return isPdf?'pdf':'image';
}

function fileToBase64(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=err=>reject(err);
    reader.onload=()=>{
      let raw=String(reader.result||'');
      const isPdf=file.type==='application/pdf'||/\.pdf$/i.test(file.name||'');
      if(isPdf){
        if(/^data:application\/octet-stream;base64,/i.test(raw)){
          raw=raw.replace(/^data:application\/octet-stream;base64,/i,'data:application/pdf;base64,');
        }
        resolve(raw);
        return;
      }
      if(!file.type||!file.type.startsWith('image/')){resolve(raw);return}
      const img=new Image();
      img.onerror=()=>resolve(raw);
      img.onload=()=>{
        try{
          const maxDim=1280;
          let w=img.width,h=img.height;
          if(w>maxDim||h>maxDim){
            if(w>h){h=Math.round(h*(maxDim/w));w=maxDim}
            else{w=Math.round(w*(maxDim/h));h=maxDim}
          }
          const canvas=document.createElement('canvas');
          canvas.width=w;canvas.height=h;
          const ctx=canvas.getContext('2d');
          ctx.fillStyle='#ffffff';
          ctx.fillRect(0,0,w,h);
          ctx.drawImage(img,0,0,w,h);
          resolve(canvas.toDataURL('image/jpeg',0.78));
        }catch{resolve(raw)}
      };
      img.src=raw;
    };
    reader.readAsDataURL(file);
  });
}

function dataUriToBlobUrl(dataUrl){
  try{
    if(typeof URL==='undefined'||typeof URL.createObjectURL!=='function'||typeof atob!=='function')return dataUrl;
    const m=String(dataUrl||'').match(/^data:([^;]+);base64,(.+)$/s);
    if(!m)return dataUrl;
    const mime=m[1];
    const bin=atob(m[2]);
    const bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    if(_activeLightboxBlobUrl){
      try{URL.revokeObjectURL(_activeLightboxBlobUrl)}catch{}
    }
    _activeLightboxBlobUrl=URL.createObjectURL(new Blob([bytes],{type:mime}));
    return _activeLightboxBlobUrl;
  }catch{
    return dataUrl;
  }
}

function buildSafeDownloadName(title,src,fileName=''){
  const cleanName=String(fileName||'').trim();
  const baseSource=cleanName?cleanName.replace(/\.[^.]+$/,''):String(title||'dokumen');
  const safeBase=baseSource.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'')||'dokumen';
  if(isPdfAttachment(src,cleanName))return `${safeBase}.pdf`;
  const m=String(src||'').match(/^data:image\/([a-z0-9.+-]+);/i);
  const ext=m?({jpeg:'jpg',png:'png',webp:'webp',gif:'gif'}[m[1].toLowerCase()]||'jpg'):'jpg';
  return `${safeBase}.${ext}`;
}

function showImageLightbox(title,src,fileName=''){
  const isPdf=isPdfAttachment(src,fileName);
  const dlName=buildSafeDownloadName(title,src,fileName);
  if(isPdf){
    const viewUrl=dataUriToBlobUrl(src);
    open(title,`
      <div style="text-align:center;padding:8px 0">
        ${fileName?`<p style="font-size:12px;color:var(--muted);margin:0 0 10px">Fail PDF: <b>${esc(fileName)}</b></p>`:''}
        <object data="${esc(viewUrl)}" type="application/pdf" style="width:100%;height:65vh;border:1px solid var(--line);border-radius:8px;background:#fff">
          <iframe src="${esc(viewUrl)}" title="${esc(title)}" style="width:100%;height:65vh;border:none;border-radius:8px"></iframe>
        </object>
        <div style="margin-top:14px;display:flex;justify-content:center;gap:10px;flex-wrap:wrap">
          <a href="${esc(viewUrl)}" target="_blank" rel="noopener" class="secondary button" style="display:inline-flex;align-items:center;gap:6px;text-decoration:none;padding:8px 16px">
            ${icon('clipboard')} Buka PDF di Tab Baharu
          </a>
          <a href="${esc(viewUrl)}" download="${esc(dlName)}" class="primary button" style="display:inline-flex;align-items:center;gap:6px;text-decoration:none;padding:8px 18px">
            ${icon('clipboard')} Muat Turun PDF
          </a>
        </div>
      </div>
    `);
    return;
  }
  open(title,`
    <div style="text-align:center;padding:10px 0">
      <img src="${esc(src)}" alt="${esc(title)}" style="max-width:100%;max-height:75vh;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.15)">
      <div style="margin-top:14px">
        <a href="${esc(src)}" download="${esc(dlName)}" class="primary button" style="display:inline-flex;align-items:center;gap:6px;text-decoration:none;padding:8px 18px">
          ${icon('clipboard')} Muat Turun Dokumen
        </a>
      </div>
    </div>
  `);
}

function downloadCsvFile(filename,headers,rows){
  const cell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const csvContent='\uFEFF'+[headers.map(cell).join(','),...rows.map(r=>r.map(cell).join(','))].join('\r\n');
  const blob=new Blob([csvContent],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download=filename;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function downloadExcelFile(filename,sheetName,docTitle,metaItems,headers,rows){
  const metaHtml=metaItems.map(m=>`<td style="padding:6px 12px"><strong>${esc(m[0])}:</strong> ${esc(m[1])}</td>`).join('');
  const thHtml=headers.map(h=>`<th>${esc(h)}</th>`).join('');
  const trHtml=rows.map((r,i)=>{
    const bg=i%2===0?'#ffffff':'#f9fbfc';
    return `<tr style="background:${bg}">${r.map(c=>`<td style="border:1px solid #d5dde0;padding:8px">${esc(c??'')}</td>`).join('')}</tr>`;
  }).join('');
  const htmlDoc=`<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><style>body{font-family:'Segoe UI',Arial,sans-serif;font-size:12px;color:#1d3339}table{border-collapse:collapse;width:100%}th{background:#00203f;color:#ffffff;border:1px solid #001a33;padding:10px 8px;font-size:11px}</style></head><body><h2 style="color:#00203f;margin-bottom:4px">BERUNTUNG BRAINIAC — ${esc(docTitle)}</h2><p style="margin:2px 0 12px;color:#62757a">Pusat Terapi Perkembangan Kanak-Kanak · No. SSM: 202503030392 (003694359-M)</p><table style="margin-bottom:14px;background:#f0f7f5;border:1px solid #cce3dc"><tr>${metaHtml}</tr></table><table><thead><tr>${thHtml}</tr></thead><tbody>${trHtml}</tbody></table></body></html>`;
  const blob=new Blob([htmlDoc],{type:'application/vnd.ms-excel;charset=utf-8;'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download=filename;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

async function generateTablePdfReport(filename,titleBM,titleEN,summaryText,cols,rowsData){
  const [fonts,logo]=await Promise.all([loadProgressFonts(),loadBrandLogo()]);
  const PDF=window.jspdf.jsPDF;
  const doc=new PDF({orientation:'landscape',unit:'mm',format:'a4',compress:true});
  doc.addFileToVFS('NotoSans-Regular.ttf',fonts.regular);
  doc.addFont('NotoSans-Regular.ttf','NotoSans','normal');
  doc.addFileToVFS('NotoSans-Bold.ttf',fonts.bold);
  doc.addFont('NotoSans-Bold.ttf','NotoSans','bold');
  doc.setFont('NotoSans','normal');

  const pageW=297,pageH=210,margin=15;
  let y=15;

  function renderHeader(){
    if(logo){
      const info=doc.getImageProperties(logo);
      const w=45,h=w*info.height/info.width;
      doc.addImage(logo,'PNG',margin,y,w,h);
    }else{
      doc.setFont('NotoSans','bold');doc.setFontSize(14);doc.setTextColor(0,32,63);
      doc.text('BERUNTUNG BRAINIAC',margin,y+6);
    }
    doc.setFont('NotoSans','bold');doc.setFontSize(14);doc.setTextColor(0,32,63);
    doc.text(titleBM,pageW-margin,y+5,{align:'right'});
    doc.setFont('NotoSans','normal');doc.setFontSize(9);doc.setTextColor(90,105,120);
    doc.text(titleEN,pageW-margin,y+10,{align:'right'});
    doc.setFontSize(8);
    doc.text('Beruntung Brainiac Enterprise · SSM: 202503030392 (003694359-M)',pageW-margin,y+15,{align:'right'});
    doc.setDrawColor(255,210,0);doc.setLineWidth(1);
    doc.line(margin,y+20,pageW-margin,y+20);doc.setLineWidth(.2);
  }

  function drawHeaderRow(){
    doc.setFillColor(0,32,63);
    doc.rect(margin,y,pageW-margin*2,8,'F');
    doc.setFont('NotoSans','bold');doc.setFontSize(8);doc.setTextColor(255,255,255);
    let curX=margin;
    cols.forEach(c=>{
      const tx=c.align==='center'?curX+c.w/2:c.align==='right'?curX+c.w-2:curX+2;
      doc.text(c.title,tx,y+5.5,{align:c.align});
      curX+=c.w;
    });
    y+=8;
  }

  renderHeader();y+=26;
  doc.setFillColor(240,247,245);
  doc.roundedRect(margin,y,pageW-margin*2,11,2,2,'F');
  doc.setFont('NotoSans','normal');doc.setFontSize(8.5);doc.setTextColor(0,32,63);
  doc.text(summaryText,margin+6,y+7);
  doc.text(`Tarikh Cetakan: ${formatMyDate(getTodayMyStr())}`,pageW-margin-6,y+7,{align:'right'});
  y+=16;

  drawHeaderRow();
  doc.setFont('NotoSans','normal');doc.setFontSize(8);
  const rowH=7;

  rowsData.forEach((vals,i)=>{
    if(y+rowH>pageH-22){
      doc.addPage();y=15;renderHeader();y+=26;drawHeaderRow();
      doc.setFont('NotoSans','normal');doc.setFontSize(8);
    }
    if(i%2===1){doc.setFillColor(248,250,251);doc.rect(margin,y,pageW-margin*2,rowH,'F')}
    doc.setDrawColor(230,235,238);doc.line(margin,y+rowH,pageW-margin,y+rowH);
    doc.setTextColor(29,51,57);
    let curX=margin;
    cols.forEach((c,idx)=>{
      const val=String(vals[idx]??'');
      const tx=c.align==='center'?curX+c.w/2:c.align==='right'?curX+c.w-2:curX+2;
      doc.text(doc.splitTextToSize(val,c.w-3)[0]||'',tx,y+4.8,{align:c.align});
      curX+=c.w;
    });
    y+=rowH;
  });

  const totalPages=doc.getNumberOfPages();
  for(let p=1;p<=totalPages;p++){
    doc.setPage(p);doc.setFont('NotoSans','normal');doc.setFontSize(7);doc.setTextColor(120,135,145);
    doc.text('Beruntung Brainiac Enterprise · SSM 202503030392 · DOKUMEN SULIT',margin,pageH-8);
    doc.text(`Muka surat ${p} / ${totalPages}`,pageW-margin,pageH-8,{align:'right'});
  }
  doc.save(filename);
}

// ==========================================
// 1. LEAVE MANAGEMENT WORKSPACE
// ==========================================
async function leavesWorkspace(){
  if(currentUser?.role==='therapist'){
    notify('Pengurusan Cuti hanya untuk staf tetap (Guru & Admin).');
    location.hash='dashboard';
    return;
  }

  content.innerHTML=`<div class="auth-loading" role="status">Memuatkan maklumat cuti…</div>`;
  const isAdm=currentUser?.role==='admin';

  try{
    const r=await api('my_leaves');
    myLeaveData=r;
    if(isAdm){
      const admR=await api('admin_leaves');
      adminLeaveData=admR;
    }
  }catch(err){
    notify('Ralat memuatkan cuti: '+err.message);
  }

  const subNav=`
    <div class="hr-subtabs">
      <button class="hr-tab-btn ${leaveActiveTab==='my_leaves'?'active':''}" id="leave-tab-my" type="button">
        ${icon('calendar')} Cuti Saya
      </button>
      ${isAdm?`
        <button class="hr-tab-btn ${leaveActiveTab==='admin_leaves'?'active':''}" id="leave-tab-admin" type="button">
          ${icon('clipboard')} Kelulusan & Laporan Cuti/MC (${adminLeaveData.leaves.filter(l=>l.status==='Pending').length})
        </button>
        <button class="hr-tab-btn ${leaveActiveTab==='admin_quota'?'active':''}" id="leave-tab-quota" type="button">
          ${icon('users')} Kuota & Baki Cuti Staf
        </button>
      `:''}
    </div>
  `;

  if(leaveActiveTab==='admin_leaves' && isAdm){
    content.innerHTML=subNav+renderAdminLeavesSection();
  }else if(leaveActiveTab==='admin_quota' && isAdm){
    content.innerHTML=subNav+renderAdminQuotaSection();
  }else{
    content.innerHTML=subNav+renderMyLeavesSection();
  }
}

function renderMyLeavesSection(){
  const b=myLeaveData.balance||{
    annual_total:12,annual_used:0,annual_carry_forward:0,
    medical_total:14,medical_used:0,
    hospitalisation_total:60,hospitalisation_used:0,
    maternity_total:98,maternity_used:0
  };

  const annTotal=Number(b.annual_total)+Number(b.annual_carry_forward);
  const annRem=Math.max(0,annTotal-Number(b.annual_used));
  const medRem=Math.max(0,Number(b.medical_total)-Number(b.medical_used));
  const hospRem=Math.max(0,Number(b.hospitalisation_total)-Number(b.hospitalisation_used));
  const matRem=Math.max(0,Number(b.maternity_total)-Number(b.maternity_used));

  const rows=myLeaveData.leaves.map((l,i)=>{
    const stBadge=l.status==='Approved'?'<span class="status-chip approved">✓ Diluluskan</span>':l.status==='Rejected'?'<span class="status-chip rejected">✕ Ditolak</span>':'<span class="status-chip pending">Menunggu Semakan</span>';
    const typeLabel={annual:'Cuti Tahunan',medical:'Cuti Sakit (MC)',hospitalisation:'Hospitalisasi',maternity:'Cuti Bersalin'}[l.leave_type]||l.leave_type;
    const attachLbl=l.leave_type==='medical'?'Lihat MC':(l.leave_type==='hospitalisation'?'Lihat Surat Wad':'Lihat Dokumen');
    const attachBtn=l.attachment_url?`<button class="secondary mini-btn" type="button" data-view-mc="${esc(l.id)}">${icon('clipboard')} ${attachLbl}</button>`:'-';
    return `
      <tr>
        <td>${i+1}</td>
        <td><b>${formatMyDate(l.created_at)}</b></td>
        <td><b>${typeLabel}</b></td>
        <td>${formatMyDate(l.start_date)} – ${formatMyDate(l.end_date)}</td>
        <td><b>${l.days_count} hari</b></td>
        <td>${esc(l.reason)}</td>
        <td>${attachBtn}</td>
        <td>${stBadge}</td>
        <td><small>${esc(l.admin_notes||'-')}</small></td>
      </tr>
    `;
  }).join('');

  return `
    <div class="hr-hero-stats">
      <div class="hr-stat-card">
        <div class="hr-stat-label">Cuti Tahunan ${icon('calendar')}</div>
        <div class="hr-stat-num">${annRem} <small style="font-size:14px;color:var(--muted)">/ ${annTotal} hari</small></div>
        <div class="hr-stat-sub">${b.annual_carry_forward>0?`Termasuk ${b.annual_carry_forward} hari bawa ke hadapan`:'Kelayakan tahunan staf tetap'}</div>
      </div>
      <div class="hr-stat-card">
        <div class="hr-stat-label">Cuti Sakit (MC) ${icon('heart')}</div>
        <div class="hr-stat-num">${medRem} <small style="font-size:14px;color:var(--muted)">/ ${b.medical_total} hari</small></div>
        <div class="hr-stat-sub">Wajib lampirkan sijil MC klinik</div>
      </div>
      <div class="hr-stat-card">
        <div class="hr-stat-label">Hospitalisasi ${icon('building')}</div>
        <div class="hr-stat-num">${hospRem} <small style="font-size:14px;color:var(--muted)">/ ${b.hospitalisation_total} hari</small></div>
        <div class="hr-stat-sub">Wajib surat wad / MC hospital</div>
      </div>
      <div class="hr-stat-card">
        <div class="hr-stat-label">Cuti Bersalin ${icon('users')}</div>
        <div class="hr-stat-num">${matRem} <small style="font-size:14px;color:var(--muted)">/ ${b.maternity_total} hari</small></div>
        <div class="hr-stat-sub">Kelayakan bersalin</div>
      </div>
    </div>

    <div class="att-actions-bar" style="margin-bottom:16px">
      <div></div>
      <button class="primary" id="btn-apply-leave" type="button">${icon('plus')} Mohon Cuti Baharu</button>
    </div>

    <section class="panel">
      <div class="panel-head">
        <div>
          <h2>Sejarah Permohonan Cuti Saya</h2>
          <p>Rekod permohonan cuti dan status kelulusan pihak pentadbir.</p>
        </div>
      </div>
      <div class="att-table-wrap">
        <table class="att-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Tarikh Mohon</th>
              <th>Jenis Cuti</th>
              <th>Tempoh Cuti</th>
              <th>Bil. Hari</th>
              <th>Sebab Cuti</th>
              <th>Dokumen / MC</th>
              <th>Status</th>
              <th>Catatan Admin</th>
            </tr>
          </thead>
          <tbody>
            ${rows||'<tr><td colspan="9" class="empty">Belum ada permohonan cuti. Klik butang "Mohon Cuti Baharu" untuk memohon.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderAdminLeavesSection(){
  const pendingCount=adminLeaveData.leaves.filter(l=>l.status==='Pending').length;
  const rows=adminLeaveData.leaves.map((l,i)=>{
    const stBadge=l.status==='Approved'?'<span class="status-chip approved">✓ Diluluskan</span>':l.status==='Rejected'?'<span class="status-chip rejected">✕ Ditolak</span>':'<span class="status-chip pending">Menunggu Semakan</span>';
    const typeLabel={annual:'Cuti Tahunan',medical:'Cuti Sakit (MC)',hospitalisation:'Hospitalisasi',maternity:'Cuti Bersalin'}[l.leave_type]||l.leave_type;
    const attachLbl=l.leave_type==='medical'?'Lihat MC':(l.leave_type==='hospitalisation'?'Lihat Surat Wad':'Lihat Dokumen');
    const attachBtn=l.attachment_url?`<button class="secondary mini-btn" type="button" data-view-mc="${esc(l.id)}">${icon('clipboard')} ${attachLbl}</button>`:'-';
    
    let actions='-';
    if(l.status==='Pending'){
      actions=`
        <div style="display:flex;gap:6px">
          <button class="primary mini-btn" type="button" style="background:#0d6955" data-leave-action="Approved" data-leave-id="${esc(l.id)}">Luluskan</button>
          <button class="secondary mini-btn" type="button" style="color:var(--red);border-color:#f5c2c2" data-leave-action="Rejected" data-leave-id="${esc(l.id)}">Tolak</button>
        </div>
      `;
    }

    return `
      <tr>
        <td>${i+1}</td>
        <td><b>${esc(l.user_name)}</b></td>
        <td><b>${typeLabel}</b></td>
        <td>${formatMyDate(l.start_date)} – ${formatMyDate(l.end_date)}</td>
        <td><b>${l.days_count} hari</b></td>
        <td>${esc(l.reason)}</td>
        <td>${attachBtn}</td>
        <td>${stBadge}</td>
        <td>${actions}</td>
      </tr>
    `;
  }).join('');

  return `
    <div class="att-actions-bar" style="margin-bottom:16px">
      <div class="att-export-group">
        <button class="export-btn csv" id="btn-export-leaves-csv" type="button">${icon('clipboard')} Eksport CSV Cuti & MC</button>
        <button class="export-btn excel" id="btn-export-leaves-excel" type="button">${icon('chart')} Eksport Excel Cuti & MC</button>
        <button class="export-btn pdf" id="btn-export-leaves-pdf" type="button">${icon('book')} Jana Laporan PDF Cuti & MC</button>
      </div>
      <div><span class="mini-tag">${pendingCount} menunggu kelulusan</span></div>
    </div>
    <section class="panel">
      <div class="panel-head">
        <div>
          <h2>Senarai Permohonan Cuti & MC Staf (${adminLeaveData.leaves.length} rekod)</h2>
          <p>Semak, luluskan permohonan cuti dan muat turun laporan cuti/MC kakitangan Beruntung Brainiac.</p>
        </div>
      </div>
      <div class="att-table-wrap">
        <table class="att-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Nama Staf</th>
              <th>Jenis Cuti</th>
              <th>Tempoh Cuti</th>
              <th>Bil. Hari</th>
              <th>Sebab Permohonan</th>
              <th>Dokumen / MC</th>
              <th>Status</th>
              <th>Tindakan Pentadbir</th>
            </tr>
          </thead>
          <tbody>
            ${rows||'<tr><td colspan="9" class="empty">Tiada rekod permohonan cuti staf.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function exportLeavesReport(format){
  const list=adminLeaveData.leaves||[];
  if(!list.length){notify('Tiada rekod cuti untuk dieksport.');return}
  const typeMap={annual:'Cuti Tahunan',medical:'Cuti Sakit (MC)',hospitalisation:'Hospitalisasi',maternity:'Cuti Bersalin'};
  const headers=['Bil','Tarikh Mohon','Nama Staf','Jenis Cuti','Tarikh Mula','Tarikh Akhir','Bil. Hari','Sebab','Lampiran MC','Status','Catatan Admin'];
  const rows=list.map((l,i)=>[
    i+1,
    formatMyDate(l.created_at),
    l.user_name,
    typeMap[l.leave_type]||l.leave_type,
    formatMyDate(l.start_date),
    formatMyDate(l.end_date),
    `${l.days_count} hari`,
    l.reason||'-',
    l.attachment_url?'Ada Sijil MC':'Tiada',
    l.status==='Approved'?'Diluluskan':l.status==='Rejected'?'Ditolak':'Menunggu',
    l.admin_notes||'-'
  ]);
  const dt=getTodayMyStr();
  if(format==='csv'){
    downloadCsvFile(`laporan-cuti-mc-brainiac-${dt}.csv`,headers,rows);
    notify('Fail CSV Cuti & MC berjaya dimuat turun.');
  }else if(format==='excel'){
    downloadExcelFile(`laporan-cuti-mc-brainiac-${dt}.xls`,'Cuti & MC','LAPORAN CUTI & SIJIL SAKIT (MC) STAF',[['Jumlah Permohonan',list.length],['Diluluskan',list.filter(x=>x.status==='Approved').length],['Tarikh Dijana',formatMyDate(dt)]],headers,rows);
    notify('Fail Excel Cuti & MC berjaya dimuat turun.');
  }else if(format==='pdf'){
    const cols=[
      {title:'Bil',w:10,align:'center'},
      {title:'Tarikh',w:24,align:'left'},
      {title:'Nama Staf',w:48,align:'left'},
      {title:'Jenis Cuti',w:34,align:'left'},
      {title:'Tempoh Cuti',w:46,align:'center'},
      {title:'Hari',w:18,align:'center'},
      {title:'Sebab Permohonan',w:47,align:'left'},
      {title:'Sijil MC',w:20,align:'center'},
      {title:'Status',w:20,align:'center'}
    ];
    const pdfRows=list.map((l,i)=>[
      i+1,
      formatMyDate(l.created_at),
      l.user_name,
      typeMap[l.leave_type]||l.leave_type,
      `${formatMyDate(l.start_date)} - ${formatMyDate(l.end_date)}`,
      `${l.days_count}`,
      l.reason||'-',
      l.attachment_url?'Ada':'-',
      l.status==='Approved'?'Lulus':l.status==='Rejected'?'Ditolak':'Menunggu'
    ]);
    generateTablePdfReport(`laporan-cuti-mc-brainiac-${dt}.pdf`,'LAPORAN CUTI & SIJIL SAKIT (MC) KAKITANGAN','STAFF LEAVE & MEDICAL CERTIFICATE REPORT',`Jumlah Rekod: ${list.length} permohonan · Diluluskan: ${list.filter(x=>x.status==='Approved').length}`,cols,pdfRows).then(()=>notify('Laporan PDF Cuti & MC berjaya dijana.')).catch(e=>notify('Gagal menjana PDF: '+e.message));
  }
}

function renderAdminQuotaSection(){
  const rows=adminLeaveData.balances.map((b,i)=>{
    const annTotal=Number(b.annual_total)+Number(b.annual_carry_forward);
    const annRem=Math.max(0,annTotal-Number(b.annual_used));
    const medRem=Math.max(0,Number(b.medical_total)-Number(b.medical_used));
    return `
      <tr>
        <td>${i+1}</td>
        <td><div class="person"><span class="avatar">${esc(b.user_name.split(' ').map(n=>n[0]).slice(0,2).join(''))}</span><div><b>${esc(b.user_name)}</b><small>${esc(demoRoles[b.user_role]||b.user_role)}</small></div></div></td>
        <td><b>${annRem}</b> / ${annTotal} hari <small style="display:block;color:var(--muted)">Guna: ${b.annual_used} | Carry: ${b.annual_carry_forward}</small></td>
        <td><b>${medRem}</b> / ${b.medical_total} hari <small style="display:block;color:var(--muted)">Guna: ${b.medical_used}</small></td>
        <td><b>${Math.max(0,Number(b.hospitalisation_total)-Number(b.hospitalisation_used))}</b> / ${b.hospitalisation_total} hari</td>
        <td><b>${Math.max(0,Number(b.maternity_total)-Number(b.maternity_used))}</b> / ${b.maternity_total} hari</td>
        <td>
          <button class="secondary mini-btn" type="button" data-edit-quota="${esc(b.user_id)}">${icon('clipboard')} Ubah Kuota</button>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="att-actions-bar" style="margin-bottom:16px">
      <div><p style="margin:0;font-size:13px;color:var(--muted)">Tahun Semasa: <strong>${new Date().getFullYear()}</strong>. Baki cuti tahunan yang tidak digunakan dibawa ke tahun hadapan secara automatik (sehingga had maksimum carry forward).</p></div>
      <button class="primary" id="btn-add-staff-quota" type="button">${icon('plus')} Laras Kuota Staf</button>
    </div>
    <section class="panel">
      <div class="panel-head">
        <div>
          <h2>Ringkasan Kuota & Baki Cuti Staf</h2>
          <p>Kawal had cuti tahunan, cuti sakit, hospitalisasi, dan kelayakan bawa ke hadapan (carry forward).</p>
        </div>
      </div>
      <div class="att-table-wrap">
        <table class="att-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Nama Staf</th>
              <th>Baki Cuti Tahunan</th>
              <th>Baki Cuti Sakit (MC)</th>
              <th>Baki Hospitalisasi</th>
              <th>Baki Cuti Bersalin</th>
              <th>Tindakan</th>
            </tr>
          </thead>
          <tbody>
            ${rows||'<tr><td colspan="7" class="empty">Tiada rekod kuota cuti staf.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function openApplyLeaveDialog(){
  const today=getTodayMyStr();
  open('Borang Permohonan Cuti',`
    <form id="apply-leave-form">
      <label class="field">Jenis Cuti
        <select name="leave_type" id="apply-leave-type" required>
          <option value="annual">Cuti Tahunan (Annual Leave)</option>
          <option value="medical">Cuti Sakit / MC (Wajib Lampiran MC)</option>
          <option value="hospitalisation">Cuti Hospitalisasi (Wajib Surat Hospital / MC)</option>
          <option value="maternity">Cuti Bersalin (Maternity Leave)</option>
        </select>
      </label>
      <div class="form-grid">
        <label class="field">Tarikh Mula Cuti
          <input type="date" name="start_date" id="apply-leave-start" required value="${today}">
        </label>
        <label class="field">Tarikh Akhir Cuti
          <input type="date" name="end_date" id="apply-leave-end" required value="${today}">
        </label>
      </div>
      <label class="field">Bilangan Hari Cuti
        <input type="number" name="days_count" id="apply-leave-days" step="0.5" min="0.5" max="98" value="1" required>
      </label>
      <label class="field">Sebab Permohonan Cuti <span style="color:var(--red)">*</span>
        <textarea name="reason" rows="2" maxlength="300" required placeholder="Nyatakan sebab bercuti atau urusan..."></textarea>
      </label>

      <!-- Leave Attachment Box (always visible; mandatory for medical & hospitalisation) -->
      <div id="mc-upload-container" style="display:block;margin-top:10px;padding:14px;border:1px dashed var(--teal);border-radius:8px;background:var(--soft)">
        <label class="field" style="margin:0">
          <strong id="mc-upload-title" style="color:var(--teal)">${icon('clipboard')} Muat Naik Foto / Dokumen Sokongan <small style="color:var(--muted);font-weight:400">(Pilihan)</small></strong>
          <p id="mc-upload-hint" style="font-size:11px;color:var(--muted);margin:4px 0 8px">Boleh muat naik foto (JPG/PNG) atau dokumen PDF (maks 6 MB).</p>
          <input type="file" id="mc-file-input" accept="image/*,application/pdf,.pdf">
        </label>
        <div id="mc-preview-box" class="attachment-preview-box" style="display:none">
          <img id="mc-preview-img" class="attachment-thumb" src="" alt="Pratonton Dokumen" style="display:none">
          <div id="mc-preview-pdf-badge" class="attachment-thumb" style="display:none;align-items:center;justify-content:center;background:#fdeeee;color:#a64545;font-weight:800;font-size:12px">PDF</div>
          <div class="attachment-info" style="flex:1">
            <b id="mc-file-name">dokumen</b>
            <span id="mc-file-status" style="display:block;color:var(--teal);margin-top:2px">✓ Dokumen sedia dimuat naik</span>
          </div>
          <button type="button" id="mc-clear-file" class="secondary mini-btn" style="color:var(--red)">Buang</button>
        </div>
      </div>

      <div style="margin-top:12px;padding:10px 12px;border-radius:8px;background:#fff8eb;border:1px solid #f0d7a7;font-size:11.5px;color:#7a5111">
        <strong>Kelulusan Pentadbir Diperlukan:</strong> Semua permohonan cuti (termasuk Cuti Sakit / MC &amp; Hospitalisasi) akan berstatus <b>Menunggu Kelulusan</b> sehingga diluluskan oleh Pentadbir (Admin) sebelum baki cuti ditolak.
      </div>

      <p id="apply-leave-error" role="alert" style="color:var(--red);font-size:12px;margin:10px 0 0"></p>
      <div class="dialog-actions">
        <button class="secondary" type="button" data-cancel>Batal</button>
        <button class="primary" type="submit">${icon('check')} Hantar Permohonan</button>
      </div>
    </form>
  `);

  const typeSel=document.querySelector('#apply-leave-type');
  const titleEl=document.querySelector('#mc-upload-title');
  const hintEl=document.querySelector('#mc-upload-hint');
  const fileIn=document.querySelector('#mc-file-input');
  const prevBox=document.querySelector('#mc-preview-box');
  const prevImg=document.querySelector('#mc-preview-img');
  const prevPdf=document.querySelector('#mc-preview-pdf-badge');
  const fileNameEl=document.querySelector('#mc-file-name');
  const fileStatEl=document.querySelector('#mc-file-status');
  const clearBtn=document.querySelector('#mc-clear-file');
  const errEl=document.querySelector('#apply-leave-error');
  const startIn=document.querySelector('#apply-leave-start');
  const endIn=document.querySelector('#apply-leave-end');
  const daysIn=document.querySelector('#apply-leave-days');

  function updateLeaveAttachmentUI(leaveType){
    const reqMed=leaveType==='medical';
    const reqHosp=leaveType==='hospitalisation';
    fileIn.required=reqMed||reqHosp;
    if(reqMed){
      titleEl.innerHTML=`${icon('heart')} Muat Naik Foto / PDF Sijil Cuti Sakit (MC) <span style="color:var(--red)">*</span>`;
      hintEl.textContent='Wajib untuk Cuti Sakit (MC). Ambil gambar MC atau muat naik foto (JPG/PNG) / dokumen PDF (maks 6 MB).';
    }else if(reqHosp){
      titleEl.innerHTML=`${icon('building')} Muat Naik Foto / PDF Surat Hospital / MC <span style="color:var(--red)">*</span>`;
      hintEl.textContent='Wajib untuk Cuti Hospitalisasi. Muat naik surat kemasukan wad, discharge summary atau MC hospital dalam format foto atau PDF (maks 6 MB).';
    }else{
      titleEl.innerHTML=`${icon('clipboard')} Muat Naik Foto / Dokumen Sokongan <small style="color:var(--muted);font-weight:400">(Pilihan)</small>`;
      hintEl.textContent='Pilihan untuk Cuti Tahunan / Bersalin — boleh muat naik foto atau fail PDF sokongan jika berkaitan (maks 6 MB).';
    }
  }

  updateLeaveAttachmentUI(typeSel.value);
  typeSel.addEventListener('change',()=>updateLeaveAttachmentUI(typeSel.value));

  function autoCalcDays(){
    if(startIn.value && endIn.value){
      const d1=new Date(startIn.value);
      const d2=new Date(endIn.value);
      if(d2>=d1){
        const diff=Math.round((d2-d1)/(1000*60*60*24))+1;
        daysIn.value=diff;
      }
    }
  }
  startIn.addEventListener('change',()=>{
    if(!endIn.value||endIn.value<startIn.value)endIn.value=startIn.value;
    autoCalcDays();
  });
  endIn.addEventListener('change',autoCalcDays);

  function resetAttachmentPreview(){
    fileIn.value='';
    prevImg.src='';
    prevImg.style.display='none';
    prevPdf.style.display='none';
    prevBox.style.display='none';
  }

  clearBtn.addEventListener('click',()=>{
    if(errEl)errEl.textContent='';
    resetAttachmentPreview();
  });

  fileIn.addEventListener('change',async e=>{
    if(errEl)errEl.textContent='';
    const file=e.target.files?.[0];
    if(!file){resetAttachmentPreview();return;}
    try{
      const kind=validateAttachmentFile(file);
      const base64=await fileToBase64(file);
      if(base64.length>9500000)throw new Error('Saiz fail selepas diproses terlalu besar. Sila pilih fail bawah 6 MB.');
      if(kind==='pdf'){
        prevImg.src='';
        prevImg.style.display='none';
        prevPdf.style.display='flex';
        fileStatEl.textContent='✓ Dokumen PDF sedia dimuat naik';
      }else{
        prevPdf.style.display='none';
        prevImg.src=base64;
        prevImg.style.display='block';
        fileStatEl.textContent='✓ Foto dimampatkan & sedia dimuat naik';
      }
      fileNameEl.textContent=file.name;
      prevBox.style.display='flex';
    }catch(err){
      resetAttachmentPreview();
      if(errEl)errEl.textContent=err.message||'Gagal membaca fail yang dipilih.';
    }
  });
}

function openEditQuotaDialog(userId=''){
  const users=adminLeaveData.users;
  const selectedId=userId||users[0]?.id||'';
  const existing=adminLeaveData.balances.find(b=>b.user_id===selectedId);
  const targetUser=users.find(u=>u.id===selectedId);
  const curYear=new Date().getFullYear();

  const b=existing||{
    annual_total:12,annual_carry_forward:0,carry_forward_max:5,
    medical_total:14,hospitalisation_total:60,maternity_total:98
  };

  open(userId?`Ubah Kuota Cuti — ${esc(targetUser?.name||'')}`:'Laras Kuota Cuti Staf',`
    <form id="admin-quota-form">
      <label class="field">Pilih Staf
        <select name="user_id" id="quota-user-select" required>
          ${users.map(u=>`<option value="${esc(u.id)}" ${u.id===selectedId?'selected':''}>${esc(u.name)} (${esc(demoRoles[u.role]||u.role)})</option>`).join('')}
        </select>
      </label>
      <label class="field">Tahun
        <input type="number" name="year" value="${curYear}" required>
      </label>
      <div class="form-grid">
        <label class="field">Had Cuti Tahunan (Hari)
          <input type="number" name="annual_total" id="q-ann" step="0.5" value="${b.annual_total}" required>
        </label>
        <label class="field">Bawa Ke Hadapan (Carry Forward)
          <input type="number" name="annual_carry_forward" id="q-carry" step="0.5" value="${b.annual_carry_forward}">
        </label>
      </div>
      <div class="form-grid">
        <label class="field">Had Maksimum Bawa Ke Hadapan
          <input type="number" name="carry_forward_max" id="q-max" step="0.5" value="${b.carry_forward_max||5}">
        </label>
        <label class="field">Had Cuti Sakit / MC (Hari)
          <input type="number" name="medical_total" id="q-med" step="0.5" value="${b.medical_total}" required>
        </label>
      </div>
      <div class="form-grid">
        <label class="field">Had Hospitalisasi (Hari)
          <input type="number" name="hospitalisation_total" id="q-hosp" step="0.5" value="${b.hospitalisation_total}" required>
        </label>
        <label class="field">Had Cuti Bersalin (Hari)
          <input type="number" name="maternity_total" id="q-mat" step="0.5" value="${b.maternity_total}" required>
        </label>
      </div>
      <p id="admin-quota-error" role="alert" style="color:var(--red);font-size:12px;margin:8px 0"></p>
      <div class="dialog-actions">
        <button class="secondary" type="button" data-cancel>Batal</button>
        <button class="primary" type="submit">${icon('check')} Simpan Kuota</button>
      </div>
    </form>
  `);

  document.querySelector('#quota-user-select')?.addEventListener('change',e=>{
    const bal=adminLeaveData.balances.find(x=>x.user_id===e.target.value);
    if(bal){
      document.querySelector('#q-ann').value=bal.annual_total;
      document.querySelector('#q-carry').value=bal.annual_carry_forward;
      document.querySelector('#q-max').value=bal.carry_forward_max||5;
      document.querySelector('#q-med').value=bal.medical_total;
      document.querySelector('#q-hosp').value=bal.hospitalisation_total;
      document.querySelector('#q-mat').value=bal.maternity_total;
    }
  });
}

function openReviewActionDialog(kind,recordId,actionType){
  const isLeave=kind==='leave';
  const rec=isLeave?adminLeaveData.leaves.find(l=>l.id===recordId):adminClaimData.claims.find(c=>c.id===recordId);
  const approve=actionType==='Approved';
  const title=`${approve?'Luluskan':'Tolak'} ${isLeave?'Permohonan Cuti':'Tuntutan Perubatan'}`;
  const summary=isLeave
    ? `<strong>${esc(rec?.user_name||'Staf')}</strong> · ${formatMyDate(rec?.start_date)} – ${formatMyDate(rec?.end_date)} (${rec?.days_count||1} hari)`
    : `<strong>${esc(rec?.user_name||'Staf')}</strong> · ${esc(rec?.clinic_name||'')} (${formatRM(rec?.amount)})`;

  open(title,`
    <form id="admin-review-action-form" data-kind="${esc(kind)}" data-id="${esc(recordId)}" data-action="${esc(actionType)}">
      <p class="dialog-copy">${summary}</p>
      <label class="field">Catatan Pentadbir ${approve?'(pilihan)':'<span style="color:var(--red)">*</span>'}
        <textarea name="admin_notes" rows="2" maxlength="300" ${approve?'':'required'} placeholder="${approve?'Catatan kelulusan (pilihan)...':'Nyatakan sebab penolakan...'}"></textarea>
      </label>
      <p id="review-action-error" role="alert" style="color:var(--red);font-size:12px;margin:8px 0"></p>
      <div class="dialog-actions">
        <button class="secondary" type="button" data-cancel>Batal</button>
        <button class="primary" type="submit" style="background:${approve?'#0d6955':'var(--red)'}">${icon('check')} Sahkan ${approve?'Kelulusan':'Penolakan'}</button>
      </div>
    </form>
  `);
}

// ==========================================
// 2. MEDICAL CLAIMS WORKSPACE
// ==========================================
async function claimsWorkspace(){
  if(currentUser?.role==='therapist'){
    notify('Tuntutan Perubatan hanya untuk staf tetap (Guru & Admin).');
    location.hash='dashboard';
    return;
  }

  content.innerHTML=`<div class="auth-loading" role="status">Memuatkan maklumat tuntutan perubatan…</div>`;
  const isAdm=currentUser?.role==='admin';

  try{
    const r=await api('my_claims');
    myClaimData=r;
    if(isAdm){
      const admR=await api('admin_claims');
      adminClaimData=admR;
    }
  }catch(err){
    notify('Ralat memuatkan tuntutan perubatan: '+err.message);
  }

  const subNav=`
    <div class="hr-subtabs">
      <button class="hr-tab-btn ${claimActiveTab==='my_claims'?'active':''}" id="claim-tab-my" type="button">
        ${icon('heart')} Tuntutan Saya
      </button>
      ${isAdm?`
        <button class="hr-tab-btn ${claimActiveTab==='admin_claims'?'active':''}" id="claim-tab-admin" type="button">
          ${icon('clipboard')} Kelulusan & Laporan Tuntutan (${adminClaimData.claims.filter(c=>c.status==='Pending').length})
        </button>
        <button class="hr-tab-btn ${claimActiveTab==='admin_allowances'?'active':''}" id="claim-tab-allowances" type="button">
          ${icon('users')} Had Elaun Perubatan Staf
        </button>
      `:''}
    </div>
  `;

  if(claimActiveTab==='admin_claims' && isAdm){
    content.innerHTML=subNav+renderAdminClaimsSection();
  }else if(claimActiveTab==='admin_allowances' && isAdm){
    content.innerHTML=subNav+renderAdminAllowancesSection();
  }else{
    content.innerHTML=subNav+renderMyClaimsSection();
  }
}

function renderMyClaimsSection(){
  const al=myClaimData.allowance||{annual_limit:500.00,amount_used:0.00,balance:500.00};
  const curLimit=Number(al.annual_limit);
  const curUsed=Number(al.amount_used);
  const curBal=Number(al.balance);

  const rows=myClaimData.claims.map((c,i)=>{
    const stBadge=c.status==='Approved'?(Number(c.paid_via_payroll)?'<span class="status-chip approved">✓ Telah Masuk Slip Gaji</span>':'<span class="status-chip approved">✓ Diluluskan (Menunggu Slip)</span>'):c.status==='Rejected'?'<span class="status-chip rejected">✕ Ditolak</span>':'<span class="status-chip pending">Menunggu Kelulusan</span>';
    const viewReceipt=c.receipt_url?`<button class="secondary mini-btn" type="button" data-view-receipt="${esc(c.id)}">${icon('clipboard')} Lihat Resit</button>`:'-';
    return `
      <tr>
        <td>${i+1}</td>
        <td><b>${formatMyDate(c.treatment_date)}</b></td>
        <td><b>${esc(c.clinic_name)}</b></td>
        <td><b style="color:var(--teal)">${formatRM(c.amount)}</b></td>
        <td>${esc(c.notes||'-')}</td>
        <td>${viewReceipt}</td>
        <td>${stBadge}</td>
        <td><small>${esc(c.admin_notes||'-')}</small></td>
      </tr>
    `;
  }).join('');

  return `
    <div class="hr-hero-stats" style="grid-template-columns:repeat(3,1fr)">
      <div class="hr-stat-card">
        <div class="hr-stat-label">Had Siling Elaun Perubatan Tahunan ${icon('shield')}</div>
        <div class="hr-stat-num">${formatRM(curLimit)}</div>
        <div class="hr-stat-sub">Reset automatik pada 1hb Januari setiap tahun</div>
      </div>
      <div class="hr-stat-card">
        <div class="hr-stat-label">Jumlah Telah Dituntut / Digunakan ${icon('clipboard')}</div>
        <div class="hr-stat-num" style="color:#94631a">${formatRM(curUsed)}</div>
        <div class="hr-stat-sub">Tuntutan yang telah diluluskan oleh Admin</div>
      </div>
      <div class="hr-stat-card">
        <div class="hr-stat-label">Baki Semasa Boleh Dituntut ${icon('heart')}</div>
        <div class="hr-stat-num" style="color:var(--teal)">${formatRM(curBal)}</div>
        <div class="hr-stat-sub">Dipindahkan ke slip gaji bulanan (27hb)</div>
      </div>
    </div>

    <div class="att-actions-bar" style="margin-bottom:16px">
      <div><p style="margin:0;font-size:12px;color:var(--muted)">Nota: Tuntutan yang diluluskan akan dimasukkan ke dalam Slip Gaji bulanan anda pada 27hb sebagai bayaran balik (reimbursement).</p></div>
      <button class="primary" id="btn-apply-claim" type="button">${icon('plus')} Hantar Tuntutan Rawatan</button>
    </div>

    <section class="panel">
      <div class="panel-head">
        <div>
          <h2>Rekod Tuntutan Perubatan Saya</h2>
          <p>Senarai tuntutan bil rawatan klinik yang telah dihantar.</p>
        </div>
      </div>
      <div class="att-table-wrap">
        <table class="att-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Tarikh Rawatan</th>
              <th>Klinik / Hospital</th>
              <th>Jumlah Dituntut</th>
              <th>Catatan Rawatan</th>
              <th>Resit Bayaran</th>
              <th>Status</th>
              <th>Catatan Admin</th>
            </tr>
          </thead>
          <tbody>
            ${rows||'<tr><td colspan="8" class="empty">Belum ada sebarang tuntutan perubatan difailkan.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderAdminClaimsSection(){
  const pendingCount=adminClaimData.claims.filter(c=>c.status==='Pending').length;
  const rows=adminClaimData.claims.map((c,i)=>{
    const stBadge=c.status==='Approved'?(Number(c.paid_via_payroll)?'<span class="status-chip approved">✓ Telah Masuk Slip Gaji</span>':'<span class="status-chip approved">✓ Diluluskan (Menunggu Slip)</span>'):c.status==='Rejected'?'<span class="status-chip rejected">✕ Ditolak</span>':'<span class="status-chip pending">Menunggu Kelulusan</span>';
    const viewReceipt=c.receipt_url?`<button class="secondary mini-btn" type="button" data-view-receipt="${esc(c.id)}">${icon('clipboard')} Lihat Resit</button>`:'-';
    
    let actions='-';
    if(c.status==='Pending'){
      actions=`
        <div style="display:flex;gap:6px">
          <button class="primary mini-btn" type="button" style="background:#0d6955" data-claim-action="Approved" data-claim-id="${esc(c.id)}">Luluskan</button>
          <button class="secondary mini-btn" type="button" style="color:var(--red);border-color:#f5c2c2" data-claim-action="Rejected" data-claim-id="${esc(c.id)}">Tolak</button>
        </div>
      `;
    }

    return `
      <tr>
        <td>${i+1}</td>
        <td><b>${esc(c.user_name)}</b></td>
        <td>${formatMyDate(c.treatment_date)}</td>
        <td><b>${esc(c.clinic_name)}</b></td>
        <td><b style="color:var(--teal)">${formatRM(c.amount)}</b></td>
        <td>${esc(c.notes||'-')}</td>
        <td>${viewReceipt}</td>
        <td>${stBadge}</td>
        <td>${actions}</td>
      </tr>
    `;
  }).join('');

  return `
    <div class="att-actions-bar" style="margin-bottom:16px">
      <div class="att-export-group">
        <button class="export-btn csv" id="btn-export-claims-csv" type="button">${icon('clipboard')} Eksport CSV Tuntutan</button>
        <button class="export-btn excel" id="btn-export-claims-excel" type="button">${icon('chart')} Eksport Excel Tuntutan</button>
        <button class="export-btn pdf" id="btn-export-claims-pdf" type="button">${icon('book')} Jana Laporan PDF Tuntutan</button>
      </div>
      <div><span class="mini-tag">${pendingCount} menunggu kelulusan</span></div>
    </div>
    <section class="panel">
      <div class="panel-head">
        <div>
          <h2>Senarai Tuntutan Perubatan Staf (${adminClaimData.claims.length} rekod)</h2>
          <p>Semak resit klinik, sahkan kelulusan elaun perubatan dan eksport laporan tuntutan staf.</p>
        </div>
      </div>
      <div class="att-table-wrap">
        <table class="att-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Nama Staf</th>
              <th>Tarikh Rawatan</th>
              <th>Klinik / Hospital</th>
              <th>Jumlah</th>
              <th>Catatan Rawatan</th>
              <th>Resit</th>
              <th>Status</th>
              <th>Tindakan Pentadbir</th>
            </tr>
          </thead>
          <tbody>
            ${rows||'<tr><td colspan="9" class="empty">Tiada rekod tuntutan perubatan staf.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function exportClaimsReport(format){
  const list=adminClaimData.claims||[];
  if(!list.length){notify('Tiada rekod tuntutan perubatan untuk dieksport.');return}
  const totApproved=list.filter(c=>c.status==='Approved').reduce((s,c)=>s+Number(c.amount||0),0);
  const headers=['Bil','Tarikh Rawatan','Nama Staf','Klinik / Hospital','Jumlah (RM)','Catatan','Status Kelulusan','Status Bayaran Slip','Catatan Admin'];
  const rows=list.map((c,i)=>[
    i+1,
    formatMyDate(c.treatment_date),
    c.user_name,
    c.clinic_name,
    Number(c.amount||0).toFixed(2),
    c.notes||'-',
    c.status==='Approved'?'Diluluskan':c.status==='Rejected'?'Ditolak':'Menunggu',
    Number(c.paid_via_payroll)?`Slip Gaji (${c.payroll_month||''})`:'Belum Dibayar',
    c.admin_notes||'-'
  ]);
  const dt=getTodayMyStr();
  if(format==='csv'){
    downloadCsvFile(`laporan-tuntutan-perubatan-brainiac-${dt}.csv`,headers,rows);
    notify('Fail CSV Tuntutan Perubatan berjaya dimuat turun.');
  }else if(format==='excel'){
    downloadExcelFile(`laporan-tuntutan-perubatan-brainiac-${dt}.xls`,'Tuntutan Perubatan','LAPORAN TUNTUTAN PERUBATAN STAF',[['Jumlah Rekod',list.length],['Jumlah Diluluskan',formatRM(totApproved)],['Tarikh Dijana',formatMyDate(dt)]],headers,rows);
    notify('Fail Excel Tuntutan Perubatan berjaya dimuat turun.');
  }else if(format==='pdf'){
    const cols=[
      {title:'Bil',w:12,align:'center'},
      {title:'Tarikh Rawatan',w:28,align:'left'},
      {title:'Nama Staf',w:52,align:'left'},
      {title:'Klinik / Hospital',w:54,align:'left'},
      {title:'Amaun (RM)',w:26,align:'right'},
      {title:'Catatan Rawatan',w:50,align:'left'},
      {title:'Status',w:22,align:'center'},
      {title:'Slip Gaji',w:23,align:'center'}
    ];
    const pdfRows=list.map((c,i)=>[
      i+1,
      formatMyDate(c.treatment_date),
      c.user_name,
      c.clinic_name,
      formatRM(c.amount),
      c.notes||'-',
      c.status==='Approved'?'Lulus':c.status==='Rejected'?'Ditolak':'Menunggu',
      Number(c.paid_via_payroll)?(c.payroll_month||'Dibayar'):'-'
    ]);
    generateTablePdfReport(`laporan-tuntutan-perubatan-brainiac-${dt}.pdf`,'LAPORAN TUNTUTAN PERUBATAN KAKITANGAN','STAFF MEDICAL CLAIMS REPORT',`Jumlah Tuntutan: ${list.length} rekod · Jumlah Diluluskan: ${formatRM(totApproved)}`,cols,pdfRows).then(()=>notify('Laporan PDF Tuntutan Perubatan berjaya dijana.')).catch(e=>notify('Gagal menjana PDF: '+e.message));
  }
}

function renderAdminAllowancesSection(){
  const rows=adminClaimData.allowances.map((a,i)=>{
    return `
      <tr>
        <td>${i+1}</td>
        <td><div class="person"><span class="avatar">${esc(a.user_name.split(' ').map(n=>n[0]).slice(0,2).join(''))}</span><div><b>${esc(a.user_name)}</b><small>${esc(demoRoles[a.user_role]||a.user_role)}</small></div></div></td>
        <td><b>${formatRM(a.annual_limit)}</b></td>
        <td style="color:#94631a"><b>${formatRM(a.amount_used)}</b></td>
        <td style="color:var(--teal)"><b>${formatRM(a.balance)}</b></td>
        <td>
          <button class="secondary mini-btn" type="button" data-edit-claim-limit="${esc(a.user_id)}">${icon('clipboard')} Ubah Had</button>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="att-actions-bar" style="margin-bottom:16px">
      <div><p style="margin:0;font-size:13px;color:var(--muted)">Had siling elaun perubatan tahunan default adalah RM500.00 dan direset pada 1hb Januari setiap tahun.</p></div>
      <button class="primary" id="btn-add-claim-limit" type="button">${icon('plus')} Tetapkan Had Staf</button>
    </div>
    <section class="panel">
      <div class="panel-head">
        <div>
          <h2>Had Siling & Baki Elaun Perubatan Staf</h2>
          <p>Kawal had siling maksimum perubatan yang boleh dituntut oleh setiap staf.</p>
        </div>
      </div>
      <div class="att-table-wrap">
        <table class="att-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Nama Staf</th>
              <th>Had Siling Tahunan</th>
              <th>Jumlah Telah Dituntut</th>
              <th>Baki Semasa</th>
              <th>Tindakan</th>
            </tr>
          </thead>
          <tbody>
            ${rows||'<tr><td colspan="6" class="empty">Tiada rekod elaun perubatan.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function openApplyClaimDialog(){
  const today=getTodayMyStr();
  const bal=myClaimData.allowance?.balance||500.00;

  open('Borang Tuntutan Perubatan (Klinik)',`
    <form id="apply-claim-form">
      <div style="background:var(--soft);padding:10px 14px;border-radius:8px;margin-bottom:14px;border:1px solid #cce3dc">
        <span style="font-size:12px;color:var(--muted)">Baki Elaun Perubatan Semasa Anda:</span>
        <strong style="display:block;font-size:18px;color:var(--teal)">${formatRM(bal)}</strong>
      </div>
      <label class="field">Tarikh Rawatan <span style="color:var(--red)">*</span>
        <input type="date" name="treatment_date" max="${today}" value="${today}" required>
      </label>
      <label class="field">Nama Klinik / Hospital <span style="color:var(--red)">*</span>
        <input type="text" name="clinic_name" maxlength="150" required placeholder="Contoh: Klinik Mediviron / Hospital Selayang">
      </label>
      <label class="field">Jumlah Tuntutan (RM) <span style="color:var(--red)">*</span>
        <input type="number" name="amount" step="0.01" min="0.01" max="${bal}" required placeholder="0.00">
      </label>
      <label class="field">Catatan Rawatan <small style="color:var(--muted)">(pilihan)</small>
        <textarea name="notes" rows="2" maxlength="300" placeholder="Contoh: Konsultasi doktor, rawatan demam & ubat antibiotik"></textarea>
      </label>

      <!-- Receipt Upload Box -->
      <div style="margin-top:10px;padding:14px;border:1px dashed var(--teal);border-radius:8px;background:var(--bg)">
        <label class="field" style="margin:0">
          <strong style="color:var(--teal)">${icon('clipboard')} Muat Naik Foto / PDF Resit Pembayaran Klinik <span style="color:var(--red)">*</span></strong>
          <p style="font-size:11px;color:var(--muted);margin:4px 0 8px">Ambil gambar resit rasmi atau muat naik fail foto (JPG/PNG) / dokumen PDF resit klinik (maks 6 MB).</p>
          <input type="file" id="claim-file-input" accept="image/*,application/pdf,.pdf" required>
        </label>
        <div id="claim-preview-box" class="attachment-preview-box" style="display:none">
          <img id="claim-preview-img" class="attachment-thumb" src="" alt="Pratonton Resit" style="display:none">
          <div id="claim-preview-pdf-badge" class="attachment-thumb" style="display:none;align-items:center;justify-content:center;background:#fdeeee;color:#a64545;font-weight:800;font-size:12px">PDF</div>
          <div class="attachment-info" style="flex:1">
            <b id="claim-file-name">resit_rawatan</b>
            <span id="claim-file-status" style="display:block;color:var(--teal);margin-top:2px">✓ Resit sedia dihantar</span>
          </div>
          <button type="button" id="claim-clear-file" class="secondary mini-btn" style="color:var(--red)">Buang</button>
        </div>
      </div>

      <p id="apply-claim-error" role="alert" style="color:var(--red);font-size:12px;margin:10px 0 0"></p>
      <div class="dialog-actions">
        <button class="secondary" type="button" data-cancel>Batal</button>
        <button class="primary" type="submit">${icon('check')} Hantar Tuntutan</button>
      </div>
    </form>
  `);

  const fileIn=document.querySelector('#claim-file-input');
  const prevBox=document.querySelector('#claim-preview-box');
  const prevImg=document.querySelector('#claim-preview-img');
  const prevPdf=document.querySelector('#claim-preview-pdf-badge');
  const fileNameEl=document.querySelector('#claim-file-name');
  const fileStatEl=document.querySelector('#claim-file-status');
  const clearBtn=document.querySelector('#claim-clear-file');
  const errEl=document.querySelector('#apply-claim-error');

  function resetClaimPreview(){
    fileIn.value='';
    prevImg.src='';
    prevImg.style.display='none';
    prevPdf.style.display='none';
    prevBox.style.display='none';
  }

  clearBtn.addEventListener('click',()=>{
    if(errEl)errEl.textContent='';
    resetClaimPreview();
  });

  fileIn.addEventListener('change',async e=>{
    if(errEl)errEl.textContent='';
    const file=e.target.files?.[0];
    if(!file){resetClaimPreview();return;}
    try{
      const kind=validateAttachmentFile(file);
      const base64=await fileToBase64(file);
      if(base64.length>9500000)throw new Error('Saiz fail selepas diproses terlalu besar. Sila pilih fail bawah 6 MB.');
      if(kind==='pdf'){
        prevImg.src='';
        prevImg.style.display='none';
        prevPdf.style.display='flex';
        fileStatEl.textContent='✓ Resit PDF sedia dihantar';
      }else{
        prevPdf.style.display='none';
        prevImg.src=base64;
        prevImg.style.display='block';
        fileStatEl.textContent='✓ Foto resit dimampatkan & sedia dihantar';
      }
      fileNameEl.textContent=file.name;
      prevBox.style.display='flex';
    }catch(err){
      resetClaimPreview();
      if(errEl)errEl.textContent=err.message||'Gagal membaca fail resit.';
    }
  });
}

function openEditClaimLimitDialog(userId=''){
  const users=adminClaimData.users;
  const selectedId=userId||users[0]?.id||'';
  const existing=adminClaimData.allowances.find(a=>a.user_id===selectedId);
  const targetUser=users.find(u=>u.id===selectedId);
  const curYear=new Date().getFullYear();

  open(userId?`Ubah Had Elaun — ${esc(targetUser?.name||'')}`:'Tetapkan Had Elaun Perubatan',`
    <form id="admin-claim-limit-form">
      <label class="field">Pilih Staf
        <select name="user_id" id="claim-limit-user-select" required>
          ${users.map(u=>`<option value="${esc(u.id)}" ${u.id===selectedId?'selected':''}>${esc(u.name)} (${esc(demoRoles[u.role]||u.role)})</option>`).join('')}
        </select>
      </label>
      <label class="field">Tahun
        <input type="number" name="year" value="${curYear}" required>
      </label>
      <label class="field">Had Siling Elaun Perubatan Tahunan (RM)
        <input type="number" name="annual_limit" id="claim-limit-amount" step="10" min="0" value="${existing?existing.annual_limit:500.00}" required>
      </label>
      <p style="font-size:11px;color:var(--muted)">Elaun ini direset pada 1hb Januari setiap tahun. Sebarang tuntutan yang diluluskan akan memotong baki ini dan dibayar dalam slip gaji 27hb.</p>
      <p id="admin-claim-limit-error" role="alert" style="color:var(--red);font-size:12px;margin:8px 0"></p>
      <div class="dialog-actions">
        <button class="secondary" type="button" data-cancel>Batal</button>
        <button class="primary" type="submit">${icon('check')} Simpan Had Elaun</button>
      </div>
    </form>
  `);

  document.querySelector('#claim-limit-user-select')?.addEventListener('change',e=>{
    const al=adminClaimData.allowances.find(x=>x.user_id===e.target.value);
    if(al)document.querySelector('#claim-limit-amount').value=al.annual_limit;
  });
}

// ==========================================
// 3. PAYROLL & DIGITAL PAYSLIP WORKSPACE
// ==========================================
async function payrollWorkspace(){
  if(currentUser?.role==='therapist'){
    notify('Modul Penggajian hanya untuk staf tetap (Guru & Admin).');
    location.hash='dashboard';
    return;
  }

  content.innerHTML=`<div class="auth-loading" role="status">Memuatkan data penggajian & slip…</div>`;
  const isAdm=currentUser?.role==='admin';

  if(!selectedPayrollMonth){
    const now=new Date();
    selectedPayrollMonth=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  }

  try{
    const mySlipsR=await api('my_payslips');
    myPayslipsData=mySlipsR.payslips||[];
    if(isAdm){
      const admR=await api('admin_payroll_data');
      adminPayrollDataState=admR;
    }
  }catch(err){
    notify('Ralat memuatkan penggajian: '+err.message);
  }

  const subNav=`
    <div class="hr-subtabs">
      <button class="hr-tab-btn ${payrollActiveTab==='my_slips'?'active':''}" id="payroll-tab-my" type="button">
        ${icon('clipboard')} Slip Gaji Saya (${myPayslipsData.length})
      </button>
      ${isAdm?`
        <button class="hr-tab-btn ${payrollActiveTab==='runs'?'active':''}" id="payroll-tab-runs" type="button">
          ${icon('building')} Penggajian & Slip Staf
        </button>
        <button class="hr-tab-btn ${payrollActiveTab==='profiles'?'active':''}" id="payroll-tab-profiles" type="button">
          ${icon('users')} Profil Gaji & Caruman Staf
        </button>
      `:''}
    </div>
  `;

  if(payrollActiveTab==='runs' && isAdm){
    content.innerHTML=subNav+renderAdminPayrollRunsSection();
  }else if(payrollActiveTab==='profiles' && isAdm){
    content.innerHTML=subNav+renderAdminPayrollProfilesSection();
  }else{
    content.innerHTML=subNav+renderMyPayslipsSection();
  }
}

function renderMyPayslipsSection(){
  const rows=myPayslipsData.map((s,i)=>{
    const fixAllow=Number(s.fixed_allowance||0);
    const travAllow=Number(s.travelling_allowance||0);
    const totAllow=fixAllow+travAllow;
    return `
      <tr>
        <td>${i+1}</td>
        <td><b>${formatMyMonthYear(s.year_month)}</b></td>
        <td>${formatMyDate(s.pay_date)}</td>
        <td>${formatRM(s.basic_salary)}</td>
        <td>${formatRM(totAllow)}${travAllow>0?`<small style="display:block;color:var(--muted)">Perjalanan: ${formatRM(travAllow)}</small>`:''}</td>
        <td style="color:var(--teal)"><b>${formatRM(s.medical_claims)}</b></td>
        <td style="color:var(--red)">-${formatRM(s.total_deductions)}</td>
        <td><b style="font-size:14px;color:var(--teal)">${formatRM(s.net_salary)}</b></td>
        <td>
          <div class="payslip-action-group">
            <button class="secondary mini-btn" type="button" data-view-payslip="${esc(s.id)}">
              ${icon('clipboard')} Papar Slip
            </button>
            <button class="primary mini-btn" type="button" data-pdf-payslip="${esc(s.id)}" style="background:#0d6955">
              ${icon('book')} Muat Turun PDF
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  const cards=myPayslipsData.map(s=>{
    const fixAllow=Number(s.fixed_allowance||0);
    const travAllow=Number(s.travelling_allowance||0);
    const totAllow=fixAllow+travAllow;
    return `
      <div class="payslip-mobile-card">
        <div class="payslip-mobile-head">
          <div>
            <b style="font-size:15px">${formatMyMonthYear(s.year_month)}</b>
            <small style="display:block;color:var(--muted);margin-top:2px">Tarikh Bayaran: ${formatMyDate(s.pay_date)}</small>
          </div>
          <div style="text-align:right">
            <small style="display:block;font-size:10px;color:var(--muted)">Gaji Bersih (Net)</small>
            <b style="font-size:16px;color:var(--teal)">${formatRM(s.net_salary)}</b>
          </div>
        </div>
        <div class="payslip-mobile-grid">
          <div><small>Gaji Asas</small><b>${formatRM(s.basic_salary)}</b></div>
          <div><small>Elaun${travAllow>0?' (incl. Perjalanan)':''}</small><b>${formatRM(totAllow)}</b></div>
          <div><small>Tuntutan Perubatan</small><b style="color:var(--teal)">${formatRM(s.medical_claims)}</b></div>
          <div><small>Jumlah Potongan</small><b style="color:var(--red)">-${formatRM(s.total_deductions)}</b></div>
        </div>
        <div class="payslip-mobile-actions">
          <button class="secondary mini-btn" type="button" data-view-payslip="${esc(s.id)}">
            ${icon('clipboard')} Papar Slip
          </button>
          <button class="primary mini-btn" type="button" data-pdf-payslip="${esc(s.id)}" style="background:#0d6955">
            ${icon('book')} Muat Turun PDF
          </button>
        </div>
      </div>
    `;
  }).join('');

  return `
    <section class="panel">
      <div class="panel-head">
        <div>
          <h2>Slip Gaji Digital Saya</h2>
          <p>Paparan peribadi slip gaji bulanan anda di Beruntung Brainiac berserta caruman statutori KWSP, PERKESO, SIP dan elaun rawatan.</p>
        </div>
      </div>
      <div class="att-table-wrap my-payslips-table-wrap">
        <table class="att-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Bulan Gaji</th>
              <th>Tarikh Bayaran</th>
              <th>Gaji Asas</th>
              <th>Elaun</th>
              <th>Tuntutan Perubatan</th>
              <th>Jumlah Potongan</th>
              <th>Gaji Bersih (Net)</th>
              <th>Tindakan</th>
            </tr>
          </thead>
          <tbody>
            ${rows||'<tr><td colspan="9" class="empty">Tiada rekod slip gaji dijana lagi untuk akaun anda.</td></tr>'}
          </tbody>
        </table>
      </div>
      <div class="my-payslips-cards">
        ${cards||'<div class="empty">Tiada rekod slip gaji dijana lagi untuk akaun anda.</div>'}
      </div>
    </section>
  `;
}

function renderAdminPayrollRunsSection(){
  const runs=adminPayrollDataState.runs||[];
  const allSlips=adminPayrollDataState.payslips||[];
  const monthSlips=allSlips.filter(s=>s.year_month===selectedPayrollMonth);
  const pendingClaims=adminPayrollDataState.approvedClaims||[];
  const curRun=runs.find(r=>r.year_month===selectedPayrollMonth);

  const totGross=curRun?Number(curRun.total_gross):0;
  const totEpf=curRun?(Number(curRun.total_epf_employee)+Number(curRun.total_epf_employer)):0;
  const totSocsoEis=curRun?(Number(curRun.total_socso_employee)+Number(curRun.total_socso_employer)+Number(curRun.total_eis_employee)+Number(curRun.total_eis_employer)):0;
  const totNet=curRun?Number(curRun.total_net):0;

  const staffSlipRows=monthSlips.map((s,i)=>{
    const fixAllow=Number(s.fixed_allowance||0);
    const travAllow=Number(s.travelling_allowance||0);
    return `
    <tr>
      <td>${i+1}</td>
      <td><b>${esc(s.user_name)}</b><small style="display:block;color:var(--muted)">${esc(demoRoles[s.user_role]||s.user_role)}</small></td>
      <td>${formatRM(s.basic_salary)}</td>
      <td>${formatRM(fixAllow+travAllow)}${travAllow>0?`<small style="display:block;color:var(--muted)">Perjalanan: ${formatRM(travAllow)}</small>`:''}</td>
      <td style="color:var(--teal)"><b>${formatRM(s.medical_claims)}</b></td>
      <td>${formatRM(s.epf_employee)} / ${formatRM(s.epf_employer)}</td>
      <td style="color:var(--red)">-${formatRM(s.total_deductions)}</td>
      <td><b style="color:var(--teal)">${formatRM(s.net_salary)}</b></td>
      <td>
        <div class="payslip-action-group">
          <button class="secondary mini-btn" type="button" data-view-payslip="${esc(s.id)}">
            ${icon('clipboard')} Semak Slip
          </button>
          <button class="primary mini-btn" type="button" data-pdf-payslip="${esc(s.id)}" style="background:#0d6955">
            ${icon('book')} PDF
          </button>
        </div>
      </td>
    </tr>
  `;}).join('');

  const runRows=runs.map((r,i)=>{
    const isDraft=r.status==='Draft';
    return `
      <tr>
        <td>${i+1}</td>
        <td><b>${formatMyMonthYear(r.year_month)}</b></td>
        <td>${formatMyDate(r.pay_date)}</td>
        <td>${formatRM(r.total_gross)}</td>
        <td>${formatRM(r.total_claims)}</td>
        <td>${formatRM(Number(r.total_epf_employee)+Number(r.total_epf_employer))}</td>
        <td><b style="color:var(--teal)">${formatRM(r.total_net)}</b></td>
        <td>${isDraft?'<span class="status-chip pending">⏳ Draf</span>':'<span class="status-chip approved">✓ Diluluskan</span>'}</td>
        <td>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${isDraft?`<button class="primary mini-btn" type="button" data-edit-draft-payroll="${esc(r.year_month)}" style="background:#b45309">${icon('clipboard')} Semak Draf &amp; Luluskan</button>`:''}
            <button class="secondary mini-btn" type="button" data-select-payroll-month="${esc(r.year_month)}">${icon('users')} Lihat Slip Staf</button>
            <button class="secondary mini-btn" type="button" data-export-kwsp="${esc(r.year_month)}">${icon('clipboard')} Borang A KWSP (.csv)</button>
            <button class="secondary mini-btn" type="button" data-export-socso-eis="${esc(r.year_month)}">${icon('shield')} PERKESO &amp; SIP (.txt)</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  const isCurDraft=curRun?.status==='Draft';

  return `
    <!-- Top Summary Banner -->
    <div class="hr-hero-stats">
      <div class="hr-stat-card">
        <div class="hr-stat-label">Jumlah Gaji Kasar (Gross) ${icon('chart')}</div>
        <div class="hr-stat-num">${formatRM(totGross)}</div>
        <div class="hr-stat-sub">Bulan ${formatMyMonthYear(selectedPayrollMonth)}</div>
      </div>
      <div class="hr-stat-card">
        <div class="hr-stat-label">Caruman KWSP Majikan + Pekerja ${icon('building')}</div>
        <div class="hr-stat-num">${formatRM(totEpf)}</div>
        <div class="hr-stat-sub">Jadual Ketiga Akta KWSP</div>
      </div>
      <div class="hr-stat-card">
        <div class="hr-stat-label">Caruman PERKESO & SIP ${icon('shield')}</div>
        <div class="hr-stat-num">${formatRM(totSocsoEis)}</div>
        <div class="hr-stat-sub">Akta Keselamatan Sosial Pekerja</div>
      </div>
      <div class="hr-stat-card">
        <div class="hr-stat-label">Jumlah Gaji Bersih Dibayar ${icon('check')}</div>
        <div class="hr-stat-num" style="color:var(--teal)">${formatRM(totNet)}</div>
        <div class="hr-stat-sub">Tarikh bayaran rasmi 27hb</div>
      </div>
    </div>

    ${isCurDraft?`
      <div style="margin-bottom:16px;padding:14px 16px;border-radius:12px;border:1px solid #f59e0b;background:#fffbeb;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <div>
          <b style="color:#92400e;font-size:14px">⏳ Draf Penggajian — ${formatMyMonthYear(selectedPayrollMonth)}</b>
          <p style="margin:4px 0 0;font-size:12px;color:#78350f">Penggajian bulan ini masih berstatus <b>DRAF</b>. Staf belum dapat melihat slip gaji dan tuntutan perubatan belum ditanda selesai sehingga anda meluluskannya.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="secondary" type="button" data-edit-draft-payroll="${esc(selectedPayrollMonth)}">${icon('clipboard')} Ubah Potongan Draf</button>
          <button class="primary" type="button" id="btn-quick-approve-payroll" style="background:#0d6955">${icon('check')} Luluskan &amp; Jalankan</button>
        </div>
      </div>
    `:''}

    <!-- Payroll Control Bar -->
    <div class="att-actions-bar" style="margin-bottom:16px">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <label style="font-size:13px;font-weight:600">Pilih Bulan Gaji:
          <input type="month" id="payroll-month-select" value="${selectedPayrollMonth}" style="margin-left:6px;padding:6px 10px;border-radius:6px;border:1px solid var(--line)">
        </label>
        ${pendingClaims.length>0?`<span class="mini-tag" style="background:#fff3dd;color:#94631a">${pendingClaims.length} tuntutan perubatan sedia dipindahkan</span>`:''}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="primary" id="btn-process-payroll" type="button" style="background:#0d6955">${icon('refresh')} ${isCurDraft?'Semak &amp; Ubah Draf':(curRun?'Proses Ulang (Draf)':'Proses Penggajian (27hb)')}</button>
        ${curRun?`
          <button class="secondary" type="button" data-export-kwsp="${esc(selectedPayrollMonth)}">
            ${icon('clipboard')} Fail KWSP Borang A (.csv)
          </button>
          <button class="secondary" type="button" data-export-socso-eis="${esc(selectedPayrollMonth)}">
            ${icon('shield')} Fail PERKESO &amp; SIP (.txt)
          </button>
        `:''}
      </div>
    </div>

    <!-- Per-staff Payslips for Selected Month -->
    <section class="panel" style="margin-bottom:20px">
      <div class="panel-head">
        <div>
          <h2>Senarai Slip Gaji Staf — ${formatMyMonthYear(selectedPayrollMonth)} (${monthSlips.length} staf) ${isCurDraft?'<span class="mini-tag" style="background:#fef3c7;color:#92400e;margin-left:6px">DRAF</span>':''}</h2>
          <p>Klik "Semak Slip" untuk melihat penyata penuh atau memuat turun PDF slip gaji mana-mana staf.</p>
        </div>
      </div>
      <div class="att-table-wrap">
        <table class="att-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Nama Staf</th>
              <th>Gaji Asas</th>
              <th>Elaun</th>
              <th>Tuntutan Perubatan</th>
              <th>KWSP (Pekerja / Majikan)</th>
              <th>Jumlah Potongan</th>
              <th>Gaji Bersih</th>
              <th>Slip Gaji</th>
            </tr>
          </thead>
          <tbody>
            ${staffSlipRows||`<tr><td colspan="9" class="empty">Tiada slip gaji bagi bulan ${formatMyMonthYear(selectedPayrollMonth)}. Klik "Proses Penggajian (27hb)" di atas untuk menjana draf slip semua staf.</td></tr>`}
          </tbody>
        </table>
      </div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <div>
          <h2>Sejarah Kitaran Penggajian Bulanan Pusat</h2>
          <p>Kitaran gaji bulanan (1hb hingga akhir bulan) dengan bayaran rasmi pada 27hb setiap bulan.</p>
        </div>
      </div>
      <div class="att-table-wrap">
        <table class="att-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Bulan Gaji</th>
              <th>Tarikh Bayar</th>
              <th>Jumlah Kasar</th>
              <th>Tuntutan Elaun</th>
              <th>Caruman KWSP</th>
              <th>Jumlah Gaji Bersih</th>
              <th>Status</th>
              <th>Tindakan &amp; Fail Caruman</th>
            </tr>
          </thead>
          <tbody>
            ${runRows||'<tr><td colspan="9" class="empty">Belum ada kitaran gaji yang diproses.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

async function downloadKwspBorangA(yearMonth){
  try{
    const res=await fetch('/api.php?action=admin_payroll_export_kwsp&year_month='+encodeURIComponent(yearMonth),{credentials:'same-origin'});
    if(!res.ok){
      let msg='Gagal memuat turun Borang A.';
      try{const j=await res.json();msg=j.error||msg}catch{}
      notify(msg);
      return;
    }
    const blob=await res.blob();
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;
    a.download=`KWSP_BorangA_${yearMonth}.csv`;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    notify('Fail CSV Borang A KWSP berjaya dimuat turun.');
  }catch(e){
    notify('Ralat memuat turun Borang A: '+e.message);
  }
}

async function downloadSocsoEisTxt(yearMonth){
  try{
    const res=await fetch('/api.php?action=admin_payroll_export_socso_eis&year_month='+encodeURIComponent(yearMonth),{credentials:'same-origin'});
    if(!res.ok){
      let msg='Gagal memuat turun fail teks PERKESO & SIP.';
      try{const j=await res.json();msg=j.error||msg}catch{}
      notify(msg);
      return;
    }
    const blob=await res.blob();
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;
    a.download=`PERKESO_EIS_${yearMonth}.txt`;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    notify('Fail teks PERKESO & SIP (.txt) untuk portal ASSIST berjaya dimuat turun.');
  }catch(e){
    notify('Ralat memuat turun fail PERKESO & SIP: '+e.message);
  }
}

function parseOtherDeductions(raw){
  if(Array.isArray(raw))return raw;
  try{
    const parsed=JSON.parse(raw||'[]');
    return Array.isArray(parsed)?parsed:[];
  }catch{return [];}
}

function renderOtherDeductionRow(item={}){
  const amt=Number(item.amount||0);
  return `
    <div class="other-deduction-row">
      <label class="field other-ded-desc-wrap">Penerangan Potongan <span style="color:var(--red)">*</span>
        <input type="text" class="other-ded-desc" maxlength="150" placeholder="Contoh: Pendahuluan gaji / Pinjaman / Zakat" value="${esc(item.description||'')}" required>
      </label>
      <label class="field">Jumlah (RM) <span style="color:var(--red)">*</span>
        <input type="number" class="other-ded-amt" step="0.01" min="0.01" placeholder="0.00" value="${amt>0?amt.toFixed(2):''}" required>
      </label>
      <button class="secondary mini-btn btn-remove-other-ded" type="button" title="Buang potongan ini" aria-label="Buang potongan ini">${icon('x')}</button>
    </div>
  `;
}

function renderAdminPayrollProfilesSection(){
  const users=adminPayrollDataState.users;
  const profiles=adminPayrollDataState.profiles;

  const rows=users.map((u,i)=>{
    const prof=profiles.find(p=>p.user_id===u.id)||{};
    const basic=Number(prof.basic_salary||0);
    const allow=Number(prof.fixed_allowance||0);
    const trav=Number(prof.travelling_allowance||0);
    const otherList=parseOtherDeductions(prof.other_deductions_json).filter(d=>Number(d.amount)>0);
    const otherTot=otherList.reduce((acc,d)=>acc+Number(d.amount||0),0);
    return `
      <tr>
        <td>${i+1}</td>
        <td><div class="person"><span class="avatar">${esc(u.name.split(' ').map(n=>n[0]).slice(0,2).join(''))}</span><div><b>${esc(u.name)}</b><small>${esc(demoRoles[u.role]||u.role)}</small></div></div></td>
        <td>${esc(prof.ic_no||'-')}</td>
        <td>${esc(prof.epf_no||'-')}</td>
        <td>${esc(prof.bank_name||'-')} ${prof.bank_acc_no?`<small style="display:block;color:var(--muted)">${esc(prof.bank_acc_no)}</small>`:''}</td>
        <td><b>${formatRM(basic)}</b></td>
        <td>${formatRM(allow+trav)}${trav>0?`<small style="display:block;color:var(--muted)">Perjalanan: ${formatRM(trav)}</small>`:''}</td>
        <td>
          <b>${formatRM(basic+allow+trav)}</b>
          ${otherTot>0?`<small style="display:block;color:var(--red)">Potongan lain: -${formatRM(otherTot)} (${otherList.length})</small>`:''}
        </td>
        <td>
          <button class="secondary mini-btn" type="button" data-edit-payroll-prof="${esc(u.id)}">${icon('clipboard')} Kemas Kini</button>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <section class="panel">
      <div class="panel-head">
        <div>
          <h2>Profil Gaji & Butiran Caruman Staf</h2>
          <p>Konfigurasi gaji asas, elaun berkanun &amp; elaun perjalanan (dikecualikan KWSP/PERKESO/SIP), potongan bukan statutori, akaun bank, dan nombor statutori setiap staf.</p>
        </div>
      </div>
      <div class="att-table-wrap">
        <table class="att-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Nama Staf</th>
              <th>No. Kad Pengenalan</th>
              <th>No. KWSP</th>
              <th>Bank & No. Akaun</th>
              <th>Gaji Asas</th>
              <th>Elaun</th>
              <th>Gaji Kasar Anggaran</th>
              <th>Tindakan</th>
            </tr>
          </thead>
          <tbody>
            ${rows||'<tr><td colspan="9" class="empty">Tiada staf ditemui.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function calcStatutoryPreview(basic,allowance,epfEeRate=11,epfErRate=13,socsoCat='cat1',eisActive=true,skbbkActive=true){
  const gross=Math.round(Math.max(0,Number(basic||0)+Number(allowance||0))*100)/100;
  const grossCents=Math.round(gross*100);
  if(grossCents<=0){
    return {gross:0,epf_employee:0,epf_employer:0,socso_employee:0,socso_employer:0,eis_employee:0,eis_employer:0};
  }
  const actualEpfErRate=(grossCents>500000&&Number(epfErRate)===13)?12:Number(epfErRate);
  let epfBandUpper=0;
  if(grossCents>1000){
    if(grossCents<=500000)epfBandUpper=Math.max(20,Math.trunc((grossCents+1999)/2000)*20);
    else if(grossCents<=2000000)epfBandUpper=Math.trunc((grossCents+9999)/10000)*100;
    else epfBandUpper=gross;
  }
  const calcEpf=rate=>{
    const r=Number(rate||0);
    if(r<=0)return 0;
    if(Math.abs(r-2)<0.001)return Math.ceil(Number((gross*(r/100)).toFixed(6)));
    if(grossCents<=1000)return 0;
    return Math.ceil(Number((epfBandUpper*(r/100)).toFixed(6)));
  };
  const table=[
    [3000,0.40,0.10,0.20,0.30,0.05],
    [5000,0.70,0.20,0.30,0.50,0.10],
    [7000,1.10,0.30,0.50,0.80,0.15],
    [10000,1.50,0.40,0.65,1.10,0.20],
    [14000,2.10,0.60,0.90,1.50,0.25],
    [20000,2.95,0.85,1.25,2.10,0.35],
    [30000,4.35,1.25,1.85,3.10,0.50]
  ];
  for(let band=4;band<=60;band++){
    const idx=band-4,pairs=Math.trunc(idx/2),odd=idx%2;
    table.push([
      band*10000,
      (615+pairs*350+odd*170)/100,
      (175+idx*50)/100,
      (265+pairs*150+odd*70)/100,
      (440+pairs*250+odd*120)/100,
      (70+idx*20)/100
    ]);
  }
  const matched=table.find(r=>grossCents<=r[0])||table[table.length-1];
  const [,cat1Er,cat1EeInv,skbbkEe,cat2Er,eisEach]=matched;
  const socsoInv=socsoCat==='cat1'?cat1EeInv:0;
  const socsoSkbbk=skbbkActive?skbbkEe:0;
  return {
    gross,
    epf_employee:calcEpf(epfEeRate),
    epf_employer:calcEpf(actualEpfErRate),
    socso_employee:Math.round((socsoInv+socsoSkbbk)*100)/100,
    socso_employer:socsoCat==='cat1'?cat1Er:cat2Er,
    eis_employee:eisActive?eisEach:0,
    eis_employer:eisActive?eisEach:0
  };
}

function updatePayrollProfilePreview(){
  const form=document.querySelector('#admin-payroll-profile-form');
  const box=document.querySelector('#payroll-prof-preview');
  if(!form||!box)return;
  const num=sel=>Math.max(0,Number(form.querySelector(sel)?.value||0)||0);
  const basic=num('input[name="basic_salary"]');
  const fixAllow=num('input[name="fixed_allowance"]');
  const travAllow=num('input[name="travelling_allowance"]');
  const pcb=num('input[name="monthly_pcb"]');
  const epfEeRate=Number(form.querySelector('input[name="epf_employee_rate"]')?.value||11);
  const epfErRate=Number(form.querySelector('input[name="epf_employer_rate"]')?.value||13);
  const socsoCat=form.querySelector('select[name="socso_category"]')?.value||'cat1';
  const eisActive=Boolean(form.querySelector('input[name="eis_active"]')?.checked);
  const skbbkActive=Boolean(form.querySelector('input[name="skbbk_active"]')?.checked);
  let otherTot=0;
  for(const row of form.querySelectorAll('.other-deduction-row')){
    otherTot+=Math.max(0,Number(row.querySelector('.other-ded-amt')?.value||0)||0);
  }
  const c=calcStatutoryPreview(basic,fixAllow,epfEeRate,epfErRate,socsoCat,eisActive,skbbkActive);
  const grossTotal=basic+fixAllow+travAllow;
  const totDed=c.epf_employee+c.socso_employee+c.eis_employee+pcb+otherTot;
  const net=grossTotal-totDed;
  const orpDaily=basic/26;
  box.innerHTML=`
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;font-weight:700;color:#0d6955">
      <span>Pratinjau Kiraan Mengikut Jadual KWSP &amp; PERKESO 2026</span>
      <span>Gaji Bersih: ${formatRM(net)}</span>
    </div>
    <div class="payroll-preview-grid">
      <div>Asas Statutori (Asas + Tetap): <b>${formatRM(c.gross)}</b></div>
      <div>Kadar ORP Sehari (÷26): <b>${formatRM(orpDaily)} / hari</b></div>
      <div>Pendapatan Kasar (+ Perjalanan): <b>${formatRM(grossTotal)}</b></div>
      <div>KWSP Pekerja / Majikan: <b>${formatRM(c.epf_employee)} / ${formatRM(c.epf_employer)}</b></div>
      <div>PERKESO Pekerja / Majikan: <b>${formatRM(c.socso_employee)} / ${formatRM(c.socso_employer)}</b></div>
      <div>SIP (EIS) Pekerja / Majikan: <b>${formatRM(c.eis_employee)} / ${formatRM(c.eis_employer)}</b></div>
      <div>Jumlah Potongan (+ PCB &amp; Lain): <b style="color:var(--red)">-${formatRM(totDed)}</b></div>
    </div>
  `;
}

function openEditPayrollProfileDialog(userId){
  const users=adminPayrollDataState.users;
  const targetUser=users.find(u=>u.id===userId);
  const existing=adminPayrollDataState.profiles.find(p=>p.user_id===userId)||{};
  const otherList=parseOtherDeductions(existing.other_deductions_json);
  const fmtOpt=v=>Number(v||0)>0?Number(v).toFixed(2):'';

  open(`Profil Gaji — ${esc(targetUser?.name||'')}`,`
    <form id="admin-payroll-profile-form">
      <input type="hidden" name="user_id" value="${esc(userId)}">
      
      <div class="form-grid">
        <label class="field">No. Kad Pengenalan (IC) <span style="color:var(--red)">*</span>
          <input type="text" name="ic_no" maxlength="16" placeholder="Contoh: 950812-10-5432" value="${esc(existing.ic_no||'')}">
        </label>
        <label class="field">No. Ahli KWSP (EPF)
          <input type="text" name="epf_no" maxlength="20" placeholder="Contoh: 21345678" value="${esc(existing.epf_no||'')}">
        </label>
      </div>

      <div class="form-grid">
        <label class="field">No. Keselamatan Sosial (PERKESO)
          <input type="text" name="socso_no" maxlength="20" placeholder="No IC atau No PERKESO" value="${esc(existing.socso_no||'')}">
        </label>
        <label class="field">No. Cukai Pendapatan (LHDN)
          <input type="text" name="income_tax_no" maxlength="20" placeholder="Contoh: SG 12345678" value="${esc(existing.income_tax_no||'')}">
        </label>
      </div>

      <div class="form-grid">
        <label class="field">Nama Bank
          <select name="bank_name">
            <option value="Maybank" ${existing.bank_name==='Maybank'?'selected':''}>Maybank</option>
            <option value="CIMB Bank" ${existing.bank_name==='CIMB Bank'?'selected':''}>CIMB Bank</option>
            <option value="Bank Islam" ${existing.bank_name==='Bank Islam'?'selected':''}>Bank Islam</option>
            <option value="Public Bank" ${existing.bank_name==='Public Bank'?'selected':''}>Public Bank</option>
            <option value="RHB Bank" ${existing.bank_name==='RHB Bank'?'selected':''}>RHB Bank</option>
            <option value="Hong Leong Bank" ${existing.bank_name==='Hong Leong Bank'?'selected':''}>Hong Leong Bank</option>
            <option value="AmBank" ${existing.bank_name==='AmBank'?'selected':''}>AmBank</option>
            <option value="Bank Rakyat" ${existing.bank_name==='Bank Rakyat'?'selected':''}>Bank Rakyat</option>
            <option value="BSN" ${existing.bank_name==='BSN'?'selected':''}>BSN</option>
            <option value="Lain-lain" ${existing.bank_name==='Lain-lain'?'selected':''}>Lain-lain Bank</option>
          </select>
        </label>
        <label class="field">No. Akaun Bank
          <input type="text" name="bank_acc_no" maxlength="30" placeholder="Contoh: 164012345678" value="${esc(existing.bank_acc_no||'')}">
        </label>
      </div>

      <div class="form-grid">
        <label class="field">Gaji Asas Bulanan (RM) <span style="color:var(--red)">*</span>
          <input type="number" name="basic_salary" step="0.01" min="0" required placeholder="0.00" value="${fmtOpt(existing.basic_salary)}">
        </label>
        <label class="field">Elaun Tetap Berkanun (RM) <small style="font-size:10.5px;color:var(--muted);font-weight:400">(Kena KWSP, PERKESO &amp; SIP)</small>
          <input type="number" name="fixed_allowance" step="0.01" min="0" placeholder="0.00" value="${fmtOpt(existing.fixed_allowance)}">
        </label>
      </div>

      <div class="form-grid">
        <label class="field">Elaun Perjalanan / Travelling (RM) <small style="font-size:10.5px;color:var(--muted);font-weight:400">(Dikecualikan KWSP, PERKESO &amp; SIP)</small>
          <input type="number" name="travelling_allowance" step="0.01" min="0" placeholder="0.00" value="${fmtOpt(existing.travelling_allowance)}">
        </label>
        <label class="field">Potongan Cukai Bulanan (PCB)
          <input type="number" name="monthly_pcb" step="0.01" min="0" placeholder="0.00" value="${fmtOpt(existing.monthly_pcb)}">
        </label>
      </div>

      <div class="form-grid">
        <label class="field">Kadar KWSP Pekerja (%)
          <input type="number" name="epf_employee_rate" step="0.5" value="${existing.epf_employee_rate??11.0}">
        </label>
        <label class="field">Kadar KWSP Majikan (%)
          <input type="number" name="epf_employer_rate" step="0.5" value="${existing.epf_employer_rate??13.0}">
        </label>
      </div>

      <label class="field">Kategori PERKESO (SOCSO)
        <select name="socso_category">
          <option value="cat1" ${existing.socso_category==='cat1'?'selected':''}>Kategori 1 (Bencana Pekerjaan & Keilatan)</option>
          <option value="cat2" ${existing.socso_category==='cat2'?'selected':''}>Kategori 2 (Bencana Pekerjaan Sahaja - Staf 60+)</option>
        </select>
      </label>

      <label class="field" style="display:flex;align-items:center;gap:8px;margin-top:6px">
        <input type="checkbox" name="eis_active" value="1" ${(Number(existing.eis_active??1)!==0)?'checked':''}>
        <span>Caruman Sistem Insurans Pekerjaan (SIP / EIS) Aktif (0.2% Pekerja / 0.2% Majikan)</span>
      </label>

      <label class="field" style="display:flex;align-items:center;gap:8px;margin-top:6px">
        <input type="checkbox" name="skbbk_active" value="1" ${(Number(existing.skbbk_active??1)!==0)?'checked':''}>
        <span>Caruman LINDUNG 24 Jam / SKBBK PERKESO Aktif (0.75% Pekerja mengikut jadual)</span>
      </label>

      <div class="other-deductions-box">
        <div class="other-deductions-head">
          <div>
            <div style="font-size:12px;font-weight:700;color:var(--ink)">Potongan Lain-lain (Bukan Statutori)</div>
            <small style="font-size:11px;color:var(--muted)">Contoh: pendahuluan gaji, pinjaman staf, cuti tanpa gaji, zakat atau yuran koperasi.</small>
          </div>
          <button class="secondary mini-btn" type="button" id="btn-add-other-deduction">${icon('plus')} Potongan Lain-lain</button>
        </div>
        <div class="other-deductions-list" id="other-deductions-list">
          ${otherList.length?otherList.map(renderOtherDeductionRow).join(''):'<p id="other-ded-empty" style="margin:0;font-size:11px;color:var(--muted)">Tiada potongan lain-lain ditetapkan.</p>'}
        </div>
      </div>

      <div id="payroll-prof-preview" class="payroll-preview-box"></div>
      <p id="admin-payroll-prof-error" role="alert" style="color:var(--red);font-size:12px;margin:8px 0"></p>
      <div class="dialog-actions">
        <button class="secondary" type="button" data-cancel>Batal</button>
        <button class="primary" type="submit">${icon('check')} Simpan Profil Gaji</button>
      </div>
    </form>
  `);
  updatePayrollProfilePreview();
}

function findPayslipById(slipId){
  return myPayslipsData.find(s=>s.id===slipId)||(adminPayrollDataState.payslips||[]).find(s=>s.id===slipId);
}

async function downloadPayslipPdf(slip){
  try{
    const [fonts,logo]=await Promise.all([loadProgressFonts(),loadBrandLogo()]);
    const PDF=window.jspdf.jsPDF;
    const doc=new PDF({orientation:'portrait',unit:'mm',format:'a4',compress:true});
    doc.addFileToVFS('NotoSans-Regular.ttf',fonts.regular);
    doc.addFont('NotoSans-Regular.ttf','NotoSans','normal');
    doc.addFileToVFS('NotoSans-Bold.ttf',fonts.bold);
    doc.addFont('NotoSans-Bold.ttf','NotoSans','bold');

    let details={};try{details=JSON.parse(slip.details_json||'{}')}catch{}
    const prof=details.profile||{};
    const eeRate=(prof.epf_employee_rate!==undefined&&prof.epf_employee_rate!==null)?Number(prof.epf_employee_rate):11;
    const rawErRate=(prof.epf_employer_rate!==undefined&&prof.epf_employer_rate!==null)?Number(prof.epf_employer_rate):13;
    const erRate=(Number(details.calculation?.gross??slip.gross_salary)>5000&&rawErRate===13)?12:rawErRate;

    const pageW=210,margin=16;
    let y=16;

    if(logo){
      const info=doc.getImageProperties(logo);
      const w=42,h=w*info.height/info.width;
      doc.addImage(logo,'PNG',margin,y,w,h);
    }
    doc.setFont('NotoSans','bold');doc.setFontSize(13);doc.setTextColor(0,32,63);
    doc.text('PUSAT PERKEMBANGAN KANAK-KANAK BERUNTUNG BRAINIAC',pageW-margin,y+5,{align:'right'});
    doc.setFont('NotoSans','normal');doc.setFontSize(8.5);doc.setTextColor(90,105,120);
    doc.text('No. SSM: 202503030392 (003694359-M) · Bukit Beruntung, Rawang, Selangor',pageW-margin,y+10,{align:'right'});
    doc.setFont('NotoSans','bold');doc.setFontSize(11);doc.setTextColor(13,105,85);
    doc.text(`PENYATA GAJI BULANAN — ${formatMyMonthYear(slip.year_month).toUpperCase()}`,pageW-margin,y+16,{align:'right'});

    y+=24;
    doc.setDrawColor(13,105,85);doc.setLineWidth(0.6);
    doc.line(margin,y,pageW-margin,y);
    y+=6;

    // Staff metadata box
    doc.setFillColor(246,249,248);
    doc.roundedRect(margin,y,pageW-margin*2,24,2,2,'F');
    doc.setFont('NotoSans','normal');doc.setFontSize(8.5);doc.setTextColor(29,51,57);
    doc.text(`Nama Kakitangan: ${slip.user_name}`,margin+5,y+7);
    doc.text(`Jawatan: ${demoRoles[slip.user_role]||slip.user_role}`,margin+5,y+13);
    doc.text(`No. Kad Pengenalan: ${prof.ic_no||'-'}`,margin+5,y+19);

    doc.text(`Tarikh Bayaran: ${formatMyDate(slip.pay_date)}`,margin+98,y+7);
    doc.text(`No. KWSP / PERKESO: ${prof.epf_no||'-'} / ${prof.socso_no||'-'}`,margin+98,y+13);
    doc.text(`Bank / No. Akaun: ${prof.bank_name||'-'} ${prof.bank_acc_no||''}`,margin+98,y+19);
    y+=30;

    // Two columns: Earnings & Deductions
    const colW=(pageW-margin*2-8)/2;
    const leftX=margin,rightX=margin+colW+8;

    doc.setFillColor(0,32,63);
    doc.rect(leftX,y,colW,7,'F');
    doc.rect(rightX,y,colW,7,'F');
    doc.setFont('NotoSans','bold');doc.setFontSize(8.5);doc.setTextColor(255,255,255);
    doc.text('PENDAPATAN (EARNINGS)',leftX+4,y+5);
    doc.text('POTONGAN (DEDUCTIONS)',rightX+4,y+5);
    y+=12;

    doc.setFont('NotoSans','normal');doc.setFontSize(8.5);doc.setTextColor(29,51,57);
    let yLeft=y,yRight=y;

    function rowLine(x,yy,label,val){
      doc.setFont('NotoSans','normal');doc.text(label,x+2,yy);
      doc.setFont('NotoSans','bold');doc.text(val,x+colW-2,yy,{align:'right'});
    }

    rowLine(leftX,yLeft,'Gaji Asas (Basic Salary)',formatRM(slip.basic_salary));yLeft+=6;
    if(Number(slip.fixed_allowance)>0){rowLine(leftX,yLeft,'Elaun Tetap Berkanun',formatRM(slip.fixed_allowance));yLeft+=6;}
    if(Number(slip.travelling_allowance)>0){rowLine(leftX,yLeft,'Elaun Perjalanan (Travelling)',formatRM(slip.travelling_allowance));yLeft+=6;}
    if(Number(slip.medical_claims)>0){rowLine(leftX,yLeft,'Bayaran Balik Tuntutan Perubatan',formatRM(slip.medical_claims));yLeft+=6;}

    const ul=details.unpaid_leave||{};
    const ulDed=Number(ul.deduction||0)||0;
    if(ulDed>0){rowLine(rightX,yRight,`Cuti Tanpa Gaji (${Number(ul.days)}h x ${formatRM(ul.orp)})`,formatRM(ulDed));yRight+=6;}
    rowLine(rightX,yRight,`Caruman KWSP Pekerja (${eeRate}%)`,formatRM(slip.epf_employee));yRight+=6;
    const pdfSocsoLabel=Number(details.calculation?.socso_skbbk_employee||0)>0?'Caruman PERKESO Pekerja (+ SKBBK)':'Caruman PERKESO Pekerja';
    rowLine(rightX,yRight,pdfSocsoLabel,formatRM(slip.socso_employee));yRight+=6;
    rowLine(rightX,yRight,'Caruman SIP (EIS) Pekerja',formatRM(slip.eis_employee));yRight+=6;
    if(Number(slip.pcb_amount)>0){rowLine(rightX,yRight,'Potongan Cukai Bulanan (PCB)',formatRM(slip.pcb_amount));yRight+=6;}
    const otherDeds=parseOtherDeductions(details.other_deductions);
    if(otherDeds.length){
      for(const od of otherDeds){
        doc.setFont('NotoSans','normal');
        const lines=doc.splitTextToSize(String(od.description||'Potongan Lain-lain'),colW-28);
        doc.text(lines,rightX+2,yRight);
        doc.setFont('NotoSans','bold');
        doc.text(formatRM(od.amount),rightX+colW-2,yRight,{align:'right'});
        yRight+=Math.max(1,lines.length)*4.5+1.5;
      }
    }else if(Number(slip.other_deductions)>0){
      rowLine(rightX,yRight,'Potongan Lain-lain',formatRM(slip.other_deductions));yRight+=6;
    }

    y=Math.max(yLeft,yRight)+4;
    doc.setDrawColor(210,220,224);doc.setLineWidth(0.3);
    doc.line(leftX,y,leftX+colW,y);
    doc.line(rightX,y,rightX+colW,y);
    y+=6;

    rowLine(leftX,y,'Jumlah Pendapatan Kasar',formatRM(Number(slip.gross_salary)+Number(slip.medical_claims)+ulDed));
    rowLine(rightX,y,'Jumlah Potongan','-' + formatRM(Number(slip.total_deductions)+ulDed));
    y+=10;

    // Employer statutory box
    doc.setFillColor(248,250,251);
    doc.roundedRect(margin,y,pageW-margin*2,14,2,2,'F');
    doc.setFont('NotoSans','bold');doc.setFontSize(8);doc.setTextColor(90,105,120);
    doc.text('CARUMAN STATUTORI MAJIKAN:',margin+4,y+5.5);
    doc.setFont('NotoSans','normal');
    doc.text(`KWSP Majikan (${erRate}%): ${formatRM(slip.epf_employer)}   |   PERKESO Majikan: ${formatRM(slip.socso_employer)}   |   SIP Majikan: ${formatRM(slip.eis_employer)}`,margin+4,y+11);
    y+=20;

    // Net Salary highlight
    doc.setFillColor(228,242,236);
    doc.roundedRect(margin,y,pageW-margin*2,16,2,2,'F');
    doc.setFont('NotoSans','bold');doc.setFontSize(10);doc.setTextColor(13,105,85);
    doc.text('GAJI BERSIH DITERIMA (NET PAY)',margin+5,y+7);
    doc.setFont('NotoSans','normal');doc.setFontSize(8);
    doc.text(`Dikreditkan ke akaun bank pada ${formatMyDate(slip.pay_date)}`,margin+5,y+12.5);
    doc.setFont('NotoSans','bold');doc.setFontSize(14);
    doc.text(formatRM(slip.net_salary),pageW-margin-5,y+10.5,{align:'right'});
    y+=24;

    doc.setFont('NotoSans','normal');doc.setFontSize(7.5);doc.setTextColor(130,140,150);
    doc.text('Penyata gaji ini dijana secara elektronik oleh Sistem Brainiac Hub. Tandatangan tidak diperlukan.',pageW/2,y,{align:'center'});

    const safeName=String(slip.user_name||'staf').toLowerCase().replace(/[^a-z0-9]+/g,'-');
    doc.save(`slip-gaji-${safeName}-${slip.year_month}.pdf`);
    notify('PDF Slip Gaji berjaya dimuat turun.');
  }catch(e){
    notify('Gagal menjana PDF slip gaji: '+e.message);
  }
}

function openPayslipModal(slipId){
  const slip=findPayslipById(slipId);
  if(!slip)return;

  let details={};
  try{
    details=JSON.parse(slip.details_json||'{}');
  }catch{details={}}

  const prof=details.profile||{};
  const eeRate=(prof.epf_employee_rate!==undefined&&prof.epf_employee_rate!==null)?Number(prof.epf_employee_rate):11;
  const rawErRate=(prof.epf_employer_rate!==undefined&&prof.epf_employer_rate!==null)?Number(prof.epf_employer_rate):13;
  const erRate=(Number(details.calculation?.gross??slip.gross_salary)>5000&&rawErRate===13)?12:rawErRate;

  const contentHtml=`
    <div class="payslip-card" id="payslip-print-area">
      <div class="payslip-header">
        <div>
          <div class="payslip-title">PUSAT PERKEMBANGAN KANAK-KANAK BERUNTUNG BRAINIAC</div>
          <p style="margin:2px 0;font-size:11px;color:var(--muted)">No. SSM: 202503030392 (003694359-M) · Pusat Jagaan & Terapi Perkembangan</p>
          <div style="font-size:13px;font-weight:700;color:var(--teal);margin-top:6px">PENYATA GAJI & PENDAPATAN (PAYSLIP)</div>
        </div>
        <div style="text-align:right">
          <div style="font-size:14px;font-weight:700">${formatMyMonthYear(slip.year_month)}</div>
          <small style="color:var(--muted)">Tarikh Bayaran: ${formatMyDate(slip.pay_date)}</small>
        </div>
      </div>

      <!-- Staff Info Grid -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;background:var(--bg);padding:12px 14px;border-radius:8px;margin-bottom:18px;font-size:11px">
        <div>
          <div>Nama Staf: <strong>${esc(slip.user_name)}</strong></div>
          <div style="margin-top:4px">Jawatan: <strong>${esc(demoRoles[slip.user_role]||slip.user_role)}</strong></div>
          <div style="margin-top:4px">No. Kad Pengenalan: <strong>${esc(prof.ic_no||'-')}</strong></div>
        </div>
        <div>
          <div>No. Ahli KWSP: <strong>${esc(prof.epf_no||'-')}</strong></div>
          <div style="margin-top:4px">No. PERKESO: <strong>${esc(prof.socso_no||'-')}</strong></div>
          <div style="margin-top:4px">Bank / No. Akaun: <strong>${esc(prof.bank_name||'-')} ${esc(prof.bank_acc_no||'')}</strong></div>
        </div>
      </div>

      <!-- 2-Column Earnings & Deductions -->
      <div class="payslip-grid">
        <!-- Column 1: Earnings -->
        <div class="payslip-section">
          <h4>Pendapatan (Earnings)</h4>
          <div class="payslip-row">
            <span>Gaji Asas</span>
            <b>${formatRM(slip.basic_salary)}</b>
          </div>
          ${Number(slip.fixed_allowance)>0?`
            <div class="payslip-row">
              <span>Elaun Tetap Berkanun</span>
              <b>${formatRM(slip.fixed_allowance)}</b>
            </div>
          `:''}
          ${Number(slip.travelling_allowance)>0?`
            <div class="payslip-row">
              <span>Elaun Perjalanan (Travelling)<small style="display:block;font-size:10px;color:var(--muted)">Dikecualikan KWSP, PERKESO &amp; SIP</small></span>
              <b>${formatRM(slip.travelling_allowance)}</b>
            </div>
          `:''}
          ${Number(slip.medical_claims)>0?`
            <div class="payslip-row" style="color:var(--teal)">
              <span>Tuntutan Perubatan (Reimbursement)</span>
              <b>+${formatRM(slip.medical_claims)}</b>
            </div>
          `:''}
          ${(()=>{const ul=details.unpaid_leave||{};const ulDed=Number(ul.deduction||0)||0;return`
          <div class="payslip-total-row">
            <span>Jumlah Pendapatan Kasar</span>
            <span>${formatRM(Number(slip.gross_salary)+Number(slip.medical_claims)+ulDed)}</span>
          </div>`;})()}
        </div>

        <!-- Column 2: Deductions -->
        <div class="payslip-section">
          <h4>Potongan (Deductions)</h4>
          ${(()=>{const ul=details.unpaid_leave||{};const ulDed=Number(ul.deduction||0)||0;return ulDed>0?`
            <div class="payslip-row">
              <span>Cuti Tanpa Gaji (${Number(ul.days)} hari × ${formatRM(ul.orp)}/hari)<small style="display:block;font-size:10px;color:var(--muted)">Seksyen 60I Akta Kerja 1955 (Gaji Asas ÷ 26)</small></span>
              <b>${formatRM(ulDed)}</b>
            </div>`:'';})()}
          <div class="payslip-row">
            <span>Caruman KWSP Pekerja (${eeRate}%)</span>
            <b>${formatRM(slip.epf_employee)}</b>
          </div>
          <div class="payslip-row">
            <span>Caruman PERKESO Pekerja${(()=>{const c=details.calculation||{};const sk=Number(c.socso_skbbk_employee||0);const inv=Number(c.socso_invalidity_employee||0);return sk>0?`<small style="display:block;font-size:10px;color:var(--muted)">${inv>0?`Keilatan ${formatRM(inv)} + SKBBK ${formatRM(sk)}`:`LINDUNG 24 Jam / SKBBK ${formatRM(sk)}`}</small>`:'';})()}</span>
            <b>${formatRM(slip.socso_employee)}</b>
          </div>
          <div class="payslip-row">
            <span>Caruman SIP (EIS) Pekerja</span>
            <b>${formatRM(slip.eis_employee)}</b>
          </div>
          ${Number(slip.pcb_amount)>0?`
            <div class="payslip-row">
              <span>Potongan Cukai PCB</span>
              <b>${formatRM(slip.pcb_amount)}</b>
            </div>
          `:''}
          ${(()=>{const otherDeds=parseOtherDeductions(details.other_deductions);return otherDeds.length?otherDeds.map(od=>`
            <div class="payslip-row">
              <span>${esc(od.description||'Potongan Lain-lain')}</span>
              <b>${formatRM(od.amount)}</b>
            </div>`).join(''):(Number(slip.other_deductions)>0?`
            <div class="payslip-row">
              <span>Potongan Lain-lain</span>
              <b>${formatRM(slip.other_deductions)}</b>
            </div>`:'');})()}
          ${(()=>{const ul=details.unpaid_leave||{};const ulDed=Number(ul.deduction||0)||0;return`
          <div class="payslip-total-row" style="color:var(--red)">
            <span>Jumlah Potongan</span>
            <span>-${formatRM(Number(slip.total_deductions)+ulDed)}</span>
          </div>`;})()}
        </div>
      </div>

      <!-- Employer Statutory Contributions (Informational) -->
      <div style="background:#f8faf9;border:1px solid var(--line);border-radius:8px;padding:10px 14px;margin-bottom:14px;font-size:11px">
        <strong style="color:var(--muted);display:block;margin-bottom:4px">Caruman Majikan (Beruntung Brainiac):</strong>
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px">
          <span>KWSP Majikan (${erRate}%): <b>${formatRM(slip.epf_employer)}</b></span>
          <span>PERKESO Majikan: <b>${formatRM(slip.socso_employer)}</b></span>
          <span>SIP (EIS) Majikan: <b>${formatRM(slip.eis_employer)}</b></span>
          <span>Jumlah Caruman Majikan: <b>${formatRM(Number(slip.epf_employer)+Number(slip.socso_employer)+Number(slip.eis_employer))}</b></span>
        </div>
      </div>

      <!-- Net Salary Box -->
      <div class="payslip-net-box">
        <div>
          <span style="font-size:12px;color:var(--muted);text-transform:uppercase;font-weight:700">Gaji Bersih Diterima (Net Pay):</span>
          <p style="margin:2px 0 0;font-size:11px;color:var(--muted)">Dipindahkan ke akaun bank pada ${formatMyDate(slip.pay_date)}</p>
        </div>
        <div class="payslip-net-val">${formatRM(slip.net_salary)}</div>
      </div>

      <div style="margin-top:20px;text-align:center;font-size:10px;color:var(--muted)">
        Penyata ini dijana secara komputer oleh Sistem Brainiac Hub. Tiada tandatangan diperlukan.
      </div>
    </div>

    <div class="dialog-actions">
      <button class="secondary" type="button" data-cancel>Tutup</button>
      <button class="secondary" type="button" id="btn-print-payslip">${icon('clipboard')} Cetak</button>
      <button class="primary" type="button" id="btn-pdf-payslip">${icon('book')} Muat Turun PDF</button>
    </div>
  `;

  open(`Slip Gaji — ${esc(slip.user_name)} (${formatMyMonthYear(slip.year_month)})`,contentHtml);

  document.querySelector('#btn-print-payslip')?.addEventListener('click',()=>{
    window.print();
  });
  document.querySelector('#btn-pdf-payslip')?.addEventListener('click',()=>{
    downloadPayslipPdf(slip);
  });
}

function renderDraftOtherDedItem(uid,item={}){
  const amt=Number(item.amount||0);
  return `
    <div class="draft-other-ded-row" data-user-id="${esc(uid)}" style="display:flex;gap:6px;align-items:center;margin-bottom:4px">
      <input type="text" class="draft-od-desc" maxlength="150" placeholder="Penerangan potongan" value="${esc(item.description||'')}" style="flex:1;min-width:110px;padding:4px 6px;font-size:12px">
      <input type="number" class="draft-od-amt" step="0.01" min="0" placeholder="0.00" value="${amt>0?amt.toFixed(2):''}" style="width:76px;padding:4px 6px;font-size:12px">
      <button type="button" class="secondary mini-btn btn-draft-remove-od" title="Buang potongan" style="padding:3px 6px">${icon('x')}</button>
    </div>
  `;
}

function recalcDraftStaffRow(uid){
  const row=document.querySelector(`tr.draft-staff-row[data-user-id="${uid}"]`);
  if(!row)return;
  const basic=Number(row.dataset.basic)||0;
  const allow=Number(row.dataset.allow)||0;
  const trav=Number(row.dataset.trav)||0;
  const claims=Number(row.dataset.claims)||0;
  const epfEeRate=Number(row.dataset.epfEe)||11;
  const epfErRate=Number(row.dataset.epfEr)||13;
  const socsoCat=row.dataset.socsoCat||'cat1';
  const eisActive=row.dataset.eisActive==='1';
  const skbbkActive=row.dataset.skbbkActive==='1';

  const monthlyWages=Math.max(0,basic+allow);
  const orp=basic>0?(basic/26):0;
  const days=Math.min(31,Math.max(0,Number(row.querySelector('.draft-unpaid-days-input')?.value||0)||0));
  const unpaidDed=days>0?Math.min(monthlyWages,Math.round(orp*days*100)/100):0;
  const earnedStatutory=Math.max(0,Math.round((monthlyWages-unpaidDed)*100)/100);

  const calc=calcStatutoryPreview(earnedStatutory,0,epfEeRate,epfErRate,socsoCat,eisActive,skbbkActive);
  const pcb=Math.max(0,Math.round((Number(row.querySelector('.draft-pcb-input')?.value||0)||0)*100)/100);

  let otherSum=0;
  row.querySelectorAll('.draft-other-ded-row').forEach(odRow=>{
    const desc=(odRow.querySelector('.draft-od-desc')?.value||'').trim();
    const amt=Math.max(0,Number(odRow.querySelector('.draft-od-amt')?.value||0)||0);
    if(desc&&amt>0)otherSum+=amt;
  });
  otherSum=Math.round(otherSum*100)/100;

  const statEe=Math.round((calc.epf_employee+calc.socso_employee+calc.eis_employee)*100)/100;
  const totDed=Math.round((statEe+pcb+otherSum)*100)/100;
  const gross=Math.round((calc.gross+trav)*100)/100;
  const net=Math.round(((gross+claims)-totDed)*100)/100;

  const rmCell=row.querySelector('.unpaid-leave-rm');
  if(rmCell){
    rmCell.textContent=unpaidDed>0?`Potongan: -${formatRM(unpaidDed)}`:'Potongan: RM 0.00';
    rmCell.style.color=unpaidDed>0?'var(--red)':'var(--muted)';
  }
  const statCell=row.querySelector('.draft-stat-cell');
  if(statCell)statCell.textContent=formatRM(statEe);
  const netCell=row.querySelector('.draft-net-cell');
  if(netCell)netCell.textContent=formatRM(net);
}

function collectDraftOverrides(){
  const overrides={};
  document.querySelectorAll('tr.draft-staff-row').forEach(row=>{
    const uid=row.dataset.userId;
    if(!uid)return;
    const days=Math.min(31,Math.max(0,Number(row.querySelector('.draft-unpaid-days-input')?.value||0)||0));
    const pcb=Math.max(0,Math.round((Number(row.querySelector('.draft-pcb-input')?.value||0)||0)*100)/100);
    const otherDeductions=[];
    row.querySelectorAll('.draft-other-ded-row').forEach(odRow=>{
      const desc=(odRow.querySelector('.draft-od-desc')?.value||'').trim();
      const amt=Math.round((Number(odRow.querySelector('.draft-od-amt')?.value||0)||0)*100)/100;
      if(desc&&amt>0)otherDeductions.push({description:desc,amount:amt});
    });
    overrides[uid]={unpaid_leave_days:days,pcb,other_deductions:otherDeductions};
  });
  return overrides;
}

function openProcessPayrollDialog(ym=selectedPayrollMonth){
  selectedPayrollMonth=ym;
  const pendingClaims=adminPayrollDataState.approvedClaims||[];
  const users=adminPayrollDataState.users||[];
  const profiles=adminPayrollDataState.profiles||[];
  const runs=adminPayrollDataState.runs||[];
  const curRun=runs.find(r=>r.year_month===ym);
  const existingSlips=(adminPayrollDataState.payslips||[]).filter(s=>s.year_month===ym);

  const staffRows=users.map(u=>{
    const prof=profiles.find(p=>p.user_id===u.id)||{};
    const basic=Number(prof.basic_salary||0);
    const allow=Number(prof.fixed_allowance||0);
    const trav=Number(prof.travelling_allowance||0);
    const epfEe=Number(prof.epf_employee_rate??11);
    const epfEr=Number(prof.epf_employer_rate??13);
    const socsoCat=prof.socso_category||'cat1';
    const eisActive=prof.eis_active!==undefined?(Number(prof.eis_active)?1:0):1;
    const skbbkActive=prof.skbbk_active!==undefined?(Number(prof.skbbk_active)?1:0):1;

    const monthlyWages=Math.max(0,basic+allow);
    const orp=basic>0?(basic/26):0;
    const prevSlip=existingSlips.find(s=>s.user_id===u.id);

    let prevDays=0;
    let prevPcb=Number(prof.monthly_pcb||0);
    let prevOther=parseOtherDeductions(prof.other_deductions_json).filter(d=>Number(d.amount)>0);
    let claimSum=pendingClaims.filter(c=>c.user_id===u.id).reduce((a,c)=>a+Number(c.amount||0),0);

    if(prevSlip){
      prevPcb=Number(prevSlip.pcb_amount||0);
      try{
        const det=typeof prevSlip.details_json==='string'?JSON.parse(prevSlip.details_json||'{}'):(prevSlip.details_json||{});
        prevDays=Number(det.unpaid_leave?.days||0)||0;
        if(Array.isArray(det.other_deductions))prevOther=det.other_deductions;
        if(curRun?.status==='Approved')claimSum=Number(prevSlip.medical_claims||0);
      }catch{}
    }

    const prevDed=prevDays>0?Math.min(monthlyWages,Math.round((orp*prevDays)*100)/100):0;
    const earnedStat=Math.max(0,monthlyWages-prevDed);
    const calc=calcStatutoryPreview(earnedStat,0,epfEe,epfEr,socsoCat,!!eisActive,!!skbbkActive);
    const statEe=Math.round((calc.epf_employee+calc.socso_employee+calc.eis_employee)*100)/100;
    const otherSum=prevOther.reduce((a,d)=>a+Number(d.amount||0),0);
    const net=Math.round(((calc.gross+trav+claimSum)-(statEe+prevPcb+otherSum))*100)/100;
    const odHtml=prevOther.map(od=>renderDraftOtherDedItem(u.id,od)).join('');

    return `
      <tr class="draft-staff-row" data-user-id="${esc(u.id)}" data-basic="${basic.toFixed(2)}" data-allow="${allow.toFixed(2)}" data-trav="${trav.toFixed(2)}" data-claims="${claimSum.toFixed(2)}" data-epf-ee="${epfEe}" data-epf-er="${epfEr}" data-socso-cat="${esc(socsoCat)}" data-eis-active="${eisActive}" data-skbbk-active="${skbbkActive}">
        <td style="vertical-align:top">
          <b>${esc(u.name)}</b>
          <small style="display:block;color:var(--muted)">Gaji Asas: ${formatRM(basic)}${allow>0?` · Elaun: ${formatRM(allow)}`:''}</small>
          <small style="display:block;color:#0f766e">ORP (÷26): ${formatRM(orp)}/hari</small>
          ${claimSum>0?`<small style="display:block;color:var(--teal)">+Tuntutan: ${formatRM(claimSum)}</small>`:''}
        </td>
        <td style="vertical-align:top;width:135px">
          <div style="display:flex;align-items:center;gap:4px">
            <input type="number" class="draft-unpaid-days-input unpaid-leave-days-input" data-user-id="${esc(u.id)}" data-monthly-wages="${basic.toFixed(2)}" step="0.5" min="0" max="31" value="${prevDays>0?prevDays:''}" placeholder="0" aria-label="Hari cuti tanpa gaji ${esc(u.name)}" style="width:70px;padding:5px 7px">
            <span style="font-size:11px;color:var(--muted)">hari</span>
          </div>
          <div class="unpaid-leave-rm" data-user-id="${esc(u.id)}" style="font-size:11px;margin-top:4px;color:${prevDed>0?'var(--red)':'var(--muted)'};font-weight:700">${prevDed>0?'Potongan: -'+formatRM(prevDed):'Potongan: RM 0.00'}</div>
        </td>
        <td style="vertical-align:top;width:105px">
          <input type="number" class="draft-pcb-input" data-user-id="${esc(u.id)}" step="0.01" min="0" value="${prevPcb>0?prevPcb.toFixed(2):''}" placeholder="0.00" aria-label="PCB ${esc(u.name)}" style="width:88px;padding:5px 7px">
        </td>
        <td style="vertical-align:top;min-width:240px">
          <div class="draft-other-ded-list" data-user-id="${esc(u.id)}">${odHtml}</div>
          <button type="button" class="secondary mini-btn btn-draft-add-od" data-user-id="${esc(u.id)}" style="font-size:11px;padding:3px 8px;margin-top:2px">+ Potongan</button>
        </td>
        <td class="draft-stat-cell" style="vertical-align:top;white-space:nowrap;font-weight:600">${formatRM(statEe)}</td>
        <td class="draft-net-cell" style="vertical-align:top;white-space:nowrap;font-weight:700;color:var(--teal)">${formatRM(net)}</td>
      </tr>
    `;
  }).join('');

  const dlg=document.querySelector('#dialog');
  if(dlg){
    dlg.classList.add('dialog-wide');
    if(!dlg.dataset.enlargeCleanupHooked){
      dlg.dataset.enlargeCleanupHooked='1';
      dlg.addEventListener('close',()=>{
        dlg.classList.remove('dialog-wide','dialog-enlarged');
      });
    }
  }

  open(`Draf Penggajian — ${formatMyMonthYear(ym)}`,`
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:8px">
      <p class="dialog-copy" style="margin:0;flex:1;min-width:240px">Semak dan ubah semua potongan (Cuti Tanpa Gaji, PCB &amp; Potongan Lain-lain) untuk bulan <strong>${formatMyMonthYear(ym)}</strong> sebelum meluluskan. Perubahan di sini hanya untuk bulan ini dan tidak mengubah Profil Gaji tetap.</p>
      <button type="button" class="secondary mini-btn" id="btn-toggle-enlarge-dialog" style="white-space:nowrap">⤢ Besarkan (Skrin Penuh)</button>
    </div>
    <div style="font-size:11px;color:var(--muted);margin-bottom:10px">
      • <b>Potongan Cuti Tanpa Gaji (Akta Kerja 1955 Seksyen 60I)</b>: <b>Gaji Asas (Basic) ÷ 26 × Hari</b> (melaraskan KWSP/PERKESO/SIP secara automatik).<br>
      • <b>Status Draf</b>: Slip gaji tidak akan dipaparkan kepada staf sehingga anda menekan <b>Luluskan &amp; Jalankan</b>.
    </div>
    <div class="hr-table-wrap draft-table-scroll" style="max-height:420px;overflow:auto;border:1px solid var(--line);border-radius:10px;margin-bottom:14px">
      <table class="hr-table draft-payroll-table" style="min-width:860px">
        <thead>
          <tr>
            <th>Staf &amp; Gaji Asas</th>
            <th>Cuti Tanpa Gaji (Unpaid Leave)</th>
            <th>PCB (RM)</th>
            <th>Potongan Lain-lain</th>
            <th>Statutori (Pekerja)</th>
            <th>Gaji Bersih</th>
          </tr>
        </thead>
        <tbody>${staffRows||'<tr><td colspan="6" class="empty">Tiada staf aktif.</td></tr>'}</tbody>
      </table>
    </div>
    <div class="dialog-actions" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
      <button class="secondary" type="button" data-cancel>Batal</button>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="secondary" type="button" id="btn-save-draft-payroll" style="border-color:#d97706;color:#92400e;background:#fffbeb">${icon('clipboard')} Simpan Draf</button>
        <button class="primary" type="button" id="btn-approve-payroll" style="background:#0d6955">${icon('check')} Luluskan &amp; Jalankan Penggajian</button>
      </div>
    </div>
  `);
}

// ==========================================
// 4. EVENT LISTENERS FOR LEAVE, CLAIMS & PAYROLL
// ==========================================
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');
  if(!b)return;

  // Leave tab buttons
  if(b.id==='leave-tab-my'){
    leaveActiveTab='my_leaves';
    await leavesWorkspace();
  }
  if(b.id==='leave-tab-admin'){
    leaveActiveTab='admin_leaves';
    await leavesWorkspace();
  }
  if(b.id==='leave-tab-quota'){
    leaveActiveTab='admin_quota';
    await leavesWorkspace();
  }
  if(b.id==='btn-apply-leave'){
    openApplyLeaveDialog();
  }
  if(b.id==='btn-add-staff-quota'){
    openEditQuotaDialog('');
  }
  if(b.dataset.editQuota){
    openEditQuotaDialog(b.dataset.editQuota);
  }
  if(b.id==='btn-export-leaves-csv')exportLeavesReport('csv');
  if(b.id==='btn-export-leaves-excel')exportLeavesReport('excel');
  if(b.id==='btn-export-leaves-pdf')exportLeavesReport('pdf');

  if(b.dataset.viewMc){
    const l=myLeaveData.leaves.find(x=>x.id===b.dataset.viewMc)||adminLeaveData.leaves.find(x=>x.id===b.dataset.viewMc);
    if(l?.attachment_url){
      const docTitle=l.leave_type==='hospitalisation'?'Surat Hospitalisasi / MC — ':l.leave_type==='medical'?'Sijil Cuti Sakit (MC) — ':'Dokumen Sokongan Cuti — ';
      showImageLightbox(docTitle+l.user_name,l.attachment_url,l.attachment_name||'');
    }
  }
  if(b.dataset.leaveAction){
    openReviewActionDialog('leave',b.dataset.leaveId,b.dataset.leaveAction);
  }

  // Claim tab buttons
  if(b.id==='claim-tab-my'){
    claimActiveTab='my_claims';
    await claimsWorkspace();
  }
  if(b.id==='claim-tab-admin'){
    claimActiveTab='admin_claims';
    await claimsWorkspace();
  }
  if(b.id==='claim-tab-allowances'){
    claimActiveTab='admin_allowances';
    await claimsWorkspace();
  }
  if(b.id==='btn-apply-claim'){
    openApplyClaimDialog();
  }
  if(b.id==='btn-add-claim-limit'){
    openEditClaimLimitDialog('');
  }
  if(b.dataset.editClaimLimit){
    openEditClaimLimitDialog(b.dataset.editClaimLimit);
  }
  if(b.id==='btn-export-claims-csv')exportClaimsReport('csv');
  if(b.id==='btn-export-claims-excel')exportClaimsReport('excel');
  if(b.id==='btn-export-claims-pdf')exportClaimsReport('pdf');

  if(b.dataset.viewReceipt){
    const c=myClaimData.claims.find(x=>x.id===b.dataset.viewReceipt)||adminClaimData.claims.find(x=>x.id===b.dataset.viewReceipt);
    if(c?.receipt_url){
      showImageLightbox('Resit Rawatan Klinik — '+c.clinic_name,c.receipt_url,c.receipt_name||'');
    }
  }
  if(b.dataset.claimAction){
    openReviewActionDialog('claim',b.dataset.claimId,b.dataset.claimAction);
  }

  // Payroll tab buttons
  if(b.id==='payroll-tab-my'){
    payrollActiveTab='my_slips';
    await payrollWorkspace();
  }
  if(b.id==='payroll-tab-runs'){
    payrollActiveTab='runs';
    await payrollWorkspace();
  }
  if(b.id==='payroll-tab-profiles'){
    payrollActiveTab='profiles';
    await payrollWorkspace();
  }
  if(b.id==='btn-process-payroll'){
    openProcessPayrollDialog();
  }
  if(b.id==='btn-toggle-enlarge-dialog'){
    const dlg=document.querySelector('#dialog');
    if(dlg){
      const enlarged=dlg.classList.toggle('dialog-enlarged');
      b.textContent=enlarged?'⤡ Kecilkan':'⤢ Besarkan (Skrin Penuh)';
    }
  }
  if(b.dataset.editDraftPayroll){
    openProcessPayrollDialog(b.dataset.editDraftPayroll);
  }
  if(b.classList.contains('btn-draft-add-od')){
    const uid=b.dataset.userId;
    const list=document.querySelector(`.draft-other-ded-list[data-user-id="${uid}"]`);
    if(list){
      list.insertAdjacentHTML('beforeend',renderDraftOtherDedItem(uid));
    }
  }
  if(b.classList.contains('btn-draft-remove-od')){
    const odRow=b.closest('.draft-other-ded-row');
    const uid=odRow?.dataset.userId;
    odRow?.remove();
    if(uid)recalcDraftStaffRow(uid);
  }
  if(b.id==='btn-save-draft-payroll'||b.id==='btn-approve-payroll'){
    const approve=b.id==='btn-approve-payroll';
    b.disabled=true;
    try{
      const overrides=collectDraftOverrides();
      const res=await api('admin_payroll_run_process',{year_month:selectedPayrollMonth,overrides,approve});
      dialog.close();
      notify(res.message||(approve?'Penggajian berjaya diluluskan.':'Draf penggajian berjaya disimpan.'));
      await payrollWorkspace();
    }catch(err){
      notify('Gagal memproses gaji: '+err.message);
    }finally{
      b.disabled=false;
    }
  }
  if(b.id==='btn-quick-approve-payroll'){
    b.disabled=true;
    try{
      const existingSlips=(adminPayrollDataState.payslips||[]).filter(s=>s.year_month===selectedPayrollMonth);
      const overrides={};
      existingSlips.forEach(s=>{
        let days=0,od=[];
        try{
          const det=typeof s.details_json==='string'?JSON.parse(s.details_json||'{}'):(s.details_json||{});
          days=Number(det.unpaid_leave?.days||0)||0;
          if(Array.isArray(det.other_deductions))od=det.other_deductions;
        }catch{}
        overrides[s.user_id]={unpaid_leave_days:days,pcb:Number(s.pcb_amount||0),other_deductions:od};
      });
      const res=await api('admin_payroll_run_process',{year_month:selectedPayrollMonth,overrides,approve:true});
      notify(res.message||'Penggajian berjaya diluluskan.');
      await payrollWorkspace();
    }catch(err){
      notify('Gagal meluluskan penggajian: '+err.message);
    }finally{
      b.disabled=false;
    }
  }
  if(b.dataset.selectPayrollMonth){
    selectedPayrollMonth=b.dataset.selectPayrollMonth;
    await payrollWorkspace();
  }
  if(b.dataset.exportKwsp){
    await downloadKwspBorangA(b.dataset.exportKwsp);
  }
  if(b.dataset.exportSocsoEis){
    await downloadSocsoEisTxt(b.dataset.exportSocsoEis);
  }
  if(b.dataset.editPayrollProf){
    openEditPayrollProfileDialog(b.dataset.editPayrollProf);
  }
  if(b.id==='btn-add-other-deduction'){
    const list=document.querySelector('#other-deductions-list');
    if(list){
      if(list.querySelectorAll('.other-deduction-row').length>=20){
        notify('Maksimum 20 potongan lain-lain dibenarkan.');
        return;
      }
      document.querySelector('#other-ded-empty')?.remove();
      list.insertAdjacentHTML('beforeend',renderOtherDeductionRow());
      list.querySelector('.other-deduction-row:last-child .other-ded-desc')?.focus();
    }
  }
  if(b.classList.contains('btn-remove-other-ded')){
    const list=document.querySelector('#other-deductions-list');
    b.closest('.other-deduction-row')?.remove();
    if(list&&!list.querySelector('.other-deduction-row')){
      list.innerHTML='<p id="other-ded-empty" style="margin:0;font-size:11px;color:var(--muted)">Tiada potongan lain-lain ditetapkan.</p>';
    }
    updatePayrollProfilePreview();
  }
  if(b.dataset.viewPayslip){
    openPayslipModal(b.dataset.viewPayslip);
  }
  if(b.dataset.pdfPayslip){
    const slip=findPayslipById(b.dataset.pdfPayslip);
    if(slip){
      b.disabled=true;
      try{
        await downloadPayslipPdf(slip);
      }finally{
        b.disabled=false;
      }
    }
  }
});

document.addEventListener('input',e=>{
  if(e.target?.closest?.('#admin-payroll-profile-form'))updatePayrollProfilePreview();
});

document.addEventListener('wheel',e=>{
  if(e.target?.type==='number'&&e.target.closest?.('#admin-payroll-profile-form')){
    e.preventDefault();
    e.target.blur();
  }
},{passive:false});

document.addEventListener('change',async e=>{
  if(e.target?.closest?.('#admin-payroll-profile-form'))updatePayrollProfilePreview();
  if(e.target.id==='payroll-month-select'){
    selectedPayrollMonth=e.target.value;
    await payrollWorkspace();
  }
});

document.addEventListener('submit',async e=>{
  if(e.target.id==='admin-review-action-form'){
    e.preventDefault();
    const form=e.target;
    const btn=form.querySelector('button[type="submit"]');
    btn.disabled=true;
    const errEl=document.querySelector('#review-action-error');
    if(errEl)errEl.textContent='';
    try{
      const f=new FormData(form);
      const kind=form.dataset.kind;
      const id=form.dataset.id;
      const actionType=form.dataset.action;
      const note=f.get('admin_notes')||'';
      if(kind==='leave'){
        await api('admin_leave_action',{id,action_type:actionType,admin_notes:note});
        dialog.close();
        notify('Permohonan cuti telah berjaya '+(actionType==='Approved'?'diluluskan':'ditolak')+'.');
        await leavesWorkspace();
      }else{
        await api('admin_claim_action',{id,action_type:actionType,admin_notes:note});
        dialog.close();
        notify('Tuntutan perubatan berjaya '+(actionType==='Approved'?'diluluskan':'ditolak')+'.');
        await claimsWorkspace();
      }
    }catch(err){
      if(errEl)errEl.textContent=err.message;
    }finally{
      btn.disabled=false;
    }
  }

  if(e.target.id==='apply-leave-form'){
    e.preventDefault();
    const btn=e.target.querySelector('button[type="submit"]');
    btn.disabled=true;
    const errEl=document.querySelector('#apply-leave-error');
    if(errEl)errEl.textContent='';

    try{
      const f=new FormData(e.target);
      const leaveType=String(f.get('leave_type')||'annual');
      const fileIn=document.querySelector('#mc-file-input');
      const file=fileIn?.files?.[0]||null;
      let attachmentUrl='';
      let attachmentName='';

      if((leaveType==='medical'||leaveType==='hospitalisation') && !file){
        throw new Error('Wajib memuat naik foto atau dokumen PDF sijil cuti sakit (MC) / pengesahan hospital.');
      }
      if(file){
        validateAttachmentFile(file);
        attachmentUrl=await fileToBase64(file);
        if(attachmentUrl.length>9500000)throw new Error('Saiz fail selepas diproses terlalu besar. Sila pilih fail bawah 6 MB.');
        attachmentName=file.name;
      }

      await api('apply_leave',{
        leave_type:leaveType,
        start_date:f.get('start_date'),
        end_date:f.get('end_date'),
        days_count:f.get('days_count'),
        reason:f.get('reason'),
        attachment_url:attachmentUrl,
        attachment_name:attachmentName
      });

      dialog.close();
      notify('Permohonan cuti berjaya dihantar dan menunggu kelulusan Pentadbir.');
      await leavesWorkspace();
    }catch(err){
      if(errEl)errEl.textContent=err.message;
    }finally{
      btn.disabled=false;
    }
  }

  if(e.target.id==='admin-quota-form'){
    e.preventDefault();
    const btn=e.target.querySelector('button[type="submit"]');
    btn.disabled=true;
    const errEl=document.querySelector('#admin-quota-error');
    if(errEl)errEl.textContent='';

    try{
      const f=new FormData(e.target);
      await api('admin_leave_balance_save',{
        user_id:f.get('user_id'),
        year:f.get('year'),
        annual_total:f.get('annual_total'),
        annual_carry_forward:f.get('annual_carry_forward'),
        carry_forward_max:f.get('carry_forward_max'),
        medical_total:f.get('medical_total'),
        hospitalisation_total:f.get('hospitalisation_total'),
        maternity_total:f.get('maternity_total')
      });

      dialog.close();
      notify('Kuota cuti staf berjaya disimpan.');
      await leavesWorkspace();
    }catch(err){
      if(errEl)errEl.textContent=err.message;
    }finally{
      btn.disabled=false;
    }
  }

  if(e.target.id==='apply-claim-form'){
    e.preventDefault();
    const btn=e.target.querySelector('button[type="submit"]');
    btn.disabled=true;
    const errEl=document.querySelector('#apply-claim-error');
    if(errEl)errEl.textContent='';

    try{
      const f=new FormData(e.target);
      const fileIn=document.querySelector('#claim-file-input');
      const file=fileIn?.files?.[0];
      if(!file){
        throw new Error('Wajib memuat naik foto atau dokumen PDF resit bil klinik.');
      }
      validateAttachmentFile(file);
      const receiptUrl=await fileToBase64(file);
      if(receiptUrl.length>9500000)throw new Error('Saiz fail resit selepas diproses terlalu besar. Sila pilih fail bawah 6 MB.');

      await api('apply_claim',{
        treatment_date:f.get('treatment_date'),
        clinic_name:f.get('clinic_name'),
        amount:f.get('amount'),
        notes:f.get('notes'),
        receipt_url:receiptUrl,
        receipt_name:file.name
      });

      dialog.close();
      notify('Tuntutan perubatan berjaya dihantar dan menunggu kelulusan Admin.');
      await claimsWorkspace();
    }catch(err){
      if(errEl)errEl.textContent=err.message;
    }finally{
      btn.disabled=false;
    }
  }

  if(e.target.id==='admin-claim-limit-form'){
    e.preventDefault();
    const btn=e.target.querySelector('button[type="submit"]');
    btn.disabled=true;
    const errEl=document.querySelector('#admin-claim-limit-error');
    if(errEl)errEl.textContent='';

    try{
      const f=new FormData(e.target);
      await api('admin_claim_balance_save',{
        user_id:f.get('user_id'),
        year:f.get('year'),
        annual_limit:f.get('annual_limit')
      });

      dialog.close();
      notify('Had elaun perubatan staf berjaya disimpan.');
      await claimsWorkspace();
    }catch(err){
      if(errEl)errEl.textContent=err.message;
    }finally{
      btn.disabled=false;
    }
  }

  if(e.target.id==='admin-payroll-profile-form'){
    e.preventDefault();
    const btn=e.target.querySelector('button[type="submit"]');
    btn.disabled=true;
    const errEl=document.querySelector('#admin-payroll-prof-error');
    if(errEl)errEl.textContent='';

    try{
      const f=new FormData(e.target);
      const otherDeductions=[];
      for(const row of e.target.querySelectorAll('.other-deduction-row')){
        const desc=(row.querySelector('.other-ded-desc')?.value||'').trim();
        const amtRaw=(row.querySelector('.other-ded-amt')?.value||'').trim();
        if(!desc&&!amtRaw)continue;
        const amt=Number(amtRaw);
        if(!desc)throw new Error('Sila masukkan penerangan bagi setiap potongan lain-lain.');
        if(desc.length>150)throw new Error('Penerangan potongan lain-lain maksimum 150 aksara.');
        if(!Number.isFinite(amt)||amt<=0)throw new Error('Jumlah potongan lain-lain mestilah melebihi RM 0.00.');
        otherDeductions.push({description:desc,amount:Number(amt.toFixed(2))});
      }
      if(otherDeductions.length>20)throw new Error('Maksimum 20 potongan lain-lain dibenarkan.');

      await api('admin_payroll_profile_save',{
        user_id:f.get('user_id'),
        ic_no:f.get('ic_no'),
        epf_no:f.get('epf_no'),
        socso_no:f.get('socso_no'),
        income_tax_no:f.get('income_tax_no'),
        bank_name:f.get('bank_name'),
        bank_acc_no:f.get('bank_acc_no'),
        basic_salary:f.get('basic_salary'),
        fixed_allowance:f.get('fixed_allowance'),
        travelling_allowance:f.get('travelling_allowance'),
        epf_employee_rate:f.get('epf_employee_rate'),
        epf_employer_rate:f.get('epf_employer_rate'),
        socso_category:f.get('socso_category'),
        eis_active:f.get('eis_active')?1:0,
        skbbk_active:f.get('skbbk_active')?1:0,
        monthly_pcb:f.get('monthly_pcb'),
        other_deductions:otherDeductions
      });

      dialog.close();
      notify('Profil gaji staf berjaya disimpan.');
      await payrollWorkspace();
    }catch(err){
      if(errEl)errEl.textContent=err.message;
    }finally{
      btn.disabled=false;
    }
  }
});

document.addEventListener('input',(e)=>{
  const draftRow=e.target.closest('tr.draft-staff-row');
  if(draftRow&&draftRow.dataset.userId){
    recalcDraftStaffRow(draftRow.dataset.userId);
    return;
  }
  const input=e.target.closest('.unpaid-leave-days-input');
  if(!input)return;
  const uid=input.dataset.userId;
  const wages=Number(input.dataset.monthlyWages)||0;
  const days=Math.max(0,Number(input.value)||0);
  const orp=wages/26;
  const ded=days>0?Math.min(wages,Math.round(orp*days*100)/100):0;
  const cell=document.querySelector(`.unpaid-leave-rm[data-user-id="${uid}"]`);
  if(cell){
    cell.textContent=ded>0?`- ${formatRM(ded)}`:'RM 0.00';
    cell.style.color=ded>0?'var(--danger)':'var(--muted)';
  }
});

