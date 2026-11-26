/*
 * Shared by every page: language switch, facts about this phone, anonymous visit logging.
 * No cookies, no personal data: a random id that lives only as long as the browser tab.
 */
import { isChromeBrowser } from './notice.js';

var root = document.documentElement;
var ua = navigator.userAgent || '';
var params = new URLSearchParams(location.search);

/* ------------------------------------------------------------ language */

export function initLang() {
  var buttons = document.querySelectorAll('[data-lang-toggle]');
  for (var i = 0; i < buttons.length; i++) {
    buttons[i].addEventListener('click', function () {
      var next = root.dataset.lang === 'am' ? 'en' : 'am';
      root.dataset.lang = next;
      root.lang = next;
      store(localStorage, 'lang', next);
    });
  }
}

export function currentLang() {
  return root.dataset.lang === 'en' ? 'en' : 'am';
}

/* ------------------------------------------------------------- storage */

function read(area, key) {
  try {
    return area.getItem(key);
  } catch (e) {
    return null; // private mode, or storage blocked inside an in-app browser
  }
}

function store(area, key, value) {
  try {
    area.setItem(key, value);
  } catch (e) {
    /* same */
  }
}

/* -------------------------------------------------------------- device */

function inAppBrowser() {
  // Telegram does not mark its user agent; it injects these objects instead.
  if ('TelegramWebview' in window || 'TelegramWebviewProxy' in window || 'TelegramWebviewProxyProto' in window) return 'telegram';
  if (/Instagram/i.test(ua)) return 'instagram';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'facebook';
  if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return 'tiktok';
  if (/; wv\)/.test(ua)) return 'webview';
  // Chromium's client hints name a WebView "Android WebView", even when the app rewrites the user agent.
  if (hasBrand('Android WebView')) return 'webview';
  return '';
}

function hasBrand(name) {
  var brands = (navigator.userAgentData && navigator.userAgentData.brands) || [];
  for (var i = 0; i < brands.length; i++) if (brands[i] && brands[i].brand === name) return true;
  return false;
}

function hasWebGL() {
  try {
    var canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch (e) {
    return false;
  }
}

var connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;

export var device = {
  android: /android/i.test(ua),
  ios: /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  inApp: inAppBrowser(),
  isChrome: isChromeBrowser(navigator.userAgentData),
  webgl: hasWebGL(),
  saveData: !!(connection && connection.saveData),
  network: (connection && connection.effectiveType) || '',
};

/**
 * Can this browser open AR by itself (WebXR)?
 * 'yes' = an AR-certified phone for sure; 'no' = Chrome says it cannot;
 * 'na'  = the browser has no WebXR at all (iPhone, in-app browsers), so we cannot tell this way.
 */
export function xrSupport() {
  try {
    if (!navigator.xr || !navigator.xr.isSessionSupported) return Promise.resolve('na');
    return navigator.xr.isSessionSupported('immersive-ar').then(
      function (ok) {
        return ok ? 'yes' : 'no';
      },
      function () {
        return 'na';
      },
    );
  } catch (e) {
    return Promise.resolve('na');
  }
}

/* -------------------------------------------------------------- visits */

var SOURCES = ['qr', 'tg', 'ig', 'tt', 'fb', 'showroom', 'web'];

function visitSource() {
  var saved = read(sessionStorage, 'src');
  var tagged = params.get('s');
  if (tagged && SOURCES.indexOf(tagged) !== -1) {
    store(sessionStorage, 'src', tagged);
    return tagged;
  }
  if (saved) return saved;
  var guess = 'direct';
  var ref = '';
  try {
    ref = document.referrer ? new URL(document.referrer).hostname : '';
  } catch (e) {
    ref = '';
  }
  if (device.inApp === 'telegram' || /(^|\.)t\.me$|telegram\./.test(ref)) guess = 'tg';
  else if (device.inApp === 'instagram' || /instagram\./.test(ref)) guess = 'ig';
  else if (device.inApp === 'tiktok' || /tiktok\./.test(ref)) guess = 'tt';
  else if (device.inApp === 'facebook' || /facebook\.|fb\./.test(ref)) guess = 'fb';
  else if (ref && ref !== location.hostname) guess = 'web';
  store(sessionStorage, 'src', guess);
  return guess;
}

function sessionId() {
  var id = read(sessionStorage, 'sid');
  if (!id) {
    var bytes = new Uint8Array(8);
    (window.crypto || window.msCrypto).getRandomValues(bytes);
    id = Array.prototype.map
      .call(bytes, function (b) {
        return ('0' + b.toString(16)).slice(-2);
      })
      .join('');
    store(sessionStorage, 'sid', id);
  }
  return id;
}

// Open any page once with ?notrack=1 to keep this device out of the numbers
// (your own phone, the shop's demo tablet). ?notrack=0 turns counting back on.
if (params.get('notrack') === '1') store(localStorage, 'notrack', '1');
if (params.get('notrack') === '0') store(localStorage, 'notrack', '0');
var trackingOff = read(localStorage, 'notrack') === '1';

export var visit = {
  source: visitSource(),
  session: sessionId(),
  showroom: false,
};
visit.showroom = visit.source === 'showroom';
if (visit.showroom) root.classList.add('is-showroom');

/**
 * Log one anonymous event. Never throws and never blocks the page:
 * if the collector is not there (plain static hosting), nothing happens.
 */
export function track(type, extra) {
  if (trackingOff) return;
  var body = {
    t: type,
    shop: document.body.dataset.shop || '',
    p: document.body.dataset.code || '',
    sid: visit.session,
    src: visit.source,
    lang: currentLang(),
    inapp: device.inApp,
  };
  if (extra) for (var key in extra) body[key] = extra[key];
  var text = JSON.stringify(body);
  try {
    if (navigator.sendBeacon && navigator.sendBeacon('/api/e', new Blob([text], { type: 'text/plain' }))) return;
  } catch (e) {
    /* fall through to fetch */
  }
  try {
    fetch('/api/e', { method: 'POST', body: text, keepalive: true, headers: { 'content-type': 'text/plain' } }).catch(function () {});
  } catch (e) {
    /* logging must never break the page */
  }
}

/** Open the current page in Chrome from inside an Android in-app browser. */
export function chromeIntentUrl() {
  var url = new URL(location.href);
  url.hash = '';
  return 'intent://' + url.host + url.pathname + url.search + '#Intent;scheme=https;package=com.android.chrome;end';
}
