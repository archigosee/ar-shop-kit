import { html, jsonForScript } from '../../tools/lib/html.mjs';
import { formatBytes } from '../../tools/lib/rules.mjs';
import { layout, topBar } from './layout.mjs';
import { viewerAttributes } from './viewer.mjs';

const both = (en, am) => html`<span lang="en" data-l="en">${en}</span><span lang="am" data-l="am">${am}</span>`;

/**
 * The phone census (Phase 0 of the research plan): open this page on every phone you can
 * borrow. It records what the phone is, whether 3D loads and how fast, and what happened
 * when AR was tried - the page cannot see into the AR app, so the person holding the phone answers.
 * `sample` = { product, files } of the model used for the test.
 */
export function censusPage({ ctx, sample }) {
  const data = sample
    ? {
        viewerScript: ctx.asset('vendor/model-viewer.min.js'),
        draco: ctx.asset('vendor/draco/'),
        viewerAttrs: { ...viewerAttributes(sample.product), reveal: 'auto' },
        model: sample.files.modelUrl,
        bytes: sample.files.bytes,
      }
    : null;

  const content = html`${topBar({ href: '/', label: both('Phone census', 'የስልክ ቆጠራ') })}
<main class="wrap tool">
  <h1>${both('Can this phone show furniture in a room?', 'ይህ ስልክ ዕቃን በክፍል ውስጥ ማሳየት ይችላል?')}</h1>
  <p class="tool__lead">${both('Takes one minute. Nothing personal is saved: only what kind of phone this is and what worked.', 'አንድ ደቂቃ ይወስዳል። የግል መረጃ አይቀመጥም፤ የስልኩ ዓይነትና የሠራው ነገር ብቻ ይመዘገባል።')}</p>

  ${!sample
    ? html`<p class="notice notice--warn">There is no product to test with yet. Add one, then build again.</p>`
    : html`
  <section class="step">
    <h2>1. ${both('This phone', 'ይህ ስልክ')}</h2>
    <dl class="facts" id="facts"></dl>
  </section>

  <section class="step">
    <h2>2. ${both('3D', '3D')}</h2>
    <div class="viewer" id="viewer"></div>
    <p class="status" id="load-wait">${both('Loading the 3D model…', '3D ሞዴሉ በመጫን ላይ…')} <span class="num">(${formatBytes(sample.files.bytes)})</span></p>
    <p class="status status--ok" id="load-ok" hidden>${both('3D works. Loaded in', '3D ይሠራል። የጫነበት ጊዜ፦')} <span class="num" id="load-seconds"></span> s <span class="num">(${formatBytes(sample.files.bytes)})</span></p>
    <p class="status status--bad" id="load-bad" hidden>${both('3D did not load on this phone.', '3D በዚህ ስልክ ላይ አልጫነም።')}</p>
  </section>

  <section class="step">
    <h2>3. ${both('The room view (AR)', 'የክፍል እይታ (AR)')}</h2>
    <p id="ar-wait">${both('Waiting for the 3D model…', '3D ሞዴሉን በመጠበቅ ላይ…')}</p>
    <p id="ar-none" hidden>${both('This browser offers no AR button on this phone.', 'ይህ ብራውዘር በዚህ ስልክ ላይ የAR ቁልፍ አያሳይም።')}</p>
    <button id="ar-button" class="btn btn--primary btn--big" type="button" hidden>${both('Try the room view now', 'የክፍል እይታውን አሁን ይሞክሩ')}</button>
    <div id="ar-question" hidden>
      <p><b>${both('What did you see?', 'ምን አዩ?')}</b></p>
      <div class="answers" role="group">
        <button class="btn" type="button" data-answer="ar" aria-pressed="false">${both('The camera opened and the sofa stood on my floor', 'ካሜራው ተከፍቶ ሶፋው ወለሌ ላይ ቆመ')}</button>
        <button class="btn" type="button" data-answer="3d-only" aria-pressed="false">${both('A 3D viewer opened, but no camera', '3D ማሳያ ተከፈተ፤ ካሜራ ግን አልተከፈተም')}</button>
        <button class="btn" type="button" data-answer="nothing" aria-pressed="false">${both('Nothing happened, or an error', 'ምንም አልሆነም ወይም ስህተት አሳየ')}</button>
      </div>
    </div>
  </section>

  <section class="step">
    <h2>4. ${both('Save', 'አስቀምጥ')}</h2>
    <div class="field">
      <label for="label">${both('Phone name, as people call it (for example "Tecno Spark 10")', 'የስልኩ ስም (ለምሳሌ "Tecno Spark 10")')}</label>
      <input id="label" type="text" maxlength="80" autocomplete="off">
    </div>
    <div class="field">
      <label for="note">${both('Note (whose phone, Wi-Fi or mobile data, opened from Telegram?)', 'ማስታወሻ (የማን ስልክ፣ Wi-Fi ወይስ ዳታ፣ ከቴሌግራም የተከፈተ?)')}</label>
      <input id="note" type="text" maxlength="200" autocomplete="off">
    </div>
    <button id="save" class="btn btn--primary btn--big" type="button">${both('Save this result', 'ውጤቱን አስቀምጥ')}</button>
    <p class="status status--ok" id="saved" hidden>${both('Saved. Thank you!', 'ተቀምጧል። እናመሰግናለን!')}</p>
    <div id="save-failed" hidden>
      <p class="status status--bad">${both('Could not save here. Copy the result and send it instead.', 'እዚህ ማስቀመጥ አልተቻለም። ውጤቱን ኮፒ አድርገው ይላኩ።')}</p>
      <div class="field"><textarea id="result-text" rows="6" readonly></textarea></div>
      <button id="copy" class="btn" type="button">${both('Copy', 'ኮፒ')}</button>
    </div>
  </section>
  <script type="application/json" id="census-data">${jsonForScript(data)}</script>`}
</main>`;

  return layout({
    ctx,
    title: 'Phone census',
    description: 'Check whether a phone can show furniture in a room.',
    path: '/census/',
    lang: 'en',
    noindex: true,
    bodyClass: 'page-tool',
    scripts: sample ? ['census.js'] : ['page.js'],
    content,
  });
}
