'use strict';
/* CropWe Village Kit MVP - dependency-free offline PWA. All data stays on device (IndexedDB). */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => p + '-' + Date.now().toString(36).toUpperCase().slice(-5) + Math.floor(Math.random() * 36 ** 2).toString(36).toUpperCase();
const fmt = t => new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const DAY = 864e5;
let db; const S = { img: null, reading: null, dev: null, warn: '', lang: 'bho', speaking: false };
const STORES = ['farmers', 'visits', 'scans', 'soil', 'cases', 'calib'];

/* ---------- IndexedDB ---------- */
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open('cropwe', 1);
  r.onupgradeneeded = () => STORES.forEach(s => r.result.createObjectStore(s, { keyPath: 'id' }));
  r.onsuccess = () => { db = r.result; res(); }; r.onerror = () => rej(r.error);
});
const tx = (s, m, f) => new Promise((res, rej) => { const t = db.transaction(s, m); const q = f(t.objectStore(s)); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); });
const all = s => tx(s, 'readonly', o => o.getAll()), put = (s, v) => tx(s, 'readwrite', o => o.put(v)),
  del = (s, id) => tx(s, 'readwrite', o => o.delete(id)), clr = s => tx(s, 'readwrite', o => o.clear());

/* ---------- Domain data ---------- */
const CROPS = {
  rice: ['Rice', ['Healthy Leaf', 'Bacterial Leaf Blight', 'Brown Spot']],
  wheat: ['Wheat', ['Healthy Leaf', 'Leaf Rust', 'Spot Blotch']],
  maize: ['Maize', ['Healthy Leaf', 'Turcicum Leaf Blight', 'Maydis Leaf Blight']]
};
const INFO = {
  'Healthy Leaf': ['No obvious disease symptoms visible in this image.', 'Keep scouting weekly, keep the field clean and avoid waterlogging.'],
  'Bacterial Leaf Blight': ['Water-soaked or yellow streaks from leaf tips/edges that turn straw coloured.', 'Drain standing water, avoid excess nitrogen, remove badly affected plants and ask KVK before any treatment.'],
  'Brown Spot': ['Small oval brown spots, often with a yellow halo, on leaves.', 'Check plant nutrition and water stress; ask KVK for management advice.'],
  'Leaf Rust': ['Orange-brown powdery pustules on leaf surface.', 'Note how widely it has spread and ask KVK for advice; do not spray without expert guidance.'],
  'Spot Blotch': ['Dark brown oval blotches that join together and dry the leaf.', 'Remove infected residue, avoid late irrigation stress and consult KVK.'],
  'Turcicum Leaf Blight': ['Long cigar-shaped grey-green or tan lesions on leaves.', 'Monitor spread upward on the plant and ask KVK about resistant varieties and management.'],
  'Maydis Leaf Blight': ['Small tan rectangular lesions limited by leaf veins.', 'Monitor spread, remove heavily infected residue after harvest and ask KVK for advice.']
};
const phCat = p => p < 4.5 ? 'Very strongly acidic' : p < 5.5 ? 'Strongly acidic' : p < 6.5 ? 'Slightly acidic' : p <= 7.5 ? 'Neutral' : p <= 8.5 ? 'Alkaline' : 'Strongly alkaline';
const SRC = { sensor: 'Sensor reading (physical)', simulated: 'SIMULATED (demo)', manual: 'Manual entry', imported: 'Imported record' };
const badge = (s, demo) => `<span class="b ${s === 'simulated' || demo ? 'demo' : s}">${esc(SRC[s] || s)}${demo && s !== 'simulated' ? ' · demo data' : ''}</span>`;
const fee = acres => ({ total: acres * 50, sakhi: acres * 25, upkeep: acres * 15, fpo: acres * 10 });

/* ---------- Voice content (DRAFT - needs native-speaker + KVK verification) ---------- */
const VOICE = {
  bho: ['Bhojpuri', {
    leaf: 'रउरा फसल के पतई में दाग लउकत बा। घबराईं मत। फोटो खींच के केवीके के विशेषज्ञ से सलाह लीं। बिना पूछले कवनो दवाई मत छिड़कीं।',
    soil: 'रउरा माटी के पीएच कम बा, माने माटी अम्लीय बा। केवीके से पूछीं कि कवन सुधार जरूरी बा। अपने मन से चूना या खाद मत डालीं।',
    prevent: 'खेत साफ रखीं। पानी जमे मत दीं। बीमार पतई अलगे हटा दीं। नियमित रूप से पतई देखत रहीं।',
    kvk: 'अगर रोग बढ़त बा चाहे पक्का पता नइखे चलत, त तुरंत केवीके के बतावीं। हम रउरा केस भेजे खातिर तइयार कर देब।' }],
  mai: ['Maithili', {
    leaf: 'अहाँक फसलक पात पर दाग देखाइ दऽ रहल अछि। चिन्ता नहि करू। फोटो लऽ कऽ केवीके विशेषज्ञसँ सलाह लिअ। बिना पूछने कोनो दवाइ नहि छिड़कू।',
    soil: 'अहाँक माटिक पीएच कम अछि, माने माटि अम्लीय अछि। केवीकेसँ पूछू जे कोन सुधार चाही। अपन मोनसँ चून वा खाद नहि दिअ।',
    prevent: 'खेत साफ राखू। पानि जमा नहि होमय दिअ। रोगाह पात अलग हटा दिअ। नियमित रूपसँ पात देखैत रहू।',
    kvk: 'जँ रोग बढ़ि रहल अछि वा पक्का नहि बुझा रहल अछि तँ तुरंत केवीकेकेँ कहू। हम अहाँक केस पठाबय लेल तैयार कऽ देब।' }],
  mag: ['Magahi', {
    leaf: 'तोहर फसल के पत्ता पर दाग देखाय दे रहल हे। घबराऽ मत। फोटो खींच के केवीके के विशेषज्ञ से सलाह लऽ। बिना पूछले कोय दवाय मत छिड़कऽ।',
    soil: 'तोहर माटी के पीएच कम हे, मतलब माटी अम्लीय हे। केवीके से पूछऽ कि कउन सुधार चाही। अपन मन से चूना या खाद मत डालऽ।',
    prevent: 'खेत साफ रखऽ। पानी जमे मत देऽ। बीमार पत्ता अलग कर दऽ। नियमित पत्ता देखते रहऽ।',
    kvk: 'अगर रोग बढ़ रहल हे या पक्का पता नय चल रहल हे त तुरंत केवीके के बतावऽ। हम तोहर केस भेजे ला तैयार कर देम।' }]
};
const TOPICS = { leaf: 'Leaf screening guidance', soil: 'Soil pH guidance', prevent: 'Preventive crop care', kvk: 'KVK referral' };

/* ---------- AI model adapter ---------- */
const Model = {
  m: null, labels: null,
  async load() { // Real path: place TF.js layers model at /model/model.json, labels at /model/labels.json and add tf.min.js
    try { if (!window.tf) return false; this.m = await tf.loadLayersModel('model/model.json'); this.labels = await (await fetch('model/labels.json')).json(); return true; } catch { this.m = null; return false; }
  },
  async predict(crop, dataUrl) {
    if (this.m) {
      const el = await loadImg(dataUrl); const p = tf.tidy(() => this.m.predict(tf.browser.fromPixels(el).resizeBilinear([224, 224]).div(255).expandDims()));
      const d = Array.from(await p.data()); p.dispose(); const labs = this.labels[crop]; const i = d.indexOf(Math.max(...d));
      return { cls: labs[i], conf: d[i], mode: 'model' };
    }
    let h = 0; for (let i = 0; i < dataUrl.length; i += 97) h = (h * 31 + dataUrl.charCodeAt(i)) >>> 0; // reproducible demo pick
    return { cls: CROPS[crop][1][h % 3], conf: null, mode: 'demo' };
  }
};
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; });
const shrink = async (src) => { const i = await loadImg(src), k = 320 / Math.max(i.width, i.height, 320), c = document.createElement('canvas'); c.width = i.width * k; c.height = i.height * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .7); };
function sampleLeaf() {
  const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d');
  x.fillStyle = '#cfe3b8'; x.fillRect(0, 0, 320, 240); x.fillStyle = '#3f8f3f'; x.beginPath(); x.ellipse(160, 120, 140, 60, -.3, 0, 7); x.fill();
  x.fillStyle = '#8a5a2b'; [[110, 110], [170, 90], [210, 140], [140, 140], [190, 115]].forEach(([a, b]) => { x.beginPath(); x.ellipse(a, b, 9, 5, .5, 0, 7); x.fill(); });
  x.fillStyle = '#fff'; x.font = '12px sans-serif'; x.fillText('SAMPLE ILLUSTRATION (not a real leaf photo)', 14, 228); return c.toDataURL('image/jpeg', .8);
}

/* ---------- BLE (ESP32) ---------- */
const BLE = { svc: 'cc010000-0000-4c0f-8a5e-c20a9e5a0001', chr: 'cc010001-0000-4c0f-8a5e-c20a9e5a0001', cal: 'cc010002-0000-4c0f-8a5e-c20a9e5a0001' };
function parseReading(t) {
  const j = JSON.parse(t); const ph = +j.ph, m = +j.moisture;
  if (!(ph >= 0 && ph <= 14) || !(m >= 0 && m <= 100)) throw new Error('Reading out of range');
  return { ph, moist: m, temp: j.temperature == null ? null : +j.temperature, src: 'sensor', ts: Date.now() };
}
async function bleConnect() {
  if (!navigator.bluetooth) return toast('Web Bluetooth is not available in this browser/device. Use Chrome on Android, or Simulation mode.');
  try {
    const d = await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'CropWe' }], optionalServices: [BLE.svc] });
    d.addEventListener('gattserverdisconnected', () => { S.dev = null; S.warn = 'Sensor disconnected. Reconnect before taking new readings.'; render(); });
    const srv = await d.gatt.connect(), ch = await (await srv.getPrimaryService(BLE.svc)).getCharacteristic(BLE.chr);
    await ch.startNotifications();
    ch.addEventListener('characteristicvaluechanged', e => { try { S.reading = parseReading(new TextDecoder().decode(e.target.value)); S.warn = ''; render(); } catch { toast('Ignored invalid sensor data'); } });
    S.dev = d.name; S.warn = ''; render();
  } catch (e) { if (e.name !== 'NotFoundError') toast('Could not connect: ' + e.message); }
}

/* ---------- Helpers ---------- */
function toast(m) { const t = $('#toast'); t.textContent = m; t.className = 'show'; clearTimeout(toast.t); toast.t = setTimeout(() => t.className = '', 3500); }
const curFid = fs => { const f = localStorage.getItem('fid'); return fs.find(x => x.id === f) ? f : fs[0]?.id; };
const fsel = (fs, id) => fs.length ? `<label>Farmer<select id="fs" onchange="localStorage.setItem('fid',this.value)">${fs.map(f => `<option value="${f.id}" ${f.id === id ? 'selected' : ''}>${esc(f.name)} · ${esc(f.village)}</option>`).join('')}</select></label>` : `<p class="empty">No farmers yet. <a href="#/reg">Register a farmer</a> first.</p>`;
const fname = (fs, id) => esc(fs.find(f => f.id === id)?.name || 'Unknown');
const csv = rows => rows.map(r => r.map(v => `"${((t) => /^[=+\-@]/.test(t) ? "'" + t : t)(String(v ?? '')).replace(/"/g, '""')}"`).join(',')).join('\n');
async function mkCase(o) { const c = { id: uid('KVK'), status: 'Pending', outbox: 'queued', ts: Date.now(), rec: '', ...o }; await put('cases', c); return c; }
const demoBanner = a => a.some(x => x.demo) ? '<div class="note">Contains <b>DEMONSTRATION DATA</b> (clearly tagged). Use Settings → Reset demo data to restore or clear.</div>' : '';

/* ---------- Demo data ---------- */
async function seed() {
  for (const s of STORES) await clr(s); const n = Date.now();
  const F = [['FRM-DEMO1', 'Ram Prasad', '9800000001', 'Example Village', 'Patna', 2.5, 'rice', 'Kharif'], ['FRM-DEMO2', 'Sunita Devi', '9800000002', 'Example Village', 'Patna', 1.5, 'wheat', 'Rabi'], ['FRM-DEMO3', 'Mohan Yadav', '9800000003', 'Sample Tola', 'Nalanda', 3, 'maize', 'Rabi']];
  for (const f of F) await put('farmers', { id: f[0], name: f[1], mobile: f[2], village: f[3], district: f[4], acres: f[5], crop: f[6], season: f[7], demo: true, ts: n - 9 * DAY });
  const fid = ['FRM-DEMO1', 'FRM-DEMO2', 'FRM-DEMO3'];
  for (let i = 0; i < 7; i++) {
    const f = fid[i % 3], cr = ['rice', 'wheat', 'maize'][i % 3];
    await put('scans', { id: 'SC-D' + i, fid: f, crop: cr, img: null, cls: CROPS[cr][1][i % 3], conf: null, mode: 'demo', ts: n - i * DAY * .9, demo: true });
    await put('visits', { id: 'VS-D' + i, fid: f, crop: cr, date: new Date(n - i * DAY * .9).toISOString().slice(0, 10), mins: 20 + i * 3, leaf: true, soil: i % 2 === 0, voice: i % 3 === 0, kvk: i === 2, notes: 'Demo visit', acres: F[i % 3][5], ts: n - i * DAY * .9, demo: true });
  }
  for (let i = 0; i < 4; i++) await put('soil', { id: 'SO-D' + i, fid: fid[0], ph: [5.6, 5.4, 5.3, 5.5][i], moist: 30 + i * 2, temp: 27, src: 'simulated', ts: n - (i * 2 + 1) * DAY, demo: true });
  await put('soil', { id: 'SO-DC', fid: fid[0], ph: 5.8, n: 210, p: 14, k: 160, oc: 0.45, src: 'imported', ts: n - 60 * DAY, demo: true, note: 'Illustrative sample values, not a real Soil Health Card' });
  await mkCase({ fid: fid[2], crop: 'maize', reason: 'Low confidence / uncertain result', result: 'Turcicum Leaf Blight (demo)', status: 'Under Review', demo: true, id: 'KVK-DEMO1', ts: n - 2 * DAY });
}

/* ---------- Pages ---------- */
const P = {};
P.welcome = async () => `<div class="hero"><div class="logo">${LOGO}</div><h1>CropWe Village Kit</h1><p>Shared village-level crop and soil screening, operated by women Agri-Sakhis.</p>
<button class="btn big" data-a="enter">Enter demo access</button><p class="small">Works offline · data stays on this device · no real login in this MVP</p></div>`;

P.home = async () => {
  const [fs, vs, sc, so, cs] = await Promise.all(['farmers', 'visits', 'scans', 'soil', 'cases'].map(all));
  const tests = so.filter(s => s.src === 'sensor' || s.src === 'simulated'), pend = cs.filter(c => c.status !== 'Resolved').length;
  const earn = vs.reduce((a, v) => a + fee(v.acres || 0).sakhi, 0);
  const days = [...Array(7)].map((_, i) => { const d = new Date(Date.now() - (6 - i) * DAY), k = d.toDateString(); return [d.toLocaleDateString('en-IN', { weekday: 'short' }), [...sc, ...vs, ...so].filter(r => new Date(r.ts).toDateString() === k).length]; });
  const mx = Math.max(1, ...days.map(d => d[1]));
  const act = [...sc.map(s => ({ t: s.ts, x: `Leaf screening · ${CROPS[s.crop][0]} · ${esc(s.cls)} ${s.mode === 'demo' ? '(demo)' : ''} — ${fname(fs, s.fid)}` })), ...vs.map(v => ({ t: v.ts, x: `Visit — ${fname(fs, v.fid)}` }))].sort((a, b) => b.t - a.t).slice(0, 5);
  return `${demoBanner([...fs, ...sc])}<h2>Namaste, Agri-Sakhi</h2>
<div class="grid"><div class="stat"><b>${fs.length}</b>Farmers</div><div class="stat"><b>${vs.length}</b>Visits</div><div class="stat"><b>${sc.length}</b>Crop scans</div><div class="stat"><b>${tests.length}</b>Soil tests</div><div class="stat warn"><b>${pend}</b>KVK pending</div><div class="stat"><b>₹${earn}</b>Earnings (proposed ₹25/acre)</div></div>
<div class="grid q"><a class="btn" href="#/reg">Register farmer</a><a class="btn" href="#/scan">Start screening</a><a class="btn" href="#/soil">Connect soil sensor</a><a class="btn" href="#/farmers">Farmer records</a><a class="btn" href="#/kvk">KVK escalations</a></div>
<div class="card"><h3>Weekly activity</h3><div class="bars">${days.map(d => `<div><i style="height:${d[1] / mx * 100}%"></i><span>${d[1]}</span><small>${d[0]}</small></div>`).join('')}</div></div>
<div class="card"><h3>Recent activity</h3>${act.map(a => `<p class="row"><span>${a.x}</span><small>${fmt(a.t)}</small></p>`).join('') || '<p class="empty">No activity yet.</p>'}</div>`;
};

P.reg = async ([id]) => {
  const f = id ? (await all('farmers')).find(x => x.id === id) : null; const v = k => esc(f?.[k] ?? '');
  const sh = (await all('soil')).filter(s => s.fid === id && s.src === 'imported').sort((a, b) => b.ts - a.ts)[0];
  return `<h2>${f ? 'Edit farmer' : 'Register farmer'}</h2><form data-f="farmer" data-id="${f?.id || ''}" class="card form">
<label>Farmer ID<input value="${f ? esc(f.id) : 'Auto-generated on save'}" disabled></label>
<label>Farmer name<input name="name" required minlength="2" value="${v('name')}"></label>
<label>Mobile number<input name="mobile" inputmode="numeric" pattern="[6-9][0-9]{9}" title="10-digit Indian mobile number" required value="${v('mobile')}"></label>
<label>Village<input name="village" required value="${v('village')}"></label><label>District<input name="district" required value="${v('district')}"></label>
<label>Landholding (acres)<input name="acres" type="number" step="0.1" min="0.1" required value="${v('acres')}"></label>
<label>Primary crop<select name="crop">${Object.entries(CROPS).map(([k, c]) => `<option value="${k}" ${f?.crop === k ? 'selected' : ''}>${c[0]}</option>`).join('')}</select></label>
<label>Season<select name="season">${['Kharif', 'Rabi', 'Zaid'].map(s => `<option ${f?.season === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
${f ? `<p class="small">Soil Health Card NPK is optional and entered on the <a href="#/card">Soil Health Card</a> screen.${sh ? ' A card record exists.' : ''}</p>` : '<p class="small">Soil Health Card NPK is optional — add it later from the Soil Health Card screen.</p>'}
<button class="btn big">Save farmer</button></form>`;
};

P.farmers = async () => {
  const fs = await all('farmers'), q = (sessionStorage.q || '').toLowerCase();
  const l = fs.filter(f => [f.name, f.village, f.district, f.mobile, f.id].join(' ').toLowerCase().includes(q));
  return `<h2>Farmer directory</h2><input id="q" placeholder="Search name, village, mobile, ID" value="${esc(sessionStorage.q || '')}" oninput="sessionStorage.q=this.value;render()" autofocus><a class="btn" href="#/reg">+ Register farmer</a>
${l.map(f => `<a class="card link" href="#/farmer/${f.id}"><b>${esc(f.name)}</b>${f.demo ? ' <span class="b demo">demo</span>' : ''}<br><small>${esc(f.village)}, ${esc(f.district)} · ${esc(CROPS[f.crop]?.[0])} · ${f.acres} acres · ${esc(f.id)}</small></a>`).join('') || '<p class="empty">No matching farmers.</p>'}`;
};

P.farmer = async ([id]) => {
  const [fs, sc, so, vs, cs] = await Promise.all(['farmers', 'scans', 'soil', 'visits', 'cases'].map(all)); const f = fs.find(x => x.id === id);
  if (!f) return '<p class="empty">Farmer not found. <a href="#/farmers">Back to directory</a></p>';
  const m = a => a.filter(x => x.fid === id).sort((a, b) => b.ts - a.ts);
  return `<h2>${esc(f.name)}</h2><div class="card"><p>${esc(f.village)}, ${esc(f.district)} · 📱 ${esc(f.mobile)}<br>${esc(CROPS[f.crop]?.[0])} (${esc(f.season)}) · ${f.acres} acres · ID ${esc(f.id)} ${f.demo ? '<span class="b demo">demo</span>' : ''}</p>
<div class="grid q"><a class="btn" href="#/scan" data-a="pick" data-id="${id}">Screen leaf</a><a class="btn" href="#/soil" data-a="pick" data-id="${id}">Soil test</a><a class="btn" href="#/visits" data-a="pick" data-id="${id}">Record visit</a><a class="btn" href="#/reg/${id}">Edit</a><button class="btn danger" data-a="delFarmer" data-id="${id}">Delete</button></div></div>
<div class="card"><h3>Screenings (${m(sc).length})</h3>${m(sc).map(s => `<p class="row"><a href="#/result/${s.id}">${esc(CROPS[s.crop][0])}: ${esc(s.cls)}</a><small>${s.mode === 'demo' ? 'DEMO · ' : ''}${fmt(s.ts)}</small></p>`).join('') || '<p class="empty">None yet.</p>'}</div>
<div class="card"><h3>Soil records (${m(so).length})</h3>${m(so).map(s => `<p class="row"><span>pH ${s.ph ?? '–'}${s.moist != null ? ' · moisture ' + s.moist + '%' : ''}${s.n != null ? ` · N${s.n} P${s.p} K${s.k}` : ''} ${badge(s.src, s.demo)}</span><small>${fmt(s.ts)}</small></p>`).join('') || '<p class="empty">None yet.</p>'}</div>
<div class="card"><h3>Visits (${m(vs).length})</h3>${m(vs).map(v => `<p class="row"><span>${esc(v.date)} · ${v.mins} min · ₹${fee(v.acres).total}</span><small>${esc(v.notes)}</small></p>`).join('') || '<p class="empty">None yet.</p>'}</div>
<div class="card"><h3>KVK cases (${m(cs).length})</h3>${m(cs).map(c => `<p class="row"><span>${esc(c.id)} · ${esc(c.reason)}</span><small>${esc(c.status)}</small></p>`).join('') || '<p class="empty">None.</p>'}</div>`;
};

P.scan = async () => {
  const fs = await all('farmers'), id = curFid(fs), f = fs.find(x => x.id === id);
  return `<h2>New crop screening</h2><div class="card form">${fsel(fs, id)}
<label>Crop<select id="crop">${Object.entries(CROPS).map(([k, c]) => `<option value="${k}" ${f?.crop === k ? 'selected' : ''}>${c[0]}</option>`).join('')}</select></label>
<div class="grid q"><label class="btn">📷 Camera<input type="file" accept="image/*" capture="environment" hidden data-a="file"></label><label class="btn">🖼 Gallery<input type="file" accept="image/*" hidden data-a="file"></label><button class="btn" data-a="sample">Use sample image</button></div>
<img id="pv" class="pv" alt="Leaf preview" ${S.img ? `src="${S.img}"` : 'hidden'}>
<div class="note"><b>DEMO MODE:</b> ${Model.m ? 'A trained model is loaded.' : 'No trained model is installed. Results are illustrative placeholders picked reproducibly from the image — they are NOT a diagnosis and have no measured accuracy.'}</div>
<button class="btn big" data-a="run">Run screening</button></div>`;
};

P.result = async ([id]) => {
  const [sc, fs] = await Promise.all([all('scans'), all('farmers')]); const s = sc.find(x => x.id === id);
  if (!s) return '<p class="empty">Result not found.</p>'; const i = INFO[s.cls];
  return `<h2>Screening result</h2><div class="card">${s.mode === 'demo' ? '<div class="note bad"><b>DEMO RESULT — not a real diagnosis.</b> Illustrative only; no trained model was used.</div>' : ''}
${s.img ? `<img class="pv" src="${s.img}" alt="Leaf">` : ''}<h3>${esc(CROPS[s.crop][0])}: ${esc(s.cls)}</h3><p>Farmer: ${fname(fs, s.fid)} · ${fmt(s.ts)}</p>
<p><b>Confidence:</b> ${s.conf == null ? 'Not available (no validated model)' : (s.conf * 100).toFixed(0) + '%'}</p><p><b>Possible symptoms:</b> ${esc(i[0])}</p><p><b>Next steps:</b> ${esc(i[1])} No pesticide or chemical dose is prescribed by this app.</p>
<label>Escalation reason<select id="why"><option>Low confidence / uncertain result</option><option>Severe disease symptoms suspected</option><option>Farmer needs expert assistance</option></select></label>
<div class="grid q"><button class="btn" data-a="escalate" data-id="${s.id}">Escalate to KVK</button><a class="btn" href="#/voice">Voice guidance</a><a class="btn" href="#/soil">Soil test</a></div></div>`;
};

P.soil = async () => {
  const [fs, so] = await Promise.all([all('farmers'), all('soil')]), id = curFid(fs), r = S.reading;
  const hist = so.filter(s => s.fid === id && s.ph != null && s.moist != null).sort((a, b) => b.ts - a.ts), card = so.filter(s => s.fid === id && s.src !== 'sensor' && s.src !== 'simulated' && s.ph != null).sort((a, b) => b.ts - a.ts)[0];
  return `<h2>Soil testing</h2><div class="card form">${fsel(fs, id)}<p>Status: <b class="${S.dev ? 'ok' : ''}">${S.dev ? 'Connected to ' + esc(S.dev) : 'Not connected'}</b></p>${S.warn ? `<div class="note bad">⚠ ${esc(S.warn)}</div>` : ''}
<div class="grid q"><button class="btn" data-a="ble">Scan &amp; connect ESP32 (BLE)</button><button class="btn alt" data-a="simulate">Simulation mode</button></div><p class="small">Web Bluetooth works only in supported browsers (e.g. Chrome on Android, HTTPS or localhost) and needs ESP32 firmware per README protocol.</p></div>
${r ? `<div class="card ${r.src === 'simulated' ? 'sim' : ''}">${badge(r.src)}<div class="grid"><div class="stat"><b>${r.ph.toFixed(1)}</b>pH · ${phCat(r.ph)}</div><div class="stat"><b>${r.moist}%</b>Moisture</div><div class="stat"><b>${r.temp ?? '–'}${r.temp != null ? '°C' : ''}</b>Temperature</div></div><p class="small">Measured ${fmt(r.ts)}${r.src === 'simulated' ? ' — DEMO DATA, not a physical measurement' : ''}</p>
${card ? `<p>Soil Health Card pH ${card.ph} → difference ${(r.ph - card.ph).toFixed(1)}</p>` : ''}${hist[0] ? `<p>Previous record pH ${hist[0].ph} → change ${(r.ph - hist[0].ph).toFixed(1)}</p>` : ''}
<button class="btn" data-a="saveSoil">Save to farmer profile</button> <button class="btn alt" data-a="soilCase">Flag abnormal reading to KVK</button></div>` : '<p class="empty">No reading yet. Connect a sensor or start simulation.</p>'}
<div class="card"><h3>History</h3>${hist.map(s => `<p class="row"><span>pH ${s.ph} · ${s.moist}% ${badge(s.src, s.demo)}</span><small>${fmt(s.ts)}</small></p>`).join('') || '<p class="empty">None.</p>'}</div>`;
};

P.card = async () => {
  const [fs, so] = await Promise.all([all('farmers'), all('soil')]), id = curFid(fs), h = so.filter(s => s.fid === id).sort((a, b) => b.ts - a.ts);
  return `<h2>Soil Health Card</h2><form data-f="card" class="card form">${fsel(fs, id)}<div class="note">Leave unknown values blank — the app never fills in missing NPK values.</div>
<label>Nitrogen N (kg/ha)<input name="n" type="number" step="any" min="0"></label><label>Phosphorus P (kg/ha)<input name="p" type="number" step="any" min="0"></label><label>Potassium K (kg/ha)<input name="k" type="number" step="any" min="0"></label>
<label>Soil pH<input name="ph" type="number" step="0.1" min="0" max="14"></label><label>Organic carbon % (optional)<input name="oc" type="number" step="any" min="0"></label>
<label>Record source<select name="src"><option value="manual">Manual entry</option><option value="imported">Imported from card</option></select></label><label>Other notes<input name="note" maxlength="200"></label><button class="btn big">Save record</button></form>
<div class="card"><h3>Records</h3>${h.map(s => `<p class="row"><span>${s.ph != null ? `pH ${s.ph} (${phCat(s.ph)})` : ''} ${s.n != null ? `N ${s.n} · P ${s.p ?? '–'} · K ${s.k ?? '–'}` : ''} ${s.oc != null ? `· OC ${s.oc}%` : ''} ${badge(s.src, s.demo)}${s.note ? `<br><small>${esc(s.note)}</small>` : ''}</span><small>${fmt(s.ts)}</small></p>`).join('') || '<p class="empty">No records.</p>'}</div>`;
};

P.voice = async () => {
  const [name, tx] = VOICE[S.lang], hasV = speechSynthesis.getVoices().some(v => v.lang.startsWith('hi'));
  return `<h2>Dialect voice guidance</h2><div class="tabs">${Object.entries(VOICE).map(([k, v]) => `<button class="${k === S.lang ? 'on' : ''}" data-a="lang" data-id="${k}">${v[0]}</button>`).join('')}</div>
<div class="note"><b>Draft text:</b> needs native-speaker and KVK verification. No recorded audio exists yet. ${hasV ? 'Playback uses the device’s Hindi voice, which only approximates ' + name + '.' : 'No Hindi/local voice found on this device — read the text aloud to the farmer.'}</div>
<div class="grid q"><button class="btn" data-a="pause">Pause / resume</button><button class="btn alt" data-a="stop">Stop</button></div>
${Object.entries(TOPICS).map(([k, t]) => `<div class="card"><h3>${t}</h3><p class="dev">${esc(tx[k])}</p><button class="btn" data-a="speak" data-id="${k}">▶ Play</button></div>`).join('')}`;
};

P.kvk = async () => {
  const [cs, fs] = await Promise.all([all('cases'), all('farmers')]), id = curFid(fs);
  return `<h2>KVK escalations</h2><div class="note">Cases are stored in a <b>local outbox</b>. Nothing has been transmitted to any KVK — no backend is connected in this MVP. The review controls below simulate the KVK administrator.</div>
<form data-f="case" class="card form"><h3>New case</h3>${fsel(fs, id)}<label>Crop<select name="crop">${Object.entries(CROPS).map(([k, c]) => `<option value="${k}">${c[0]}</option>`).join('')}</select></label><label>Reason<input name="reason" required minlength="3" maxlength="200" placeholder="e.g. Farmer needs expert assistance"></label><button class="btn">Add to outbox</button></form>
${cs.sort((a, b) => b.ts - a.ts).map(c => `<div class="card"><b>${esc(c.id)}</b> <span class="b ${c.status === 'Resolved' ? 'sensor' : 'demo'}">${esc(c.status)}</span> <span class="b manual">${c.outbox === 'queued' ? 'Pending local submission' : 'Transmitted'}</span>${c.demo ? ' <span class="b demo">demo</span>' : ''}
<p>${fname(fs, c.fid)} · ${esc(CROPS[c.crop]?.[0] || c.crop)} · ${fmt(c.ts)}<br>Reason: ${esc(c.reason)}${c.result ? '<br>Result: ' + esc(c.result) : ''}${c.ph != null ? `<br>Soil: pH ${c.ph}, moisture ${c.moist}% (${esc(c.soilSrc)})` : ''}</p>${c.img ? `<img class="pv sm" src="${c.img}" alt="Case photo">` : ''}
<label>Admin (demo): status<select data-a="status" data-id="${c.id}">${['Pending', 'Under Review', 'Resolved'].map(s => `<option ${s === c.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
<label>Recommendation<textarea id="r-${c.id}" maxlength="500">${esc(c.rec)}</textarea></label><button class="btn" data-a="saveRec" data-id="${c.id}">Save recommendation</button></div>`).join('') || '<p class="empty">No cases.</p>'}`;
};

P.visits = async () => {
  const [fs, vs] = await Promise.all([all('farmers'), all('visits')]), id = curFid(fs), f = fs.find(x => x.id === id), t = fee(f?.acres || 0);
  return `<h2>Visit management</h2><form data-f="visit" class="card form">${fsel(fs, id)}<label>Date<input name="date" type="date" required value="${new Date().toISOString().slice(0, 10)}"></label>
<label>Crop<select name="crop">${Object.entries(CROPS).map(([k, c]) => `<option value="${k}" ${f?.crop === k ? 'selected' : ''}>${c[0]}</option>`).join('')}</select></label><label>Duration (minutes)<input name="mins" type="number" min="1" max="600" required value="30"></label>
${[['leaf', 'Leaf screening done'], ['soil', 'Soil testing done'], ['voice', 'Voice guidance delivered'], ['kvk', 'Escalated to KVK']].map(([k, l]) => `<label class="chk"><input type="checkbox" name="${k}">${l}</label>`).join('')}<label>Notes<textarea name="notes" maxlength="500"></textarea></label>
<div class="note"><b>Proposed pilot fee (assumption):</b> ₹50/acre × ${f?.acres || 0} acres = <b>₹${t.total}</b> → Agri-Sakhi ₹${t.sakhi} · probe/buffer upkeep ₹${t.upkeep} · FPO management &amp; kit reserve ₹${t.fpo}.</div><button class="btn big">Save visit</button></form>
<div class="card"><h3>Visit history</h3>${vs.sort((a, b) => b.ts - a.ts).map(v => `<p class="row"><span>${esc(v.date)} · ${fname(fs, v.fid)} · ${v.mins} min<br><small>${['leaf', 'soil', 'voice', 'kvk'].filter(k => v[k]).join(', ') || 'no activities'} · ₹${fee(v.acres).total} ${v.demo ? '(demo)' : ''}</small></span></p>`).join('') || '<p class="empty">No visits.</p>'}</div>`;
};

P.reports = async () => {
  const [fs, sc, so, vs, cs] = await Promise.all(['farmers', 'scans', 'soil', 'visits', 'cases'].map(all));
  const cnt = (a, f) => a.reduce((m, x) => (m[f(x)] = (m[f(x)] || 0) + 1, m), {}), bar = o => { const mx = Math.max(1, ...Object.values(o)); return Object.entries(o).map(([k, v]) => `<p class="hb"><span>${esc(k)}</span><i style="width:${v / mx * 60}%"></i>${v}</p>`).join('') || '<p class="empty">No data.</p>'; };
  const tests = so.filter(s => s.src === 'sensor' || s.src === 'simulated'), real = tests.filter(s => s.src === 'sensor'), avg = a => a.length ? (a.reduce((x, s) => x + s.ph, 0) / a.length).toFixed(2) : '–';
  const mon = cnt([...sc, ...vs, ...so], r => new Date(r.ts).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }));
  return `<h2>Reports &amp; analytics</h2><div class="grid"><div class="stat"><b>${sc.length}</b>Screenings</div><div class="stat"><b>${tests.length}</b>Soil tests</div><div class="stat"><b>${avg(real)}</b>Avg pH (physical sensor, n=${real.length})</div><div class="stat"><b>${avg(tests.filter(s => s.src === 'simulated'))}</b>Avg pH (SIMULATED)</div><div class="stat"><b>${cs.length}</b>KVK cases</div><div class="stat"><b>${cs.filter(c => c.status === 'Resolved').length}</b>Resolved</div></div>
<div class="card"><h3>Crop-wise screenings</h3>${bar(cnt(sc, s => CROPS[s.crop][0]))}</div><div class="card"><h3>Disease categories (${sc.filter(s => s.mode === 'demo').length} of ${sc.length} are demo results)</h3>${bar(cnt(sc, s => s.cls))}</div><div class="card"><h3>Monthly activity</h3>${bar(mon)}</div>
<div class="card"><h3>Earnings (proposed assumption)</h3><p>₹${vs.reduce((a, v) => a + fee(v.acres).sakhi, 0)} Agri-Sakhi share across ${vs.length} visits (${vs.filter(v => v.demo).length} demo).</p></div>
<div class="card"><h3>Farmer-wise</h3><table><tr><th>Farmer<th>Scans<th>Soil<th>Visits</tr>${fs.map(f => `<tr><td>${esc(f.name)}<td>${sc.filter(s => s.fid === f.id).length}<td>${so.filter(s => s.fid === f.id).length}<td>${vs.filter(v => v.fid === f.id).length}</tr>`).join('')}</table></div>
<div class="grid q">${STORES.filter(s => s !== 'calib').map(s => `<button class="btn" data-a="csv" data-id="${s}">Export ${s} CSV</button>`).join('')}<button class="btn alt" onclick="print()">Print report</button></div>`;
};

P.settings = async () => {
  const [cal, cs] = await Promise.all([all('calib'), all('cases')]); cal.sort((a, b) => b.ts - a.ts); const last = cal[0], due = !last || Date.now() - last.ts > 30 * DAY;
  return `<h2>Settings &amp; calibration</h2><div class="card"><h3>pH probe calibration</h3><p>Last calibration: <b>${last ? fmt(last.ts) + ' (pH ' + last.buf + ')' : 'never'}</b></p>${due ? '<div class="note bad">Calibration reminder: recalibrate (suggested every 30 days — pilot assumption).</div>' : ''}
<div class="grid q"><button class="btn" data-a="cal" data-id="4">Log pH 4 buffer calibration</button><button class="btn" data-a="cal" data-id="7">Log pH 7 buffer calibration</button></div><p class="small">Logs that you calibrated with the buffer. If ESP32 firmware supports it, the command is sent per README.</p>${cal.map(c => `<p class="row"><span>pH ${c.buf} buffer · ${c.via === 'firmware' ? 'confirmed by probe firmware' : 'logged manually'}</span><small>${fmt(c.ts)}</small></p>`).join('')}</div>
<div class="card"><h3>Sync</h3><p>Status: <b id="net">${navigator.onLine ? 'Online' : 'Offline'}</b> · Outbox: ${cs.filter(c => c.outbox === 'queued').length} case(s) waiting</p><button class="btn" data-a="sync">Sync now</button><p class="small">No backend is configured. See README for the sync endpoint contract.</p></div>
<div class="card"><h3>Demo</h3><button class="btn" data-a="reset">Reset demo data</button> <a class="btn alt" href="#/demo">Guided demo script</a> <button class="btn danger" data-a="wipe">Erase all data</button></div>`;
};

P.demo = async () => `<h2>Judge demo (3–5 min)</h2><ol class="card steps"><li><a href="#/farmer/FRM-DEMO1">Open Ram Prasad's profile</a></li><li><a href="#/scan">Start a rice screening → “Use sample image” → Run</a> (labelled DEMO)</li><li><a href="#/soil">Soil testing → Simulation mode</a> (pH 5.2, 34%, SIMULATED) → Save</li><li><a href="#/card">Soil Health Card</a> (illustrative sample NPK is on the farmer profile)</li><li><a href="#/voice">Bhojpuri voice guidance</a> → Play</li><li>Result screen → Escalate to KVK → <a href="#/kvk">view outbox</a></li><li><a href="#/visits">Record visit</a> and show fee split → <a href="#/reports">Reports</a></li></ol>`;

P.more = async () => `<h2>More</h2><div class="grid q">${[['card', 'Soil Health Card'], ['voice', 'Voice guidance'], ['kvk', 'KVK escalations'], ['visits', 'Visits'], ['reports', 'Reports'], ['settings', 'Settings & calibration'], ['demo', 'Judge demo script']].map(([h, t]) => `<a class="btn" href="#/${h}">${t}</a>`).join('')}</div>`;

/* ---------- Actions ---------- */
const A = {
  enter: () => { localStorage.setItem('in', '1'); location.hash = '#/home'; },
  pick: el => localStorage.setItem('fid', el.dataset.id),
  async file(el) { const fl = el.files[0]; if (!fl) return; const r = new FileReader(); r.onload = async () => { S.img = await shrink(r.result); const p = $('#pv'); p.src = S.img; p.hidden = false; }; r.readAsDataURL(fl); },
  sample: async () => { S.img = sampleLeaf(); const p = $('#pv'); p.src = S.img; p.hidden = false; },
  async run() {
    const fid = $('#fs')?.value; if (!fid) return toast('Select a farmer first'); if (!S.img) return toast('Add a leaf photo first');
    const crop = $('#crop').value, r = await Model.predict(crop, S.img), s = { id: uid('SC'), fid, crop, img: S.img, cls: r.cls, conf: r.conf, mode: r.mode, ts: Date.now() };
    await put('scans', s); S.img = null; location.hash = '#/result/' + s.id;
  },
  async escalate(el) {
    const s = (await all('scans')).find(x => x.id === el.dataset.id), so = (await all('soil')).filter(x => x.fid === s.fid && x.moist != null).sort((a, b) => b.ts - a.ts)[0];
    await mkCase({ fid: s.fid, crop: s.crop, img: s.img, result: s.cls + (s.mode === 'demo' ? ' (DEMO result)' : ''), reason: $('#why').value, ph: so?.ph, moist: so?.moist, soilSrc: so ? SRC[so.src] : undefined });
    toast('Saved to local KVK outbox (not yet transmitted)'); location.hash = '#/kvk';
  },
  ble: bleConnect,
  simulate() { S.reading = { ph: 5.2, moist: 34, temp: 27.5, src: 'simulated', ts: Date.now() }; S.warn = ''; render(); },
  async saveSoil() { const fid = $('#fs').value, r = S.reading; await put('soil', { id: uid('SO'), fid, ...r }); toast('Reading saved (' + SRC[r.src] + ')'); render(); },
  async soilCase() { const fid = $('#fs').value, r = S.reading; await mkCase({ fid, crop: (await all('farmers')).find(f => f.id === fid)?.crop, reason: 'Soil reading appears abnormal', ph: r.ph, moist: r.moist, soilSrc: SRC[r.src] }); toast('Saved to local KVK outbox'); location.hash = '#/kvk'; },
  lang(el) { speechSynthesis.cancel(); S.lang = el.dataset.id; render(); },
  speak(el) {
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(VOICE[S.lang][1][el.dataset.id]); u.lang = 'hi-IN'; const v = speechSynthesis.getVoices().find(x => x.lang.startsWith('hi')); if (v) u.voice = v; else toast('No Hindi voice on this device. Please read the text aloud.');
    speechSynthesis.speak(u);
  },
  pause: () => speechSynthesis.paused ? speechSynthesis.resume() : speechSynthesis.pause(),
  stop: () => speechSynthesis.cancel(),
  async status(el) { const c = (await all('cases')).find(x => x.id === el.dataset.id); c.status = el.value; await put('cases', c); toast('Status updated'); },
  async saveRec(el) { const c = (await all('cases')).find(x => x.id === el.dataset.id); c.rec = $('#r-' + c.id).value; await put('cases', c); toast('Recommendation saved locally'); },
  async delFarmer(el) { if (!confirm('Delete this farmer and all their records? This cannot be undone.')) return; const id = el.dataset.id; await del('farmers', id); for (const s of ['scans', 'soil', 'visits', 'cases']) for (const r of (await all(s)).filter(r => r.fid === id)) await del(s, r.id); location.hash = '#/farmers'; },
  async csv(el) { const s = el.dataset.id, rows = await all(s); if (!rows.length) return toast('Nothing to export'); const ks = [...new Set(rows.flatMap(r => Object.keys(r)))].filter(k => k !== 'img'); const b = new Blob([csv([ks, ...rows.map(r => ks.map(k => r[k]))])], { type: 'text/csv' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `cropwe_${s}.csv`; a.click(); },
  async cal(el) { await put('calib', { id: uid('CAL'), buf: +el.dataset.id, ts: Date.now() }); toast('Calibration logged'); render(); },
  sync: () => toast(navigator.onLine ? 'No backend configured: cases remain in the local outbox.' : 'Offline: cases remain in the local outbox.'),
  async reset() { if (confirm('Replace ALL data with the demo dataset?')) { await seed(); toast('Demo data restored'); render(); } },
  async wipe() { if (confirm('Erase ALL data on this device?')) { for (const s of STORES) await clr(s); toast('All data erased'); render(); } }
};
const FORMS = {
  async farmer(f, fd) {
    const old = f.dataset.id, ex = old ? (await all('farmers')).find(x => x.id === old) : {};
    await put('farmers', { ...ex, id: old || 'FRM-' + Date.now().toString(36).toUpperCase().slice(-6), name: fd.name.trim(), mobile: fd.mobile, village: fd.village.trim(), district: fd.district.trim(), acres: +fd.acres, crop: fd.crop, season: fd.season, ts: ex.ts || Date.now(), demo: false });
    toast('Farmer saved offline'); location.hash = '#/farmers';
  },
  async card(f, fd) {
    const nz = k => fd[k] === '' ? undefined : +fd[k]; const r = { n: nz('n'), p: nz('p'), k: nz('k'), ph: nz('ph'), oc: nz('oc') };
    if (Object.values(r).every(v => v === undefined)) return toast('Enter at least one value');
    await put('soil', { id: uid('SO'), fid: $('#fs').value, ...r, src: fd.src, note: fd.note, ts: Date.now() }); toast('Record saved'); render();
  },
  async case(f, fd) { await mkCase({ fid: $('#fs').value, crop: fd.crop, reason: fd.reason.trim() }); toast('Added to local outbox'); render(); },
  async visit(f, fd) {
    const fid = $('#fs').value, fm = (await all('farmers')).find(x => x.id === fid); if (!fm) return toast('Select a farmer');
    await put('visits', { id: uid('VS'), fid, crop: fd.crop, date: fd.date, mins: +fd.mins, leaf: !!fd.leaf, soil: !!fd.soil, voice: !!fd.voice, kvk: !!fd.kvk, notes: fd.notes, acres: fm.acres, ts: Date.now() }); toast('Visit saved'); render();
  }
};

/* ---------- Router ---------- */
const NAV = [['home', '⌂', 'Dashboard'], ['farmers', '♙', 'Farmers'], ['visits', '▦', 'Field visits'], ['scan', '❧', 'Crop scan'], ['soil', '⚗', 'Soil test'], ['kvk', '▤', 'KVK cases'], ['more', '⋯', 'More']];
async function render() {
  const [r, ...a] = (location.hash.slice(2) || (localStorage.in ? 'home' : 'welcome')).split('/'); const pg = P[r] || P.home;
  if (r !== 'welcome' && !localStorage.in) { location.hash = '#/welcome'; return; }
  $('#app').innerHTML = await pg(a) + (r === 'welcome' ? '' : `<nav>${NAV.map(n => `<a href="#/${n[0]}" class="${n[0] === r ? 'on' : ''}">${n[1]}<small>${n[2]}</small></a>`).join('')}</nav>`);
  $('#hdr').hidden = r === 'welcome'; window.scrollTo(0, 0);
}
const net = () => { const e = $('#status'); e.textContent = navigator.onLine ? 'Online' : 'Offline'; e.className = navigator.onLine ? 'on' : 'off'; };
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (el && el.tagName !== 'SELECT' && el.tagName !== 'INPUT') A[el.dataset.a]?.(el); });
document.addEventListener('change', e => { const el = e.target.closest('[data-a]'); if (el && (el.tagName === 'SELECT' || el.tagName === 'INPUT')) A[el.dataset.a]?.(el); });
document.addEventListener('submit', async e => { const f = e.target.closest('[data-f]'); if (!f) return; e.preventDefault(); try { await FORMS[f.dataset.f](f, Object.fromEntries(new FormData(f))); } catch (x) { toast('Error: ' + x.message); } });
window.addEventListener('hashchange', () => render()); window.addEventListener('online', net); window.addEventListener('offline', net);
const LOGO = '<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#1f5f3a"/><path d="M32 52V28M32 36c-9 0-14-5-14-13 9 0 14 5 14 13zM32 30c0-8 5-13 14-13 0 8-5 13-14 13z" fill="none" stroke="#f2d27a" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
document.addEventListener('DOMContentLoaded', async () => {
  await open(); $('#logo').innerHTML = LOGO; net(); await Model.load();
  if (!localStorage.seeded && !(await all('farmers')).length) { await seed(); localStorage.seeded = '1'; }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  window.render = render; render();
});
