import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arNotice, isChromeBrowser } from '../site/assets/notice.js';
import { STRINGS } from '../site/i18n.mjs';

const chromeBrands = { brands: [{ brand: 'Chromium', version: '157' }, { brand: 'Google Chrome', version: '157' }, { brand: 'Not=A?Brand', version: '24' }] };
const webviewBrands = { brands: [{ brand: 'Chromium', version: '157' }, { brand: 'Android WebView', version: '157' }] };

const android = (s) => arNotice({ android: true, ios: false, inApp: '', isChrome: false, canActivateAR: false, ...s });
const ios = (s) => arNotice({ android: false, ios: true, inApp: '', isChrome: false, canActivateAR: false, ...s });
const laptop = (s) => arNotice({ android: false, ios: false, inApp: '', isChrome: true, canActivateAR: false, ...s });

test('notice: Chrome is recognised only by its client-hint brand, never assumed', () => {
  assert.equal(isChromeBrowser(chromeBrands), true);
  assert.equal(isChromeBrowser(webviewBrands), false);
  assert.equal(isChromeBrowser({ brands: [{ brand: 'Google Chrome' }, { brand: 'Android WebView' }] }), false, 'WebView wins');
  assert.equal(isChromeBrowser({ brands: [{ brand: 'Chromium' }, { brand: 'Microsoft Edge' }] }), false);
  assert.equal(isChromeBrowser(undefined), false, 'no client hints = cannot be sure');
  assert.equal(isChromeBrowser({}), false);
});

test('notice: the Telegram bug (Android, hidden in-app browser, no AR) gets the Chrome button', () => {
  // The real case: no TelegramWebview object, no "; wv)", so inApp was ''. Not Chrome, so not "noAr".
  assert.equal(android({ inApp: '', isChrome: false }), 'inAppAndroid');
  assert.equal(android({ inApp: 'telegram', isChrome: false }), 'inAppAndroid');
  assert.equal(android({ inApp: 'webview', isChrome: true }), 'inAppAndroid', 'a detected in-app browser always gets the button');
});

test('notice: "this phone cannot" only in Chrome itself', () => {
  assert.equal(android({ isChrome: true }), 'noAr');
  assert.equal(android({ isChrome: true, failed: true }), 'arFailed');
  assert.equal(android({ isChrome: false, failed: true }), 'inAppAndroid');
  assert.equal(android({ isChrome: false, canActivateAR: true, failed: true }), 'inAppAndroid');
});

test('notice: no message while AR works', () => {
  assert.equal(android({ isChrome: true, canActivateAR: true }), '');
  assert.equal(android({ isChrome: false, canActivateAR: true }), '');
  assert.equal(ios({ canActivateAR: true }), '');
  assert.equal(laptop({}), '', 'the QR block explains on a laptop');
});

test('notice: iPhone and laptop', () => {
  assert.equal(ios({ inApp: 'telegram' }), 'inAppIos');
  assert.equal(ios({ inApp: '' }), 'noAr');
  assert.equal(ios({ inApp: '', canActivateAR: true, failed: true }), 'arFailed');
  assert.equal(ios({ inApp: 'instagram', failed: true }), 'inAppIos');
  assert.equal(laptop({ failed: true }), 'arFailed');
});

test('notice: every message it can return exists in both languages', () => {
  for (const key of ['noAr', 'arFailed', 'inAppAndroid', 'inAppAndroidMenu', 'inAppIos', 'openInChrome']) {
    assert.ok(STRINGS[key] && STRINGS[key].en && STRINGS[key].am, key);
  }
});
