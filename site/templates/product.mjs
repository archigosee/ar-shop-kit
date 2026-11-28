import { html, jsonForScript, raw } from '../../tools/lib/html.mjs';
import { formatBytes } from '../../tools/lib/rules.mjs';
import { arHintKeys, CLEARANCE_CM, needsClearance } from '../assets/arview.js';
import { fitAxes } from '../assets/fit.js';
import { plain, STRINGS, t, tf, tn, tx } from '../i18n.mjs';
import { demoBanner, footer, layout, priceText, sizeText, topBar } from './layout.mjs';
import { viewerAttributes } from './viewer.mjs';

const AR_ICON = raw(
  '<svg class="icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" d="M12 3 4.5 7.2v9.6L12 21l7.5-4.2V7.2L12 3Zm0 9 7.3-4.1M12 12v8.6M12 12 4.7 7.9"/></svg>',
);

const name = (value, lang) => (typeof value === 'string' ? value : value?.[lang] || value?.en || value?.am || '');

function dimsList(d) {
  const row = (key, value) => html`<div class="dims__row"><dt>${t(key)}</dt><dd><b>${value}</b> ${t('cm')}</dd></div>`;
  return html`<dl class="dims" aria-label="${plain('size', 'en')}">${row('width', d.width)}${row('depth', d.depth)}${row('height', d.height)}</dl>`;
}

const FIT_LABEL = { width: 'fitSpaceWidth', depth: 'fitSpaceDepth', height: 'fitSpaceHeight' };

/**
 * "Will it fit?": the customer types the space they have; site/assets/fit.js compares it with the product.
 * Without JavaScript the box still opens and says how to measure. Nothing typed is stored or sent.
 */
function fitBox(product) {
  const axes = fitAxes(product.dimensionsCm, product.placement);
  const how = product.placement === 'wall' ? 'fitHowWall' : axes.includes('height') ? 'fitHow' : 'fitHowFlat';
  return html`<details class="fit" id="fit" data-axes="${axes.join(' ')}">
  <summary>${t('fitTitle')}</summary>
  <p>${t(how)}</p>
  <p class="hint">${t('fitTools')} ${t('fitArToo')}</p>
  <form class="fit__form" id="fit-form" novalidate hidden>
    ${axes.map((axis) => html`<div class="field">
      <label for="fit-${axis}">${t(FIT_LABEL[axis])} (${t('cm')})</label>
      <input id="fit-${axis}" name="${axis}" type="text" inputmode="decimal" autocomplete="off" maxlength="7">
    </div>`)}
    <button class="btn btn--primary" type="submit">${t('fitCheck')}</button>
  </form>
  <div class="fit__result" id="fit-result" aria-live="polite">
    <p class="fit__verdict" data-verdict="empty" hidden>${t('fitEmpty')}</p>
    <p class="fit__verdict fit__verdict--yes" data-verdict="fits" hidden>${t('fitYes')}</p>
    <p class="fit__verdict fit__verdict--tight" data-verdict="tight" hidden>${t('fitTight')}</p>
    <p class="fit__verdict fit__verdict--yes" data-verdict="turned" hidden>${t('fitTurned')}</p>
    <p class="fit__verdict fit__verdict--no" data-verdict="no" hidden>${t('fitNo')}</p>
    <dl class="fit__rows">
      ${axes.map((axis) => html`<div class="fit__row" data-axis="${axis}" hidden>
        <dt>${t(axis)}</dt>
        <dd><span data-state="spare">${tn('fitRowSpare')}</span><span data-state="tight">${tn('fitRowTight')}</span><span data-state="over">${tn('fitRowOver')}</span></dd>
      </div>`)}
    </dl>
    ${product.placement === 'wall' || !axes.includes('height') ? '' : html`<p class="hint hint--quiet" data-fit-walk hidden>${t('fitWalk')}</p>`}
  </div>
</details>`;
}

function contactButtons(ctx, shop, product, lang) {
  if (!shop.telegram && !shop.phone) return '';
  const message = `${STRINGS.askAbout[lang]} ${name(product.name, lang)} ${ctx.abs(`/p/${product.code}/`)}`;
  return html`<div class="contact">
    ${shop.telegram ? html`<a class="btn" data-contact="tg" href="https://t.me/${shop.telegram}?text=${encodeURIComponent(message)}" rel="noopener">${t('askTelegram')}</a>` : ''}
    ${shop.phone ? html`<a class="btn btn--quiet" data-contact="call" href="tel:${shop.phone}">${t('callShop')} <span class="num">${shop.phone}</span></a>` : ''}
  </div>`;
}

/**
 * One product: the picture, the 3D view, the room view, the measurements, how to reach the seller.
 * `files` comes from the build: { modelUrl, bytes, posterUrl, ogUrl, qrUrl }.
 */
export function productPage({ ctx, shop, product, files }) {
  const lang = shop.defaultLang === 'en' ? 'en' : 'am';
  const d = product.dimensionsCm;
  const path = `/p/${product.code}/`;
  const both = [name(product.name, 'am'), name(product.name, 'en')].filter((v, i, all) => v && all.indexOf(v) === i).join(' · ');
  const title = `${both} — ${name(shop.name, lang)}`;
  const description = `${sizeText(d)} cm. ${STRINGS.viewInRoom[lang]}.`;

  if (product.active === false || shop.active === false) {
    return layout({
      ctx, title, description, path, lang, noindex: true, bodyClass: 'page-product', scripts: ['page.js'],
      content: html`${topBar({ href: `/s/${shop.id}/`, label: tx(shop.name) })}
<main class="wrap message">
  <h1>${tx(product.name)}</h1>
  <p>${t('unavailable')}</p>
  ${shop.active === false ? '' : html`<p><a class="btn" href="/s/${shop.id}/">${t('seeShop')}</a></p>`}
</main>
${footer(ctx)}`,
    });
  }

  const data = {
    viewerScript: ctx.asset('vendor/model-viewer.min.js'),
    draco: ctx.asset('vendor/draco/'),
    viewerAttrs: viewerAttributes(product),
    model: files.modelUrl,
    bytes: files.bytes,
    autoLoadMaxBytes: ctx.site.autoLoadMaxBytes ?? 2_000_000,
    url: ctx.abs(path),
    // Shown by Android's Scene Viewer above the model (it cuts the text at 60 characters).
    title: {
      en: `${name(product.name, 'en')} · ${sizeText(d)} cm`,
      am: `${name(product.name, 'am')} · ${sizeText(d)} ${STRINGS.cm.am}`,
    },
    dims: d,
    placement: product.placement === 'wall' ? 'wall' : 'floor',
    category: product.category || '',
  };

  const placement = product.placement === 'wall' ? 'wall' : 'floor';
  const clearance = needsClearance(product.category, placement);
  const hints = arHintKeys(d, placement);
  const realSize = tf('arRealSize', { w: d.width, d: d.depth, h: d.height });

  const content = html`${topBar({ href: `/s/${shop.id}/`, label: tx(shop.name) })}
${demoBanner(shop)}
<main class="product">
  <section class="viewer" id="viewer">
    ${files.posterUrl
      ? html`<img id="poster" class="viewer__poster" src="${files.posterUrl}" alt="${name(product.name, lang)}" width="720" height="720" decoding="async" fetchpriority="high">`
      : html`<div id="poster" class="viewer__poster viewer__poster--empty" role="img" aria-label="${name(product.name, lang)}"></div>`}
    <button id="load-3d" class="viewer__load" type="button">
      <span class="when-idle">${t('show3d')} · <span class="num">${formatBytes(files.bytes)}</span></span>
      <span class="when-loading">${t('loading')}</span>
    </button>
    <span data-units hidden> ${t('cm')}</span>
    ${clearance ? html`<span data-clearance-label hidden>${tf('arClearance', { n: CLEARANCE_CM })}</span>` : ''}
    <div id="ar-overlay" class="ar-overlay">
      <div class="ar-overlay__top">
        <button id="ar-sizes" class="ar-toggle" type="button" aria-pressed="true">
          <span class="when-on">${t('arHideSizes')}</span><span class="when-off">${t('arShowSizes')}</span>
        </button>
        <p class="ar-overlay__banner">${realSize}</p>
        <div class="ar-overlay__hints">${hints.map((key) => html`<p>${t(key)}</p>`)}</div>
      </div>
      ${placement === 'wall' ? '' : html`<div class="ar-controls" id="ar-controls" hidden>
        <div class="ar-stick interactive" id="ar-stick" role="application">
          <span class="ar-stick__knob" id="ar-stick-knob"></span>
          <span class="ar-stick__label">${t('arMove')}</span>
        </div>
        <div class="ar-turn">
          <button class="ar-turn__btn" type="button" data-turn="1"><span aria-hidden="true">⟲</span><span class="sr-only">${t('arTurnLeft')}</span></button>
          <button class="ar-turn__btn" type="button" data-turn="-1"><span aria-hidden="true">⟳</span><span class="sr-only">${t('arTurnRight')}</span></button>
        </div>
      </div>`}
    </div>
  </section>

  <div class="product__info">
    <div class="actions">
      <button id="ar-button" class="btn btn--primary btn--big" type="button" hidden>${AR_ICON} ${t('viewInRoom')}</button>
      <p id="ar-hint" class="hint" hidden>${t('realSize')} ${t(product.placement === 'wall' ? 'arHowWall' : 'arHow')}</p>
      <div id="ar-before" class="ar-before" hidden>
        <p class="ar-before__size">${realSize}</p>
        ${hints.map((key) => html`<p>${t(key)}</p>`)}
      </div>
      <div class="notice" data-notice="noAr" hidden>${t('noAr')}</div>
      <div class="notice" data-notice="arFailed" hidden>${t('arFailed')}</div>
      <div class="notice notice--chrome" data-notice="inAppAndroid" hidden>
        <p>${t('inAppAndroid')}</p>
        <a id="open-in-chrome" class="btn btn--primary btn--big" href="${path}">${AR_ICON} ${t('openInChrome')}</a>
        <p class="notice__small">${t('inAppAndroidMenu')}</p>
      </div>
      <div class="notice" data-notice="inAppIos" hidden>${t('inAppIos')}</div>
      <div class="notice notice--warn" data-notice="loadFailed" hidden>${t('loadFailed')} <button class="btn btn--small" type="button" data-reload>${t('tryAgain')}</button></div>
      <div class="notice" data-notice="no3d" hidden>${t('no3d')}</div>
      <p id="rotate-hint" class="hint hint--quiet" hidden>${t('rotateHint')}</p>
    </div>

    <h1 class="product__name">${tx(product.name)}</h1>
    ${typeof product.priceEtb === 'number' ? html`<p class="price"><b class="num">${priceText(product.priceEtb)}</b> ${t('birr')}</p>` : ''}
    ${dimsList(d)}
    <label class="check" hidden><input type="checkbox" id="size-toggle"> <span>${t('showSizes')}</span></label>
    ${fitBox(product)}
    ${product.description ? html`<p class="product__text">${tx(product.description)}</p>` : ''}
    ${contactButtons(ctx, shop, product, lang)}
    <aside class="desktop-qr">
      <img src="${files.qrUrl}" alt="" width="132" height="132" loading="lazy">
      <p>${t('scanCta')}</p>
    </aside>
  </div>
</main>
${footer(ctx, product.credit ? html`<p class="credit">${t('modelCredit')} ${product.credit}</p>` : '')}
<script type="application/json" id="product-data">${jsonForScript(data)}</script>`;

  return layout({
    ctx, title, description, path, lang,
    image: files.ogUrl ? ctx.abs(files.ogUrl) : undefined,
    bodyClass: 'page-product',
    body: { shop: shop.id, code: product.code },
    scripts: ['product.js'],
    content,
  });
}
