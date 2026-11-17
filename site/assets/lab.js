/* Format lab: load one test version at a time and hand it to the phone's AR app. */
import { device } from './common.js';

var data = JSON.parse(document.getElementById('lab-data').textContent);
var status = document.getElementById('lab-status');
var arButton = document.getElementById('ar-button');
var viewer = null;
var startedAt = 0;
var current = null;

function setup() {
  var Viewer = customElements.get('model-viewer');
  if (Viewer) Viewer.dracoDecoderLocation = data.draco;
  viewer = document.createElement('model-viewer');
  var attrs = {
    ar: '',
    // Skip the browser's own AR (WebXR) on purpose: it draws the model itself and opens every format.
    'ar-modes': 'scene-viewer quick-look',
    'ar-scale': 'fixed',
    'camera-controls': '',
    'camera-orbit': '-25deg 75deg auto',
    'shadow-intensity': '1',
    alt: 'Test model',
  };
  for (var name in attrs) viewer.setAttribute(name, attrs[name]);
  viewer.addEventListener('load', function () {
    status.textContent = current.id + ': loaded on this page in ' + ((Date.now() - startedAt) / 1000).toFixed(1) + ' s. Now open it in AR.';
    status.className = 'status status--ok';
    setTimeout(function () {
      var can = viewer.canActivateAR;
      arButton.hidden = !can;
      document.getElementById('ar-none').hidden = can;
    }, 800);
  });
  viewer.addEventListener('error', function () {
    status.textContent = current.id + ': did not load even on this page.';
    status.className = 'status status--bad';
  });
  document.getElementById('viewer').appendChild(viewer);
  arButton.addEventListener('click', function () {
    viewer.activateAR();
  });
}

function pick(id) {
  for (var i = 0; i < data.variants.length; i++) if (data.variants[i].id === id) current = data.variants[i];
  var buttons = document.querySelectorAll('[data-variant]');
  for (var j = 0; j < buttons.length; j++) buttons[j].setAttribute('aria-pressed', String(buttons[j].dataset.variant === id));
  arButton.hidden = true;
  status.textContent = current.id + ': loading…';
  status.className = 'status';
  startedAt = Date.now();
  viewer.setAttribute('src', current.url + '?title=' + encodeURIComponent('Lab: ' + current.id));
}

if (!device.webgl) {
  status.textContent = 'This browser cannot show 3D at all.';
  status.className = 'status status--bad';
} else {
  import(data.viewerScript).then(function () {
    setup();
    var buttons = document.querySelectorAll('[data-variant]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener('click', function (event) {
        pick(event.currentTarget.dataset.variant);
      });
    }
  });
}
