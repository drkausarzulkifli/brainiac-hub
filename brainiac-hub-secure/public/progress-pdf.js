// Uniform branded Progress Report PDF generator for Beruntung Brainiac (OT & ST, jsPDF).

function createProgressPdf(r, PDF, fonts, logo = null) {
 const doc = new PDF({ unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
 doc.addFileToVFS('NotoSans-Regular.ttf', fonts.regular);
 doc.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');
 doc.addFileToVFS('NotoSans-Bold.ttf', fonts.bold);
 doc.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold');

 const brand = (typeof brainiacBrand !== 'undefined' && brainiacBrand) ? brainiacBrand : {
  name: 'Beruntung Brainiac',
  owner: 'Beruntung Brainiac Enterprise',
  ssm: '202503030392 (003694359-M)',
  tagline: 'LEARN • PLAY • GROW',
  description: 'Pusat Terapi Perkembangan Kanak-Kanak'
 };

 const isDraft = r.status !== 'Lengkap';
 const isOt = r.discipline === 'ot';
 const reportTitle = isOt
  ? 'OCCUPATIONAL THERAPY PROGRESS REPORT'
  : 'SPEECH & LANGUAGE THERAPY PROGRESS REPORT';
 const headerTag = isDraft ? 'DRAF / DRAFT · PROGRESS REPORT' : 'CLINICAL PROGRESS REPORT';

 doc.setProperties({
  title: `${reportTitle} — ${r.studentName || 'Client'}`,
  author: brand.name,
  subject: `${reportTitle} (${r.date || ''})`,
  creator: 'Brainiac Hub EHR'
 });

 const C = {
  navy: [0, 32, 63],
  blue: [0, 152, 219],
  yellow: [255, 210, 0],
  ink: [26, 42, 54],
  muted: [78, 96, 112],
  tint: [244, 248, 250],
  secBg: [236, 244, 248],
  border: [209, 222, 230],
  draftBg: [254, 247, 224],
  draftBorder: [224, 174, 42],
  draftInk: [122, 82, 0]
 };

 const left = 18, right = 192, width = right - left, contentTop = 43, bottom = 272;
 let y = contentTop;
 const clean = v => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
 const fmtDate = iso => (typeof formatPdfDate === 'function' ? formatPdfDate(iso) : (iso || '—'));
 const fmtAge = (dob, dt) => (typeof formatPdfAge === 'function' ? formatPdfAge(dob, dt) : (assessmentAge(dob, dt) || '—'));

 function drawHeader() {
  if (logo) {
   try {
    const info = doc.getImageProperties(logo);
    const w = 60, h = w * info.height / info.width;
    doc.addImage(logo, 'PNG', left, 7, w, Math.min(h, 24));
   } catch {
    doc.setFont('NotoSans', 'bold'); doc.setFontSize(14); doc.setTextColor(...C.navy);
    doc.text(brand.name.toUpperCase(), left, 16);
   }
  } else {
   doc.setFont('NotoSans', 'bold'); doc.setFontSize(14); doc.setTextColor(...C.navy);
   doc.text(brand.name.toUpperCase(), left, 16);
  }
  doc.setFont('NotoSans', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...C.blue);
  doc.text(headerTag, right, 12, { align: 'right' });
  doc.setFont('NotoSans', 'normal'); doc.setFontSize(8); doc.setTextColor(...C.muted);
  doc.text(brand.description, right, 18, { align: 'right' });
  doc.setFontSize(7.2);
  doc.text(`${brand.owner} · SSM ${brand.ssm}`, right, 23, { align: 'right' });
  doc.setDrawColor(...C.yellow); doc.setLineWidth(1.1); doc.line(left, 32, right, 32);
  doc.setDrawColor(...C.navy); doc.setLineWidth(0.35); doc.line(left, 34, right, 34);
 }

 function newPage() {
  doc.addPage();
  drawHeader();
  y = contentTop;
 }

 function ensureSpace(h) {
  if (y + h > bottom) newPage();
 }

 function writeParagraph(text, { size = 9.5, bold = false, color = C.ink, after = 2.5, x = left, maxW = width } = {}) {
  const val = clean(text) || 'Belum diisi';
  doc.setFont('NotoSans', bold ? 'bold' : 'normal');
  doc.setFontSize(size);
  doc.setTextColor(...color);
  const lines = doc.splitTextToSize(val, maxW);
  const lh = size * 0.48;
  for (const line of lines) {
   if (y + lh > bottom) newPage();
   doc.setFont('NotoSans', bold ? 'bold' : 'normal');
   doc.setFontSize(size);
   doc.setTextColor(...color);
   doc.text(line, x, y);
   y += lh;
  }
  y += after;
 }

 function sectionHeader(numStr, titleText, subText) {
  ensureSpace(16);
  y += 2;
  doc.setFillColor(...C.secBg);
  doc.roundedRect(left, y - 4.5, width, subText ? 11.5 : 8, 1.5, 1.5, 'F');
  doc.setFillColor(...C.navy);
  doc.rect(left, y - 4.5, 2.2, subText ? 11.5 : 8, 'F');
  doc.setFont('NotoSans', 'bold'); doc.setFontSize(10); doc.setTextColor(...C.navy);
  doc.text(`${numStr ? numStr + ' · ' : ''}${clean(titleText)}`, left + 5, y + 0.5);
  if (subText) {
   doc.setFont('NotoSans', 'normal'); doc.setFontSize(7.8); doc.setTextColor(...C.muted);
   doc.text(clean(subText), left + 5, y + 4.8);
  }
  y += (subText ? 10 : 7);
 }

 drawHeader();

 // Title Banner
 doc.setFont('NotoSans', 'bold'); doc.setFontSize(15); doc.setTextColor(...C.navy);
 doc.text(reportTitle, left, y);
 y += 5.5;
 doc.setFont('NotoSans', 'normal'); doc.setFontSize(8); doc.setTextColor(...C.muted);
 doc.text('CONFIDENTIAL · SULIT — Release only with authorised parental/guardian consent.', left, y);
 y += 5;

 if (isDraft) {
  doc.setFillColor(...C.draftBg); doc.setDrawColor(...C.draftBorder); doc.setLineWidth(0.35);
  doc.roundedRect(left, y - 3.5, width, 9, 1.5, 1.5, 'FD');
  doc.setFont('NotoSans', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...C.draftInk);
  doc.text('DRAF / DRAFT — Belum disahkan lengkap oleh terapis pelapor.', left + 3, y + 2);
  y += 9;
 }

 // Client & Report Metadata Card
 const metaRows = [
  ['Name of Client', clean(r.studentName) || '—', 'Report Date', fmtDate(r.date)],
  ['Date of Birth', fmtDate(r.dob), 'Age at Report', fmtAge(r.dob, r.date)],
  ['Discipline', isOt ? 'Occupational Therapy (OT)' : 'Speech Therapy (ST)', 'Therapist / Reporter', clean(r.therapistName) || '—'],
  ['Diagnosis / Referral', clean(r.diagnosis) || '—', 'Status', clean(r.status) || 'Draf']
 ];
 const cardH = metaRows.length * 10 + 4;
 ensureSpace(cardH + 4);
 doc.setFillColor(...C.tint); doc.setDrawColor(...C.border); doc.setLineWidth(0.3);
 doc.roundedRect(left, y, width, cardH, 2, 2, 'FD');
 let cy = y + 5.5;
 const col2X = left + width / 2 + 2;
 const colW = width / 2 - 6;
 for (const [l1, v1, l2, v2] of metaRows) {
  doc.setFont('NotoSans', 'bold'); doc.setFontSize(7.3); doc.setTextColor(...C.muted);
  doc.text(l1.toUpperCase(), left + 4, cy);
  doc.text(l2.toUpperCase(), col2X, cy);
  doc.setFont('NotoSans', 'normal'); doc.setFontSize(9); doc.setTextColor(...C.ink);
  const v1Line = doc.splitTextToSize(v1, colW)[0] || '—';
  const v2Line = doc.splitTextToSize(v2, colW)[0] || '—';
  doc.text(v1Line, left + 4, cy + 4);
  doc.text(v2Line, col2X, cy + 4);
  cy += 10;
 }
 y += cardH + 5;

 // 01 Background Information
 sectionHeader('01', 'BACKGROUND INFORMATION', 'Latar belakang & sejarah intervensi');
 writeParagraph(r.background);

 // 02 Goals Targeted, Baseline & Current Status
 sectionHeader('02', 'GOALS TARGETED, BASELINE & CURRENT STATUS', isOt ? 'Matlamat OT, baseline dan perkembangan semasa' : 'Matlamat ST, baseline dan perkembangan semasa');
 const goals = Array.isArray(r.goals) ? r.goals : [];
 if (!goals.length) {
  writeParagraph('Belum diisi');
 } else {
  goals.forEach((g, i) => {
   ensureSpace(22);
   doc.setFont('NotoSans', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...C.navy);
   doc.text(`${i + 1}. ${clean(g.domain) || 'Domain belum diisi'}`, left + 2, y);
   y += 4.5;
   writeParagraph(`Goal: ${clean(g.target) || 'Belum diisi'}`, { size: 9, after: 1.5, x: left + 4, maxW: width - 4 });
   writeParagraph(`Baseline: ${clean(g.baseline) || 'Belum diisi'}`, { size: 9, after: 1.5, x: left + 4, maxW: width - 4 });
   writeParagraph(`Current Status: ${clean(g.current) || 'Belum diisi'}`, { size: 9, after: 3.5, x: left + 4, maxW: width - 4 });
  });
 }

 // 03 Summary & Recommendations
 sectionHeader('03', 'SUMMARY & RECOMMENDATIONS', 'Rumusan perkembangan dan cadangan susulan');
 writeParagraph(r.summary);
 if (clean(r.receptiveLevel)) writeParagraph(`Receptive Language Skills: ${clean(r.receptiveLevel)}`, { bold: true, after: 1.5 });
 if (clean(r.expressiveLevel)) writeParagraph(`Expressive Language Skills: ${clean(r.expressiveLevel)}`, { bold: true, after: 2.5 });
 writeParagraph(r.recommendations);

 // 04 Reported By
 sectionHeader('04', 'REPORTED BY', 'Pengesahan terapis / pelapor');
 writeParagraph(clean(r.therapistName) || 'Belum dipilih', { bold: true, after: 1 });
 const reporterMeta = [clean(r.reporterRole), clean(r.registration), clean(r.phone) ? 'Tel.: ' + clean(r.phone) : ''].filter(Boolean).join(' · ');
 if (reporterMeta) writeParagraph(reporterMeta, { size: 8.8, color: C.muted, after: 2 });
 writeParagraph('This report is based on information and findings obtained during assessment and therapy sessions only.', { size: 8, color: C.muted, after: 2 });

 // Footer on all pages
 const totalPages = doc.getNumberOfPages();
 for (let i = 1; i <= totalPages; i++) {
  doc.setPage(i);
  doc.setDrawColor(...C.border); doc.setLineWidth(0.25);
  doc.line(left, 280, right, 280);
  doc.setFont('NotoSans', 'normal'); doc.setFontSize(7); doc.setTextColor(...C.muted);
  doc.text(`${brand.tagline} · ${isDraft ? 'CONFIDENTIAL · DRAFT' : 'CONFIDENTIAL'}`, left, 285);
  doc.text(`Page ${i} / ${totalPages}`, right, 285, { align: 'right' });
  doc.setFontSize(6.5);
  doc.text(`${brand.owner} · SSM ${brand.ssm}`, left, 289.5);
 }

 return doc;
}

let progressFontsPromise;
function loadProgressFonts() {
 if (!progressFontsPromise) {
  progressFontsPromise = Promise.all(['Regular', 'Bold'].map(async weight => {
   const response = await fetch('/vendor/NotoSans-' + weight + '.ttf');
   if (!response.ok) throw Error('Font unavailable');
   const bytes = new Uint8Array(await response.arrayBuffer());
   let binary = '';
   for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
   return btoa(binary);
  })).then(([regular, bold]) => ({ regular, bold })).catch(e => { progressFontsPromise = null; throw e; });
 }
 return progressFontsPromise;
}

async function downloadProgressPdf() {
 if (!progressCanPdf()) { notify('Simpan laporan dan semua perubahan dahulu.'); return; }
 const r = structuredClone(progressRecords().find(x => x.id === progressActive.id));
 progressPdfBusy = true;
 const button = document.querySelector('#progress-pdf');
 button.disabled = true;
 button.textContent = 'Menjana PDF…';
 try {
  const [fonts, logo] = await Promise.all([loadProgressFonts(), loadBrandLogo()]);
  const pdf = createProgressPdf(r, window.jspdf.jsPDF, fonts, logo);
  const name = (r.studentName || 'murid').normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 60);
  const discTag = r.discipline === 'ot' ? 'OT' : 'ST';
  pdf.save(`progress-report-${discTag}-${name}-${r.date}${r.status === 'Lengkap' ? '' : '-DRAF'}.pdf`);
  notify('PDF versi tersimpan dijana.');
 } catch {
  notify('PDF tidak dapat dijana. Laporan tersimpan kekal; sila cuba lagi.');
 } finally {
  progressPdfBusy = false;
  const current = document.querySelector('#progress-pdf');
  if (current) { current.disabled = !progressCanPdf(); current.textContent = 'Jana PDF'; }
 }
}
