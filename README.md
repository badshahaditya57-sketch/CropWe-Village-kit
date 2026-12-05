# CropWe Village Kit – V3 (offline-first village service PWA)

Dependency-free installable PWA (plain JavaScript, IndexedDB, Service Worker). No build step, no cloud, no paid API.
It is **not** React/TypeScript/Vite: the build sandbox had no network, so a Vite toolchain could not be installed or verified.

Code layout: `app.js` = core local data model and routes; `v2.js` = screening, BLE, voice, KVK, reports and guided demo; `v3.js` = Agri-Sakhi checklist, district weather and mandi notebook; `v2.css` / `v3.css` = styling. `firmware/` = ESP32 project. `tests/e2e_test.py` = existing V2 browser tests (the new V3 screens still need dedicated automated coverage).

## Run
```
cd cropwe2
python -m http.server 8080        # Windows: python or py; Mac/Linux: python3.   Or: npx serve . -l 8080
```
Open http://localhost:8080 in Chrome. (`localhost` only works on the computer running the server.)
**Android:** host the folder on any HTTPS static host (e.g. Netlify Drop), open the link in Chrome → ⋮ → Install app. After first load it works offline.

## Judge demo (3–5 min)
Settings → *Reset demo data*, then Home → **▶ Start 3–5 min guided demo** (or the button on the welcome screen). A progress bar follows you through
7 steps: Ram Prasad's profile → leaf screening (pick a sample leaf; DEMO result) → simulated soil test pH 5.2 / 34 % → Soil Health Card
(illustrative NPK) → Bhojpuri voice → KVK escalation → save visit (auto-ticked) → printable farmer report.

## Test
```
pip install playwright && playwright install chromium
python3 tests/e2e_test.py
```
The suite starts its own server and runs ~90 checks: all routes, overflow at 360/390/768 px, nav/quick-action/tile buttons, farmer create/edit/delete/validation, persistence,
9 sample leaves, KVK severity/history/admin, sync success/failure, simulated + (fake-GATT) BLE protocol, calibration commands, voice, verified-recording mechanism,
mocked TF.js model (ready / error / result), CSV downloads, guided demo, offline reload. **BLE is tested against a fake GATT device in the browser, not real hardware; the TF.js adapter is tested with a mocked model, not a real one; the firmware has not been compiled.**

## What is real, simulated, or pending
| Feature | Status |
|---|---|
| Farmers, visits, fee split (proposed ₹50/acre: 25/15/10), Soil Health Card, reports, farmer report, CSV, print | Functional, local only |
| Leaf screening | DEMO placeholders unless a trained model is installed. Confidence appears **only** for real model output. 9 illustrative **synthetic drawings** (not real photos) are built in. No accuracy is claimed or measured |
| ESP32 soil sensor | Simulation mode works. BLE client + firmware follow `firmware/PROTOCOL.md`; verified only against a fake device, not physical hardware |
| Voice | Bhojpuri/Maithili/Magahi text by crop & condition is **DRAFT** – needs native-speaker + KVK validation. No recordings ship; playback is the device's Hindi TTS (approximate). Verified recordings can be added (below) |
| KVK | Local outbox + simulated admin. "Transmitted" appears only after your configured endpoint returned a success status; it does not prove a KVK read it |

The app gives no pesticide/chemical doses.

## Install a trained TF.js model
1. Convert/train a layers model (input 224×224 RGB scaled 0–1, softmax).
2. Copy `model.json` + weight shards to `model/`, and add `model/labels.json`: `{"rice":["Healthy Leaf","Bacterial Leaf Blight","Brown Spot"],"wheat":["Healthy Leaf","Leaf Rust","Spot Blotch"],"maize":["Healthy Leaf","Turcicum Leaf Blight","Maydis Leaf Blight"]}` (list order = model output order; the adapter errors if lengths differ).
3. Put a local `tf.min.js` at `vendor/tf.min.js`. (The app loads it only when `model/model.json` exists.) Add these files to `FILES` in `sw.js` for offline use.
4. The scan page shows *Model ready / failed (with reason, Retry) / Demo mode*. Model results show confidence, top-3 and a low-confidence escalation hint. **Validate on held-out Bihar field images before quoting any accuracy.**

## ESP32 hardware
Open `firmware/cropwe_probe/cropwe_probe.ino` in Arduino IDE (ESP32 board package), set `SIMULATE 0` once a probe is wired, upload, then connect from Soil → *Scan & connect ESP32*.
Protocol, UUIDs, JSON formats and calibration commands: `firmware/PROTOCOL.md`. Calibrate with pH 4 and pH 7 buffers from Settings (the app sends `{"cal":"ph4"}`; the log shows "confirmed by probe firmware" only after the probe acknowledges).
The probe must be in the buffer when you tap the button.

## Verified voice recordings
Add audio under `audio/<lang>/` and list in `audio/index.json`:
`{"bho/rice-brown-spot":{"file":"audio/bho/rice-brown-spot.mp3","verifiedBy":"KVK Patna","date":"2026-12-01"}}`
Keys: `<crop>-<condition-slug>` (e.g. `maize-turcicum-leaf-blight`) or `leaf`, `soil`, `prevent`, `kvk`. Lang codes: `bho`, `mai`, `mag`. Verified entries are shown with a badge and play instead of text-to-speech.

## Backend sync
Settings → *Sync endpoint* (https:// or http://localhost). Queued cases are POSTed as JSON; a 2xx marks the case Transmitted (with time and endpoint). Failures keep it queued and record the error.


## V3 additions
- **Agri-Sakhi field workflow:** seven-step checklist stored locally in the browser.
- **Bihar weather intelligence:** five-day district forecast from Open-Meteo for the supported district list; the latest successful forecast is cached on this device. Weather requires internet to refresh and can become stale. Advice is general operational context, not a crop-specific recommendation.
- **Mandi notebook:** manually record crop, market, district, quote, date and source. Every quote is explicitly marked user-recorded / unverified. There is no live or verified mandi-price integration. Check AGMARKNET independently before making a sale decision.
- **Offline shell:** service-worker cache is versioned as V3 and includes the V3 JavaScript and CSS files. Weather refresh still needs connectivity.

## Important implementation boundaries
V3 does **not** add a trained crop-disease model, a cloud database, user authentication, a live mandi feed, or real KVK integration. Leaf results remain demo placeholders until a trained model is supplied and independently validated. The ESP32 firmware still defaults to `SIMULATE 1`; physical probe operation requires wiring, calibration, setting `SIMULATE 0`, compiling and testing on the target board. Dialect text and speech remain draft / device TTS until native-speaker and KVK review plus verified recordings. The checklist records completion on one device; it is not proof of a KVK-supervised visit.

The V3 additions are source-integrated but still require a deployed-browser smoke test, dedicated V3 tests, and real field/hardware validation before the deck can describe them as pilot-validated.
