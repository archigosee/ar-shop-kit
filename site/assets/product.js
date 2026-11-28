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
import { arNotice } from './notice.js';
import { CLEARANCE_CM, floorStep, MOVE_SPEED, needsClearance, overlayPoints, SHAPES, stickVector, TURN_SPEED_DEG } from './arview.js';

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
var hintTimer = 0;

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

/** Pick the message for "no room view" (rules and tests in notice.js) and show it. */
function arUnavailable(failed) {
  var name = arNotice({
    android: device.android,
    ios: device.ios,
    inApp: device.inApp,
    isChrome: device.isChrome,
    canActivateAR: !!(viewer && viewer.canActivateAR),
    failed: failed,
  });
  if (name === 'inAppAndroid') {
    if (chromeLink) chromeLink.href = chromeIntentUrl();
    // AR does not open in here: the Chrome button is the one way forward, so it is the only big button.
    hide(arButton);
    hide(arHint);
  }
  if (name) notice(name);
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
  // The real-size banner and hints go inside the viewer, so WebXR shows them over the camera image.
  var overlay = document.getElementById('ar-overlay');
  if (overlay) viewer.appendChild(overlay);
  setupArControls();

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
  buildSizes(); // hidden by CSS until "Show measurements" is ticked or the room view opens
  drawWhenReady(0);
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
    // Scene Viewer and Quick Look cannot show our overlay: give the size and the hints here, before the tap.
    if (arMode() !== 'webxr') show(document.getElementById('ar-before'));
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
  arUnavailable(false);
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
    box.classList.remove('ar-hints-done');
    // The hints step aside after a while; the real-size banner and the lines stay (they belong in a screenshot).
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () {
      box.classList.add('ar-hints-done');
    }, 20000);
    drawWhenReady(0);
    // The joystick needs model-viewer's AR internals; without them (another version) it stays hidden.
    if (arControls && arInternals()) show(arControls);
    track('ar_open', { d: 'webxr' });
  } else if (status === 'object-placed') {
    track('ar_placed');
  } else if (status === 'not-presenting') {
    box.classList.remove('in-ar');
    clearTimeout(hintTimer);
    releaseControls();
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
  arUnavailable(true);
}

/* ------------------------------------------- room-view (WebXR) controls */

/*
 * Inside WebXR, model-viewer ignores taps on <button> and on elements with class "interactive"
 * (ARRenderer onBeforeXRSelect), so these controls do not also move the product.
 *
 * model-viewer has no public way to move a placed product. Its AR renderer eases the product towards
 * `goalPosition` / `goalYaw` every frame; the joystick and turn buttons change those two. This is an
 * internal of model-viewer 4.4.0, which we ship ourselves (tests/arview.test.mjs checks the names are
 * still in that file). If they are missing, arInternals() returns null and the controls stay hidden.
 */
var arControls = document.getElementById('ar-controls');
var stickEl = document.getElementById('ar-stick');
var knob = document.getElementById('ar-stick-knob');
var stick = { x: 0, y: 0 };
var stickPointer = null;
var turning = 0; // +1 left, -1 right, 0 none
var lastTick = 0;

function arInternals() {
  if (!viewer) return null;
  try {
    for (var proto = viewer; proto; proto = Object.getPrototypeOf(proto)) {
      var symbols = Object.getOwnPropertySymbols(proto);
      for (var i = 0; i < symbols.length; i++) {
        if (String(symbols[i]) !== 'Symbol(renderer)') continue;
        var ar = viewer[symbols[i]] && viewer[symbols[i]].arRenderer;
        if (ar && ar.goalPosition && typeof ar.goalYaw === 'number') return ar;
      }
    }
  } catch (e) {
    /* fall through */
  }
  return null;
}

function setupArControls() {
  var sizesButton = document.getElementById('ar-sizes');
  if (sizesButton) {
    sizesButton.addEventListener('click', function () {
      var off = box.classList.toggle('ar-sizes-off');
      sizesButton.setAttribute('aria-pressed', off ? 'false' : 'true');
    });
  }
  if (!arControls) return;
  stickEl.addEventListener('pointerdown', function (event) {
    stickPointer = event.pointerId;
    try {
      stickEl.setPointerCapture(event.pointerId);
    } catch (e) {
      /* fine without capture */
    }
    moveStick(event);
  });
  stickEl.addEventListener('pointermove', function (event) {
    if (event.pointerId === stickPointer) moveStick(event);
  });
  stickEl.addEventListener('pointerup', endStick);
  stickEl.addEventListener('pointercancel', endStick);

  var turns = arControls.querySelectorAll('[data-turn]');
  for (var i = 0; i < turns.length; i++) {
    turns[i].addEventListener('pointerdown', startTurn);
    turns[i].addEventListener('pointerup', endTurn);
    turns[i].addEventListener('pointercancel', endTurn);
    turns[i].addEventListener('pointerleave', endTurn);
  }
  // model-viewer fires camera-change on every AR frame: that is our clock (no separate animation loop).
  viewer.addEventListener('camera-change', tickControls);
}

function moveStick(event) {
  var rect = stickEl.getBoundingClientRect();
  var radius = rect.width / 2;
  var dx = event.clientX - (rect.left + radius);
  var dy = event.clientY - (rect.top + radius);
  var length = Math.sqrt(dx * dx + dy * dy);
  var limit = radius - knob.offsetWidth / 2;
  var k = length > limit ? limit / length : 1;
  knob.style.transform = 'translate(' + dx * k + 'px,' + dy * k + 'px)';
  stick = stickVector(dx, dy, limit);
}

function endStick(event) {
  if (event && event.pointerId !== stickPointer) return;
  stickPointer = null;
  stick = { x: 0, y: 0 };
  knob.style.transform = '';
}

function startTurn(event) {
  turning = Number(event.currentTarget.dataset.turn) || 0;
  event.currentTarget.classList.add('is-held');
}

function endTurn(event) {
  turning = 0;
  event.currentTarget.classList.remove('is-held');
}

function releaseControls() {
  endStick(null);
  turning = 0;
  lastTick = 0;
  if (arControls) hide(arControls);
}

function tickControls() {
  var now = Date.now();
  var seconds = lastTick ? (now - lastTick) / 1000 : 0;
  lastTick = now;
  if (!box.classList.contains('in-ar') || (!stick.x && !stick.y && !turning)) return;
  var ar = arInternals();
  var scene = ar && ar.presentedScene;
  if (!scene) return;
  if (stick.x || stick.y) {
    var step = floorStep(stick, scene.getCamera().matrixWorld.elements, MOVE_SPEED, seconds);
    ar.goalPosition.x += step.x;
    ar.goalPosition.z += step.z;
  }
  if (turning) ar.goalYaw += turning * TURN_SPEED_DEG * (Math.PI / 180) * Math.min(seconds, 0.1);
}

/* --------------------------------------------------- measurements in 3D */

/*
 * One overlay serves both views. In 3D it shows when "Show measurements" is ticked; in the room view (WebXR)
 * it always shows. model-viewer 4.4.0 hands its default slot to WebXR as the DOM overlay and keeps hotspots
 * moving with the model there (checked in its source: ARRenderer present() / placeInitially()), so the same
 * hotspots and SVG work in AR. Scene Viewer and Quick Look are other apps: they show none of it (see #ar-before).
 */
var sizeBuilt = false;

function onSizeToggle() {
  box.classList.toggle('show-sizes', sizeToggle.checked);
  if (sizeToggle.checked) drawWhenReady(0);
}

/** The viewer registers new hotspots a moment after they are added; keep trying until it has. */
function drawWhenReady(tries) {
  if (drawSizeLines() || tries > 60) return;
  requestAnimationFrame(function () {
    drawWhenReady(tries + 1);
  });
}

var SVG_NS = 'http://www.w3.org/2000/svg';
var LABELS = { 'dim-w': 'width', 'dim-d': 'depth', 'dim-h': 'height' };

function addHotspot(name, position) {
  var label = name.indexOf('dim-') === 0;
  var el = document.createElement(label ? 'div' : 'span');
  el.slot = 'hotspot-' + name;
  el.className = label ? 'dim' : 'dot';
  el.dataset.position = position.join(' ');
  el.dataset.normal = '0 1 0';
  if (name === 'dim-c') {
    el.className = 'dim dim--clearance';
    var text = box.querySelector('[data-clearance-label]');
    if (text) el.appendChild(text.cloneNode(true)).hidden = false;
  } else if (label) {
    var value = document.createElement('b');
    value.textContent = String(data.dims[LABELS[name]]);
    el.appendChild(value);
    var units = box.querySelector('[data-units]');
    if (units) el.appendChild(units.cloneNode(true)).hidden = false;
  }
  viewer.appendChild(el);
}

function svgChild(svg, tag, className) {
  var el = document.createElementNS(SVG_NS, tag);
  if (className) el.setAttribute('class', className);
  svg.appendChild(el);
  return el;
}

/**
 * Three measured edges of the model's outer box, meeting at the front-right bottom corner
 * (width along the front, depth along the side, height up the corner); for floor products also
 * the footprint and, for things people sit on or open, a free-space band in front (arview.js).
 * The numbers are the seller's measurements; the build already checked the model against them.
 */
function buildSizes() {
  if (sizeBuilt) return;
  sizeBuilt = true;
  var floor = data.placement !== 'wall';
  var clearance = needsClearance(data.category, data.placement) ? CLEARANCE_CM / 100 : 0;
  var points = overlayPoints(viewer.getBoundingBoxCenter(), viewer.getDimensions(), { footprint: floor, clearanceM: clearance });
  for (var name in points) addHotspot(name, points[name]);

  var svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'dim-lines');
  svg.setAttribute('aria-hidden', 'true');
  // Drawn first = underneath: the band, then the footprint, then the measured edges.
  if (clearance) svgChild(svg, 'polygon', 'clearance');
  if (floor) svgChild(svg, 'polygon', 'footprint');
  for (var i = 0; i < SHAPES.lines.length; i++) svgChild(svg, 'line');
  viewer.appendChild(svg);
  viewer.addEventListener('camera-change', drawSizeLines);
  window.addEventListener('resize', drawSizeLines);
}

/** Where a hotspot is on screen, or null when it is not known yet or is behind the camera (in AR). */
function screenPoint(name) {
  var spot = viewer.queryHotspot('hotspot-' + name);
  if (!spot || spot.canvasPosition.z > 1) return null;
  return spot.canvasPosition;
}

function drawPolygon(el, names) {
  if (!el) return true;
  var coords = [];
  for (var i = 0; i < names.length; i++) {
    var p = screenPoint(names[i]);
    if (!p) {
      el.setAttribute('visibility', 'hidden');
      return false;
    }
    coords.push(p.x + ',' + p.y);
  }
  el.setAttribute('points', coords.join(' '));
  el.setAttribute('visibility', 'visible');
  return true;
}

/** Returns true once everything could be drawn. Runs on every camera change, which in AR is every frame. */
function drawSizeLines() {
  if (!sizeBuilt) return false;
  var ok = true;
  var lines = viewer.querySelectorAll('.dim-lines line');
  for (var i = 0; i < SHAPES.lines.length; i++) {
    var from = screenPoint(SHAPES.lines[i][0]);
    var to = screenPoint(SHAPES.lines[i][1]);
    lines[i].setAttribute('visibility', from && to ? 'visible' : 'hidden');
    if (!from || !to) {
      ok = false;
      continue;
    }
    lines[i].setAttribute('x1', from.x);
    lines[i].setAttribute('y1', from.y);
    lines[i].setAttribute('x2', to.x);
    lines[i].setAttribute('y2', to.y);
  }
  ok = drawPolygon(viewer.querySelector('.dim-lines .clearance'), SHAPES.clearance) && ok;
  ok = drawPolygon(viewer.querySelector('.dim-lines .footprint'), SHAPES.footprint) && ok;
  return ok;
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
