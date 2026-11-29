/*
  CropWe soil probe - ESP32 BLE firmware (Arduino-ESP32 core 2.x or 3.x)
  Protocol: see ../PROTOCOL.md.  STATUS: written for the CropWe PWA; NOT compiled or tested on hardware by the app author.
  Wiring (3.3 V): pH probe analog board -> GPIO34, capacitive soil-moisture sensor -> GPIO35.
  SIMULATE=1 sends fixed demo values and flags them "sim":true, so the app labels them SIMULATED.
*/
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <Preferences.h>

#define SIMULATE 1               // set 0 once a real probe is wired
#define PH_PIN 34
#define MOIST_PIN 35
#define SERVICE_UUID "cc010000-0000-4c0f-8a5e-c20a9e5a0001"
#define READ_UUID    "cc010001-0000-4c0f-8a5e-c20a9e5a0001"   // NOTIFY: readings + calibration acks
#define CAL_UUID     "cc010002-0000-4c0f-8a5e-c20a9e5a0001"   // WRITE : calibration commands
const int MOIST_DRY_MV = 2600, MOIST_WET_MV = 1100;           // calibrate per sensor (air / water)
const float NOMINAL_MV_AT_PH7 = 1650.0f, NOMINAL_MV_PER_PH = 59.16f; // used only while uncalibrated

Preferences prefs;
BLECharacteristic *rd;
volatile bool connected = false;
float mv4 = NAN, mv7 = NAN;

float readMv(int pin) { long s = 0; for (int i = 0; i < 32; i++) { s += analogReadMilliVolts(pin); delay(5); } return s / 32.0f; }
bool calibrated() { return !isnan(mv4) && !isnan(mv7) && fabsf(mv4 - mv7) > 30.0f; }
float phFromMv(float mv) {
  if (calibrated()) return 7.0f + (3.0f / (mv7 - mv4)) * (mv - mv7);   // two-point linear fit (pH 4 / pH 7 buffers)
  return 7.0f + (NOMINAL_MV_AT_PH7 - mv) / NOMINAL_MV_PER_PH;           // rough, flagged "cal":false
}
int moisturePct(float mv) { return constrain((int)(100.0f * (MOIST_DRY_MV - mv) / (MOIST_DRY_MV - MOIST_WET_MV)), 0, 100); }
void notifyJson(const char *j) { rd->setValue((uint8_t *)j, strlen(j)); rd->notify(); }

void handleCal(const String &cmd) {
  char out[96];
  if (cmd.indexOf("reset") >= 0) { mv4 = mv7 = NAN; prefs.remove("mv4"); prefs.remove("mv7"); notifyJson("{\"ack\":\"reset\",\"ok\":true}"); return; }
  bool is4 = cmd.indexOf("ph4") >= 0, is7 = cmd.indexOf("ph7") >= 0;
  if (!is4 && !is7) { notifyJson("{\"ack\":\"unknown\",\"ok\":false,\"err\":\"bad command\"}"); return; }
  const char *name = is4 ? "ph4" : "ph7";
  if (SIMULATE) { snprintf(out, sizeof out, "{\"ack\":\"%s\",\"ok\":false,\"err\":\"simulate mode\"}", name); notifyJson(out); return; }
  float mv = readMv(PH_PIN);                         // probe must already sit in the buffer; ~160 ms average
  if (is4) mv4 = mv; else mv7 = mv;
  if (!isnan(mv4) && !isnan(mv7) && fabsf(mv4 - mv7) <= 30.0f) {   // buffers indistinguishable: reject
    if (is4) mv4 = NAN; else mv7 = NAN;
    snprintf(out, sizeof out, "{\"ack\":\"%s\",\"ok\":false,\"err\":\"pH4 and pH7 readings too close\"}", name); notifyJson(out); return;
  }
  prefs.putFloat(is4 ? "mv4" : "mv7", mv);
  snprintf(out, sizeof out, "{\"ack\":\"%s\",\"ok\":true,\"mv\":%.0f}", name, mv); notifyJson(out);
}
class SrvCb : public BLEServerCallbacks {
  void onConnect(BLEServer *) override { connected = true; }
  void onDisconnect(BLEServer *) override { connected = false; BLEDevice::startAdvertising(); }
};
class CalCb : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *c) override { String s(c->getValue().c_str()); handleCal(s); }
};

void setup() {
  Serial.begin(115200);
  prefs.begin("cropwe", false);
  mv4 = prefs.getFloat("mv4", NAN); mv7 = prefs.getFloat("mv7", NAN);
  BLEDevice::init("CropWe-Probe-01");               // app filters on the "CropWe" name prefix
  BLEDevice::setMTU(185);                           // default MTU 23 would truncate JSON notifications
  BLEServer *srv = BLEDevice::createServer(); srv->setCallbacks(new SrvCb());
  BLEService *svc = srv->createService(SERVICE_UUID);
  rd = svc->createCharacteristic(READ_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  rd->addDescriptor(new BLE2902());
  BLECharacteristic *cal = svc->createCharacteristic(CAL_UUID, BLECharacteristic::PROPERTY_WRITE);
  cal->setCallbacks(new CalCb());
  svc->start();
  BLEAdvertising *adv = BLEDevice::getAdvertising(); adv->addServiceUUID(SERVICE_UUID); adv->setScanResponse(true);
  BLEDevice::startAdvertising();
}

void loop() {
  static uint32_t last = 0;
  if (connected && millis() - last >= 1500) {
    last = millis();
    float ph; int moist; bool sim = SIMULATE;
    if (SIMULATE) { ph = 5.2f; moist = 34; } else { ph = phFromMv(readMv(PH_PIN)); moist = moisturePct(readMv(MOIST_PIN)); }
    char j[110];
    // Add ,"temperature":xx.x here if a DS18B20 is fitted (omit the key otherwise).
    snprintf(j, sizeof j, "{\"v\":1,\"ph\":%.2f,\"moisture\":%d,\"sim\":%s,\"cal\":%s}", ph, moist, sim ? "true" : "false", calibrated() ? "true" : "false");
    notifyJson(j);
  }
  delay(20);
}
