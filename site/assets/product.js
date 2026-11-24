/*
 * The product page.
 *
 * Three tiers, as the research plan asks:
 *   1. AR-capable phone   -> "View in your room" places the product at real size.
 *   2. any other device   -> a 3D model to turn and zoom, with its measurements.
 *   3. no 3D at all       -> the picture and the measurements still show (plain HTML).
 *
 * All wording lives in the page (both languages); this script only shows and hides it.
 */
import { chromeIntentUrl, currentLang, device, initLang, track, xrSupport } from './common.js';
import { checkFit, formatCm, parseCm } from './fit.js';

initLang();
track('open');

var data = JSON.parse(document.getElementById('product-data').textContent);
var box = document.getElementById('viewer');
var poster = document.getElementById('poster');
var loadButton = document.getElementById('load-3d');
var arButton = document.getElementById('ar-button');
var arHint = document.getElementById('ar-hint');
var rotateHint = document.getElementById('rotate-hint');
var sizeToggle = document.getElementById('size-toggle');
var chromeLink = document.getElementById('open-in-chrome');

var viewer = null; // the <model-viewer> element
var loadStartedAt = 0;
var xr = 'na';
var arTapAt = 0;
var arOpened = false;
var arSettled = false;

function show(el) {
  if (el) el.hidden = false;
}
function hide(el) {
  if (el) el.hidden = true;
}

/** Show one message under the viewer (and hide any other). */
function notice(name) {
  var all = document.querySelectorAll('[data-notice]');
  for (var i = 0; i < all.length; i++) all[i].hidden = all[i].dataset.notice !== name;
}

function inAppNotice() {
  if (device.ios) return 'inAppIos';
  if (device.android) {
    if (chromeLink) chromeLink.href = chromeIntentUrl();
    return 'inAppAndroid';
  }
  return 'noAr';
}

/* ---------------------------------------------------------------- start */

xrSupport().then(function (value) {
  xr = value;
});

if (!device.webgl) {
  hide(loadButton);
  notice('no3d');
} else {
  import(data.viewerScript).then(setup, function () {
    notice('loadFailed');
  });
}

function setup() {
  // Models prepared with --draco need a decoder; use our own copy, not Google's CDN.
  var Viewer = customElements.get('model-viewer');
  if (Viewer && data.draco) Viewer.dracoDecoderLocation = data.draco;
  viewer = document.createElement('model-viewer');
  var attrs = data.viewerAttrs;
  for (var name in attrs) viewer.setAttribute(name, attrs[name]);
  // Scene Viewer (Android) shows this title and a button back to this page.
  viewer.setAttribute('src', data.model + '?title=' + encodeURIComponent(data.title[currentLang()]) + '&link=' + encodeURIComponent(data.url));
  viewer.setAttribute('alt', data.title[currentLang()]);
  box.insertBefore(viewer, box.firstChild);

  viewer.addEventListener('load', onLoad);
  viewer.addEventListener('error', onError);
  viewer.addEventListener('ar-status', onArStatus);
  loadButton.addEventListener('click', loadModel);
  arButton.addEventListener('click', onArTap);
  if (sizeToggle) sizeToggle.addEventListener('change', onSizeToggle);

  // Small models load by themselves. Bigger ones, or a phone on data saver or 2G, wait for a tap,
  // and the button says how many MB it will cost.
  var slow = device.saveData || /2g/.test(device.network);
  if (data.bytes <= data.autoLoadMaxBytes && !slow) loadModel();
}

function loadModel() {
  if (loadStartedAt || !viewer) return;
  loadStartedAt = Date.now();
  box.classList.add('is-loading');
  loadButton.disabled = true;
  viewer.dismissPoster();
}

function onLoad() {
  box.classList.remove('is-loading');
  box.classList.add('is-loaded');
  hide(loadButton);
  if (poster) poster.setAttribute('aria-hidden', 'true');
  show(rotateHint);
  if (sizeToggle) show(sizeToggle.closest('label'));
  track('load', { ms: Date.now() - loadStartedAt });
  settleAr(0);
}

function onError(event) {
  var type = event.detail && event.detail.type;
  if (type !== 'loadfailure') return;
  box.classList.remove('is-loading');
  loadStartedAt = 0;
  loadButton.disabled = false;
  show(loadButton);
  notice('loadFailed');
  track('load_fail');
}

/* ------------------------------------------------------------------- AR */

/** model-viewer decides asynchronously whether this phone can open AR; wait for its answer. */
function settleAr(tries) {
  if (arSettled) return;
  if (viewer.canActivateAR) {
    arSettled = true;
    show(arButton);
    show(arHint);
    track('cap', { ar: 1, xr: xr });
    return;
  }
  if (tries < 14) {
    setTimeout(function () {
      settleAr(tries + 1);
    }, 250);
    return;
  }
  arSettled = true;
  track('cap', { ar: 0, xr: xr });
  // On a phone, say why there is no room view. On a laptop the QR code block already explains.
  if (device.inApp) notice(inAppNotice());
  else if (device.android || device.ios) notice('noAr');
}

function arMode() {
  if (xr === 'yes') return 'webxr';
  if (device.android) return 'scene-viewer';
  if (device.ios) return 'quick-look';
  return 'other';
}

function onArTap() {
  var mode = arMode();
  arTapAt = Date.now();
  arOpened = false;
  track('ar_tap', { d: mode });
  viewer.activateAR(); // must run inside the tap itself, or the phone ignores it
  // Scene Viewer is a separate app: if this page is still on screen a few seconds later, it never opened.
  if (mode === 'scene-viewer') setTimeout(checkSceneViewerOpened, 4000);
}

function markArOpened(how) {
  if (!arTapAt || arOpened || arMode() === 'webxr' || Date.now() - arTapAt > 8000) return;
  arOpened = true;
  track('ar_open', { d: how });
}

document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden') markArOpened('hidden');
});
window.addEventListener('pagehide', function () {
  markArOpened('hidden');
});
window.addEventListener('blur', function () {
  markArOpened('blur');
});

function checkSceneViewerOpened() {
  if (arOpened || document.visibilityState === 'hidden') return;
  track('ar_fail', { d: 'timeout' });
  arFailed();
}

function onArStatus(event) {
  var status = event.detail.status;
  if (status === 'session-started') {
    arOpened = true;
    box.classList.add('in-ar');
    track('ar_open', { d: 'webxr' });
  } else if (status === 'object-placed') {
    track('ar_placed');
  } else if (status === 'not-presenting') {
    box.classList.remove('in-ar');
  } else if (status === 'failed') {
    track('ar_fail', { d: 'status' });
    arFailed();
  }
}

function arFailed() {
  if (!viewer.canActivateAR) {
    hide(arButton);
    hide(arHint);
  }
  notice(device.inApp ? inAppNotice() : 'arFailed');
}

/* --------------------------------------------------- measurements in 3D */

var sizeBuilt = false;

function onSizeToggle() {
  box.classList.toggle('show-sizes', sizeToggle.checked);
  if (sizeToggle.checked && !sizeBuilt) buildSizes();
  if (sizeToggle.checked) drawWhenReady(0);
}

/** The viewer registers new hotspots a moment after they are added; keep trying until it has. */
function drawWhenReady(tries) {
  if (drawSizeLines() || tries > 60) return;
  requestAnimationFrame(function () {
    drawWhenReady(tries + 1);
  });
}

function addHotspot(name, position, label) {
  var el = document.createElement(label ? 'div' : 'span');
  el.slot = 'hotspot-' + name;
  el.className = label ? 'dim' : 'dot';
  el.dataset.position = position.join(' ');
  el.dataset.normal = '0 1 0';
  if (label) {
    var value = document.createElement('b');
    value.textContent = label;
    el.appendChild(value);
    var units = box.querySelector('[data-units]');
    if (units) el.appendChild(units.cloneNode(true)).hidden = false;
  }
  viewer.appendChild(el);
}

/**
 * Three measured edges of the model's outer box, meeting at the front-right bottom corner:
 * width along the front, depth along the side, height up the corner.
 * The numbers are the seller's measurements; the build already checked the model against them.
 */
function buildSizes() {
  sizeBuilt = true;
  var c = viewer.getBoundingBoxCenter();
  var s = viewer.getDimensions();
  var x = s.x / 2;
  var y = s.y / 2;
  var z = s.z / 2;
  var corner = [c.x + x, c.y - y, c.z + z];
  addHotspot('dot-corner', corner);
  addHotspot('dot-w', [c.x - x, c.y - y, c.z + z]);
  addHotspot('dot-d', [c.x + x, c.y - y, c.z - z]);
  addHotspot('dot-h', [c.x + x, c.y + y, c.z + z]);
  addHotspot('dim-w', [c.x, c.y - y, c.z + z], String(data.dims.width));
  addHotspot('dim-d', [c.x + x, c.y - y, c.z], String(data.dims.depth));
  addHotspot('dim-h', [c.x + x, c.y, c.z + z], String(data.dims.height));

  var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'dim-lines');
  svg.setAttribute('aria-hidden', 'true');
  for (var i = 0; i < 3; i++) svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'line'));
  viewer.appendChild(svg);
  viewer.addEventListener('camera-change', drawSizeLines);
  window.addEventListener('resize', drawSizeLines);
}

/** Returns true once all three lines could be drawn. */
function drawSizeLines() {
  if (!sizeBuilt) return false;
  var lines = viewer.querySelectorAll('.dim-lines line');
  var from = viewer.queryHotspot('hotspot-dot-corner');
  var ends = ['w', 'd', 'h'];
  var drawn = 0;
  for (var i = 0; i < ends.length; i++) {
    var to = viewer.queryHotspot('hotspot-dot-' + ends[i]);
    if (!from || !to) continue;
    lines[i].setAttribute('x1', from.canvasPosition.x);
    lines[i].setAttribute('y1', from.canvasPosition.y);
    lines[i].setAttribute('x2', to.canvasPosition.x);
    lines[i].setAttribute('y2', to.canvasPosition.y);
    drawn++;
  }
  return drawn === ends.length;
}

/* ------------------------------------------------------- will it fit? */

/** Nothing typed here is stored or sent: the sums run on the phone (fit.js). */
var fitForm = document.getElementById('fit-form');
if (fitForm) {
  show(fitForm);
  fitForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var space = {};
    var inputs = fitForm.querySelectorAll('input');
    for (var k = 0; k < inputs.length; k++) space[inputs[k].name] = parseCm(inputs[k].value);
    showFit(checkFit(data.dims, space, data.placement));
  });
}

function showFit(result) {
  var out = document.getElementById('fit-result');
  var verdicts = out.querySelectorAll('[data-verdict]');
  for (var i = 0; i < verdicts.length; i++) verdicts[i].hidden = verdicts[i].dataset.verdict !== result.verdict;
  var rows = out.querySelectorAll('[data-axis]');
  for (var j = 0; j < rows.length; j++) {
    var row = rows[j];
    var found = null;
    for (var r = 0; r < result.rows.length; r++) if (result.rows[r].axis === row.dataset.axis) found = result.rows[r];
    row.hidden = !found;
    if (!found) continue;
    row.className = 'fit__row fit__row--' + found.state;
    var states = row.querySelectorAll('[data-state]');
    for (var s = 0; s < states.length; s++) states[s].hidden = states[s].dataset.state !== found.state;
    var slots = row.querySelectorAll('[data-n]');
    for (var n = 0; n < slots.length; n++) slots[n].textContent = formatCm(found.spare);
  }
  var walk = out.querySelector('[data-fit-walk]');
  if (walk) walk.hidden = result.verdict === 'empty' || result.verdict === 'no';
}

/* ---------------------------------------------------- contact and retry */

var contacts = document.querySelectorAll('[data-contact]');
for (var i = 0; i < contacts.length; i++) {
  contacts[i].addEventListener('click', function (event) {
    track('contact', { d: event.currentTarget.dataset.contact });
  });
}

var reloads = document.querySelectorAll('[data-reload]');
for (var j = 0; j < reloads.length; j++) {
  reloads[j].addEventListener('click', function () {
    location.reload();
  });
}
