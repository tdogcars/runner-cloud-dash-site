/* Browser stand-in for the Android RunnerNative bridge (RunnerBridge.java).
   Loaded only by the hosted station build, before web/index.html's own scripts.
   Hardware calls answer "not available on web". The device key is not here:
   the page keeps a non-extractable P-256 key in IndexedDB and registers it
   with POST /v1/device/login, the same enrollment the app uses. */
(function () {
  "use strict";
  var META = window.RUNNER_STATION_META || { versionName: "", versionCode: 0 };
  var ID_KEY = "runner-station-web.device";

  function browserId() {
    try {
      var cur = localStorage.getItem(ID_KEY);
      if (cur) return cur;
      var id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : ("web-" + Date.now().toString(36) + Math.random().toString(36).slice(2));
      localStorage.setItem(ID_KEY, id);
      return id;
    } catch (e) {
      return "web-ephemeral";
    }
  }

  function unavailable() {
    return JSON.stringify({ ok: false, error: "not available on web", unavailable: "web" });
  }

  function later(cb, body) {
    var json = typeof body === "string" ? body : JSON.stringify(body);
    setTimeout(function () {
      try { if (typeof window.RunnerNativeCb === "function") window.RunnerNativeCb(cb, json); } catch (e) { /* the page moved on */ }
    }, 0);
  }

  function asyncNo(cb) { later(cb, { ok: false, error: "not available on web", unavailable: "web" }); }

  function kvGet(key) {
    try { var v = localStorage.getItem("rn." + key); return v == null ? null : v; } catch (e) { return null; }
  }
  function kvSet(key, value) {
    try {
      if (value === null || value === undefined) localStorage.removeItem("rn." + key);
      else localStorage.setItem("rn." + key, String(value));
      return true;
    } catch (e) { return false; }
  }

  var id = browserId();
  var api = {
    web: true,
    info: function () {
      return JSON.stringify({ ok: true, web: true, sdk: 0, model: "Browser", usbHost: false, bluetooth: false });
    },
    deviceInfo: function () {
      var plat = "";
      try { plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "Web"; } catch (e) { plat = "Web"; }
      return JSON.stringify({
        ok: true, web: true, deviceId: id, serial: "web:" + id,
        manufacturer: "Browser", model: plat, webView: "browser", webViewPackage: ""
      });
    },
    updateInfo: function () {
      return JSON.stringify({
        ok: true, web: true, canInstall: false, readyCode: 0,
        versionCode: Number(META.versionCode) || 0,
        versionName: String(META.versionName || "")
      });
    },
    scannerStatus: function () {
      return JSON.stringify({
        ok: true, web: true, wedge: "available", hid: "available",
        snapi: "unavailable", zebraUsb: false,
        message: "Not available on web. A keyboard scanner still works."
      });
    },
    systemDark: function () {
      try { return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches); } catch (e) { return false; }
    },
    kvGet: kvGet,
    kvSet: kvSet,
    hubRunning: function () { return false; },
    lanSecretState: function () { return "none"; },
    stripeStatus: function () {
      return JSON.stringify({ supported: false, connected: false, web: true, message: "Not available on web" });
    },
    guestDisplay: function () { return JSON.stringify({ ok: false, available: false, error: "not available on web" }); },
    setKioskMode: function () {},
    spinLocalDrop: function () { return false; },
    updateProgress: function () { return unavailable(); },
    updateCancel: function () {},
    networkStatus: function () { return unavailable(); }
  };

  ["scanNetwork", "printNetwork", "usbDevices", "requestUsb", "printUsb", "bluetoothDevices", "printBluetooth",
    "spinLocalSend", "spinLocalRaw", "startHub", "discoverHub", "stopHub", "hubNewCode", "discoverLan", "sendSms",
    "deviceKeyPublic", "deviceKeySign", "deviceKeyReset", "updateDownload", "updateInstall", "updatePermission"
  ].forEach(function (name) { api[name] = function (cb) { asyncNo(cb); }; });

  ["stripeCollect", "stripeCollectOffline", "stripeOfflineResult", "launchApp", "openStore", "openPayPage",
    "closePayPage", "openUrl", "lanRandom", "lanSha256", "lanHmac", "lanHkdf", "lanSeal", "lanOpen",
    "lanEcdhGenerate", "lanEcdh", "lanSelfTest", "lanStoreSecret", "lanResetSecret", "lanCheckBeacon",
    "lanAdoptSecret", "merchantSwitchClean", "hubPairing", "hubClosePairing", "hubPairings", "hubSetLinked",
    "hubSetEligible", "hubDeny", "hubAllow", "hubDenyDevice", "hubRekeyAll", "hubRegistry", "hubLoadRegistry",
    "hubLegacyLaptop", "hubSetBeaconTargets"
  ].forEach(function (name) { api[name] = function () { return unavailable(); }; });

  ["stripeSetup", "stripeToken", "stripeCancel", "stripeReconnect", "stripeTeardown", "stripeTapFallback",
    "stripeBluetoothOn", "stripePermissions", "stripeOpenSettings", "stripeRetry", "stripeWatch", "stripeStandDown",
    "stripeBatteryExempt", "spinLocalStore", "guestShow"
  ].forEach(function (name) { api[name] = function () {}; });

  window.RunnerNative = api;
  try { sessionStorage.setItem("rp-mode", sessionStorage.getItem("rp-mode") || "station"); } catch (e) { /* private mode */ }

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () { /* file:// or a blocked worker */ });
    });
  }
})();
