import { html } from '../../tools/lib/html.mjs';
import { shopVertical } from '../../tools/lib/data.mjs';
import { catalogueIntroKey, STRINGS, t, tx } from '../i18n.mjs';
import { demoBanner, footer, layout, priceText, sizeText, topBar } from './layout.mjs';

const name = (value, lang) => (typeof value === 'string' ? value : value?.[lang] || value?.en || value?.am || '');

function card({ product, files }, index) {
  const d = product.dimensionsCm;
  return html`<li>
  <a class="card" href="/p/${product.code}/">
    ${files.posterUrl
      ? html`<img class="card__img" src="${files.posterUrl}" alt="" width="720" height="720" loading="${index < 4 ? 'eager' : 'lazy'}" decoding="async">`
      : html`<div class="card__img card__img--empty"></div>`}
    <span class="card__name">${tx(product.name)}</span>
    ${typeof product.priceEtb === 'number' ? html`<span class="card__price"><b class="num">${priceText(product.priceEtb)}</b> ${t('birr')}</span>` : ''}
    <span class="card__size"><span class="num">${sizeText(d)}</span> ${t('cm')}</span>
  </a>
</li>`;
}

/** A shop's catalogue: every active product as a card. `items` = [{ product, files }]. */
export function shopPage({ ctx, shop, items }) {
  const lang = shop.defaultLang === 'en' ? 'en' : 'am';
  const active = items.filter(({ product }) => product.active !== false);
  const path = `/s/${shop.id}/`;
  const title = [name(shop.name, 'am'), name(shop.name, 'en')].filter((v, i, all) => v && all.indexOf(v) === i).join(' · ');
  const first = active.find(({ files }) => files.ogUrl);
  const intro = catalogueIntroKey(shopVertical(shop));

  if (shop.active === false) {
    return layout({
      ctx, title, description: STRINGS.noProducts[lang], path, lang, noindex: true, bodyClass: 'page-shop', scripts: ['page.js'],
      content: html`${topBar({ label: tx(shop.name) })}<main class="wrap message"><p>${t('noProducts')}</p></main>${footer(ctx)}`,
    });
  }

  const content = html`${topBar({ label: tx(shop.name) })}
${demoBanner(shop)}
<main class="wrap">
  <header class="shop-head">
    <h1>${tx(shop.name)}</h1>
    ${shop.area ? html`<p class="shop-head__area">${tx(shop.area)}</p>` : ''}
    <p class="shop-head__intro">${t(intro)}</p>
  </header>
  ${active.length === 0 ? html`<p class="message">${t('noProducts')}</p>` : html`<ul class="grid">${active.map(card)}</ul>`}
</main>
${footer(ctx)}`;

  return layout({
    ctx, title,
    description: `${active.length} ${STRINGS.products[lang]}. ${STRINGS[intro][lang]}`,
    path, lang,
    image: first ? ctx.abs(first.files.ogUrl) : undefined,
    bodyClass: 'page-shop',
    body: { shop: shop.id },
    scripts: ['page.js'],
    content,
  });
}
