/* Live web station gate. Loaded only by the hosted live build (web/station/build.py --live), after runner-bridge-web.js
   and before web/index.html's own scripts. The page is the same POS as the APK; this file adds three things:

   1. A browser that is not linked to Runner Cloud sees only the sign-in / pairing-code sheet. The store behind it is
      covered, the sheet has no Close, and taps or keys outside the sheet do nothing, so nobody can use the page until
      an owner or manager signs in (POST /v1/device/login) or a pairing code links it. Runner Cloud enforces the same
      rule on its side: every write route needs the device token that only those two steps hand out.
   2. A removed (revoked) browser goes straight back to that sheet and says why. Runner Cloud already refuses its token.
   3. A small "Live" mark while linked and connected, "Offline" with the waiting count when Runner Cloud is out of reach,
      and a short message when the connection drops and when it comes back.

   Staff PINs, Training mode, tables and tickets are the POS's own. Nothing here talks to the network. */
(function () {
  "use strict";
  if (!window.RUNNER_WEB_LIVE) return;
  var GATE_PANELS = { signin: 1, code: 1, mfa: 1, legal: 1, location: 1, device: 1 };
  var CSS = [
    "body.rp-live-gate .link-scrim{background:#eef1f4!important;backdrop-filter:none!important}",
    "body.rp-live-gate.t-dark .link-scrim{background:#0b0f14!important}",
    "body.rp-live-gate .link-head [data-act=linkClose]{display:none!important}",
    "#rp-live-brand{display:none;position:fixed;left:0;right:0;top:28px;z-index:2147483000;text-align:center;color:#1f2328;font:600 20px/1.3 -apple-system,system-ui,'Segoe UI',Roboto,sans-serif;letter-spacing:.2px;pointer-events:none}",
    "#rp-live-brand small{display:block;margin-top:4px;font-weight:400;font-size:14px;color:#59636e}",
    "body.t-dark #rp-live-brand{color:#e6edf3}body.t-dark #rp-live-brand small{color:#9aa4ae}",
    "body.rp-live-gate #rp-live-brand{display:block}",
    ".rp-live-why{margin:0 0 12px;padding:10px 12px;border-radius:10px;background:rgba(229,72,77,.12);color:#e5484d;font-size:14px;line-height:1.35}",
    "#rp-live-pill{position:fixed;right:10px;bottom:8px;z-index:2147482000;display:none;align-items:center;gap:6px;padding:2px 9px;border-radius:999px;font:600 11px/18px -apple-system,system-ui,'Segoe UI',Roboto,sans-serif;letter-spacing:.3px;pointer-events:none;background:rgba(34,160,90,.14);color:#1f9d55;border:1px solid rgba(34,160,90,.32)}",
    "#rp-live-pill i{width:6px;height:6px;border-radius:50%;background:currentColor;display:inline-block}",
    "#rp-live-pill[data-state=offline]{background:rgba(217,119,6,.14);color:#c26a05;border-color:rgba(217,119,6,.36)}",
    "#rp-live-pill[data-state=live] i{animation:rpLivePulse 2.4s ease-in-out infinite}",
    "@keyframes rpLivePulse{0%,100%{opacity:1}50%{opacity:.35}}",
    "body.rp-live-gate #rp-live-pill{display:none!important}"
  ].join("\n");

  var last = { gated: null, online: null, revoked: false };
  var SIGNIN_NOTE = "An owner or manager signs in once to link this browser to your store. Staff then sign in with their own passcodes.";

  function status() { try { return window.RP_LINK && window.RP_LINK.status ? window.RP_LINK.status() : null; } catch (e) { return null; } }
  function linked(s) { return !!(s && s.paired && !s.signedOut); }
  function revoked(s) { var so = s && s.signedOut; return !!so && (so === "revoked" || so.reason === "revoked"); }
  function dev() { var RP = window.RP; if (!RP || !RP.station) return null; return RP.page && RP.page.view === "handheld" ? RP.handheld : RP.station; }
  function cloudOnline(s) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
    var c = s && s.cloud;
    return !!(c && c.ok && !c.error);   // the last call failed: offline now, not after the 45 s quiet window
  }
  function waiting(s) { return (s && s.outbox && s.outbox.pending) || 0; }
  function snack(msg) { var d = dev(); try { if (d && typeof d.snack === "function") d.snack(msg); } catch (e) { /* UI not ready */ } }

  function el(id, tag, html) {
    var e = document.getElementById(id);
    if (!e && document.body) { e = document.createElement(tag); e.id = id; if (html) e.innerHTML = html; document.body.appendChild(e); }
    return e;
  }

  /** Not linked: keep the Runner Cloud sign-in (or the pairing code, MFA, legal, location, device steps) on screen. */
  function holdGate(s) {
    var d = dev();
    if (!d || !d.S) return;
    if (!GATE_PANELS[d.S.linkPanel]) {
      d.S.linkLogin = { step: "signin" };
      d.S.linkPanel = "signin";
      d.S.linkSheet = false;
      try { d.render(); } catch (e) { /* next tick */ }
    }
    copy();
    var form = document.querySelector(".link-sheet .link-form");
    if (form && revoked(s) && !form.querySelector(".rp-live-why")) {
      var p = document.createElement("p");
      p.className = "rp-live-why"; p.setAttribute("role", "alert"); p.setAttribute("data-live", "revoked");
      p.textContent = "This browser was removed from Devices in Runner Cloud. An owner or manager signs in again to link it.";
      form.insertBefore(p, form.firstChild);
    }
  }

  /** The sign-in sheet's words for the web: any Runner Cloud login with Devices permission links a station, not only the
      owner's. Runs from a MutationObserver too, so a re-render never shows the APK's words for a frame. */
  function copy() {
    if (!document.body || !document.body.classList.contains("rp-live-gate")) return;
    var sheet = document.querySelector('.link-sheet[aria-label="Sign in with Runner Cloud"]');
    if (!sheet) return;
    var note = sheet.querySelector(".link-form .link-note");
    if (note && note.textContent !== SIGNIN_NOTE) note.textContent = SIGNIN_NOTE;
    var em = sheet.querySelector("input[data-input=cloudEmail]");
    if (em && em.getAttribute("placeholder") !== "Owner or manager login") em.setAttribute("placeholder", "Owner or manager login");
  }

  function tick() {
    if (!document.body || !window.RP || !window.RP_LINK) return;
    var s = status(), gated = !linked(s);
    document.body.classList.toggle("rp-live-gate", gated);
    el("rp-live-brand", "div", "Runner POS<small>Web station \u00b7 link this browser to your store</small>");
    var pill = el("rp-live-pill", "div", "<i></i><span></span>");
    if (gated) {
      holdGate(s);
      if (last.gated === false && revoked(s)) last.revoked = true;
      last.gated = true; last.online = null;
      return;
    }
    var on = cloudOnline(s), n = waiting(s);
    pill.style.display = "inline-flex";
    pill.setAttribute("data-state", on ? "live" : "offline");
    pill.querySelector("span").textContent = on ? "Live" : ("Offline" + (n ? " \u00b7 " + n + " waiting" : " \u00b7 reconnecting"));
    pill.title = on ? "Linked to Runner Cloud. Tables and tickets sync with your other devices." : "Runner Cloud is out of reach. Orders are kept in this browser and send when it's back.";
    if (last.gated === false && last.online === true && !on) snack("Offline. Orders stay in this browser and send when the connection is back.");
    if (last.gated === false && last.online === false && on) snack("Back online. Synced with your store.");
    last.gated = false; last.online = on;
  }

  /** While gated, nothing outside the sign-in sheet takes a tap, a click or a key. */
  function guard(ev) {
    if (!document.body || !document.body.classList.contains("rp-live-gate")) return;
    var t = ev.target;
    if (t && t.closest && t.closest(".link-sheet")) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
  }
  ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "touchstart", "touchend", "keydown", "keypress", "keyup"].forEach(function (type) {
    window.addEventListener(type, guard, true);
  });

  function boot() {
    var st = document.createElement("style"); st.id = "rp-live-css"; st.textContent = CSS; document.head.appendChild(st);
    if (document.body) document.body.classList.add("rp-live-gate");   // gated until the link says otherwise
    tick();
    setInterval(tick, 400);
    if (window.MutationObserver) new MutationObserver(copy).observe(document.body, { childList: true, subtree: true });
    window.addEventListener("online", tick);
    window.addEventListener("offline", tick);
  }
  window.RP_LIVE = { tick: tick, gated: function () { return !!(document.body && document.body.classList.contains("rp-live-gate")); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
