import { html, raw } from '../../tools/lib/html.mjs';
import { t, tx } from '../i18n.mjs';

/**
 * The shell every page shares.
 * @param {object} page
 * @param {object} page.ctx        build context: { site, asset(name), abs(path) }
 * @param {string} page.title      text for <title>
 * @param {string} page.description
 * @param {string} page.path       site path, for example "/p/sf7k2/"
 * @param {string} [page.lang]     default language for first-time visitors
 * @param {string} [page.image]    absolute URL of the preview image for link previews
 * @param {string} [page.bodyClass]
 * @param {object} [page.body]     data-* attributes for <body> (shop, code)
 * @param {boolean} [page.noindex]
 * @param {string[]} [page.scripts] names of module scripts in site/assets
 */
export function layout({ ctx, title, description, path, lang, image, bodyClass = '', body = {}, noindex = false, scripts = [], content }) {
  const fallback = lang === 'en' ? 'en' : 'am';
  // Runs before the first paint so the page never flashes in the wrong language.
  const langBoot = `(function(){var d=document.documentElement,l=null;try{l=new URLSearchParams(location.search).get('lang')||localStorage.getItem('lang')}catch(e){}if(l!=='am'&&l!=='en')l='${fallback}';d.dataset.lang=l;d.lang=l})()`;
  return html`<!doctype html>
<html lang="${fallback}" data-lang="${fallback}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${description}">
${noindex ? raw('<meta name="robots" content="noindex, nofollow">') : html`<link rel="canonical" href="${ctx.abs(path)}">`}
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${ctx.abs(path)}">
<meta property="og:type" content="website">
${image ? html`<meta property="og:image" content="${image}"><meta name="twitter:card" content="summary_large_image">` : ''}
<meta name="theme-color" content="#f6f2ec">
<link rel="icon" href="${ctx.asset('icon.svg')}" type="image/svg+xml">
<link rel="stylesheet" href="${ctx.asset('app.css')}">
<script>${raw(langBoot)}</script>
</head>
<body class="${bodyClass}"${raw(Object.entries(body).map(([key, value]) => ` data-${key}="${String(value).replace(/[^a-z0-9-]/gi, '')}"`).join(''))}>
${content}
${scripts.map((name) => html`<script type="module" src="${ctx.asset(name)}"></script>`)}
</body>
</html>
`;
}

/** Top bar: where am I, and the language switch. */
export function topBar({ href, label }) {
  return html`<header class="bar">
  ${href ? html`<a class="bar__back" href="${href}"><span aria-hidden="true">←</span> ${label}</a>` : html`<span class="bar__brand">${label}</span>`}
  <button class="bar__lang" type="button" data-lang-toggle><span data-l="en" lang="am">አማርኛ</span><span data-l="am" lang="en">English</span></button>
</header>`;
}

/** One line under the top bar of a demo shop's pages (shop "demo": true), so nobody takes its prices as real. */
export function demoBanner(shop) {
  return shop.demo === true ? html`<p class="demo-banner" role="note">${t('demoBanner')}</p>` : '';
}

export function footer(ctx, extra = '') {
  return html`<footer class="foot">
  ${extra}
  <p>${t('poweredBy')} <a href="/">${tx(ctx.site.brand)}</a></p>
</footer>`;
}

/** "219 × 102 × 79" - width, depth, height. */
export const sizeText = (d) => `${d.width} × ${d.depth} × ${d.height}`;

export function priceText(priceEtb) {
  return Number(priceEtb).toLocaleString('en-US');
}
