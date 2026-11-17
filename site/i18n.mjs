/**
 * Every sentence a customer can read, in English and Amharic.
 *
 * The Amharic was written by Claude, not by a native speaker.
 * Have someone who sells furniture in Addis read it before customers do,
 * and fix the wording here - this file is the only place it lives.
 *
 * Pages carry both languages; CSS shows the one the visitor picked.
 */
import { html, raw } from '../tools/lib/html.mjs';

export const STRINGS = {
  // ---- shared
  langOther: { en: 'አማርኛ', am: 'English' }, // the button shows the language you can switch TO
  allProducts: { en: 'All products', am: 'ሁሉም ዕቃዎች' },
  poweredBy: { en: '3D and AR by', am: '3D እና AR በ' },
  // ---- product page
  viewInRoom: { en: 'View in your room', am: 'በቤትዎ ውስጥ ይመልከቱ' },
  show3d: { en: 'Show in 3D', am: 'በ3D አሳይ' },
  loading: { en: 'Loading…', am: 'በመጫን ላይ…' },
  realSize: { en: 'Shown at its real size.', am: 'በትክክለኛ መጠኑ ይታያል።' },
  arHow: {
    en: 'Point the camera at the floor and move the phone slowly.',
    am: 'ካሜራውን ወደ ወለሉ ያዙሩና ስልክዎን በቀስታ ያንቀሳቅሱ።',
  },
  rotateHint: { en: 'Drag to turn. Pinch to zoom.', am: 'ለማዞር ይጎትቱ። ለማጉላት በሁለት ጣት ይለጥጡ።' },
  size: { en: 'Size', am: 'ልኬት' },
  width: { en: 'Width', am: 'ወርድ' },
  depth: { en: 'Depth', am: 'ጥልቀት' },
  height: { en: 'Height', am: 'ቁመት' },
  cm: { en: 'cm', am: 'ሴ.ሜ' },
  showSizes: { en: 'Show measurements on the model', am: 'ልኬቶቹን በሞዴሉ ላይ አሳይ' },
  price: { en: 'Price', am: 'ዋጋ' },
  birr: { en: 'Birr', am: 'ብር' },
  askTelegram: { en: 'Ask the seller on Telegram', am: 'ሻጩን በቴሌግራም ይጠይቁ' },
  callShop: { en: 'Call the shop', am: 'ወደ ሱቁ ይደውሉ' },
  askAbout: { en: 'Hello, I would like to ask about this product:', am: 'ሰላም፣ ስለዚህ ዕቃ መጠየቅ ፈልጌ ነበር፦' },
  noAr: {
    en: 'This phone cannot place the product in your room. You can still turn it around here and check the size.',
    am: 'ይህ ስልክ ዕቃውን በቤትዎ ውስጥ ማሳየት አይችልም። እዚሁ እያዞሩ ማየትና ልኬቱን ማረጋገጥ ይችላሉ።',
  },
  arFailed: {
    en: 'The room view did not open on this phone. You can still turn the product around here and check the size.',
    am: 'በዚህ ስልክ ላይ የክፍል እይታው አልተከፈተም። እዚሁ እያዞሩ ማየትና ልኬቱን ማረጋገጥ ይችላሉ።',
  },
  inAppAndroid: {
    en: 'To see it in your room, open this page in Chrome: tap ⋮ at the top, then "Open in Chrome".',
    am: 'በቤትዎ ውስጥ ለማየት ይህን ገጽ በChrome ይክፈቱ፦ ከላይ ያለውን ⋮ ተጭነው "Open in Chrome" ይምረጡ።',
  },
  inAppIos: {
    en: 'To see it in your room, open this page in Safari: tap the Safari (compass) icon, or ••• then "Open in Safari".',
    am: 'በቤትዎ ውስጥ ለማየት ይህን ገጽ በSafari ይክፈቱ፦ የSafari (ኮምፓስ) ምልክቱን ወይም ••• ተጭነው "Open in Safari" ይምረጡ።',
  },
  openInChrome: { en: 'Open in Chrome', am: 'በChrome ክፈት' },
  loadFailed: {
    en: 'The 3D model did not load. Check your connection and try again.',
    am: '3D ሞዴሉ አልተጫነም። ኢንተርኔትዎን አረጋግጠው እንደገና ይሞክሩ።',
  },
  tryAgain: { en: 'Try again', am: 'እንደገና ይሞክሩ' },
  no3d: {
    en: 'This phone cannot show 3D. The picture and the measurements are still correct.',
    am: 'ይህ ስልክ 3D ማሳየት አይችልም። ምስሉና ልኬቶቹ ግን ትክክል ናቸው።',
  },
  unavailable: { en: 'This product is no longer available.', am: 'ይህ ዕቃ አሁን የለም።' },
  seeShop: { en: 'See all products from this shop', am: 'የዚህን ሱቅ ሁሉንም ዕቃዎች ይመልከቱ' },
  modelCredit: { en: '3D model:', am: '3D ሞዴል፦' },
  // ---- catalogue
  catalogueIntro: {
    en: 'Tap a product to see it in 3D and place it in your room.',
    am: 'ዕቃውን በ3D ለማየትና በቤትዎ ውስጥ ለማስቀመጥ ይንኩት።',
  },
  products: { en: 'products', am: 'ዕቃዎች' },
  noProducts: { en: 'No products yet.', am: 'እስካሁን ምንም ዕቃ የለም።' },
  // ---- price tags
  scanCta: { en: 'Scan to see it in your home', am: 'በቤትዎ ውስጥ ለማየት ስካን ያድርጉ' },
  tagsTitle: { en: 'Price tags with QR codes', am: 'QR ኮድ ያላቸው የዋጋ መለያዎች' },
  tagsHelp: {
    en: 'Print this page (A4). Cut along the lines and put each tag on its product.',
    am: 'ይህን ገጽ በA4 ያትሙ። በመስመሮቹ ቆርጠው እያንዳንዱን መለያ በዕቃው ላይ ያድርጉ።',
  },
  print: { en: 'Print', am: 'አትም' },
  // ---- categories
  cat_sofa: { en: 'Sofa', am: 'ሶፋ' },
  cat_chair: { en: 'Chair', am: 'ወንበር' },
  cat_table: { en: 'Table', am: 'ጠረጴዛ' },
  cat_bed: { en: 'Bed', am: 'አልጋ' },
  cat_wardrobe: { en: 'Wardrobe', am: 'ቁም ሳጥን' },
  cat_shelf: { en: 'Shelf', am: 'መደርደሪያ' },
  'cat_tv-stand': { en: 'TV stand', am: 'የቲቪ ማስቀመጫ' },
  cat_lamp: { en: 'Lamp', am: 'መብራት' },
  cat_decor: { en: 'Decor', am: 'ማስጌጫ' },
  cat_other: { en: 'Other', am: 'ሌላ' },
  // ---- home page (for shop owners)
  homeTitle: {
    en: 'Let customers see your furniture in their own home',
    am: 'ደንበኞችዎ ፈርኒቸርዎን በራሳቸው ቤት ውስጥ እንዲያዩት ያድርጉ',
  },
  homeLead: {
    en: 'Send photos and measurements. Get back a link and a QR code. Your customer taps it and sees the piece in their room, at real size. No app to install.',
    am: 'ፎቶና ልኬት ይላኩ። ሊንክና QR ኮድ ይቀበሉ። ደንበኛዎ ሊንኩን ሲነካ ዕቃውን በትክክለኛ መጠኑ በራሱ ክፍል ውስጥ ያየዋል። አፕ መጫን አያስፈልግም።',
  },
  homeWhy: { en: 'What it does for your shop', am: 'ለሱቅዎ የሚሰጠው ጥቅም' },
  homeWhy1: {
    en: 'Fewer customers who leave to "measure at home" and do not come back.',
    am: '"ቤት ለክቼ እመለሳለሁ" ብለው የማይመለሱ ደንበኞች ይቀንሳሉ።',
  },
  homeWhy2: { en: 'Fewer disputes after delivery.', am: 'ከርክክብ በኋላ የሚነሱ ቅሬታዎች ይቀንሳሉ።' },
  homeWhy3: { en: 'Show more products than your floor can hold.', am: 'ሾውሩምዎ ከሚይዘው በላይ ዕቃ ያሳዩ።' },
  homeHow: { en: 'How it works', am: 'እንዴት ይሠራል' },
  homeHow1: { en: 'You send photos and the width, depth and height.', am: 'ፎቶዎችንና ወርድ፣ ጥልቀትና ቁመቱን ይልካሉ።' },
  homeHow2: { en: 'We build a 3D model that is true to size.', am: 'በትክክለኛ መጠን የ3D ሞዴል እንሠራለን።' },
  homeHow3: {
    en: 'You post the link on Telegram and put the QR code on the price tag.',
    am: 'ሊንኩን በቴሌግራም ይለጥፋሉ፤ QR ኮዱን በዋጋ መለያው ላይ ያደርጋሉ።',
  },
  homeHow4: {
    en: 'Each month you get a report: how many people opened each product, and how many placed it in their room.',
    am: 'በየወሩ ሪፖርት ይደርስዎታል፦ እያንዳንዱን ዕቃ ስንት ሰው እንደከፈተውና ስንቱ በክፍሉ ውስጥ እንዳስቀመጠው።',
  },
  homeDemo: { en: 'See the demo catalogue', am: 'የናሙና ካታሎጉን ይመልከቱ' },
  homeContact: { en: 'Talk to us on Telegram', am: 'በቴሌግራም ያነጋግሩን' },
  // ---- not found
  notFound: { en: 'This page does not exist.', am: 'ይህ ገጽ የለም።' },
  notFoundHelp: {
    en: 'The link may be mistyped. Scan the QR code again, or ask the shop for the link.',
    am: 'ሊንኩ በስህተት ተጽፎ ሊሆን ይችላል። QR ኮዱን እንደገና ስካን ያድርጉ ወይም ሱቁን ሊንኩን ይጠይቁ።',
  },
};

/**
 * The monthly report a shop owner receives (one language per file, chosen with --lang).
 * {curly} words are filled in by tools/lib/report.mjs.
 */
export const REPORT = {
  title: { en: 'Monthly report', am: 'ወርሃዊ ሪፖርት' },
  months: {
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    am: ['ጃንዋሪ', 'ፌብሩዋሪ', 'ማርች', 'ኤፕሪል', 'ሜይ', 'ጁን', 'ጁላይ', 'ኦገስት', 'ሴፕቴምበር', 'ኦክቶበር', 'ኖቬምበር', 'ዲሴምበር'],
  },
  lead: {
    en: '{visitors} people opened your products. {ar} of them opened the room view.',
    am: '{visitors} ሰዎች ዕቃዎችዎን ከፍተዋል። ከእነዚህ ውስጥ {ar} የክፍል እይታውን ከፍተዋል።',
  },
  empty: { en: 'No visits were recorded in this period.', am: 'በዚህ ጊዜ ውስጥ ምንም ጉብኝት አልተመዘገበም።' },
  kpiVisitors: { en: 'People who opened your products', am: 'ዕቃዎችዎን የከፈቱ ሰዎች' },
  kpi3d: { en: 'Looked at a product in 3D', am: 'ዕቃን በ3D የተመለከቱ' },
  kpiAr: { en: 'Opened the room view', am: 'የክፍል እይታውን የከፈቱ' },
  kpiContact: { en: 'Tapped to contact you', am: 'እርስዎን ለማግኘት የነኩ' },
  ofVisitors: { en: '{p}% of visitors', am: 'ከጎብኚዎች {p}%' },
  up: { en: '{n} more than in {month}', am: 'ከ{month} በ{n} ጨምሯል' },
  down: { en: '{n} fewer than in {month}', am: 'ከ{month} በ{n} ቀንሷል' },
  same: { en: 'Same as in {month}', am: 'ከ{month} ጋር እኩል' },
  products: { en: 'Each product', am: 'እያንዳንዱ ዕቃ' },
  colProduct: { en: 'Product', am: 'ዕቃ' },
  colPeople: { en: 'People', am: 'ሰዎች' },
  col3d: { en: '3D', am: '3D' },
  colAr: { en: 'Room view', am: 'የክፍል እይታ' },
  colContact: { en: 'Contact', am: 'ግንኙነት' },
  notOpened: { en: 'Not opened this month', am: 'በዚህ ወር አልተከፈተም' },
  catalogue: { en: 'People who opened your catalogue page: {n}', am: 'የካታሎግ ገጽዎን የከፈቱ ሰዎች፦ {n}' },
  sources: { en: 'Where they came from', am: 'ከየት መጡ' },
  srcQr: { en: 'QR code on a price tag', am: 'በዋጋ መለያ ላይ ያለ QR ኮድ' },
  srcTg: { en: 'Telegram', am: 'ቴሌግራም' },
  srcShowroom: { en: 'Your showroom screen', am: 'የሾውሩምዎ ስክሪን' },
  srcOther: { en: 'Other links', am: 'ሌሎች ሊንኮች' },
  daily: { en: 'People per day', am: 'በየቀኑ የከፈቱ ሰዎች' },
  asTable: { en: 'Show as a table', am: 'በሠንጠረዥ አሳይ' },
  day: { en: 'Day', am: 'ቀን' },
  people: { en: 'people', am: 'ሰዎች' },
  phones: { en: 'Phones that offered the room view', am: 'የክፍል እይታን ያቀረቡ ስልኮች' },
  phonesLine: {
    en: '{a} of the {b} phones we could check ({p}%). On the others, customers still see the product in 3D with its measurements.',
    am: 'ልናረጋግጥ ከቻልናቸው {b} ስልኮች ውስጥ {a} ({p}%)። በሌሎቹ ስልኮች ደንበኞች ዕቃውን በ3D ከልኬቱ ጋር ያዩታል።',
  },
  notes: { en: 'How to read these numbers', am: 'እነዚህን ቁጥሮች እንዴት እንደሚያነቡ' },
  note1: {
    en: 'A "person" is one visit from one phone. A customer who opens a link on two different days counts twice.',
    am: '"ሰው" ማለት ከአንድ ስልክ የተደረገ አንድ ጉብኝት ነው። አንድ ደንበኛ ሊንኩን በሁለት የተለያዩ ቀናት ከከፈተ ሁለት ጊዜ ይቆጠራል።',
  },
  note2: {
    en: '"Opened the room view" means the phone started its AR viewer. We cannot see what the customer did inside it.',
    am: '"የክፍል እይታውን የከፈቱ" ማለት ስልኩ የAR ማሳያውን ጀመረ ማለት ነው። ደንበኛው በውስጡ ያደረገውን ማየት አንችልም።',
  },
  note3: { en: 'No names, phone numbers or locations are collected.', am: 'ስም፣ ስልክ ቁጥር ወይም አድራሻ አይሰበሰብም።' },
  footer: { en: 'Prepared by {brand} on {date}.', am: 'በ{brand} የተዘጋጀ፣ {date}።' },
};

/** Both languages as HTML; CSS hides the one that is not selected. */
export function t(key) {
  const entry = STRINGS[key];
  if (!entry) throw new Error(`Missing text "${key}" in site/i18n.mjs`);
  return html`<span lang="en" data-l="en">${entry.en}</span><span lang="am" data-l="am">${entry.am}</span>`;
}

/** Shop- or product-provided text ({en, am}); a missing language falls back to the other. */
export function tx(value) {
  const en = typeof value === 'string' ? value : value?.en || value?.am || '';
  const am = typeof value === 'string' ? value : value?.am || value?.en || '';
  if (en === am) return html`${en}`;
  return html`<span lang="en" data-l="en">${en}</span><span lang="am" data-l="am">${am}</span>`;
}

/** One language only, for places that cannot hold markup (attributes, <title>). */
export function plain(key, lang) {
  const entry = STRINGS[key];
  if (!entry) throw new Error(`Missing text "${key}" in site/i18n.mjs`);
  return entry[lang];
}

export { raw };
