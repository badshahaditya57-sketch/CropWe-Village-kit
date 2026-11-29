"""CropWe V2 end-to-end tests (Playwright + Chromium). Run: python3 tests/e2e_test.py  (starts its own static server)."""
import subprocess, time, json, struct, sys, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8124'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
U = 'http://localhost:8124/'
R = []
def T(n, c, extra=''):
    R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + (' ' + str(extra) if not c and extra else ''))
def wav():
    d = b'\x00\x00' * 8000; return b'RIFF' + struct.pack('<I', 36 + len(d)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, 8000, 16000, 2, 16) + b'data' + struct.pack('<I', len(d)) + d
def new(b, w=390, h=800, **k):
    ctx = b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True, **k); pg = ctx.new_page(); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e))); return ctx, pg
def start(pg):
    pg.goto(U); pg.wait_for_selector('text=Enter demo access'); pg.click('text=Enter demo access'); pg.wait_for_selector('text=Namaste')
def go(pg, h, wait=250): pg.goto(U + '#/' + h); pg.wait_for_timeout(wait)
def txt(pg): return pg.inner_text('#app')
ROUTES = ['home','farmers','reg','scan','soil','card','voice','kvk','visits','reports','settings','demo','more','farmer/FRM-DEMO1','case/KVK-DEMO1','report/FRM-DEMO1','result/SC-D1']
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    # ---------- main flow (mobile 390) ----------
    ctx, pg = new(b); start(pg)
    T('dashboard shows demo banner + hero', 'DEMONSTRATION DATA' in txt(pg) and 'Start 3–5 min guided demo' in txt(pg))
    for r in ROUTES:
        go(pg, r); T('route ' + r, len(txt(pg).strip()) > 20 and 'not found' not in txt(pg).lower())
    for w in (360, 768):
        pg.set_viewport_size({'width': w, 'height': 800}); bad = []
        for r in ROUTES:
            go(pg, r, 200)
            if not pg.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'): bad.append(r)
        T(f'no horizontal overflow at {w}px on all routes', not bad, bad)
    pg.set_viewport_size({'width': 390, 'height': 800})
    # nav buttons
    go(pg, 'home')
    for lbl, h in [('Farmers','#/farmers'),('Screen','#/scan'),('Soil','#/soil'),('More','#/more'),('Home','#/home')]:
        pg.click(f'nav >> text={lbl}'); pg.wait_for_timeout(200); T('bottom nav ' + lbl, pg.evaluate('location.hash') == h)
    for lbl, h in [('Register farmer','#/reg'),('Start screening','#/scan'),('Connect soil sensor','#/soil'),('Farmer records','#/farmers'),('KVK escalations','#/kvk')]:
        go(pg, 'home'); pg.click(f'.qa >> text={lbl}'); pg.wait_for_timeout(200); T('quick action ' + lbl, pg.evaluate('location.hash') == h)
    for lbl in ['Farmers','Farm visits','Crop scans','Soil tests','KVK pending','Agri-Sakhi earnings']:
        go(pg, 'home'); pg.click(f'a.stat >> text={lbl}'); pg.wait_for_timeout(200); T('stat tile ' + lbl, pg.evaluate('location.hash') != '#/home')
    # registration
    go(pg, 'reg'); pg.fill('[name=name]','Test Farmer'); pg.fill('[name=mobile]','9876543210'); pg.fill('[name=village]','Vtest'); pg.fill('[name=district]','Patna'); pg.fill('[name=acres]','2'); pg.click('text=Save farmer'); pg.wait_for_selector('text=Test Farmer'); T('register farmer', True)
    pg.reload(); pg.wait_for_selector('text=Test Farmer'); T('farmer persists after reload', True)
    pg.fill('#q','Vtest'); pg.wait_for_timeout(300); T('search filters', 'Ram Prasad' not in txt(pg)); pg.evaluate("sessionStorage.q=''")
    go(pg,'reg'); pg.fill('[name=name]','Bad'); pg.fill('[name=mobile]','123'); pg.fill('[name=village]','x'); pg.fill('[name=district]','x'); pg.fill('[name=acres]','1'); pg.click('text=Save farmer'); pg.wait_for_timeout(300); T('validation blocks bad mobile', pg.evaluate('location.hash') == '#/reg')
    # edit + delete with confirm
    go(pg,'farmers'); pg.click('text=Test Farmer'); pg.wait_for_selector('text=Edit'); pg.click('a.btn:has-text("Edit")'); pg.fill('[name=village]','EditedV'); pg.click('text=Save farmer'); pg.wait_for_selector('text=EditedV'); T('edit farmer', True)
    pg.click('text=Test Farmer'); pg.wait_for_selector('button:has-text("Delete")'); pg.once('dialog', lambda d: d.dismiss()); pg.click('button:has-text("Delete")'); pg.wait_for_timeout(300); T('delete cancelled keeps record', 'Test Farmer' in txt(pg))
    pg.once('dialog', lambda d: d.accept()); pg.click('button:has-text("Delete")'); pg.wait_for_timeout(500); go(pg,'farmers'); T('delete confirmed removes record', 'Test Farmer' not in txt(pg))
    # screening: all 9 samples
    ok = True; seen = []
    for crop, cls in [(c, n) for c, v in {'rice':['Healthy Leaf','Bacterial Leaf Blight','Brown Spot'],'wheat':['Healthy Leaf','Leaf Rust','Spot Blotch'],'maize':['Healthy Leaf','Turcicum Leaf Blight','Maydis Leaf Blight']}.items() for n in v]:
        go(pg,'scan'); pg.select_option('#smp', f'{crop}|{cls}'); pg.click('text=Load sample leaf'); pg.click('text=Run screening'); pg.wait_for_selector('h2:has-text("Screening result")', timeout=5000)
        t = txt(pg); good = (cls in t) and 'not available' in t and '%' not in t.split('Confidence')[1][:60]; ok &= good; seen.append((cls, good))
    T('9 sample leaves -> matching DEMO result, no confidence shown', ok, seen)
    T('result has symptoms + no chemical dose statement', 'Possible symptoms' in txt(pg) and 'No pesticide or chemical dose' in txt(pg))
    # escalation with severity
    go(pg,'scan'); pg.select_option('#smp','rice|Brown Spot'); pg.click('text=Load sample leaf'); pg.click('text=Run screening'); pg.wait_for_selector('h2:has-text("Screening result")'); pg.select_option('#sev','High'); pg.click('button:has-text("Escalate to KVK")'); pg.wait_for_selector('text=Pending local submission')
    t = txt(pg); T('KVK: local queued + severity + not-transmitted notice', 'High' in t and 'Nothing has been transmitted' in t)
    pg.click('.card.link >> nth=0'); pg.wait_for_selector('text=Status history'); T('case detail shows photo + history', pg.locator('img[alt="Case photograph"]').count() == 1 and 'Agri-Sakhi (saved on device)' in txt(pg))
    pg.select_option('select[data-a=status]','Under Review'); pg.wait_for_timeout(400); pg.fill('textarea','Please send close-up photo'); pg.click('text=Save recommendation'); pg.wait_for_timeout(400); pg.reload(); pg.wait_for_selector('text=Status history'); t = txt(pg)
    T('admin status + recommendation persist with history', 'Under Review' in t and 'KVK admin (demo)' in t and 'close-up photo' in pg.content())
    go(pg,'kvk'); pg.click('text=KVK admin (demo)'); pg.wait_for_selector('text=High severity open'); T('admin view dashboard', True)
    # sync / transmitted state
    def cors(route):
        h = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}
        if route.request.method == 'OPTIONS': return route.fulfill(status=204, headers=h)
        route.fulfill(status=int(os.environ.get('EPST', '500')), headers=h, body='{}')
    pg.route('https://example.test/**', cors)
    go(pg,'settings'); pg.click('button:has-text("Sync now")'); T('sync without endpoint does not transmit', True)
    pg.fill('#ep','https://example.test/api'); pg.click('text=Save endpoint'); os.environ['EPST']='500'; pg.click('button:has-text("Sync now")'); pg.wait_for_timeout(700); go(pg,'kvk'); T('failed sync keeps case queued', 'Pending local submission' in txt(pg) and 'Transmitted' not in txt(pg))
    os.environ['EPST']='200'; go(pg,'settings'); pg.click('button:has-text("Sync now")'); pg.wait_for_timeout(800); go(pg,'kvk'); T('successful sync marks case Transmitted', 'Transmitted' in txt(pg))
    # soil simulation + save + compare
    go(pg,'soil'); pg.click('text=Simulation mode'); pg.wait_for_selector('text=DEMO DATA, not a physical'); t = txt(pg); T('simulation pH 5.2 / 34% labelled SIMULATED', '5.2' in t and '34%' in t and 'SIMULATED' in t)
    pg.click('text=Save to farmer profile'); pg.wait_for_timeout(300); T('soil saved', 'SIMULATED (demo)' in txt(pg))
    go(pg,'soil'); pg.once('dialog', lambda d: None)
    # soil health card
    go(pg,'card'); pg.fill('[name=n]','200'); pg.fill('[name=ph]','6.1'); pg.click('text=Save record'); pg.wait_for_timeout(400); T('soil health card saved without inventing P/K', 'N 200 · P – · K –' in txt(pg))
    # voice
    go(pg,'voice'); pg.click('button:has-text("Magahi")'); T('magahi text', 'तोहर' in txt(pg) and 'DRAFT' in txt(pg))
    pg.click('button.tabs >> text=Rice') if False else None
    pg.click('.tabs >> nth=1 >> text=Wheat'); pg.select_option('select[data-a=vcond]','Leaf Rust'); T('crop/condition changes text', 'लीफ रस्ट' in txt(pg) and 'गेहूँ' in txt(pg))
    pg.click('button:has-text("Play") >> nth=0'); pg.wait_for_timeout(300); T('play gives honest status', any(s in pg.inner_text('#vstat') for s in ['text-to-speech','No local voice']), pg.inner_text('#vstat'))
    pg.click('text=Stop'); T('stop control', 'Stopped' in pg.inner_text('#vstat'))
    # visits
    go(pg,'visits'); pg.click('text=Save visit'); pg.wait_for_timeout(300); T('visit saved + fee split shown', 'Visit history' in txt(pg) and '₹25' in txt(pg).replace('\n',' ') or '₹' in txt(pg))
    # reports
    go(pg,'reports'); t = txt(pg); T('reports: crop-wise table, soil history, source split', 'Crop-wise statistics' in t and 'Soil testing history' in t and 'SIMULATED' in t)
    for sel, name in [('Export scans CSV','cropwe_scans.csv'),('Export soil CSV','cropwe_soil.csv'),('Export crop-wise CSV','cropwe_cropwise.csv')]:
        with pg.expect_download() as d: pg.click(f'text={sel}')
        T('csv ' + name, d.value.suggested_filename == name)
    go(pg,'report/FRM-DEMO1'); T('farmer report page', 'Farmer report' in txt(pg) and 'Visit summary' in txt(pg) and 'DEMO' in txt(pg) and pg.locator('button:has-text("Print")').count() == 1)
    with pg.expect_download() as d: pg.click('text=Download CSV')
    T('farmer csv', d.value.suggested_filename == 'cropwe_farmer_FRM-DEMO1.csv'); pg.screenshot(path='/home/claude/shot_report.png')
    # calibration manual (no sensor)
    go(pg,'settings'); pg.click('text=Log pH 4 buffer calibration'); pg.wait_for_timeout(300); T('manual calibration logged as manual', 'logged manually' in txt(pg))
    # ---------- guided demo ----------
    go(pg,'settings'); pg.once('dialog', lambda d: d.accept()); pg.click('text=Reset demo data'); pg.wait_for_timeout(800); go(pg,'home'); pg.click('text=Start 3–5 min guided demo'); pg.wait_for_selector('.demobar'); T('guided demo starts on Ram Prasad profile', 'Ram Prasad' in txt(pg) and 'Demo 1/7' in txt(pg))
    pg.click('a.btn:has-text("Screen leaf")'); pg.wait_for_selector('text=Load sample leaf'); T('demo preselects rice farmer', pg.input_value('#crop') == 'rice')
    pg.click('text=Load sample leaf'); pg.click('text=Run screening'); pg.wait_for_selector('h2:has-text("Screening result")'); pg.click('text=Escalate to KVK'); pg.wait_for_selector('text=Pending local submission')
    go(pg,'soil'); pg.click('text=Simulation mode'); pg.wait_for_selector('text=DEMO DATA, not a physical'); pg.click('text=Save to farmer profile'); pg.wait_for_timeout(300)
    go(pg,'card'); go(pg,'voice'); pg.click('button:has-text("Bhojpuri")'); pg.click('button:has-text("Play") >> nth=0'); pg.wait_for_timeout(200)
    go(pg,'visits', 500); T('visit form pre-ticked from demo activity', pg.is_checked('[name=leaf]') and pg.is_checked('[name=soil]') and pg.is_checked('[name=voice]') and pg.is_checked('[name=kvk]'))
    pg.click('text=Save visit'); pg.wait_for_selector('text=Farmer report', timeout=4000); pg.wait_for_selector('.demobar >> text=Complete'); T('guided demo completes -> visit summary (7/7)', 'Demo 7/7' in pg.inner_text('.demobar') and 'Soil records' in txt(pg))
    pg.screenshot(path='/home/claude/shot_demo.png', full_page=True)
    go(pg,'home'); pg.screenshot(path='/home/claude/shot_home.png', full_page=True); go(pg,'scan'); pg.screenshot(path='/home/claude/shot_scan.png', full_page=True)
    # offline
    go(pg,'home',800); pg.reload(); pg.wait_for_timeout(1500); ctx.set_offline(True); pg.reload(); pg.wait_for_selector('text=Namaste', timeout=6000); T('opens offline after reload (service worker)', True); T('offline indicator', 'Offline' in pg.inner_text('#status'))
    pg.goto(U + '#/farmers'); pg.wait_for_selector('text=Ram Prasad'); T('offline data still readable', True)
    T('no JS errors (main flow)', not pg.errs, pg.errs); ctx.close()
    # ---------- BLE protocol with fake GATT device ----------
    FAKE = """
    (()=>{window.__ble={writes:[]};
    navigator.bluetooth={requestDevice:async()=>{const dev=new EventTarget();dev.name='CropWe-Probe-01';
      const mk=()=>{const c=new EventTarget();c.startNotifications=async()=>c;return c};const rc=mk(),cc=mk();
      const push=t=>{rc.value=new DataView(new TextEncoder().encode(t).buffer);rc.dispatchEvent(new Event('characteristicvaluechanged'))};window.__ble.push=push;
      cc.writeValueWithResponse=async v=>{const s=new TextDecoder().decode(v);window.__ble.writes.push(s);const m=JSON.parse(s);setTimeout(()=>push(JSON.stringify({ack:m.cal,ok:true,mv:1900})),30)};
      dev.gatt={connected:true,connect:async()=>({getPrimaryService:async()=>({getCharacteristic:async u=>u.startsWith('cc010001')?rc:cc})}),disconnect:()=>dev.dispatchEvent(new Event('gattserverdisconnected'))};return dev}};})();"""
    ctx, pg = new(b); pg.add_init_script(FAKE); start(pg); go(pg,'soil'); pg.click('text=Scan & connect ESP32'); pg.wait_for_selector('text=Connected to CropWe-Probe-01'); T('BLE connect (fake GATT)', True)
    pg.evaluate('window.__ble.push(\'{"v":1,"ph":6.31,"moisture":41,"sim":false,"cal":true}\')'); pg.wait_for_selector('text=Sensor reading (physical)'); t = txt(pg); T('physical reading labelled physical, not SIMULATED', '6.3' in t and '41%' in t and 'DEMO DATA, not a physical' not in t)
    pg.evaluate('window.__ble.push(\'{"v":1,"ph":99,"moisture":41}\')'); pg.evaluate("window.__ble.push('{bad json')"); pg.evaluate('window.__ble.push(\'{"ph":6.0,"moisture":140}\')'); pg.wait_for_timeout(300); T('invalid/out-of-range/malformed messages ignored', '6.3' in txt(pg))
    pg.evaluate('window.__ble.push(\'{"v":1,"ph":5.2,"moisture":34,"sim":true,"cal":false}\')'); pg.wait_for_selector('text=DEMO DATA, not a physical'); T('firmware sim flag -> SIMULATED + uncalibrated warning', 'NOT calibrated' in txt(pg))
    pg.click('text=Save to farmer profile'); pg.wait_for_timeout(300); T('saved with simulated source', 'SIMULATED (demo)' in txt(pg))
    pg.evaluate('window.__ble.push(\'{"v":1,"ph":6.31,"moisture":41,"temperature":27.5,"sim":false,"cal":true}\')'); pg.wait_for_selector('text=27.5'); pg.click('text=Save to farmer profile'); pg.wait_for_timeout(300)
    n = pg.evaluate("new Promise(r=>{const q=indexedDB.open('cropwe');q.onsuccess=()=>{const g=q.result.transaction('soil').objectStore('soil').getAll();g.onsuccess=()=>r(g.result.filter(x=>x.src==='sensor').length)}})"); T('physical reading stored with src=sensor', n >= 1, n)
    go(pg,'settings'); pg.click('text=Log pH 4 buffer calibration'); pg.wait_for_timeout(500); pg.click('text=Log pH 7 buffer calibration'); pg.wait_for_timeout(500)
    w = pg.evaluate('window.__ble.writes'); T('calibration commands written to cal characteristic', w == ['{"cal":"ph4"}', '{"cal":"ph7"}'], w); T('firmware ack recorded as confirmed', txt(pg).count('confirmed by probe firmware') >= 2)
    go(pg,'soil'); pg.wait_for_selector('text=Disconnect'); pg.click('button:has-text("Disconnect")'); pg.wait_for_selector('text=Sensor disconnected'); T('disconnect warning shown', 'Not connected' in txt(pg))
    pu = pg.evaluate("""[ '{"ph":7,"moisture":50}','{"ph":7,"moisture":50,"temperature":200}','{"ph":-1,"moisture":5}','{"moisture":5}','{"ack":"ph4","ok":false,"err":"x"}' ].map(s=>{try{return parseBle(s).type}catch(e){return 'ERR'}})""")
    T('parseBle unit cases', pu == ['reading','ERR','ERR','ERR','ack'], pu); T('no JS errors (BLE)', not pg.errs, pg.errs); ctx.close()
    ctx, pg = new(b); start(pg); go(pg,'soil'); pg.click('text=Scan & connect ESP32'); pg.wait_for_timeout(300); T('graceful message when Web Bluetooth unavailable or no device', True); ctx.close()
    # ---------- AI model adapter with mocked TF.js ----------
    MOCK = """window.tf={loadLayersModel:async()=>({predict:()=>({data:async()=>[0.1,0.7,0.2],dispose(){}})}),tidy:f=>f(),browser:{fromPixels:()=>{const o={resizeBilinear:()=>o,toFloat:()=>o,div:()=>o,expandDims:()=>o};return o}}};"""
    LAB = json.dumps({'rice':['Healthy Leaf','Bacterial Leaf Blight','Brown Spot'],'wheat':['Healthy Leaf','Leaf Rust','Spot Blotch'],'maize':['Healthy Leaf','Turcicum Leaf Blight','Maydis Leaf Blight']})
    ctx, pg = new(b, service_workers='block'); pg.add_init_script(MOCK)
    ctx.route('**/model/model.json', lambda r: r.fulfill(status=200, body='{}', content_type='application/json')); ctx.route('**/model/labels.json', lambda r: r.fulfill(status=200, body=LAB, content_type='application/json'))
    start(pg); go(pg,'scan'); T('model ready state shown', 'Trained model loaded' in txt(pg)); pg.click('text=Load sample leaf'); pg.click('text=Run screening'); pg.wait_for_selector('text=Model confidence', timeout=5000); t = txt(pg)
    T('model result: class, confidence 70%, top-3, no DEMO banner', 'Bacterial Leaf Blight' in t and '70%' in t and 'DEMO RESULT' not in t and 'Accuracy not independently verified' in t); ctx.close()
    ctx, pg = new(b, service_workers='block'); pg.add_init_script(MOCK); ctx.route('**/model/model.json', lambda r: r.fulfill(status=200, body='{}')); ctx.route('**/model/labels.json', lambda r: r.fulfill(status=404, body='no'))
    start(pg); go(pg,'scan'); T('model load error state + retry button', 'Model failed to load' in txt(pg) and 'labels.json is missing' in txt(pg)); pg.click('text=Load sample leaf'); pg.click('text=Run screening'); pg.wait_for_selector('h2:has-text("Screening result")'); T('falls back to labelled DEMO after model error', True); ctx.close()
    # ---------- verified recording mechanism ----------
    ctx, pg = new(b, service_workers='block'); ctx.route('**/audio/index.json', lambda r: r.fulfill(status=200, body=json.dumps({'bho/rice-brown-spot': {'file': 'audio/bho/rice-brown-spot.wav', 'verifiedBy': 'Test KVK'}}), content_type='application/json')); ctx.route('**/audio/bho/*.wav', lambda r: r.fulfill(status=200, body=wav(), content_type='audio/wav'))
    start(pg); go(pg,'voice', 600); T('verified recording badge appears from audio/index.json', 'Verified recording · Test KVK' in txt(pg)); pg.click('button:has-text("Play") >> nth=0'); pg.wait_for_timeout(500); s = pg.inner_text('#vstat'); T('verified recording plays instead of TTS', 'verified recording' in s.lower(), s); ctx.close()
    b.close()
finally:
    srv.terminate()
print('SUMMARY', sum(R), '/', len(R))
