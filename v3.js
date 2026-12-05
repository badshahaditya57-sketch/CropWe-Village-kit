'use strict';
/* CropWe V3 extension: local workflow tracker, Open-Meteo forecast cache, and transparent mandi log.
   No crop diagnosis, pesticide prescription, or live mandi price is fabricated here. */
const CW3_DISTRICTS = {
  Patna:{lat:25.5941,lon:85.1376}, Nalanda:{lat:25.1357,lon:85.4438},
  Gaya:{lat:24.7914,lon:85.0002}, Muzaffarpur:{lat:26.1209,lon:85.3647},
  Bhagalpur:{lat:25.2425,lon:86.9842}, Darbhanga:{lat:26.1542,lon:85.8918},
  Purnia:{lat:25.7771,lon:87.4753}, Samastipur:{lat:25.8629,lon:85.7810},
  Bhojpur:{lat:25.4667,lon:84.5167}, Gopalganj:{lat:26.4670,lon:84.4400},
  WestChamparan:{lat:27.1500,lon:84.3500}
};
const cw3Esc = s => esc(String(s ?? ''));
const cw3Read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? fallback; } catch { return fallback; } };
const cw3Date = d => new Date(d).toLocaleDateString('en-IN',{day:'2-digit',month:'short'});
const cw3District = () => localStorage.getItem('cw3district') || 'Patna';
const cw3Weather = () => cw3Read('cw3weather', null);
const cw3WeatherAdvice = day => {
  const rain = Number(day.precipitation_probability_max || 0), max = Number(day.temperature_2m_max || 0), wind = Number(day.wind_speed_10m_max || 0);
  const notes=[];
  if(rain>=60) notes.push('Rain is likely: avoid unnecessary irrigation and plan field work around showers.');
  else if(rain<=20) notes.push('Low rain probability: check soil moisture before irrigation.');
  if(max>=38) notes.push('High heat: schedule field work in cooler hours and check crop water stress.');
  if(wind>=30) notes.push('Wind may affect spraying or field operations; follow local advisories and avoid unsafe application conditions.');
  if(!notes.length) notes.push('No strong weather alert from these thresholds. Continue routine field observation.');
  return notes;
};
P.weather = async () => {
  const d=cw3District(), w=cw3Weather(), fresh=w && w.district===d && Date.now()-w.savedAt<6*3600000;
  const forecast=w && w.district===d ? w.data : null;
  const cards=forecast?.daily?.time?.slice(0,5).map((date,i)=>{
    const day={precipitation_probability_max:forecast.daily.precipitation_probability_max?.[i],temperature_2m_max:forecast.daily.temperature_2m_max?.[i],wind_speed_10m_max:forecast.daily.wind_speed_10m_max?.[i]};
    return `<div class="card"><b>${cw3Date(date)}</b><div class="grid"><div class="stat"><b>${Math.round(day.temperature_2m_max ?? 0)}°C</b>Max temp</div><div class="stat"><b>${day.precipitation_probability_max ?? '–'}%</b>Rain chance</div><div class="stat"><b>${Math.round(day.wind_speed_10m_max ?? 0)}</b>Wind km/h</div></div><ul>${cw3WeatherAdvice(day).map(x=>'<li>'+cw3Esc(x)+'</li>').join('')}</ul></div>`;
  }).join('') || '<p class="empty">No forecast cached yet. Connect to the internet and refresh.</p>';
  return `<h2>Weather intelligence</h2><div class="note">Forecast source: Open-Meteo. Weather guidance is advisory, not a crop diagnosis or irrigation prescription. Forecast requires internet; the last successful result is cached on this device.</div>
  <div class="card"><label>District<select id="cw3district" data-a="cw3district">${Object.keys(CW3_DISTRICTS).map(x=>`<option ${x===d?'selected':''}>${x}</option>`).join('')}</select></label><button class="btn big" data-a="cw3weather">Refresh 5-day forecast</button><p class="small">${forecast ? (fresh?'Updated within 6 hours':'Cached forecast — may be stale')+' · '+cw3Esc(w.savedAt?new Date(w.savedAt).toLocaleString('en-IN'):'') : 'No cached forecast for this district.'}</p></div>
  ${cards}`;
};
P.market = async () => {
  const rows=cw3Read('cw3mandi',[]).sort((a,b)=>b.date.localeCompare(a.date));
  return `<h2>Mandi price notebook</h2><div class="note">CropWe does not currently have a verified live mandi-price feed. Entries below are manually recorded by the user and are <b>not independently verified</b>. Check the official <a href="https://agmarknet.gov.in/" target="_blank" rel="noopener">AGMARKNET portal</a> before making a sale decision.</div>
  <form data-f="cw3market" class="card form"><h3>Add a market quote</h3>
  <label>Crop<select name="crop" required><option value="rice">Rice / Paddy</option><option value="wheat">Wheat</option><option value="maize">Maize</option></select></label>
  <label>Mandi / market name<input name="market" maxlength="80" required placeholder="e.g. Gulab Bagh"></label>
  <label>District<input name="district" maxlength="60" required value="${cw3Esc(cw3District())}"></label>
  <label>Price (₹ per quintal)<input name="price" type="number" min="1" max="100000" step="0.01" required></label>
  <label>Quote date<input name="date" type="date" required value="${new Date().toISOString().slice(0,10)}"></label>
  <label>Source / contact<input name="source" maxlength="120" required placeholder="e.g. AGMARKNET report / market call"></label>
  <button class="btn big">Save quote on this device</button></form>
  <div class="card"><h3>Saved quotes (${rows.length})</h3>${rows.map(x=>`<div class="row"><span><b>${cw3Esc(x.crop.toUpperCase())} · ₹${Number(x.price).toLocaleString('en-IN')} / quintal</b><br>${cw3Esc(x.market)}, ${cw3Esc(x.district)}<br><small>${cw3Esc(x.date)} · Source: ${cw3Esc(x.source)} · USER-RECORDED / UNVERIFIED</small></span><button class="btn danger" data-a="cw3delquote" data-id="${cw3Esc(x.id)}">Delete</button></div>`).join('')||'<p class="empty">No market quotes recorded yet.</p>'}</div>`;
};
const CW3_STEPS=[
  ['farmer','Confirm farmer profile and consent'],
  ['leaf','Capture leaf photo and run crop triage'],
  ['soil','Measure 1:2 slurry pH (mark simulated readings clearly)'],
  ['shc','Pair the reading with the farmer’s actual Soil Health Card'],
  ['voice','Deliver local-language guidance (mark draft audio as unverified)'],
  ['kvk','Escalate uncertain or severe cases to KVK'],
  ['visit','Save visit record and explain the proposed fee split']
];
P.playbook = async () => {
  const done=cw3Read('cw3steps',{}), n=CW3_STEPS.filter(x=>done[x[0]]).length;
  return `<h2>Agri-Sakhi field workflow</h2><div class="card"><div class="meter"><i style="width:${n/CW3_STEPS.length*100}%"></i></div><b>${n} of ${CW3_STEPS.length} steps completed</b><p class="small">Progress is stored on this device. This checklist supports the proposed pilot workflow; it does not certify a visit or replace KVK supervision.</p><button class="btn alt" data-a="cw3resetsteps">Reset checklist</button></div>
  ${CW3_STEPS.map(([k,label],i)=>`<label class="cw3-step"><input type="checkbox" data-a="cw3step" data-id="${k}" ${done[k]?'checked':''}><span><b>${String(i+1).padStart(2,'0')} · ${cw3Esc(label)}</b></span></label>`).join('')}
  <div class="card"><h3>Quick links</h3><div class="grid q"><a class="btn" href="#/farmers">Farmers</a><a class="btn" href="#/scan">Leaf screening</a><a class="btn" href="#/soil">Soil lab</a><a class="btn" href="#/voice">Voice guidance</a><a class="btn" href="#/kvk">KVK outbox</a><a class="btn" href="#/visits">Visit record</a></div></div>`;
};
const cw3MoreBase=P.more;
P.more=async()=>`<h2>CropWe · Village intelligence</h2><div class="note"><b>New tools:</b> extends the offline-first Agri-Sakhi workflow. Weather uses an online forecast with an offline cache; mandi quotes are manually recorded until a verified data integration is available.</div>
<div class="cw3-feature-grid">
<a class="card cw3-feature" href="#/playbook"><span>🧭</span><b>Field workflow</b><small>Seven-step Agri-Sakhi visit checklist</small></a>
<a class="card cw3-feature" href="#/weather"><span>🌦️</span><b>Weather intelligence</b><small>Five-day district forecast + cached access</small></a>
<a class="card cw3-feature" href="#/market"><span>₹</span><b>Mandi notebook</b><small>Save and review market quotes with source labels</small></a>
<a class="card cw3-feature" href="#/reports"><span>📊</span><b>Impact analytics</b><small>Existing local farmer, soil and visit reports</small></a>
<a class="card cw3-feature" href="#/kvk"><span>🏥</span><b>KVK escalation</b><small>Local outbox and delivery status</small></a>
<a class="card cw3-feature" href="#/settings"><span>⚙️</span><b>Device settings</b><small>Probe calibration and sync configuration</small></a>
</div>`;
Object.assign(A,{
  cw3district(el){localStorage.setItem('cw3district',el.value);render();},
  async cw3weather(){
    const d=cw3District(),p=CW3_DISTRICTS[d]; if(!navigator.onLine)return toast('Offline: showing the last cached forecast, if available.');
    const url=`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&daily=temperature_2m_max,precipitation_probability_max,wind_speed_10m_max&forecast_days=5&timezone=Asia%2FKolkata`;
    try{const r=await fetch(url,{headers:{Accept:'application/json'}});if(!r.ok)throw new Error('Forecast service returned HTTP '+r.status);const data=await r.json();if(!data.daily?.time?.length)throw new Error('Forecast response was incomplete');localStorage.setItem('cw3weather',JSON.stringify({district:d,savedAt:Date.now(),data}));toast('Forecast updated for '+d);render();}
    catch(e){toast('Could not refresh forecast: '+e.message+'. Showing cached data if available.');}
  },
  cw3step(el){const d=cw3Read('cw3steps',{});d[el.dataset.id]=el.checked;localStorage.setItem('cw3steps',JSON.stringify(d));const m=$('#app .meter i');if(m)m.style.width=(CW3_STEPS.filter(x=>d[x[0]]).length/CW3_STEPS.length*100)+'%';},
  cw3resetsteps(){localStorage.removeItem('cw3steps');render();},
  cw3delquote(el){const rows=cw3Read('cw3mandi',[]).filter(x=>x.id!==el.dataset.id);localStorage.setItem('cw3mandi',JSON.stringify(rows));render();}
});
FORMS.cw3market=async(f,fd)=>{
  const price=Number(fd.price);if(!Number.isFinite(price)||price<=0||price>100000)return toast('Enter a valid price per quintal.');
  const rows=cw3Read('cw3mandi',[]);rows.push({id:'MQ-'+Date.now().toString(36),crop:fd.crop,market:fd.market.trim(),district:fd.district.trim(),price,date:fd.date,source:fd.source.trim(),recordedAt:Date.now(),verified:false});
  localStorage.setItem('cw3mandi',JSON.stringify(rows));toast('Quote saved as user-recorded / unverified.');render();
};
/* Add the V3 module to the existing dashboard without replacing its proven local data views. */
const cw3Home=P.home;
P.home=async()=>await cw3Home()+`<div class="card cw3-home"><h3>CropWe intelligence</h3><p>Continue the village visit with weather context, the Agri-Sakhi checklist and transparent market notes.</p><div class="grid q"><a class="btn" href="#/playbook">Open field workflow</a><a class="btn" href="#/weather">Weather</a><a class="btn" href="#/market">Mandi notebook</a></div></div>`;

P.home=async()=>{
 const [fs,vs,sc,so,cs]=await Promise.all(['farmers','visits','scans','soil','cases'].map(all));
 const tests=so.filter(s=>s.src==='sensor'||s.src==='simulated');
 const pending=cs.filter(c=>c.status!=='Resolved').length;
 const earn=vs.reduce((a,v)=>a+fee(v.acres||0).sakhi,0);
 const today=new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'});
 const district=cw3District(), cached=cw3Weather();
 const weather=cached&&cached.district===district?cached.data:null;
 const forecast=weather?.daily?.time?.length?{
   date:weather.daily.time[0],
   max:weather.daily.temperature_2m_max?.[0],
   rain:weather.daily.precipitation_probability_max?.[0],
   wind:weather.daily.wind_speed_10m_max?.[0],
   saved:cached.savedAt
 }:null;
 const activity=[
  ...vs.map(x=>({kind:'Field visit',detail:x.date||'Visit saved',time:x.ts||0,href:'#/visits',icon:'▦'})),
  ...sc.map(x=>({kind:'Crop screening',detail:x.crop||'Crop record',time:x.ts||0,href:'#/scan',icon:'❧'})),
  ...so.map(x=>({kind:'Soil test',detail:x.date||'Soil record',time:x.ts||0,href:'#/soil',icon:'⚗'})),
  ...cs.map(x=>({kind:'KVK case',detail:x.status||'Case recorded',time:x.ts||0,href:'#/kvk',icon:'▤'}))
 ].sort((a,b)=>b.time-a.time).slice(0,4);
 const stats=[[fs.length,'Farmers','♙'],[vs.length,'Field visits','▦'],[sc.length,'Crop scans','❧'],[tests.length,'Soil tests','⚗'],[pending,'KVK cases','▤']];
 return `${demoBanner([...fs,...sc])}
 <div class="cw3-topline"><div><span class="cw3-eyebrow">BIHAR · VILLAGE AGRICULTURE WORKSPACE</span><h1 class="cw3-page-title">Dashboard</h1><p class="cw3-subtitle">${today} · Your field operations at a glance</p></div><span class="cw3-location">⌖ &nbsp;${cw3Esc(district)}, Bihar</span></div>
 <div class="cw3-dashboard cw3-premium-hero">
  <section class="cw3-welcome cw3-photo-hero"><span class="cw3-hero-kicker">CROPWE FIELD NETWORK</span><h1>Namaste, Agri-Sakhi <span>✦</span></h1><p>Support farmers with timely field visits, crop observations and trusted local guidance.</p><a class="btn" href="#/playbook">Start a field visit <b>→</b></a><div class="cw3-date">${today} · ${navigator.onLine?'Connected':'Offline mode'}</div></section>
  <aside class="cw3-weather-panel">
   <div class="cw3-weather-head"><span class="cw3-weather-icon">☀</span><div><small>LOCAL WEATHER</small><b>${cw3Esc(district)}, Bihar</b><span>${forecast?'Latest cached forecast':'Forecast not loaded'}</span></div></div>
   ${forecast?`<div class="cw3-temp">${forecast.max==null?'—':Math.round(forecast.max)+'°'}<small>C</small></div><div class="cw3-weather-meta"><span>Rain chance <b>${forecast.rain??'—'}%</b></span><span>Wind <b>${forecast.wind==null?'—':Math.round(forecast.wind)+' km/h'}</b></span></div><p class="cw3-data-note">Forecast saved ${new Date(forecast.saved).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}. May be stale.</p>`: `<p class="cw3-weather-empty">Get a five-day forecast for your district. Weather data is supplied by Open-Meteo when refreshed.</p>`}
   <a href="#/weather" class="cw3-weather-link">View weather outlook <b>→</b></a>
  </aside>
 </div>
 <div class="cw3-stat-grid cw3-premium-stats">${stats.map(s=>`<div class="cw3-stat"><span class="cw3-stat-icon">${s[2]}</span><b>${s[0]}</b><small>${s[1]}</small></div>`).join('')}</div>
 <div class="cw3-section-head"><h2>Quick actions</h2><span class="cw3-section-hint">COMMON FIELD TASKS</span></div>
 <div class="cw3-action-grid cw3-premium-actions">
  <a class="cw3-action cw3-action-primary" href="#/reg"><i>＋</i><span><b>Register farmer</b><small>Add a farmer profile</small></span><em>→</em></a>
  <a class="cw3-action" href="#/scan"><i>❧</i><span><b>Screen a crop</b><small>Record a crop concern</small></span><em>→</em></a>
  <a class="cw3-action" href="#/soil"><i>⚗</i><span><b>Soil check</b><small>Record soil test results</small></span><em>→</em></a>
  <a class="cw3-action" href="#/farmers"><i>▤</i><span><b>Farmer records</b><small>Review saved profiles</small></span><em>→</em></a>
 </div>
 <div class="cw3-lower-grid">
  <section>
   <div class="cw3-section-head"><h2>Village intelligence</h2><a href="#/more">Explore tools →</a></div>
   <div class="cw3-feature-grid cw3-photo-features">
    <a class="cw3-feature cw3-feature-weather" href="#/weather"><span>☀</span><b>Weather outlook</b><small>Five-day district forecast and field alerts</small><em>View forecast →</em></a>
    <a class="cw3-feature cw3-feature-market" href="#/market"><span>₹</span><b>Mandi notebook</b><small>Record local market quotes with source and date</small><em>View prices →</em></a>
    <a class="cw3-feature cw3-feature-workflow" href="#/playbook"><span>✦</span><b>Agri-Sakhi workflow</b><small>Seven guided steps for a consistent field visit</small><em>Open checklist →</em></a>
   </div>
  </section>
  <aside class="cw3-activity-panel"><div class="cw3-section-head"><h2>Recent activity</h2><a href="#/reports">View reports →</a></div>
   ${activity.length?activity.map(x=>`<a class="cw3-activity-item cw3-activity-${x.kind==='Crop screening'?'crop':x.kind==='Field visit'?'visit':x.kind==='Soil test'?'soil':'kvk'}" href="${x.href}"><span>${x.icon}</span><div><b>${cw3Esc(x.kind)}</b><small>${cw3Esc(x.detail)}</small></div><em>→</em></a>`).join(''):'<p class="cw3-empty-activity">Your saved field visits, crop screenings and soil records will appear here.</p>'}
  </aside>
 </div>
 <div class="cw3-footer-line"><span>✦</span> Healthy fields. Prosperous farmers. <span>✦</span></div>`;
};
P.more=async()=>`<h2>Village tools</h2><p class="cw3-page-intro">Everything the Agri-Sakhi needs to support a farmer visit, from soil records to expert escalation.</p><div class="cw3-feature-grid"><a class="card cw3-feature" href="#/playbook"><span>🧭</span><b>Field workflow</b><small>Seven-step Agri-Sakhi visit checklist</small></a><a class="card cw3-feature" href="#/weather"><span>🌦️</span><b>Weather intelligence</b><small>Five-day Bihar district forecast</small></a><a class="card cw3-feature" href="#/market"><span>₹</span><b>Mandi notebook</b><small>Record local prices with source and date</small></a><a class="card cw3-feature" href="#/card"><span>🌱</span><b>Soil Health Card</b><small>Review farmer soil health records</small></a><a class="card cw3-feature" href="#/voice"><span>🔊</span><b>Voice guidance</b><small>Local-language draft guidance</small></a><a class="card cw3-feature" href="#/kvk"><span>🏥</span><b>KVK escalations</b><small>Review cases in the local outbox</small></a><a class="card cw3-feature" href="#/visits"><span>🚜</span><b>Field visits</b><small>Review saved farmer visits</small></a><a class="card cw3-feature" href="#/reports"><span>📊</span><b>Reports & impact</b><small>View locally recorded activity</small></a><a class="card cw3-feature" href="#/settings"><span>⚙️</span><b>Settings & calibration</b><small>Configure device and probe settings</small></a></div>`;
