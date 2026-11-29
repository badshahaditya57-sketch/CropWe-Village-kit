# CropWe probe BLE protocol v1

Transport: Bluetooth Low Energy GATT. The ESP32 is the peripheral; the PWA (Web Bluetooth) is the central.

| Item | Value |
|---|---|
| Device name | starts with `CropWe` (e.g. `CropWe-Probe-01`) |
| Service | `cc010000-0000-4c0f-8a5e-c20a9e5a0001` |
| Reading characteristic | `cc010001-0000-4c0f-8a5e-c20a9e5a0001` – READ + NOTIFY (needs CCCD/BLE2902) |
| Calibration characteristic | `cc010002-0000-4c0f-8a5e-c20a9e5a0001` – WRITE |

All payloads are compact UTF-8 JSON, one object per notification/write. Request an MTU ≥ 100 (firmware calls `setMTU(185)`); with the default 23-byte MTU a notification carries only 20 bytes and JSON would be cut.

## Notifications (reading characteristic)
**Reading**, every ~1.5 s while connected:
`{"v":1,"ph":5.20,"moisture":34,"sim":false,"cal":true,"temperature":27.5}`
- `ph` 0–14, `moisture` 0–100 (%), required. `temperature` (°C, −20…80) optional. Anything out of range is discarded by the app.
- `sim:true` ⇒ the firmware is generating fake values; the app labels them **SIMULATED**. Absent/false ⇒ physical measurement.
- `cal:false` ⇒ probe has no valid two-point calibration; the app shows "pH approximate".

**Calibration acknowledgement**:
`{"ack":"ph4","ok":true,"mv":1912}` or `{"ack":"ph7","ok":false,"err":"simulate mode"}`; `ack` ∈ `ph4|ph7|reset|unknown`.
The app logs a calibration as *confirmed by probe firmware* only when it receives `ok:true`.

## Writes (calibration characteristic)
`{"cal":"ph4"}` – probe is in pH 4.00 buffer, store its millivolt reading
`{"cal":"ph7"}` – probe is in pH 6.86/7.00 buffer
`{"cal":"reset"}` – forget stored calibration
Calibrate with both buffers; the firmware rejects the second point if it is within 30 mV of the first. Values persist in ESP32 NVS.

## Support matrix
Web Bluetooth: Chrome/Edge on Android, Windows, macOS, Linux (HTTPS or localhost). Not supported on iOS Safari or Firefox – use Simulation mode there.
