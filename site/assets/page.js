/* Catalogue, price-tag, home and "not found" pages: language switch and one visit log. */
import { initLang, track } from './common.js';

initLang();
if (document.body.dataset.shop) track('open');

var printButtons = document.querySelectorAll('[data-print]');
for (var i = 0; i < printButtons.length; i++) {
  printButtons[i].addEventListener('click', function () {
    window.print();
  });
}
