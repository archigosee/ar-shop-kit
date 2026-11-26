/*
 * Phone census: what is this phone, does 3D load, and what happened when AR was tried.
 * The page can see the first two. It cannot see inside the AR app, so for the third
 * it records the signals it has AND asks the person holding the phone.
 */
import { device, initLang, visit, xrSupport } from './common.js';

initLang();

var dataEl = document.getElementById('census-data');
var data = dataEl ? JSON.parse(dataEl.textContent) : null;
var ua = navigator.userAgent || '';
var $ = function (id) {
  return document.getElementById(id);
};

var result = {
  ua: ua,
  model: '',
  platform: '',
  browser: '',
  inapp: device.inApp,
  screen: screen.width + 'x' + screen.height + '@' + (Math.round((window.devicePixelRatio || 1) * 100) / 100),
  memory: navigator.deviceMemory || null,
  network: device.network,
  webgl: device.webgl ? 'yes' : 'no',
  gpu: '',
  xr: 'na',
  canAr: 0,
  loaded: 0,
  loadMs: null,
  modelBytes: data ? data.bytes : null,
  arTapped: 0,
  arSignal: 'none',
  arAnswer: 'not-tried',
  src: visit.source,
};

/* ------------------------------------------------------------ the phone */

function describeFromUa() {
  var android = /Android ([\d.]+);\s*([^;)]+?)(?:\s+Build\/[^;)]*)?[;)]/.exec(ua);
  var ios = /(iPhone|iPad|iPod).*? OS (\d+(?:_\d+)*) like Mac OS X/.exec(ua);
  if (android) {
    result.platform = 'Android ' + android[1];
    result.model = android[2].trim();
  } else if (ios) {
    result.platform = 'iOS ' + ios[2].replace(/_/g, '.');
    result.model = ios[1];
  } else if (device.ios) {
    result.platform = 'iPadOS';
    result.model = 'iPad';
  } else {
    result.platform = navigator.platform || '';
  }
  var browsers = [
    [/SamsungBrowser\/(\d+)/, 'Samsung Internet'],
    [/EdgA?\/(\d+)/, 'Edge'],
    [/OPR\/(\d+)/, 'Opera'],
    [/CriOS\/(\d+)/, 'Chrome (iOS)'],
    [/FxiOS\/(\d+)/, 'Firefox (iOS)'],
    [/Firefox\/(\d+)/, 'Firefox'],
    [/Chrome\/(\d+)/, 'Chrome'],
    [/Version\/(\d+).*Safari/, 'Safari'],
  ];
  for (var i = 0; i < browsers.length; i++) {
    var match = browsers[i][0].exec(ua);
    if (match) {
      result.browser = browsers[i][1] + ' ' + match[1];
      break;
    }
  }
}

/** Chrome hides the real model in the user agent ("K"); it gives it here when asked. */
function describeFromHints() {
  var hints = navigator.userAgentData;
  // An app can rewrite the user agent but usually not these brands: keep them as evidence ("ch:" = client hints).
  if (hints && hints.brands) {
    var names = [];
    for (var b = 0; b < hints.brands.length; b++) if (!/Not.?A.?Brand/i.test(hints.brands[b].brand)) names.push(hints.brands[b].brand + ' ' + hints.brands[b].version);
    if (names.length) result.browser += ' [ch: ' + names.join(', ') + ']';
  }
  if (!hints || !hints.getHighEntropyValues) return Promise.resolve();
  return hints.getHighEntropyValues(['model', 'platformVersion']).then(
    function (values) {
      if (values.model) result.model = values.model;
      if (values.platform && values.platformVersion) result.platform = values.platform + ' ' + values.platformVersion.split('.')[0];
    },
    function () {},
  );
}

function describeGpu() {
  try {
    var gl = document.createElement('canvas').getContext('webgl');
    var info = gl && gl.getExtension('WEBGL_debug_renderer_info');
    if (info) result.gpu = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) || '');
  } catch (e) {
    /* not available: leave empty */
  }
}

function showFacts() {
  var rows = [
    ['Phone', result.model || '?'],
    ['System', result.platform || '?'],
    ['Browser', result.browser + (result.inapp ? ' (inside ' + result.inapp + ')' : '')],
    ['Screen', result.screen],
    ['Memory', result.memory ? result.memory + ' GB' : '?'],
    ['Connection', result.network || '?'],
    ['3D graphics', result.webgl + (result.gpu ? ' (' + result.gpu + ')' : '')],
    ['Browser AR (WebXR)', result.xr === 'yes' ? 'yes' : result.xr === 'no' ? 'no' : 'not available in this browser'],
  ];
  var list = $('facts');
  list.textContent = '';
  for (var i = 0; i < rows.length; i++) {
    var dt = document.createElement('dt');
    dt.textContent = rows[i][0];
    var dd = document.createElement('dd');
    dd.textContent = rows[i][1];
    list.appendChild(dt);
    list.appendChild(dd);
  }
  var label = $('label');
  if (label && !label.value && result.model && result.model.length > 1) label.value = result.model;
}

/* ------------------------------------------------------------- 3D and AR */

var viewer = null;
var startedAt = 0;
var arTapAt = 0;

function setup() {
  var Viewer = customElements.get('model-viewer');
  if (Viewer && data.draco) Viewer.dracoDecoderLocation = data.draco;
  viewer = document.createElement('model-viewer');
  for (var name in data.viewerAttrs) viewer.setAttribute(name, data.viewerAttrs[name]);
  viewer.setAttribute('src', data.model);
  viewer.setAttribute('alt', '3D test model');
  viewer.addEventListener('load', onLoad);
  viewer.addEventListener('error', onLoadFailed);
  viewer.addEventListener('ar-status', onArStatus);
  startedAt = Date.now();
  $('viewer').appendChild(viewer);
}

function onLoad() {
  result.loaded = 1;
  result.loadMs = Date.now() - startedAt;
  $('load-wait').hidden = true;
  $('load-ok').hidden = false;
  $('load-seconds').textContent = (result.loadMs / 1000).toFixed(1);
  settleAr(0);
}

function onLoadFailed() {
  $('load-wait').hidden = true;
  $('load-bad').hidden = false;
  $('ar-wait').hidden = true;
  $('ar-none').hidden = false;
  result.arAnswer = 'no-button';
}

function settleAr(tries) {
  if (viewer.canActivateAR) {
    result.canAr = 1;
    $('ar-wait').hidden = true;
    $('ar-button').hidden = false;
    return;
  }
  if (tries < 14) {
    setTimeout(function () {
      settleAr(tries + 1);
    }, 250);
    return;
  }
  $('ar-wait').hidden = true;
  $('ar-none').hidden = false;
  result.arAnswer = 'no-button';
}

function signal(value) {
  // Keep the strongest thing we saw: a placed object beats "the page went to the background".
  var rank = ['none', 'timeout', 'failed', 'blur', 'hidden', 'webxr-started', 'placed'];
  if (rank.indexOf(value) > rank.indexOf(result.arSignal)) result.arSignal = value;
}

function onArStatus(event) {
  var status = event.detail.status;
  if (status === 'session-started') signal('webxr-started');
  else if (status === 'object-placed') signal('placed');
  else if (status === 'failed') signal('failed');
}

function leftPage(how) {
  if (arTapAt && Date.now() - arTapAt < 8000) signal(how);
}

document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden') leftPage('hidden');
});
window.addEventListener('blur', function () {
  leftPage('blur');
});

if (data) {
  $('ar-button').addEventListener('click', function () {
    result.arTapped = 1;
    arTapAt = Date.now();
    if (result.arAnswer === 'not-tried') result.arAnswer = 'not-answered';
    viewer.activateAR();
    $('ar-question').hidden = false;
    setTimeout(function () {
      if (result.arSignal === 'none' && document.visibilityState !== 'hidden') signal('timeout');
    }, 4000);
  });

  var answers = document.querySelectorAll('[data-answer]');
  for (var i = 0; i < answers.length; i++) {
    answers[i].addEventListener('click', function (event) {
      result.arAnswer = event.currentTarget.dataset.answer;
      for (var j = 0; j < answers.length; j++) answers[j].setAttribute('aria-pressed', String(answers[j] === event.currentTarget));
    });
  }

  $('save').addEventListener('click', save);
  $('copy').addEventListener('click', function () {
    var area = $('result-text');
    area.select();
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(area.value).catch(function () {});
    else document.execCommand('copy');
  });

  describeFromUa();
  describeGpu();
  showFacts();
  Promise.all([
    describeFromHints(),
    xrSupport().then(function (value) {
      result.xr = value;
    }),
  ]).then(showFacts);

  if (!device.webgl) onLoadFailed();
  else import(data.viewerScript).then(setup, onLoadFailed);
}

/* ----------------------------------------------------------------- save */

function save() {
  var button = $('save');
  var payload = {};
  for (var key in result) payload[key] = result[key];
  payload.label = $('label').value.trim();
  payload.note = $('note').value.trim();
  button.disabled = true;
  fetch('/api/census', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(payload) })
    .then(function (response) {
      if (!response.ok) throw new Error('not saved');
      $('saved').hidden = false;
      $('save-failed').hidden = true;
    })
    .catch(function () {
      button.disabled = false;
      $('save-failed').hidden = false;
      $('result-text').value = JSON.stringify(payload, null, 1);
    });
}
