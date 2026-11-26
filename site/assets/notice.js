/*
 * Which message to show when the room view (AR) is not available or did not open.
 * Pure functions: product.js calls them in the browser, tests/notice.test.mjs calls them in Node.
 *
 * The rule, from a real phone test (Telegram on Android hid its browser so well that we showed
 * "this phone cannot" on a phone whose Chrome does AR): on Android, unless we KNOW this is Chrome
 * itself, offer the one-tap "Open in Chrome" button. Only real Chrome gets "this phone cannot".
 */

/**
 * Is this Chrome itself (not a WebView inside another app)?
 * Evidence used: Chrome's User-Agent Client Hints. Chrome lists the brand "Google Chrome";
 * an Android WebView lists "Android WebView" instead. Without client hints (very old Chrome,
 * or an app that hides them) we cannot be sure, so the answer is false: a wrong "false" only
 * shows an "Open in Chrome" button that still works, while a wrong "true" leaves a customer stuck.
 * @param {{brands?: {brand: string}[]} | null | undefined} uaData navigator.userAgentData
 */
export function isChromeBrowser(uaData) {
  var brands = (uaData && uaData.brands) || [];
  var chrome = false;
  for (var i = 0; i < brands.length; i++) {
    var name = brands[i] && brands[i].brand;
    if (name === 'Android WebView') return false;
    if (name === 'Google Chrome') chrome = true;
  }
  return chrome;
}

/**
 * @param {{android: boolean, ios: boolean, inApp: string, isChrome: boolean, canActivateAR: boolean, failed?: boolean}} s
 *   failed = the AR button was tapped and the AR viewer did not open.
 * @returns {'' | 'noAr' | 'arFailed' | 'inAppAndroid' | 'inAppIos'} '' = no message.
 */
export function arNotice(s) {
  if (s.canActivateAR && !s.failed) return '';
  if (s.android) {
    if (s.inApp || !s.isChrome) return 'inAppAndroid';
    return s.failed ? 'arFailed' : 'noAr';
  }
  if (s.ios) {
    if (s.inApp) return 'inAppIos';
    return s.failed ? 'arFailed' : 'noAr';
  }
  // A laptop: the QR code block already explains how to see it in a room.
  return s.failed ? 'arFailed' : '';
}
