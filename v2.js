'use strict';
/* CropWe V2 layer – loaded after app.js. Overrides selected pages/actions; the V1 data model is unchanged. */
const tally = (a, f) => a.reduce((m, x) => (m[f(x)] = (m[f(x)] || 0) + 1, m), {});
const chip = (t, c = '') => `<span class="chip ${c}">${esc(t)}</span>`;
const DEMO_F = 'FRM-DEMO1';
const stCls = s => s === 'Resolved' ? 'st-resolved' : s === 'Under Review' ? 'st-review' : 'st-pending';
const outChip = c => c.outbox === 'sent' ? chip('Transmitted ' + fmt(c.sentAt), 'sent') : chip('Pending local submission', 'queued');

/* ---------- charts ---------- */
function donut(o) {
  const e = Object.entries(o), tot = e.reduce((a, x) => a + x[1], 0), t = tot || 1, col = ['#1f5f3a', '#e0a82e', '#a8643a', '#3b82a0', '#a32d2d', '#7a8f3a', '#8e5ea2'], R = 40, C = 2 * Math.PI * R; let a = 0;
  const segs = e.map(([k, v], i) => { const l = v / t * C, s = `<circle r="${R}" cx="60" cy="60" fill="none" stroke="${col[i % 7]}" stroke-width="22" stroke-dasharray="${l} ${C - l}" stroke-dashoffset="${-a}" transform="rotate(-90 60 60)"/>`; a += l; return s; }).join('');
  return `<div class="donut"><svg viewBox="0 0 120 120" width="130" height="130" role="img" aria-label="Distribution chart"><circle r="40" cx="60" cy="60" fill="none" stroke="#0001" stroke-width="22"/>${segs}<text x="60" y="66" text-anchor="middle" font-size="20" font-weight="700" fill="currentColor">${tot}</text></svg><ul>${e.map(([k, v], i) => `<li><i style="background:${col[i % 7]}"></i>${esc(k)} <b>${v}</b></li>`).join('') || '<li>No data</li>'}</ul></div>`;
}
function line(d) {
  const mx = Math.max(1, ...d.map(x => x[1])), W = 300, H = 110, p = d.map((x, i) => [20 + i * (W - 40) / (d.length - 1), H - 18 - x[1] / mx * (H - 36)]), pts = p.map(q => q.join(',')).join(' ');
  return `<svg viewBox="0 0 ${W} ${H + 16}" class="line" role="img" aria-label="Weekly activity chart"><defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f5f3a" stop-opacity=".35"/><stop offset="1" stop-color="#1f5f3a" stop-opacity="0"/></linearGradient></defs><polygon points="20,${H - 18} ${pts} ${W - 20},${H - 18}" fill="url(#lg)"/><polyline points="${pts}" fill="none" stroke="#1f5f3a" stroke-width="3" stroke-linejoin="round"/>${p.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="4" fill="#f2d27a" stroke="#1f5f3a" stroke-width="2"/><text x="${q[0]}" y="${H + 10}" font-size="10" text-anchor="middle" fill="currentColor">${d[i][0]}</text><text x="${q[0]}" y="${q[1] - 8}" font-size="10" text-anchor="middle" fill="currentColor">${d[i][1]}</text>`).join('')}</svg>`;
}

/* ---------- AI adapter (TF.js) ---------- */
Model.state = 'idle'; Model.err = '';
Model.load = async function () {
  this.state = 'loading'; this.err = ''; this.m = null;
  try {
    const h = await fetch('model/model.json', { method: 'HEAD' });
    if (!h.ok) { this.state = 'absent'; return false; }
    if (!window.tf) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/tf.min.js'; s.onload = ok; s.onerror = () => no(new Error('vendor/tf.min.js is missing (see README)')); document.head.appendChild(s); });
    const m = await tf.loadLayersModel('model/model.json'), lr = await fetch('model/labels.json');
    if (!lr.ok) throw new Error('model/labels.json is missing');
    const labels = await lr.json(); for (const c of Object.keys(CROPS)) if (!Array.isArray(labels[c])) throw new Error('labels.json has no list for ' + c);
    this.m = m; this.labels = labels; this.state = 'ready'; return true;
  } catch (e) { this.m = null; this.state = 'error'; this.err = e.message || String(e); return false; }
};
Model.predict = async function (crop, dataUrl, hint) {
  if (this.m) {
    const el = await loadImg(dataUrl), labs = this.labels[crop];
    const out = tf.tidy(() => { const y = this.m.predict(tf.browser.fromPixels(el).resizeBilinear([224, 224]).toFloat().div(255).expandDims()); return Array.isArray(y) ? y[0] : y; });
    const d = Array.from(await out.data()); out.dispose();
    if (d.length !== labs.length) throw new Error(`Model returned ${d.length} scores but labels.json lists ${labs.length} classes for ${crop}`);
    const top = d.map((p, i) => [labs[i], p]).sort((a, b) => b[1] - a[1]);
    return { cls: top[0][0], conf: top[0][1], top: top.slice(0, 3), mode: 'model' };
  }
  let h = 0; for (let i = 0; i < dataUrl.length; i += 97) h = (h * 31 + dataUrl.charCodeAt(i)) >>> 0;
  return { cls: hint || CROPS[crop][1][h % 3], conf: null, mode: 'demo', basis: hint ? 'sample' : 'hash' };
};

/* ---------- illustrative sample leaves (synthetic drawings, NOT real photos) ---------- */
function leafImg(crop, cls) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d'); let sd = cls.length * 7 + crop.length; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  x.fillStyle = '#dfe9cf'; x.fillRect(0, 0, 320, 240); x.save(); x.translate(160, 118); x.rotate(-.22);
  x.fillStyle = crop === 'maize' ? '#4f9a3a' : crop === 'wheat' ? '#6aa63e' : '#3f9a45'; x.beginPath(); x.ellipse(0, 0, 148, crop === 'maize' ? 62 : 46, 0, 0, 7); x.fill();
  x.strokeStyle = '#cfe8a8'; x.lineWidth = 3; x.beginPath(); x.moveTo(-148, 0); x.lineTo(148, 0); x.stroke();
  const dots = (n, col, rx, ry, rot = 0, halo) => { for (let i = 0; i < n; i++) { const px = (rnd() - .5) * 250, py = (rnd() - .5) * 60; if (halo) { x.fillStyle = '#d9c24a'; x.beginPath(); x.ellipse(px, py, rx + 4, ry + 4, rot, 0, 7); x.fill(); } x.fillStyle = col; x.beginPath(); x.ellipse(px, py, rx, ry, rot, 0, 7); x.fill(); } };
  if (cls === 'Bacterial Leaf Blight') { x.strokeStyle = '#d8c565'; x.lineWidth = 14; x.lineCap = 'round'; [[1, -30], [-1, 30]].forEach(([s, y]) => { x.beginPath(); x.moveTo(140, y * .25); x.quadraticCurveTo(30, y, -50, y * 1.1); x.stroke(); }); }
  else if (cls === 'Brown Spot') dots(16, '#7a4a22', 6, 4, .5, true);
  else if (cls === 'Leaf Rust') dots(60, '#d9772b', 2.5, 2.5);
  else if (cls === 'Spot Blotch') dots(6, '#4b2e17', 15, 8, .6);
  else if (cls === 'Turcicum Leaf Blight') { for (let i = 0; i < 3; i++) { x.fillStyle = '#b79a62'; x.beginPath(); x.ellipse(-60 + i * 55, (i - 1) * 16, 38, 6, .15, 0, 7); x.fill(); } }
  else if (cls === 'Maydis Leaf Blight') { x.fillStyle = '#c5a46b'; for (let i = 0; i < 22; i++) x.fillRect((rnd() - .5) * 250, (rnd() - .5) * 70, 10, 5); }
  x.restore(); x.fillStyle = '#000a'; x.fillRect(0, 214, 320, 26); x.fillStyle = '#fff'; x.font = '11px sans-serif'; x.fillText(`ILLUSTRATION: ${CROPS[crop][0]} – ${cls} (not a real photo)`, 8, 231);
  return c.toDataURL('image/jpeg', .85);
}
S.sample = null;

/* ---------- Home ---------- */
P.home = async () => {
  const [fs, vs, sc, so, cs] = await Promise.all(['farmers', 'visits', 'scans', 'soil', 'cases'].map(all));
  const tests = so.filter(s => s.src === 'sensor' || s.src === 'simulated'), pend = cs.filter(c => c.status !== 'Resolved').length, queued = cs.filter(c => c.outbox === 'queued').length, earn = vs.reduce((a, v) => a + fee(v.acres || 0).sakhi, 0);
  const today = r => new Date(r.ts).toDateString() === new Date().toDateString();
  const days = [...Array(7)].map((_, i) => { const d = new Date(Date.now() - (6 - i) * DAY), k = d.toDateString(); return [d.toLocaleDateString('en-IN', { weekday: 'short' }), [...sc, ...vs, ...so].filter(r => new Date(r.ts).toDateString() === k).length]; });
  const act = [...sc.map(s => ({ t: s.ts, i: '🌿', x: `${CROPS[s.crop][0]} screening: ${esc(s.cls)} ${s.mode === 'demo' ? '(demo)' : ''} — ${fname(fs, s.fid)}` })), ...vs.map(v => ({ t: v.ts, i: '🚜', x: `Visit — ${fname(fs, v.fid)}` })), ...so.filter(s => s.moist != null).map(s => ({ t: s.ts, i: '🧪', x: `Soil pH ${s.ph} ${s.src === 'simulated' ? '(SIMULATED)' : ''} — ${fname(fs, s.fid)}` })), ...cs.map(c => ({ t: c.ts, i: '📨', x: `KVK case ${esc(c.id)} — ${esc(c.status)}` }))].sort((a, b) => b.t - a.t).slice(0, 6);
  const T = (h, n, l, i, c = '') => `<a class="stat ${c}" href="${h}"><span class="ic">${i}</span><b>${n}</b>${l}</a>`;
  return `${demoBanner([...fs, ...sc])}<div class="hcard"><h2>Namaste, Agri-Sakhi</h2><p>Today: ${sc.filter(today).length} screenings · ${so.filter(today).length} soil records · ${vs.filter(today).length} visits</p>
<span class="chip">${navigator.onLine ? '● Online' : '○ Offline – working locally'}</span><span class="chip">${queued} case(s) in outbox</span>${localStorage.demo ? '' : '<br><button class="btn" data-a="startDemo">▶ Start 3–5 min guided demo</button>'}</div>
<div class="grid">${T('#/farmers', fs.length, 'Farmers', '👩‍🌾')}${T('#/visits', vs.length, 'Farm visits', '🚜')}${T('#/reports', sc.length, 'Crop scans', '🌿')}${T('#/soil', tests.length, 'Soil tests', '🧪')}${T('#/kvk', pend, 'KVK pending', '📨', 't2')}${T('#/reports', '₹' + earn, 'Agri-Sakhi earnings (proposed ₹25/acre)', '₹')}</div>
<div class="qa"><a href="#/reg"><span>➕</span>Register farmer</a><a href="#/scan"><span>📷</span>Start screening</a><a href="#/soil"><span>📡</span>Connect soil sensor</a><a href="#/farmers"><span>📒</span>Farmer records</a><a href="#/kvk"><span>🩺</span>KVK escalations</a></div>
<div class="card"><h3>Weekly activity</h3>${line(days)}<p class="small">Scans + soil records + visits per day. Includes tagged demonstration data.</p></div>
<div class="card"><h3>Crop screenings</h3>${donut(tally(sc, s => CROPS[s.crop][0]))}</div>
<div class="card"><h3>Recent activity</h3>${act.map(a => `<p class="row"><span>${a.i} ${a.x}</span><small>${fmt(a.t)}</small></p>`).join('') || '<p class="empty">No activity yet. Register a farmer to begin.</p>'}</div>`;
};

/* ---------- Screening ---------- */
const modelCard = () => ({
  ready: `<div class="mstat ok">✅ Trained model loaded. Confidence is shown for model results. <b>Accuracy is not verified by this app</b> – validate on field images.</div>`,
  loading: `<div class="mstat off">⏳ Loading model…</div>`,
  error: `<div class="mstat err">⚠ Model failed to load: ${esc(Model.err)}. Running in DEMO mode. <button class="btn" data-a="retryModel">Retry</button></div>`
}[Model.state] || `<div class="mstat off"><b>DEMO MODE</b> – no trained model installed (no <code>model/model.json</code>). Results are illustrative placeholders, <b>not diagnoses</b>, and have no accuracy or confidence.</div>`);
P.scan = async () => {
  const fs = await all('farmers'), id = curFid(fs), f = fs.find(x => x.id === id), cr = f?.crop || 'rice';
  const opts = Object.entries(CROPS).map(([k, c]) => `<optgroup label="${c[0]}">${c[1].map(n => `<option value="${k}|${n}" ${k === cr && n === c[1][1] ? 'selected' : ''}>${c[0]} – ${n}</option>`).join('')}</optgroup>`).join('');
  return `<h2>New crop screening</h2><div class="card form">${fsel(fs, id)}
<label>Crop<select id="crop">${Object.entries(CROPS).map(([k, c]) => `<option value="${k}" ${k === cr ? 'selected' : ''}>${c[0]}</option>`).join('')}</select></label>${modelCard()}
<div class="grid q"><label class="btn">📷 Camera<input type="file" accept="image/*" capture="environment" hidden data-a="file"></label><label class="btn">🖼 Gallery<input type="file" accept="image/*" hidden data-a="file"></label></div>
<label>Illustrative sample leaf (for demos)<select id="smp">${opts}</select></label><button class="btn alt" data-a="sample">Load sample leaf</button>
<img id="pv" class="pv" alt="Leaf preview" ${S.img ? `src="${S.img}"` : 'hidden'}><p class="small" id="smpnote">${S.sample ? 'Sample is a synthetic drawing, not a real photo; the demo result follows the sample you chose.' : ''}</p>
<button class="btn big" data-a="run">Run screening</button></div>`;
};
Object.assign(A, {
  async file(el) { const fl = el.files[0]; if (!fl) return; const r = new FileReader(); r.onload = async () => { S.img = await shrink(r.result); S.sample = null; const p = $('#pv'); p.src = S.img; p.hidden = false; $('#smpnote').textContent = ''; }; r.readAsDataURL(fl); },
  sample() { const [c, n] = $('#smp').value.split('|'); S.img = leafImg(c, n); S.sample = { crop: c, cls: n }; $('#crop').value = c; const p = $('#pv'); p.src = S.img; p.hidden = false; $('#smpnote').textContent = 'Sample is a synthetic drawing, not a real photo; the demo result follows the sample you chose.'; },
  async retryModel() { await Model.load(); render(); },
  async run() {
    const fid = $('#fs')?.value; if (!fid) return toast('Select a farmer first'); if (!S.img) return toast('Add a leaf photo or load a sample first');
    const crop = $('#crop').value, hint = S.sample && S.sample.crop === crop ? S.sample.cls : null; document.body.insertAdjacentHTML('beforeend', '<div class="spin" id="spin"><i></i>Analysing leaf…</div>');
    try { await new Promise(r => setTimeout(r, 700)); const r = await Model.predict(crop, S.img, hint), s = { id: uid('SC'), fid, crop, img: S.img, cls: r.cls, conf: r.conf, top: r.top, basis: r.basis, mode: r.mode, ts: Date.now() }; await put('scans', s); S.img = null; S.sample = null; location.hash = '#/result/' + s.id; }
    catch (e) { toast('Screening failed: ' + e.message); } finally { $('#spin')?.remove(); }
  },
  async escalate(el) {
    const s = (await all('scans')).find(x => x.id === el.dataset.id), so = (await all('soil')).filter(x => x.fid === s.fid && x.moist != null).sort((a, b) => b.ts - a.ts)[0];
    await mkCase({ fid: s.fid, crop: s.crop, img: s.img, result: s.cls + (s.mode === 'demo' ? ' (DEMO result)' : ''), reason: $('#why').value, sev: $('#sev').value, ph: so?.ph, moist: so?.moist, soilSrc: so ? SRC[so.src] : undefined });
    toast('Saved to local KVK outbox (not yet transmitted)'); location.hash = '#/kvk';
  },
  voiceFor(el) { const s = el.dataset.id.split('|'); S.vc = s[0]; S.vcond = s[1]; }
});
P.result = async ([id]) => {
  const [sc, fs] = await Promise.all([all('scans'), all('farmers')]), s = sc.find(x => x.id === id); if (!s) return '<p class="empty">Result not found.</p>';
  const i = INFO[s.cls], real = s.mode === 'model' && s.conf != null;
  return `<h2>Screening result</h2><div class="card">${real ? `<div class="mstat ok">Model result. Accuracy not independently verified – confirm with KVK for any decision.</div>` : `<div class="note bad"><b>DEMO RESULT — not a real diagnosis.</b> ${s.basis === 'sample' ? 'It follows the illustrative sample you picked.' : 'Placeholder picked from the image bytes.'} No trained model was used.</div>`}
${s.img ? `<img class="pv" src="${s.img}" alt="Leaf">` : ''}<h3>${esc(CROPS[s.crop][0])}: ${esc(s.cls)}</h3><p>Farmer: ${fname(fs, s.fid)} · ${fmt(s.ts)}</p>
${real ? `<p><b>Model confidence:</b> ${(s.conf * 100).toFixed(0)}%</p><div class="meter"><i style="width:${s.conf * 100}%"></i></div>${s.conf < .6 ? '<div class="note bad">Low confidence – please escalate to KVK.</div>' : ''}${(s.top || []).map(t => `<p class="row"><span>${esc(t[0])}</span><small>${(t[1] * 100).toFixed(0)}%</small></p>`).join('')}` : '<p><b>Confidence:</b> not available (shown only for real model output)</p>'}
<p><b>Possible symptoms:</b> ${esc(i[0])}</p><p><b>Next steps:</b> ${esc(i[1])} No pesticide or chemical dose is prescribed by this app.</p>
<label>Escalation reason<select id="why"><option>Low confidence / uncertain result</option><option>Severe disease symptoms suspected</option><option>Farmer needs expert assistance</option></select></label><label>Severity (your judgement)<select id="sev"><option>Low</option><option selected>Medium</option><option>High</option></select></label>
<div class="grid q"><button class="btn" data-a="escalate" data-id="${s.id}">Escalate to KVK</button><a class="btn" href="#/voice" data-a="voiceFor" data-id="${s.crop}|${esc(s.cls)}">Voice guidance</a><a class="btn" href="#/soil">Soil test</a></div></div>`;
};

/* ---------- BLE protocol v1 ---------- */
function parseBle(text) { // returns {type:'reading'|'ack', ...}; throws on invalid
  const j = JSON.parse(text); if (j && j.ack) return { type: 'ack', ack: String(j.ack), ok: !!j.ok, err: j.err, mv: j.mv };
  const ph = +j.ph, m = +j.moisture; if (j.ph == null || j.moisture == null || !(ph >= 0 && ph <= 14) || !(m >= 0 && m <= 100)) throw new Error('Reading out of range');
  const t = j.temperature == null ? null : +j.temperature; if (t != null && !(t > -20 && t < 80)) throw new Error('Temperature out of range');
  return { type: 'reading', ph, moist: m, temp: t, src: j.sim ? 'simulated' : 'sensor', cal: j.cal === undefined ? undefined : !!j.cal, ts: Date.now() };
}
async function onBle(text) {
  let r; try { r = parseBle(text); } catch { return toast('Ignored invalid sensor data'); }
  if (r.type === 'ack') { if (r.ok) { await put('calib', { id: uid('CAL'), buf: +r.ack.replace('ph', ''), ts: Date.now(), via: 'firmware', mv: r.mv }); toast(`Probe confirmed ${r.ack} calibration`); } else toast(`Calibration ${r.ack} failed: ${r.err || 'probe rejected it'}`); return render(); }
  S.reading = r; S.warn = ''; render();
}
bleConnect = async function () {
  if (!navigator.bluetooth) return toast('Web Bluetooth is not available in this browser/device. Use Chrome on Android (HTTPS/localhost), or Simulation mode.');
  try {
    const d = await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'CropWe' }], optionalServices: [BLE.svc] });
    d.addEventListener('gattserverdisconnected', () => { S.dev = null; S.calChr = null; S.warn = 'Sensor disconnected. Reconnect before taking new readings.'; render(); });
    const srv = await d.gatt.connect(), svc = await srv.getPrimaryService(BLE.svc), ch = await svc.getCharacteristic(BLE.chr);
    S.calChr = await svc.getCharacteristic(BLE.cal).catch(() => null); S.devObj = d;
    await ch.startNotifications(); ch.addEventListener('characteristicvaluechanged', e => onBle(new TextDecoder().decode(e.target.value)));
    S.dev = d.name; S.warn = ''; render();
  } catch (e) { if (e.name !== 'NotFoundError') toast('Could not connect: ' + e.message); }
};
A.ble = bleConnect;
A.disc = () => S.devObj?.gatt?.disconnect();
A.cal = async function (el) {
  const b = el.dataset.id;
  if (S.calChr) { try { await S.calChr.writeValueWithResponse(new TextEncoder().encode(JSON.stringify({ cal: 'ph' + b }))); toast(`Sent pH ${b} calibration command. Keep the probe in the pH ${b} buffer; waiting for probe confirmation…`); } catch (e) { toast('Could not send command: ' + e.message); } return; }
  await put('calib', { id: uid('CAL'), buf: +b, ts: Date.now(), via: 'manual' }); toast('Logged manually (no sensor connected, so the probe itself was not calibrated)'); render();
};
const _soil = P.soil; P.soil = async function () {
  let h = await _soil(); h = h.replace('Simulation mode</button>', 'Simulation mode</button>' + (S.dev ? '<button class="btn danger" data-a="disc">Disconnect</button>' : ''));
  if (S.reading?.cal === false) h = h.replace('<p class="small">Measured', '<p>' + chip('Probe reports it is NOT calibrated – pH is approximate', 'sev-medium') + '</p><p class="small">Measured'); return h;
};

/* ---------- Voice guidance ---------- */
const DN = { 'Bacterial Leaf Blight': 'बैक्टीरियल लीफ ब्लाइट', 'Brown Spot': 'ब्राउन स्पॉट', 'Leaf Rust': 'लीफ रस्ट', 'Spot Blotch': 'स्पॉट ब्लॉच', 'Turcicum Leaf Blight': 'टर्सिकम लीफ ब्लाइट', 'Maydis Leaf Blight': 'मेडिस लीफ ब्लाइट' }, DC = { rice: 'धान', wheat: 'गेहूँ', maize: 'मक्का' };
const FR = {
  bho: [c => `${c} के पतई स्वस्थ लउकत बा। हर हफ्ता पतई देखत रहीं, खेत साफ रखीं आ पानी जमे मत दीं।`, (c, d) => `${c} के पतई में ${d} के लच्छन लउकत बा। घबराईं मत। केवीके से सलाह लीं आ बिना पूछले कवनो दवाई मत छिड़कीं। बीमार पतई के फोटो साथे रखीं।`],
  mai: [c => `${c}क पात स्वस्थ देखाइ दऽ रहल अछि। हर सप्ताह पात देखैत रहू, खेत साफ राखू आ पानि जमा नहि होमय दिअ।`, (c, d) => `${c}क पात मे ${d}क लक्षण देखाइ दऽ रहल अछि। चिन्ता नहि करू। केवीकेसँ सलाह लिअ आ बिना पूछने कोनो दवाइ नहि छिड़कू। रोगाह पातक फोटो राखू।`],
  mag: [c => `${c} के पत्ता स्वस्थ देखाय दे रहल हे। हर हफ्ता पत्ता देखऽ, खेत साफ रखऽ आ पानी जमे मत देऽ।`, (c, d) => `${c} के पत्ता में ${d} के लच्छन देखाय दे रहल हे। घबराऽ मत। केवीके से सलाह लऽ आ बिना पूछले कोय दवाय मत छिड़कऽ। बीमार पत्ता के फोटो रखऽ।`]
};
const vtext = (l, crop, cls) => cls === 'Healthy Leaf' ? FR[l][0](DC[crop]) : FR[l][1](DC[crop], DN[cls]);
const vkey = (crop, cls) => crop + '-' + cls.toLowerCase().replace(/\s+/g, '-');
const Verified = {}, Voice = { a: null };
async function loadVerified() { try { const r = await fetch('audio/index.json'); if (r.ok) Object.assign(Verified, await r.json()); } catch { } }
S.vc = 'rice'; S.vcond = 'Brown Spot';
P.voice = async () => {
  const [name, tx] = VOICE[S.lang], hasV = speechSynthesis.getVoices().some(v => v.lang.startsWith('hi')), conds = CROPS[S.vc][1], k = vkey(S.vc, S.vcond), ver = Verified[S.lang + '/' + k];
  const card = (key, t, text) => { const v = Verified[S.lang + '/' + key]; return `<div class="card"><h3>${t}</h3>${v ? chip('Verified recording' + (v.verifiedBy ? ' · ' + v.verifiedBy : ''), 'model') : chip('DRAFT text – needs native-speaker + KVK validation', 'demo')}<p class="dev">${esc(text)}</p><button class="btn" data-a="speak" data-id="${key}">▶ Play</button></div>`; };
  return `<h2>Dialect voice guidance</h2><div class="tabs">${Object.entries(VOICE).map(([k, v]) => `<button class="${k === S.lang ? 'on' : ''}" data-a="lang" data-id="${k}">${v[0]}</button>`).join('')}</div>
<div class="note"><b>Draft content.</b> Text is unverified. No recorded audio is shipped. ${hasV ? 'Without a recording, playback uses this device’s Hindi voice, which only approximates ' + name + '.' : 'No Hindi/local voice on this device — read the text aloud.'}</div>
<div class="player"><b id="vstat">Ready</b><div class="grid q"><button class="btn" data-a="pause">⏯ Pause / resume</button><button class="btn alt" data-a="stop">⏹ Stop</button></div><label>Speed<select id="rate"><option value="0.7">Slow</option><option value="0.85" selected>Normal</option><option value="1">Fast</option></select></label></div>
<h3>By crop and condition</h3><div class="tabs">${Object.entries(CROPS).map(([c, v]) => `<button class="${c === S.vc ? 'on' : ''}" data-a="vcrop" data-id="${c}">${v[0]}</button>`).join('')}</div>
<label>Condition<select data-a="vcond">${conds.map(n => `<option ${n === S.vcond ? 'selected' : ''}>${n}</option>`).join('')}</select></label>${card(k, `${CROPS[S.vc][0]} – ${S.vcond}`, vtext(S.lang, S.vc, S.vcond))}
<h3>General guidance</h3>${Object.entries(TOPICS).map(([t, l]) => card(t, l, tx[t])).join('')}
<details class="card"><summary>Add verified recordings later</summary><p class="small">Put audio files in <code>audio/&lt;lang&gt;/</code> and list them in <code>audio/index.json</code>, e.g. <code>{"bho/rice-brown-spot":{"file":"audio/bho/rice-brown-spot.mp3","verifiedBy":"KVK Patna","date":"2026-12-01"}}</code>. Keys: <code>crop-condition</code> (like <code>maize-turcicum-leaf-blight</code>) or <code>leaf, soil, prevent, kvk</code>. Add the files to <code>FILES</code> in <code>sw.js</code> for offline use. Verified entries then play instead of text-to-speech.</p></details>`;
};
const tts = text => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'hi-IN'; u.rate = +($('#rate')?.value || .85); const v = speechSynthesis.getVoices().find(x => x.lang.startsWith('hi')); if (v) u.voice = v; u.onend = () => { const s = $('#vstat'); if (s) s.textContent = 'Finished'; }; speechSynthesis.speak(u); $('#vstat').textContent = v ? 'Playing text-to-speech (Hindi voice, approximate)' : 'No local voice on this device — please read the text aloud'; };
Object.assign(A, {
  vcrop(el) { S.vc = el.dataset.id; S.vcond = CROPS[S.vc][1][1]; render(); },
  vcond(el) { S.vcond = el.value; render(); },
  speak(el) {
    A.stop(); const key = el.dataset.id, text = el.closest('.card').querySelector('.dev').textContent, v = Verified[S.lang + '/' + key]; localStorage.voiceTs = Date.now();
    if (v) { const a = new Audio(v.file); a.playbackRate = +$('#rate').value; a.onended = () => $('#vstat').textContent = 'Finished'; a.onerror = () => { $('#vstat').textContent = 'Recording file missing — using text-to-speech'; tts(text); }; Voice.a = a; a.play().then(() => $('#vstat').textContent = 'Playing verified recording').catch(() => { }); } else tts(text);
  },
  pause() { if (Voice.a) { Voice.a.paused ? Voice.a.play() : Voice.a.pause(); } else speechSynthesis.paused ? speechSynthesis.resume() : speechSynthesis.pause(); },
  stop() { speechSynthesis.cancel(); if (Voice.a) { Voice.a.pause(); Voice.a = null; } const s = $('#vstat'); if (s) s.textContent = 'Stopped'; }
});

/* ---------- KVK ---------- */
mkCase = async function (o) { const c = { id: uid('KVK'), status: 'Pending', outbox: 'queued', ts: Date.now(), rec: '', sev: 'Medium', ...o }; c.hist = [{ t: c.ts, s: 'Pending', by: 'Agri-Sakhi (saved on device)' }]; await put('cases', c); return c; };
const sevRank = { High: 0, Medium: 1, Low: 2 };
const caseCard = (c, fs) => `<a class="card link" href="#/case/${c.id}"><b>${esc(c.id)}</b> ${chip(c.sev || 'Medium', 'sev-' + (c.sev || 'Medium').toLowerCase())}${chip(c.status, stCls(c.status))}${outChip(c)}${c.demo ? chip('demo', 'demo') : ''}<br><small>${fname(fs, c.fid)} · ${esc(CROPS[c.crop]?.[0] || c.crop)} · ${fmt(c.ts)}<br>${esc(c.reason)}</small>${c.img ? `<br><img class="pv sm" src="${c.img}" alt="Case photo">` : ''}</a>`;
S.kt = 'sakhi';
P.kvk = async () => {
  const [cs, fs] = await Promise.all([all('cases'), all('farmers')]), id = curFid(fs), q = cs.filter(c => c.outbox === 'queued').length, adm = S.kt === 'admin';
  const list = cs.sort((a, b) => adm ? (a.status === 'Resolved') - (b.status === 'Resolved') || sevRank[a.sev || 'Medium'] - sevRank[b.sev || 'Medium'] || b.ts - a.ts : b.ts - a.ts);
  return `<h2>KVK escalations</h2><div class="tabs"><button class="${adm ? '' : 'on'}" data-a="kt" data-id="sakhi">Agri-Sakhi view</button><button class="${adm ? 'on' : ''}" data-a="kt" data-id="admin">KVK admin (demo)</button></div>
<div class="note">${q} case(s) are <b>pending local submission</b>. Nothing has been transmitted to any KVK unless a sync endpoint is configured in Settings and the request succeeded. The admin view is a <b>demonstration</b> of what KVK staff would see.</div>
${adm ? `<div class="grid"><div class="stat"><b>${cs.filter(c => c.status === 'Pending').length}</b>Pending</div><div class="stat"><b>${cs.filter(c => c.status === 'Under Review').length}</b>Under review</div><div class="stat"><b>${cs.filter(c => c.status === 'Resolved').length}</b>Resolved</div><div class="stat t2"><b>${cs.filter(c => c.sev === 'High' && c.status !== 'Resolved').length}</b>High severity open</div></div>` : `<form data-f="case" class="card form"><h3>New case</h3>${fsel(fs, id)}<label>Crop<select name="crop">${Object.entries(CROPS).map(([k, c]) => `<option value="${k}">${c[0]}</option>`).join('')}</select></label><label>Severity<select name="sev"><option>Low</option><option selected>Medium</option><option>High</option></select></label><label>Reason<input name="reason" required minlength="3" maxlength="200" placeholder="e.g. Farmer needs expert assistance"></label><button class="btn">Add to outbox</button></form>`}
${list.map(c => caseCard(c, fs)).join('') || '<p class="empty">No cases yet. Escalate from a screening result or add one above.</p>'}`;
};
P.case = async ([id]) => {
  const [cs, fs] = await Promise.all([all('cases'), all('farmers')]), c = cs.find(x => x.id === id); if (!c) return '<p class="empty">Case not found. <a href="#/kvk">Back</a></p>';
  return `<h2>${esc(c.id)}</h2><div class="card">${chip(c.sev || 'Medium', 'sev-' + (c.sev || 'Medium').toLowerCase())}${chip(c.status, stCls(c.status))}${outChip(c)}${c.demo ? chip('demo', 'demo') : ''}
${c.img ? `<img class="pv" src="${c.img}" alt="Case photograph">` : '<p class="small">No photograph attached.</p>'}<p><b>Farmer:</b> ${fname(fs, c.fid)}<br><b>Crop:</b> ${esc(CROPS[c.crop]?.[0] || c.crop)}<br><b>Screening result:</b> ${esc(c.result || 'Not attached')}<br><b>Soil:</b> ${c.ph != null ? `pH ${c.ph}, moisture ${c.moist}% (${esc(c.soilSrc)})` : 'Not attached'}<br><b>Reason:</b> ${esc(c.reason)}<br><b>Created:</b> ${fmt(c.ts)}${c.sentAt ? `<br><b>Transmitted:</b> ${fmt(c.sentAt)} to ${esc(c.sentTo)}` : ''}${c.syncErr ? `<br><small>Last send failed: ${esc(c.syncErr)}</small>` : ''}</p>
<h3>Status history</h3><div class="tl">${(c.hist || [{ t: c.ts, s: c.status, by: 'Agri-Sakhi' }]).map(h => `<p><b>${esc(h.s)}</b> — ${esc(h.by)}<small>${fmt(h.t)}${h.note ? ' · ' + esc(h.note) : ''}</small></p>`).join('')}</div></div>
<div class="card"><h3>KVK administrator (demonstration)</h3><label>Status<select data-a="status" data-id="${c.id}">${['Pending', 'Under Review', 'Resolved'].map(s => `<option ${s === c.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
<label>Severity<select data-a="sevset" data-id="${c.id}">${SEV.map(s => `<option ${s === (c.sev || 'Medium') ? 'selected' : ''}>${s}</option>`).join('')}</select></label><label>Recommendation<textarea id="r-${c.id}" maxlength="500">${esc(c.rec)}</textarea></label><button class="btn" data-a="saveRec" data-id="${c.id}">Save recommendation</button> <a class="btn alt" href="#/kvk">Back</a></div>`;
};
const SEV = ['Low', 'Medium', 'High'];
const upd = async (id, fn) => { const c = (await all('cases')).find(x => x.id === id); fn(c); await put('cases', c); };
Object.assign(A, {
  kt(el) { S.kt = el.dataset.id; render(); },
  async status(el) { await upd(el.dataset.id, c => { c.status = el.value; (c.hist = c.hist || []).push({ t: Date.now(), s: el.value, by: 'KVK admin (demo)' }); }); toast('Status updated'); render(); },
  async sevset(el) { await upd(el.dataset.id, c => { c.sev = el.value; }); toast('Severity updated'); render(); },
  async saveRec(el) { const id = el.dataset.id; await upd(id, c => { c.rec = $('#r-' + id).value; (c.hist = c.hist || []).push({ t: Date.now(), s: c.status, by: 'KVK admin (demo)', note: 'Recommendation: ' + c.rec.slice(0, 80) }); }); toast('Recommendation saved on this device'); render(); },
  saveEp() { const v = $('#ep').value.trim(); if (v && !/^https:\/\//.test(v) && !/^http:\/\/localhost/.test(v)) return toast('Endpoint must start with https:// (or http://localhost)'); localStorage.ep = v; toast(v ? 'Endpoint saved' : 'Endpoint cleared'); },
  async sync() {
    const ep = localStorage.ep, q = (await all('cases')).filter(c => c.outbox === 'queued'); if (!ep) return toast('No backend configured: ' + q.length + ' case(s) stay in the local outbox.'); if (!navigator.onLine) return toast('Offline: cases stay in the local outbox.'); if (!q.length) return toast('Outbox is empty.');
    let ok = 0; for (const c of q) { try { const r = await fetch(ep, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) }); if (!r.ok) throw new Error('HTTP ' + r.status); c.outbox = 'sent'; c.sentAt = Date.now(); c.sentTo = ep; c.syncErr = ''; (c.hist = c.hist || []).push({ t: c.sentAt, s: c.status, by: 'Sync', note: 'Server accepted (HTTP ' + r.status + ')' }); ok++; } catch (e) { c.syncErr = e.message; } await put('cases', c); }
    toast(`${ok} of ${q.length} case(s) accepted by the endpoint`); render();
  }
});
const _fc = FORMS.case; FORMS.case = async (f, fd) => { await mkCase({ fid: $('#fs').value, crop: fd.crop, reason: fd.reason.trim(), sev: fd.sev }); toast('Added to local outbox'); render(); };
const _ps = P.settings; P.settings = async function () { const h = await _ps(); return h.replace('<div class="card"><h3>Demo</h3>', `<div class="card"><h3>Sync endpoint (optional)</h3><input id="ep" placeholder="https://your-server/api/kvk-cases" value="${esc(localStorage.ep || '')}"><button class="btn" data-a="saveEp">Save endpoint</button><p class="small">Queued cases are sent as JSON via POST. A case shows “Transmitted” only after the endpoint answered with a success status; this does not prove a KVK has read it.</p></div><div class="card"><h3>Demo</h3>`); };

/* ---------- Reports ---------- */
P.reports = async () => {
  const [fs, sc, so, vs, cs] = await Promise.all(['farmers', 'scans', 'soil', 'visits', 'cases'].map(all));
  const tests = so.filter(s => s.src === 'sensor' || s.src === 'simulated'), real = tests.filter(s => s.src === 'sensor'), sim = tests.filter(s => s.src === 'simulated'), avg = a => a.length ? (a.reduce((x, s) => x + s.ph, 0) / a.length).toFixed(2) : '–';
  const crop = k => fs.find(f => f.id === k)?.crop, mon = tally([...sc, ...vs, ...so], r => new Date(r.ts).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }));
  const rows = Object.entries(CROPS).map(([k, c]) => { const s = sc.filter(x => x.crop === k), t = tests.filter(x => crop(x.fid) === k); return `<tr><td>${c[0]}<td>${fs.filter(f => f.crop === k).length}<td>${s.length}<td>${s.filter(x => x.cls !== 'Healthy Leaf').length}<td>${s.filter(x => x.mode === 'model').length}<td>${vs.filter(v => v.crop === k).length}<td>${t.length}<td>${avg(t.filter(x => x.src === 'sensor'))}<td>${avg(t.filter(x => x.src === 'simulated'))}</tr>`; }).join('');
  const hist = tests.sort((a, b) => b.ts - a.ts).slice(0, 15);
  return `<h2>Reports &amp; analytics</h2><div class="grid"><div class="stat"><b>${sc.length}</b>Screenings (${sc.filter(s => s.mode === 'demo').length} demo)</div><div class="stat"><b>${tests.length}</b>Soil tests</div><div class="stat"><b>${avg(real)}</b>Avg pH – physical (n=${real.length})</div><div class="stat"><b>${avg(sim)}</b>Avg pH – SIMULATED (n=${sim.length})</div><div class="stat t2"><b>${cs.length}</b>KVK cases</div><div class="stat"><b>${cs.filter(c => c.status === 'Resolved').length}</b>Resolved</div></div>
<div class="card"><h3>Crop-wise screenings</h3>${donut(tally(sc, s => CROPS[s.crop][0]))}</div><div class="card"><h3>Disease categories</h3>${donut(tally(sc, s => s.cls))}<p class="small">${sc.filter(s => s.mode === 'demo').length} of ${sc.length} results are DEMO placeholders, not diagnoses.</p></div>
<div class="card"><h3>Monthly activity</h3>${line(Object.entries(mon).slice(-7).length > 1 ? Object.entries(mon).slice(-7) : [['–', 0], ...Object.entries(mon)])}</div>
<div class="card"><h3>Crop-wise statistics</h3><div class="scroll"><table id="croptbl"><tr><th>Crop<th>Farmers<th>Scans<th>Non-healthy<th>Model-run<th>Visits<th>Soil tests<th>pH physical<th>pH SIMULATED</tr>${rows}</table></div></div>
<div class="card"><h3>Soil testing history (latest 15)</h3><div class="scroll"><table><tr><th>Date<th>Farmer<th>pH<th>Moist.<th>Source</tr>${hist.map(s => `<tr><td>${fmt(s.ts)}<td>${fname(fs, s.fid)}<td>${s.ph}<td>${s.moist ?? '–'}%<td>${badge(s.src, s.demo)}</tr>`).join('') || '<tr><td colspan=5>No tests</tr>'}</table></div></div>
<div class="card"><h3>Earnings (proposed assumption)</h3><p>₹${vs.reduce((a, v) => a + fee(v.acres).sakhi, 0)} Agri-Sakhi share across ${vs.length} visits (${vs.filter(v => v.demo).length} demo).</p></div>
<div class="card"><h3>Farmer-wise printable reports</h3>${fs.map(f => `<p class="row"><span>${esc(f.name)} <small>${sc.filter(s => s.fid === f.id).length} scans · ${so.filter(s => s.fid === f.id).length} soil · ${vs.filter(v => v.fid === f.id).length} visits</small></span><a href="#/report/${f.id}">Open report</a></p>`).join('') || '<p class="empty">No farmers.</p>'}</div>
<div class="grid q">${STORES.filter(s => s !== 'calib').map(s => `<button class="btn" data-a="csv" data-id="${s}">Export ${s} CSV</button>`).join('')}<button class="btn" data-a="csvCrop">Export crop-wise CSV</button><button class="btn alt" onclick="print()">Print report</button></div>`;
};
P.report = async ([id]) => {
  const [fs, sc, so, vs, cs] = await Promise.all(['farmers', 'scans', 'soil', 'visits', 'cases'].map(all)), f = fs.find(x => x.id === id); if (!f) return '<p class="empty">Farmer not found.</p>';
  const m = a => a.filter(x => x.fid === id).sort((a, b) => b.ts - a.ts), v = m(vs), tot = v.reduce((a, x) => a + fee(x.acres).total, 0);
  const T = (h, rows) => `<div class="scroll"><table><tr>${h.map(x => `<th>${x}`).join('')}</tr>${rows.map(r => `<tr>${r.map(x => `<td>${x}`).join('')}</tr>`).join('') || `<tr><td colspan=${h.length}>None</tr>`}</table></div>`;
  return `<div class="rep"><div class="rephead">${LOGO}<div><h2>Farmer report – ${esc(f.name)}</h2><small>Generated ${fmt(Date.now())} · CropWe Village Kit</small></div></div>
<div class="card"><p>${esc(f.village)}, ${esc(f.district)} · 📱 ${esc(f.mobile)}<br>${esc(CROPS[f.crop]?.[0])} (${esc(f.season)}) · ${f.acres} acres · ID ${esc(f.id)}</p></div>
<div class="note">DEMO screening results are illustrative placeholders, not diagnoses. SIMULATED soil readings are not physical measurements. KVK cases show whether they were only saved locally or actually transmitted.</div>
<div class="card"><h3>Visit summary (${v.length})</h3>${T(['Date', 'Min', 'Done', 'Fee (proposed)'], v.map(x => [esc(x.date), x.mins, ['leaf', 'soil', 'voice', 'kvk'].filter(k => x[k]).join(', ') || '–', '₹' + fee(x.acres).total]))}<p><b>Total proposed service fee: ₹${tot}</b> (₹50/acre pilot assumption)</p></div>
<div class="card"><h3>Screenings</h3>${T(['Date', 'Crop', 'Result', 'Basis'], m(sc).map(s => [fmt(s.ts), CROPS[s.crop][0], esc(s.cls), s.mode === 'model' ? 'Model · ' + Math.round(s.conf * 100) + '%' : 'DEMO placeholder']))}</div>
<div class="card"><h3>Soil records</h3>${T(['Date', 'pH', 'Moisture', 'N/P/K', 'Source'], m(so).map(s => [fmt(s.ts), s.ph ?? '–', s.moist != null ? s.moist + '%' : '–', s.n != null ? `${s.n}/${s.p ?? '–'}/${s.k ?? '–'}` : '–', badge(s.src, s.demo)]))}</div>
<div class="card"><h3>KVK cases</h3>${T(['Case', 'Severity', 'Status', 'Delivery'], m(cs).map(c => [esc(c.id), c.sev || 'Medium', esc(c.status), c.outbox === 'sent' ? 'Transmitted' : 'Local only']))}</div>
<div class="grid q noprint"><button class="btn" onclick="print()">Print / Save as PDF</button><button class="btn alt" data-a="csvFarmer" data-id="${id}">Download CSV</button></div></div>`;
};
const dl = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name; a.click(); };
Object.assign(A, {
  csvCrop() { dl('cropwe_cropwise.csv', csv([...document.querySelectorAll('#croptbl tr')].map(r => [...r.children].map(c => c.textContent)))); },
  async csvFarmer(el) {
    const id = el.dataset.id, [sc, so, vs, cs] = await Promise.all(['scans', 'soil', 'visits', 'cases'].map(all)), m = a => a.filter(x => x.fid === id);
    dl(`cropwe_farmer_${id}.csv`, csv([['type', 'date', 'detail', 'value', 'source'], ...m(sc).map(s => ['screening', new Date(s.ts).toISOString(), s.crop + ' ' + s.cls, s.conf ?? '', s.mode === 'model' ? 'model' : 'DEMO placeholder']), ...m(so).map(s => ['soil', new Date(s.ts).toISOString(), `pH ${s.ph ?? ''} moisture ${s.moist ?? ''} N${s.n ?? ''} P${s.p ?? ''} K${s.k ?? ''}`, s.ph ?? '', s.src + (s.demo ? ' (demo)' : '')]), ...m(vs).map(v => ['visit', v.date, v.mins + ' min', v.acres * 50, v.demo ? 'demo' : 'recorded']), ...m(cs).map(c => ['kvk_case', new Date(c.ts).toISOString(), c.reason, c.status, c.outbox === 'sent' ? 'transmitted' : 'local queue'])]));
  }
});

/* ---------- Guided demo ---------- */
P.welcome = async () => `<div class="hero"><div class="logo">${LOGO}</div><h1>CropWe Village Kit</h1><p>Shared village-level crop and soil screening, operated by women Agri-Sakhis.</p><button class="btn big" data-a="enter">Enter demo access</button><button class="btn big alt" data-a="startDemo">▶ Enter &amp; start guided demo</button><p class="small">Works offline · data stays on this device · no real login in this MVP</p></div>`;
P.demo = async () => `<h2>Judge demo (3–5 min)</h2><div class="card"><p>The guided demo shows a progress bar and the next step on every screen, and ticks steps off as you complete them.</p><button class="btn big" data-a="startDemo">▶ Start guided demo</button><button class="btn big alt" data-a="reset">Reset demo data first</button></div>
<ol class="card steps"><li>Ram Prasad’s profile</li><li>Screen a rice leaf (sample leaf → DEMO result)</li><li>Soil test in Simulation mode (pH 5.2, 34%, SIMULATED) → Save</li><li>Soil Health Card (illustrative sample NPK)</li><li>Bhojpuri voice guidance</li><li>Escalate to KVK (local outbox)</li><li>Save visit → farmer report</li></ol>`;
Object.assign(A, {
  enter() { localStorage.in = '1'; location.hash = '#/home'; },
  startDemo() { localStorage.in = '1'; localStorage.demo = Date.now(); localStorage.dflags = '{}'; localStorage.fid = DEMO_F; S.lang = 'bho'; location.hash = '#/farmer/' + DEMO_F; render(); },
  stopDemo() { localStorage.removeItem('demo'); render(); }
});
async function demoBar() {
  $('.demobar')?.remove(); const d = localStorage.demo; if (!d || $('#app .hero')) return; const t0 = +d, F = DEMO_F, [sc, so, cs, vs] = await Promise.all(['scans', 'soil', 'cases', 'visits'].map(all)), fl = JSON.parse(localStorage.dflags || '{}'), aft = a => a.some(r => r.fid === F && r.ts > t0);
  const st = [['Open Ram Prasad’s profile', '#/farmer/' + F, !!fl.profile], ['Screen a rice leaf', '#/scan', aft(sc)], ['Simulated soil test → Save', '#/soil', so.some(r => r.fid === F && r.ts > t0 && r.src === 'simulated')], ['Show Soil Health Card', '#/card', !!fl.card], ['Play Bhojpuri guidance', '#/voice', +localStorage.voiceTs > t0], ['Escalate to KVK', '#/kvk', aft(cs)], ['Save the visit', '#/visits', aft(vs)]];
  const n = st.filter(s => s[2]).length, nx = st.find(s => !s[2]);
  if (location.hash === '#/visits') { const set = (k, v) => { const e = document.querySelector(`[name=${k}]`); if (e) e.checked = v; }; set('leaf', st[1][2]); set('soil', st[2][2]); set('voice', st[4][2]); set('kvk', st[5][2]); }
  $('#app').insertAdjacentHTML('afterbegin', `<div class="demobar"><div class="dp"><i style="width:${n / st.length * 100}%"></i></div><b>Demo ${n}/${st.length}</b> ${nx ? `· Next: <a href="${nx[1]}">${nx[0]}</a>` : `· Complete 🎉 <a href="#/report/${F}">View visit summary</a>`} <button data-a="stopDemo">End</button></div>`);
}
const _render = render; render = async function () {
  if (localStorage.demo) { const f = JSON.parse(localStorage.dflags || '{}'); if (location.hash === '#/farmer/' + DEMO_F) f.profile = 1; if (location.hash === '#/card') f.card = 1; localStorage.dflags = JSON.stringify(f); }
  await _render(); await demoBar();
};
const _fv = FORMS.visit; FORMS.visit = async (f, fd) => { const fid = $('#fs').value; await _fv(f, fd); if (localStorage.demo && fid === DEMO_F) location.hash = '#/report/' + fid; };
loadVerified(); if ('speechSynthesis' in window) speechSynthesis.getVoices();
