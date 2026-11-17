import { html, jsonForScript } from '../../tools/lib/html.mjs';
import { formatBytes } from '../../tools/lib/rules.mjs';
import { layout, topBar } from './layout.mjs';

const ABOUT = {
  plain: ['Plain', 'What "prepare" makes by default. This one must work on every AR phone.'],
  draco: ['Draco', 'Geometry compressed with Draco: a smaller file. If it opens, you may use --draco.'],
  uv2: ['Second UV set', 'Keeps baked shadows on a second UV set: looks a little richer. If it opens and looks right, you may use --keep-uv2.'],
};

/**
 * A test bench for you, not for customers (English only).
 * `prepare` plays safe: no Draco, one UV set, because Google's Scene Viewer documentation
 * lists neither as supported. This page lets real phones answer whether they work anyway.
 * `variants` = [{ id, url, bytes }] from models/lab/, made by the "lab" command.
 */
export function labPage({ ctx, variants }) {
  const data = {
    viewerScript: ctx.asset('vendor/model-viewer.min.js'),
    draco: ctx.asset('vendor/draco/'),
    variants,
  };

  const content = html`${topBar({ href: '/', label: 'Format lab' })}
<main class="wrap tool">
  <h1>Which file formats open in AR on this phone?</h1>
  <p class="tool__lead">A test bench for you, not for customers. On Android this page always uses Google's Scene Viewer app, because that is where format support is uncertain.</p>

  ${variants.length === 0
    ? html`<p class="notice notice--warn">No test models yet. Run <code>node tools/cli.mjs lab</code>, then build again.</p>`
    : html`
  <section class="step">
    <h2>1. Pick a version</h2>
    <div class="answers" role="group" id="variants">
      ${variants.map(
        (variant) => html`<button class="btn" type="button" data-variant="${variant.id}" aria-pressed="false">
        <span><b>${ABOUT[variant.id]?.[0] ?? variant.id}</b> · <span class="num">${formatBytes(variant.bytes)}</span><br>${ABOUT[variant.id]?.[1] ?? ''}</span>
      </button>`,
      )}
    </div>
  </section>

  <section class="step">
    <h2>2. Open it in AR</h2>
    <div class="viewer" id="viewer"></div>
    <p class="status" id="lab-status">Pick a version above.</p>
    <button id="ar-button" class="btn btn--primary btn--big" type="button" hidden>Open this version in AR</button>
    <p id="ar-none" class="notice" hidden>This browser offers no AR here. Use Chrome on an Android phone, or Safari on an iPhone.</p>
  </section>

  <section class="step">
    <h2>3. Read the result</h2>
    <ul class="home__list">
      <li><b>The chair stands on the floor and looks right:</b> this phone's AR app opens that format.</li>
      <li><b>"Couldn't load object", a blank viewer, or a white chair:</b> it does not. Keep using the plain version.</li>
      <li>Test on at least three different Android phones before switching the default, and write down the phone models.</li>
      <li>On an iPhone every version should work: the page converts the model for Apple's viewer itself.</li>
    </ul>
  </section>
  <script type="application/json" id="lab-data">${jsonForScript(data)}</script>`}
</main>`;

  return layout({
    ctx,
    title: 'Format lab',
    description: 'Test which 3D file formats open in AR on a phone.',
    path: '/lab/',
    lang: 'en',
    noindex: true,
    bodyClass: 'page-tool',
    scripts: variants.length ? ['lab.js'] : [],
    content,
  });
}
