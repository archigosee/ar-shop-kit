import { html } from '../../tools/lib/html.mjs';
import { shopVertical } from '../../tools/lib/data.mjs';
import { STRINGS, t, tx } from '../i18n.mjs';
import { footer, layout, sizeText, topBar } from './layout.mjs';

/**
 * The front page: what you show a shop owner on your phone.
 * It sells their problems being solved, not "AR" - and promises only what the demo shows.
 * `featured` = { shop, product, files } for the product named in site.json, if any.
 * `demoShops` = the demo catalogues to link, one button each, named by the kind of shop.
 */
export function homePage({ ctx, featured, demoShops = [] }) {
  const site = ctx.site;
  const lang = site.defaultLang === 'en' ? 'en' : 'am';

  const content = html`${topBar({ label: tx(site.brand) })}
<main class="wrap home">
  <section class="home__hero">
    <h1>${t('homeTitle')}</h1>
    <p class="home__lead">${t('homeLead')}</p>
  </section>

  ${featured
    ? html`<a class="home__demo" href="/p/${featured.product.code}/">
    ${featured.files.posterUrl ? html`<img src="${featured.files.posterUrl}" alt="" width="720" height="720" decoding="async">` : ''}
    <span class="home__demo-text">
      <b>${tx(featured.product.name)}</b>
      <span><span class="num">${sizeText(featured.product.dimensionsCm)}</span> ${t('cm')}</span>
      <span class="btn btn--primary">${t('viewInRoom')}</span>
    </span>
  </a>`
    : ''}

  <section>
    <h2>${t('homeWhy')}</h2>
    <ul class="home__list">
      <li>${t('homeWhy1')}</li>
      <li>${t('homeWhy2')}</li>
      <li>${t('homeWhy3')}</li>
    </ul>
  </section>

  <section>
    <h2>${t('homeHow')}</h2>
    <ol class="home__steps">
      <li>${t('homeHow1')}</li>
      <li>${t('homeHow2')}</li>
      <li>${t('homeHow3')}</li>
      <li>${t('homeHow4')}</li>
    </ol>
  </section>

  ${demoShops.length > 1
    ? html`<section>
    <h2>${t('homeDemos')}</h2>
    <p class="home__cta">${demoShops.map((shop) => html`<a class="btn" href="/s/${shop.id}/">${t(`v_${shopVertical(shop)}`)}</a>`)}</p>
  </section>`
    : ''}

  <p class="home__cta">
    ${demoShops.length === 1 ? html`<a class="btn" href="/s/${demoShops[0].id}/">${t('homeDemo')}</a>` : ''}
    ${site.contact?.telegram ? html`<a class="btn btn--primary" href="https://t.me/${site.contact.telegram}" rel="noopener">${t('homeContact')}</a>` : ''}
  </p>
</main>
${footer(ctx)}`;

  return layout({
    ctx,
    title: `${site.brand?.[lang] || site.brand?.en} — ${STRINGS.homeTitle[lang]}`,
    description: STRINGS.homeLead[lang],
    path: '/',
    lang,
    image: featured?.files.ogUrl ? ctx.abs(featured.files.ogUrl) : undefined,
    bodyClass: 'page-home',
    scripts: ['page.js'],
    content,
  });
}

export function notFoundPage({ ctx }) {
  const lang = ctx.site.defaultLang === 'en' ? 'en' : 'am';
  return layout({
    ctx,
    title: STRINGS.notFound[lang],
    description: STRINGS.notFoundHelp[lang],
    path: '/404.html',
    lang,
    noindex: true,
    bodyClass: 'page-message',
    scripts: ['page.js'],
    content: html`${topBar({ label: tx(ctx.site.brand) })}
<main class="wrap message">
  <h1>${t('notFound')}</h1>
  <p>${t('notFoundHelp')}</p>
</main>
${footer(ctx)}`,
  });
}
