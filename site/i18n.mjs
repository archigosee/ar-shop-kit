/**
 * Every sentence a customer can read, in English and Amharic.
 *
 * The Amharic was written by Claude, not by a native speaker.
 * Have someone in Addis who sells to these customers read it before customers do,
 * and fix the wording here - this file is the only place it lives.
 *
 * Pages carry both languages; CSS shows the one the visitor picked.
 */
import { html, raw } from '../tools/lib/html.mjs';
import { fillSlots } from './assets/arview.js';

export const STRINGS = {
  // ---- shared
  langOther: { en: 'አማርኛ', am: 'English' }, // the button shows the language you can switch TO
  allProducts: { en: 'All products', am: 'ሁሉም ዕቃዎች' },
  poweredBy: { en: '3D and AR by', am: '3D እና AR በ' },
  demoBanner: { en: 'Demo shop: prices are invented.', am: 'የናሙና ሱቅ፦ ዋጋዎቹ እውነተኛ አይደሉም።' },
  // ---- product page
  viewInRoom: { en: 'View in your room', am: 'በቤትዎ ውስጥ ይመልከቱ' },
  show3d: { en: 'Show in 3D', am: 'በ3D አሳይ' },
  loading: { en: 'Loading…', am: 'በመጫን ላይ…' },
  realSize: { en: 'Shown at its real size.', am: 'በትክክለኛ መጠኑ ይታያል።' },
  arHow: {
    en: 'Point the camera at the floor and move the phone slowly.',
    am: 'ካሜራውን ወደ ወለሉ ያዙሩና ስልክዎን በቀስታ ያንቀሳቅሱ።',
  },
  arHowWall: {
    en: 'Point the camera at a wall and move the phone slowly.',
    am: 'ካሜራውን ወደ ግድግዳው ያዙሩና ስልክዎን በቀስታ ያንቀሳቅሱ።',
  },
  // Room view (AR) overlay; {w} {d} {h} {n} are filled at build time with tf().
  arRealSize: {
    en: 'Real size: {w} × {d} × {h} cm. You cannot resize it.',
    am: 'እውነተኛ መጠን፦ {w} × {d} × {h} ሴ.ሜ። መጠኑን መቀየር አይቻልም።',
  },
  arWallHint: {
    en: 'Push the back against the wall. If the ends pass the corner or a door, it will not fit.',
    am: 'ጀርባውን ከግድግዳው ጋር ያስጠጉ። ጫፎቹ ከማዕዘኑ ወይም ከበሩ ካለፉ አይገጥምም።',
  },
  arScreenshot: {
    en: 'Take a screenshot to send to your family or the shop.',
    am: 'ለቤተሰብዎ ወይም ለሱቁ ለመላክ ስክሪንሾት ያንሱ።',
  },
  arClearance: { en: '{n} cm free in front', am: 'ከፊቱ {n} ሴ.ሜ ነጻ ቦታ' },
  arHideSizes: { en: 'Hide measurements', am: 'ልኬቶቹን ደብቅ' },
  arShowSizes: { en: 'Show measurements', am: 'ልኬቶቹን አሳይ' },
  arMove: { en: 'Move', am: 'አንቀሳቅስ' },
  arTurnLeft: { en: 'Turn left', am: 'ወደ ግራ አዙር' },
  arTurnRight: { en: 'Turn right', am: 'ወደ ቀኝ አዙር' },
  rotateHint: { en: 'Drag to turn. Pinch to zoom.', am: 'ለማዞር ይጎትቱ። ለማጉላት በሁለት ጣት ይለጥጡ።' },
  size: { en: 'Size', am: 'ልኬት' },
  width: { en: 'Width', am: 'ወርድ' },
  depth: { en: 'Depth', am: 'ጥልቀት' },
  height: { en: 'Height', am: 'ቁመት' },
  cm: { en: 'cm', am: 'ሴ.ሜ' },
  showSizes: { en: 'Show measurements on the model', am: 'ልኬቶቹን በሞዴሉ ላይ አሳይ' },
  // ---- product page: "Will it fit?" (site/assets/fit.js does the sums; nothing typed is stored or sent)
  fitTitle: { en: 'Will it fit? Check your space', am: 'ቦታው ይበቃዋል? ይለኩና ያረጋግጡ' },
  fitHow: {
    en: 'Measure the space where it will go: the width along the wall, the depth out from the wall, and the height if it goes under a window or a shelf.',
    am: 'ዕቃው የሚቀመጥበትን ቦታ ይለኩ፦ ወርዱን በግድግዳው ርዝመት፣ ጥልቀቱን ከግድግዳው ወደ ውጭ፣ ከመስኮት ወይም ከመደርደሪያ ሥር የሚቀመጥ ከሆነ ደግሞ ቁመቱን።',
  },
  fitHowWall: {
    en: 'Measure the free part of the wall: its width and its height.',
    am: 'ባዶውን የግድግዳ ክፍል ይለኩ፦ ወርዱንና ቁመቱን።',
  },
  fitHowFlat: {
    en: 'Measure the floor where it will lie: its width and its depth.',
    am: 'ዕቃው የሚነጠፍበትን ወለል ይለኩ፦ ወርዱንና ጥልቀቱን።',
  },
  fitTools: {
    en: 'Use a tape measure, or the phone’s own measuring app: Measure on an iPhone, Quick Measure (in the AR Zone app) on Samsung Galaxy phones that have it.',
    am: 'በሜትር (ቴፕ) ይለኩ፣ ወይም የስልክዎን የመለኪያ መተግበሪያ ይጠቀሙ፦ በiPhone ላይ Measure፣ በአንዳንድ Samsung Galaxy ስልኮች ላይ ደግሞ Quick Measure (በAR Zone ውስጥ)።',
  },
  fitArToo: {
    en: '“View in your room” also shows the product at its real size, so you can see it in the space itself.',
    am: '«በቤትዎ ውስጥ ይመልከቱ» ዕቃውን በትክክለኛ መጠኑ ስለሚያሳይ፣ በቦታው ላይ ራሱ ማየት ይችላሉ።',
  },
  fitSpaceWidth: { en: 'Space width', am: 'የቦታው ወርድ' },
  fitSpaceDepth: { en: 'Space depth', am: 'የቦታው ጥልቀት' },
  fitSpaceHeight: { en: 'Space height', am: 'የቦታው ቁመት' },
  fitCheck: { en: 'Check', am: 'አረጋግጥ' },
  fitEmpty: { en: 'Type at least one measurement, in centimetres.', am: 'ቢያንስ አንድ ልኬት በሴንቲ ሜትር ያስገቡ።' },
  fitYes: { en: 'It fits.', am: 'ይበቃዋል።' },
  fitTight: {
    en: 'It fits, but only just. Measure again carefully before you buy.',
    am: 'ይበቃዋል፣ ግን በጭንቅ ነው። ከመግዛትዎ በፊት በጥንቃቄ እንደገና ይለኩ።',
  },
  fitTurned: { en: 'It fits if you turn it sideways.', am: 'ወደ ጎን ቢያዞሩት ይበቃዋል።' },
  fitNo: { en: 'It does not fit this space.', am: 'በዚህ ቦታ አይበቃም።' },
  // {n} is a number the page fills in.
  fitRowSpare: { en: '{n} cm to spare', am: '{n} ሴ.ሜ ይተርፋል' },
  fitRowTight: { en: 'only {n} cm to spare', am: 'የሚተርፈው {n} ሴ.ሜ ብቻ ነው' },
  fitRowOver: { en: '{n} cm too big', am: 'በ{n} ሴ.ሜ ይበልጣል' },
  fitWalk: {
    en: 'Also leave room to walk past it and to open its doors and drawers.',
    am: 'ለማለፊያ እንዲሁም በሮቹንና መሳቢያዎቹን ለመክፈቻ የሚሆን ቦታም ይተዉ።',
  },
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
    en: 'To see it in your room, open this page in Chrome.',
    am: 'በቤትዎ ውስጥ ለማየት ይህን ገጽ በChrome ይክፈቱ።',
  },
  inAppAndroidMenu: {
    en: 'If the button does nothing: tap ⋮ at the top, then "Open in Chrome" or "Open in browser".',
    am: 'ቁልፉ ካልሠራ፦ ከላይ ያለውን ⋮ ተጭነው "Open in Chrome" ወይም "Open in browser" ይምረጡ።',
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
  // Shops whose products cannot be placed in a room yet (stages 3 and 4 add their own views).
  catalogueIntro_clothing: {
    en: 'Tap a product to see it and check the size.',
    am: 'ዕቃውን ለማየትና መጠኑን ለማረጋገጥ ይንኩት።',
  },
  catalogueIntro_eyewear: {
    en: 'Tap a product to see it in 3D and check the size.',
    am: 'ዕቃውን በ3D ለማየትና መጠኑን ለማረጋገጥ ይንኩት።',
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
  // ---- kinds of shop (data/shops/<id>.json "vertical")
  v_furniture: { en: 'Furniture', am: 'የቤት ዕቃ' },
  v_appliances: { en: 'Home appliances', am: 'የቤት መገልገያ ዕቃዎች' },
  v_decor: { en: 'Home decor', am: 'የቤት ማስጌጫ' },
  v_crafts: { en: 'Handicrafts', am: 'የእጅ ሥራ' },
  v_clothing: { en: 'Clothing', am: 'አልባሳት' },
  v_eyewear: { en: 'Eyewear and accessories', am: 'መነጽርና ጌጣጌጥ' },
  v_other: { en: 'Other', am: 'ሌላ' },
  // ---- categories (tools/lib/data.mjs CATEGORIES_BY_VERTICAL)
  cat_sofa: { en: 'Sofa', am: 'ሶፋ' },
  cat_chair: { en: 'Chair', am: 'ወንበር' },
  cat_table: { en: 'Table', am: 'ጠረጴዛ' },
  cat_bed: { en: 'Bed', am: 'አልጋ' },
  cat_wardrobe: { en: 'Wardrobe', am: 'ቁም ሳጥን' },
  cat_shelf: { en: 'Shelf', am: 'መደርደሪያ' },
  'cat_tv-stand': { en: 'TV stand', am: 'የቲቪ ማስቀመጫ' },
  cat_cabinet: { en: 'Cabinet', am: 'ካቢኔ' },
  cat_fridge: { en: 'Fridge', am: 'ፍሪጅ' },
  'cat_washing-machine': { en: 'Washing machine', am: 'የልብስ ማጠቢያ ማሽን' },
  cat_tv: { en: 'TV', am: 'ቴሌቪዥን' },
  cat_stove: { en: 'Stove', am: 'ምድጃ' },
  cat_oven: { en: 'Oven', am: 'ኦቭን' },
  cat_microwave: { en: 'Microwave', am: 'ማይክሮዌቭ' },
  cat_speaker: { en: 'Speaker', am: 'ድምፅ ማጉያ' },
  'cat_water-dispenser': { en: 'Water dispenser', am: 'የውሃ ማከፋፈያ' },
  cat_lamp: { en: 'Lamp', am: 'መብራት' },
  cat_mirror: { en: 'Mirror', am: 'መስታወት' },
  'cat_wall-art': { en: 'Wall art', am: 'የግድግዳ ሥዕል' },
  cat_clock: { en: 'Clock', am: 'ሰዓት' },
  cat_rug: { en: 'Rug', am: 'ምንጣፍ' },
  cat_curtain: { en: 'Curtain', am: 'መጋረጃ' },
  cat_vase: { en: 'Vase', am: 'የአበባ ማስቀመጫ' },
  cat_plant: { en: 'Plant', am: 'ተክል' },
  cat_mesob: { en: 'Mesob', am: 'መሶብ' },
  cat_jebena: { en: 'Jebena', am: 'ጀበና' },
  cat_basket: { en: 'Basket', am: 'ቅርጫት' },
  cat_pottery: { en: 'Pottery', am: 'የሸክላ ዕቃ' },
  cat_mitad: { en: 'Mitad', am: 'ምጣድ' },
  'cat_woven-art': { en: 'Woven art', am: 'የሽመና ሥራ' },
  cat_dress: { en: 'Dress', am: 'ቀሚስ' },
  'cat_habesha-kemis': { en: 'Habesha kemis', am: 'የሀበሻ ቀሚስ' },
  cat_netela: { en: 'Netela', am: 'ነጠላ' },
  cat_shirt: { en: 'Shirt', am: 'ሸሚዝ' },
  cat_trousers: { en: 'Trousers', am: 'ሱሪ' },
  cat_jacket: { en: 'Jacket', am: 'ጃኬት' },
  cat_scarf: { en: 'Scarf', am: 'ሻርፕ' },
  cat_sunglasses: { en: 'Sunglasses', am: 'የፀሐይ መነጽር' },
  cat_glasses: { en: 'Glasses', am: 'መነጽር' },
  cat_hat: { en: 'Hat', am: 'ኮፍያ' },
  cat_earrings: { en: 'Earrings', am: 'የጆሮ ጌጥ' },
  cat_decor: { en: 'Decor', am: 'ማስጌጫ' },
  cat_other: { en: 'Other', am: 'ሌላ' },
  // ---- home page (for shop owners of every kind; furniture is the first example)
  homeTitle: {
    en: 'Let customers see your products in their own home, at real size',
    am: 'ደንበኞችዎ ዕቃዎችዎን በራሳቸው ቤት ውስጥ በትክክለኛ መጠናቸው እንዲያዩ ያድርጉ',
  },
  homeLead: {
    en: 'Sofas, fridges, wall art, rugs: send photos and measurements, and get back a link and a QR code. Your customer taps it and sees the piece in their room, at real size. No app to install.',
    am: 'ሶፋ፣ ፍሪጅ፣ የግድግዳ ሥዕል፣ ምንጣፍ፦ ፎቶና ልኬት ይላኩ፤ ሊንክና QR ኮድ ይቀበሉ። ደንበኛዎ ሊንኩን ሲነካ ዕቃውን በትክክለኛ መጠኑ በራሱ ክፍል ውስጥ ያየዋል። አፕ መጫን አያስፈልግም።',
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
  homeDemos: { en: 'Demo catalogues', am: 'የናሙና ካታሎጎች' },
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

/** Like t(), for a sentence with a {n} slot: the slot becomes an empty <b data-n> that page scripts fill in. */
export function tn(key) {
  const entry = STRINGS[key];
  if (!entry) throw new Error(`Missing text "${key}" in site/i18n.mjs`);
  const slot = (text) => {
    const [before, after = ''] = text.split('{n}');
    return html`${before}<b class="num" data-n></b>${after}`;
  };
  return html`<span lang="en" data-l="en">${slot(entry.en)}</span><span lang="am" data-l="am">${slot(entry.am)}</span>`;
}

/** Like t(), with {name} slots filled at build time (numbers known when the page is built). */
export function tf(key, values) {
  const entry = STRINGS[key];
  if (!entry) throw new Error(`Missing text "${key}" in site/i18n.mjs`);
  return html`<span lang="en" data-l="en">${fillSlots(entry.en, values)}</span><span lang="am" data-l="am">${fillSlots(entry.am, values)}</span>`;
}

/** The catalogue intro for a kind of shop: room AR for most, a plainer promise where room AR does not fit. */
export function catalogueIntroKey(vertical) {
  return STRINGS[`catalogueIntro_${vertical}`] ? `catalogueIntro_${vertical}` : 'catalogueIntro';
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
