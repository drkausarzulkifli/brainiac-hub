// Client-side .docx / .txt importer for Beruntung Brainiac Progress Reports (OT & ST).
// Supports both explicit Goal/Baseline/Current reports and clinical SOAP-style reports (Subjective / Objective / Impression / Recommendations).

function detectProgressDiscipline(text) {
 const lower = String(text || '').toLowerCase();
 let otScore = 0, stScore = 0;
 for (const kw of ['occupational therapy', 'terapi carakerja', 'sensory processing', 'fine motor', 'gross motor', 'activities of daily living', 'adl', 'visual-motor', 'vestibular', 'proprioceptive', 'tactile', 'praxis', 'occupational therapist']) {
  if (lower.includes(kw)) otScore += kw.length > 10 ? 2 : 1;
 }
 for (const kw of ['speech therapy', 'terapi pertuturan', 'speech & language', 'speech and language', 'receptive language', 'expressive language', 'preverbal', 'articulation', 'phonology', 'speech therapist', 'fluency', 'pragmatic']) {
  if (lower.includes(kw)) stScore += kw.length > 10 ? 2 : 1;
 }
 return otScore > stScore ? 'ot' : 'st';
}

function isKnownDomainHeader(line) {
 const s = String(line || '').trim();
 if (!s || s.length > 80 || /[.!?]$/.test(s) || s.includes(':')) return false;
 return /^(?:activities\s*of\s*daily\s*living(?:\s*\(adl\))?|adl|gross\s*motor(?:\s*skills)?|fine\s*motor(?:\s*skills)?|cognitive(?:\s*skills)?|social\s*communication(?:\s*skills)?|communication(?:\s*&\s*language)?(?:\s*skills)?|sensory\s*processing|behavioral\s*observation(?:\s*(?:and|&)\s*participation)?|behavioural\s*observation(?:\s*(?:and|&)\s*participation)?|personal[\s-]*social(?:\s*skills)?|play\s*skills?|preverbal(?:\s*skills)?|receptive\s*language(?:\s*skills)?|expressive\s*language(?:\s*skills)?|oral[\s-]*motor(?:\s*skills)?|self[\s-]*care|visual[\s-]*motor(?:\s*skills)?|attention(?:\s*(?:and|&)\s*concentration)?)$/i.test(s);
}

function isSubTopicHeader(line) {
 const s = String(line || '').trim();
 if (!s || s.length > 40 || /[.!?,]$/.test(s) || s.includes(':')) return false;
 return /^(?:dressing|toileting|feeding|eating|personal\s*hygiene|bathing|grooming|sleep|play|handwriting|bilateral\s*coordination)$/i.test(s);
}

function parseProgressGoalsBlock(lines) {
 const goals = [];
 let cur = null;
 let activeField = '';
 let hasExplicitLabels = false;

 const newId = () => (typeof crypto !== 'undefined' && crypto.randomUUID)
  ? crypto.randomUUID()
  : ('g-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6));

 const pushGoal = () => {
  if (!cur) return;
  const hasContent = cur.domain || cur.target || cur.baseline || cur.current;
  if (hasContent) {
   goals.push({
    id: newId(),
    domain: cur.domain.trim(),
    target: cur.target.trim(),
    baseline: cur.baseline.trim(),
    current: cur.current.trim(),
    _explicit: cur._explicit
   });
  }
 };

 const domainHeaderRe = /^(?:(?:\d+\s*[.)]|matlamat\s*\d+|goal\s*\d+)\s*[:.-]?\s*)(.+)$/i;
 const targetRe = /^(?:goal|goals?\s*targeted|matlamat(?:\s*disasarkan)?|target|sasaran)\s*[:\-]+\s*(.*)$/i;
 const baselineRe = /^(?:baseline|asas|tahap\s*asal)\s*[:\-]+\s*(.*)$/i;
 const currentRe = /^(?:current\s*status|status\s*semasa|perkembangan\s*semasa|progress)\s*[:\-]+\s*(.*)$/i;
 const domainLabelRe = /^(?:domain|kemahiran|skill|area)\s*[:\-]+\s*(.*)$/i;

 for (const raw of lines) {
  const line = String(raw || '').trim();
  if (!line) continue;

  let m;
  if ((m = line.match(domainLabelRe))) {
   hasExplicitLabels = true;
   if (cur && (cur.target || cur.baseline || cur.current)) { pushGoal(); cur = null; }
   if (!cur) cur = { domain: '', target: '', baseline: '', current: '', _explicit: true };
   cur.domain = m[1].trim();
   activeField = 'target';
   continue;
  }
  if ((m = line.match(targetRe))) {
   hasExplicitLabels = true;
   if (!cur) cur = { domain: '', target: '', baseline: '', current: '', _explicit: true };
   cur._explicit = true;
   cur.target = (cur.target ? cur.target + '\n' : '') + m[1].trim();
   activeField = 'target';
   continue;
  }
  if ((m = line.match(baselineRe))) {
   hasExplicitLabels = true;
   if (!cur) cur = { domain: '', target: '', baseline: '', current: '', _explicit: true };
   cur._explicit = true;
   cur.baseline = (cur.baseline ? cur.baseline + '\n' : '') + m[1].trim();
   activeField = 'baseline';
   continue;
  }
  if ((m = line.match(currentRe))) {
   hasExplicitLabels = true;
   if (!cur) cur = { domain: '', target: '', baseline: '', current: '', _explicit: true };
   cur._explicit = true;
   cur.current = (cur.current ? cur.current + '\n' : '') + m[1].trim();
   activeField = 'current';
   continue;
  }

  if (isKnownDomainHeader(line)) {
   pushGoal();
   cur = { domain: line, target: '', baseline: '', current: '', _explicit: false };
   activeField = 'current';
   continue;
  }

  if ((m = line.match(domainHeaderRe)) && m[1].length <= 120) {
   pushGoal();
   cur = { domain: m[1].trim(), target: '', baseline: '', current: '', _explicit: false };
   activeField = hasExplicitLabels ? 'target' : 'current';
   continue;
  }

  if (!cur) {
   if (line.length <= 80 && !/[.!?]$/.test(line) && !line.includes(':')) {
    cur = { domain: line, target: '', baseline: '', current: '', _explicit: false };
    activeField = 'current';
   } else {
    cur = { domain: 'Clinical Observations', target: '', baseline: '', current: line, _explicit: false };
    activeField = 'current';
   }
   continue;
  }

  if (isSubTopicHeader(line)) {
   const f = activeField || 'current';
   cur[f] = (cur[f] ? cur[f] + '\n' : '') + `[${line}]`;
   continue;
  }

  const f = activeField || 'current';
  cur[f] = (cur[f] ? cur[f] + '\n' : '') + line;
 }
 pushGoal();

 return goals.map(g => {
  const domain = g.domain || 'Clinical Observations';
  const target = g.target || (g._explicit ? '' : `Targeted goal for ${domain}`);
  const baseline = g.baseline || (g._explicit ? '' : 'As per initial / previous session observation');
  const current = g.current;
  return { id: g.id, domain, target, baseline, current };
 });
}

function parseProgressDocument(paragraphs, fileName = '') {
 const cleanLines = (paragraphs || []).map(p => String(p || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
 const fullText = cleanLines.join('\n') + '\n' + fileName;
 const discipline = detectProgressDiscipline(fullText);

 const meta = {
  studentName: '',
  diagnosis: '',
  dob: '',
  date: '',
  therapistName: '',
  registration: '',
  phone: ''
 };

 const sections = {
  background: [],
  goals: [],
  summary: [],
  recommendations: [],
  reporter: []
 };

 let receptiveLevel = '';
 let expressiveLevel = '';
 let currentSection = '';
 let summarySubSection = 'summary';

 const headingMatchers = [
  ['background', /^(?:\d+\s*[.)]?\s*)?(?:subjective|background\s*information|background\s*history|latar\s*belakang|history)\b/i],
  ['goals', /^(?:\d+\s*[.)]?\s*)?(?:objective|goals?\s*targeted(?:\s*,?\s*baseline(?:\s*(?:&|and)\s*current\s*status)?)?|matlamat(?:\s*,?\s*baseline)?(?:\s*(?:&|dan)\s*status\s*semasa)?|objectives?\s*(?:&|and)\s*progress)\b/i],
  ['summary', /^(?:\d+\s*[.)]?\s*)?(?:overall\s*clinical\s*impression|clinical\s*impression|summary\s*(?:&|and)\s*recommendations?|rumusan\s*(?:&|dan)\s*cadangan|summary|rumusan\s*perkembangan|prognosis)\b/i],
  ['recommendations', /^(?:\d+\s*[.)]?\s*)?(?:(?:occupational|speech)(?:\s*therapy)?\s*recommendations?|recommendations?|home\s*program(?:\s*(?:&|and)\s*caregiver\s*education)?|cadangan(?:\s*(?:&|dan)\s*pelan\s*susulan)?|follow[\s-]*up\s*plan)\b/i],
  ['reporter', /^(?:\d+\s*[.)]?\s*)?(?:reported\s*by|dilaporkan\s*oleh|prepared\s*by|disediakan\s*oleh)\b/i]
 ];

 const metaMatchers = [
  ['studentName', /^(?:name\s*of\s*client|client(?:'s)?\s*name|student\s*name|child(?:'s)?\s*name|nama\s*(?:murid|pelajar|klien|anak)|name)\s*[:\-]+\s*(.+)$/i],
  ['diagnosis', /^(?:diagnosis(?:\s*\/\s*referral\s*status)?|referral\s*status|status\s*rujukan)\s*[:\-]+\s*(.+)$/i],
  ['dob', /^(?:date\s*of\s*birth|dob|tarikh\s*lahir)\s*[:\-]+\s*(.+)$/i],
  ['date', /^(?:report\s*date|date\s*of\s*report|tarikh\s*laporan|date)\s*[:\-]+\s*(.+)$/i],
  ['therapistName', /^(?:assigned\s*therapist(?:\s*\/\s*reporter)?|therapist|reporter|terapis(?:\s*\/\s*pelapor)?|name\s*of\s*therapist)\s*[:\-]+\s*(.+)$/i],
  ['registration', /^(?:registration(?:\s*no\.?)?|no\.?\s*pendaftaran(?:\s*profesional)?|mahpc|reg\.?\s*no\.?)\s*[:\-]+\s*(.+)$/i],
  ['phone', /^(?:tel\.?|telephone|phone|telefon|no\.?\s*tel)\s*[:\-]+\s*(.+)$/i]
 ];

 const fallbackYear = new Date().getFullYear();

 for (const line of cleanLines) {
  // Skip generic document header/footer boilerplate
  if (/^(?:beruntung\s*brainiac|progress\s*report|confidential|sulit|learn\s*[•·]\s*play\s*[•·]\s*grow|no\.?\s*ssm|this\s*report\s*is\s*based)/i.test(line)) {
   continue;
  }

  let m;
  if ((m = line.match(/^(?:receptive\s*language(?:\s*skills)?|tahap\s*bahasa\s*reseptif)\s*[:\-]+\s*(.+)$/i))) {
   receptiveLevel = m[1].trim();
   continue;
  }
  if ((m = line.match(/^(?:expressive\s*language(?:\s*skills)?|tahap\s*bahasa\s*ekspresif)\s*[:\-]+\s*(.+)$/i))) {
   expressiveLevel = m[1].trim();
   continue;
  }

  // Handle "Seen by Occupational Therapist (Syazwan)" or "Seen by Speech Therapist (Name)"
  if (!currentSection && (m = line.match(/^seen\s*by\s+(?:occupational|speech)?\s*therapist(?:\s*\(([^)]+)\))?/i))) {
   if (m[1]) meta.therapistName = meta.therapistName || m[1].trim();
   continue;
  }

  // Handle standalone top date line like "12/12/2026 @ 9am"
  if (!currentSection && !meta.date && (m = line.match(/^(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4}-\d{2}-\d{2})(?:\s*[@,]\s*.+)?$/))) {
   meta.date = m[1].trim();
   continue;
  }

  // Skip standalone "Age:- 3 years" in header metadata (age is calculated from DOB + report date)
  if (!currentSection && /^age\s*[:\-]+/i.test(line)) {
   continue;
  }

  let matchedSection = false;
  for (const [secKey, re] of headingMatchers) {
   if (re.test(line) && line.length < 110) {
    currentSection = secKey;
    if (secKey === 'summary') summarySubSection = 'summary';
    if (secKey === 'recommendations' && /home\s*program/i.test(line)) {
     sections.recommendations.push('Home Program & Caregiver Education:');
    }
    const colonMatch = line.match(/^[^:]+:\s*(.+)$/);
    if (colonMatch && colonMatch[1].trim()) sections[secKey].push(colonMatch[1].trim());
    matchedSection = true;
    break;
   }
  }
  if (matchedSection) continue;

  if (!currentSection) {
   let matchedMeta = false;
   for (const [mKey, re] of metaMatchers) {
    if ((m = line.match(re))) {
     meta[mKey] = m[1].trim();
     matchedMeta = true;
     break;
    }
   }
   if (matchedMeta) continue;
   sections.background.push(line);
   continue;
  }

  if (currentSection === 'summary') {
   if (/^(?:recommendations?|cadangan)\s*[:\-]/i.test(line)) {
    summarySubSection = 'recommendations';
    const rest = line.replace(/^(?:recommendations?|cadangan)\s*[:\-]+\s*/i, '').trim();
    if (rest) sections.recommendations.push(rest);
    continue;
   }
   sections[summarySubSection].push(line);
  } else {
   sections[currentSection].push(line);
  }
 }

 if (sections.reporter.length) {
  if (!meta.therapistName) meta.therapistName = sections.reporter[0];
  for (const extra of sections.reporter) {
   let m;
   if ((m = extra.match(/^(?:tel\.?|phone|telefon)\s*[:\-]?\s*(.+)$/i))) meta.phone = meta.phone || m[1].trim();
   else if (/(?:mahpc|reg|no\.?\s*\d)/i.test(extra)) meta.registration = meta.registration || extra;
  }
 }

 const parseDateFn = raw => {
  if (typeof parseFlexibleDate === 'function') return parseFlexibleDate(raw, fallbackYear);
  const s = String(raw || '').trim();
  let dm = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (dm) return `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}`;
  dm = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (dm) return `${dm[3].length === 2 ? '20' + dm[3] : dm[3]}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`;
  return '';
 };

 let parsedDate = parseDateFn(meta.date);
 if (!parsedDate && fileName) {
  const fm = fileName.match(/(\d{2})(\d{2})(20\d{2})/);
  if (fm) parsedDate = `${fm[3]}-${fm[2]}-${fm[1]}`;
 }
 if (!parsedDate) parsedDate = typeof malaysiaToday === 'function' ? malaysiaToday() : new Date().toISOString().slice(0, 10);

 const parsedDob = parseDateFn(meta.dob);
 const goals = parseProgressGoalsBlock(sections.goals);

 const defaultGoals = discipline === 'ot'
  ? [{ id: crypto.randomUUID(), domain: 'Sensory Processing & Regulation', target: '', baseline: '', current: '' }, { id: crypto.randomUUID(), domain: 'Fine Motor & ADL', target: '', baseline: '', current: '' }]
  : [{ id: crypto.randomUUID(), domain: 'Preverbal Skills', target: '', baseline: '', current: '' }, { id: crypto.randomUUID(), domain: 'Communication & Language Skills', target: '', baseline: '', current: '' }];

 return {
  discipline,
  importedStudentName: meta.studentName,
  importedTherapistName: meta.therapistName,
  date: parsedDate,
  dob: parsedDob,
  diagnosis: meta.diagnosis,
  background: sections.background.join('\n\n'),
  goals: goals.length ? goals : defaultGoals,
  summary: sections.summary.join('\n\n'),
  recommendations: sections.recommendations.join('\n\n'),
  receptiveLevel,
  expressiveLevel,
  registration: meta.registration,
  phone: meta.phone,
  status: 'Draf',
  reviewed: false,
  sourceFileName: fileName
 };
}

async function importProgressFile(file) {
 if (!file) return;
 if (!/\.(docx|txt)$/i.test(file.name)) {
  notify('Sila pilih fail Word (.docx) atau teks (.txt).');
  return;
 }
 try {
  let paragraphs = [];
  if (/\.docx$/i.test(file.name)) {
   if (typeof extractDocxParagraphs !== 'function') throw new Error('Penyahkod .docx tidak tersedia.');
   const buf = await file.arrayBuffer();
   paragraphs = await extractDocxParagraphs(buf);
  } else {
   const text = await file.text();
   paragraphs = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  }
  if (!paragraphs.length) {
   notify('Tiada kandungan teks ditemui dalam fail yang dipilih.');
   return;
  }
  const parsed = parseProgressDocument(paragraphs, file.name);
  const people = typeof studentRoster === 'function' ? studentRoster() : [];
  const staffAll = typeof staffRoster === 'function' ? staffRoster() : [];
  const targetRole = parsed.discipline === 'ot' ? 'Occupational Therapist' : 'Speech Therapist';
  const roleStaff = staffAll.filter(s => s.role === targetRole);
  const matchedStudent = typeof matchRosterPerson === 'function' ? matchRosterPerson(people, parsed.importedStudentName) : null;
  const matchedTherapist = typeof matchRosterPerson === 'function'
   ? (matchRosterPerson(roleStaff, parsed.importedTherapistName) || matchRosterPerson(staffAll, parsed.importedTherapistName))
   : null;

  let resolvedDob = parsed.dob;
  if (!resolvedDob && matchedStudent && typeof studentBirthDate === 'function') {
   resolvedDob = studentBirthDate(matchedStudent) || '';
  }

  const notices = [];
  notices.push(`Disiplin dikesan: ${parsed.discipline === 'ot' ? 'Occupational Therapy (OT)' : 'Speech Therapy (ST)'}.`);
  if (!matchedStudent && parsed.importedStudentName) notices.push(`Murid diimport: "${parsed.importedStudentName}" (sila pilih murid daripada senarai).`);
  if (!matchedTherapist && parsed.importedTherapistName) notices.push(`Pelapor diimport: "${parsed.importedTherapistName}" (sila pilih terapis daripada senarai).`);

  progressActive = {
   ...parsed,
   dob: resolvedDob,
   id: 'progress-' + (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now()),
   studentId: matchedStudent ? matchedStudent.id : '',
   studentName: matchedStudent ? matchedStudent.name : (parsed.importedStudentName || ''),
   therapistId: matchedTherapist ? matchedTherapist.id : '',
   therapistName: matchedTherapist ? matchedTherapist.name : (parsed.importedTherapistName || ''),
   importNotice: notices.join(' ')
  };
  progressDirty = true;
  if (typeof dialog !== 'undefined' && dialog.open) dialog.close();
  progressWorkspace();
  notify(`Progress report "${file.name}" berjaya diimport sebagai draf. Semak butiran sebelum menyimpan.`);
 } catch (err) {
  notify('Gagal mengimport fail: ' + (err?.message || 'Format tidak disokong.'));
 }
}

function triggerProgressImport() {
 if (typeof progressDirty !== 'undefined' && progressDirty) {
  notify('Simpan atau buang perubahan laporan semasa sebelum mengimport fail lain.');
  return;
 }
 let input = document.getElementById('progress-import-input');
 if (!input) {
  input = document.createElement('input');
  input.type = 'file';
  input.id = 'progress-import-input';
  input.accept = '.docx,.txt';
  input.hidden = true;
  document.body.appendChild(input);
  input.addEventListener('change', async () => {
   const file = input.files?.[0];
   input.value = '';
   if (file) await importProgressFile(file);
  });
 }
 input.click();
}

if (typeof document !== 'undefined') {
 document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.hasAttribute('data-progress-import')) {
   if (typeof dialog !== 'undefined' && dialog.open) dialog.close();
   triggerProgressImport();
  }
 });
}

if (typeof module !== 'undefined' && module.exports) {
 module.exports = { detectProgressDiscipline, parseProgressGoalsBlock, parseProgressDocument };
}
