import { html, raw } from '../../tools/lib/html.mjs';
import { STRINGS, t, tx } from '../i18n.mjs';
import { layout, priceText, sizeText } from './layout.mjs';

/**
 * Printable price tags (A4, eight per sheet), one per active product.
 * Paper has no language switch, so each tag prints both languages.
 * The QR code is drawn into the page itself, so it prints without a connection.
 * `items` = [{ product, files, qrSvg, shortUrl }].
 */
export function tagsPage({ ctx, shop, items }) {
  const active = items.filter(({ product }) => product.active !== false);

  const tag = ({ product, qrSvg, shortUrl }) => {
    const am = product.name?.am || product.name?.en;
    const en = product.name?.en;
    return html`<li class="tag">
  <div class="tag__text">
    <p class="tag__name" lang="am">${am}</p>
    ${en && en !== am ? html`<p class="tag__name2" lang="en">${en}</p>` : ''}
    <p class="tag__size"><span class="num">${sizeText(product.dimensionsCm)}</span> ${STRINGS.cm.en}</p>
    ${typeof product.priceEtb === 'number' ? html`<p class="tag__price"><b class="num">${priceText(product.priceEtb)}</b> ${STRINGS.birr.am}</p>` : ''}
  </div>
  <div class="tag__qr">
    ${raw(qrSvg)}
    <p class="tag__cta"><span lang="am">${STRINGS.scanCta.am}</span><br><span lang="en">${STRINGS.scanCta.en}</span></p>
    <p class="tag__url">${shortUrl}</p>
  </div>
</li>`;
  };

  const content = html`<main class="tags">
  <header class="tags__help no-print">
    <h1>${tx(shop.name)}: ${t('tagsTitle')}</h1>
    <p>${t('tagsHelp')}</p>
    <p class="tags__buttons">
      <button class="btn btn--primary" type="button" data-print>${t('print')}</button>
      <button class="bar__lang" type="button" data-lang-toggle><span data-l="en" lang="am">አማርኛ</span><span data-l="am" lang="en">English</span></button>
    </p>
  </header>
  <ul class="tags__sheet">${active.map(tag)}</ul>
</main>`;

  return layout({
    ctx,
    title: `${shop.name?.en || shop.name?.am}: price tags`,
    description: 'Printable price tags with QR codes.',
    path: `/s/${shop.id}/tags/`,
    lang: shop.defaultLang,
    noindex: true,
    bodyClass: 'page-tags',
    scripts: ['page.js'],
    content,
  });
}
