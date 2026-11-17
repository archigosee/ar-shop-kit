/**
 * The monthly report a shop owner receives: one self-contained HTML file (no links to
 * anything, so it can be sent over Telegram or printed) plus a CSV of the product table.
 *
 * Forms follow the data's job: headline numbers are stat tiles, products are a table with
 * a thin bar on the one column worth comparing, sources are one thin split bar beside its
 * figures, days are a line. Chart colours are the validated reference palette
 * (blue / orange / aqua pass the colour-blind checks against each other in both themes).
 */
import { REPORT } from '../../site/i18n.mjs';
import { html, jsonForScript, raw } from './html.mjs';

const fmt = (n) => Number(n).toLocaleString('en-US');
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));

/** "2026-11" -> { from: "2026-11-01", to: "2026-11-30", year, monthIndex } */
export function monthRange(month) {
  const match = /^(\d{4})-(\d{2})$/.exec(month ?? '');
  if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) throw new Error(`"${month}" is not a month. Write it as YYYY-MM, for example 2026-11.`);
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const last = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}`, year, monthIndex };
}

export function previousMonth(month) {
  const { year, monthIndex } = monthRange(month);
  const date = new Date(Date.UTC(year, monthIndex - 1, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Every day between two dates, inclusive, as "YYYY-MM-DD". */
function eachDay(from, to) {
  const days = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86400000) days.push(new Date(t).toISOString().slice(0, 10));
  return days;
}

/**
 * A round axis top whose half is a whole number too (4, 10, 20, 40, 50, 100...), so the
 * three ticks never read "2.5 people". Never below 4, so tiny counts do not look dramatic.
 */
export function niceMax(value) {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 4, 5, 10]) {
    const top = step * power;
    if (value <= top && top % 2 === 0) return top;
  }
  return 20 * power;
}

const SOURCE_GROUPS = [
  ['qr', 'srcQr', 'var(--series-1)'],
  ['tg', 'srcTg', 'var(--series-2)'],
  ['showroom', 'srcShowroom', 'var(--series-3)'],
  ['other', 'srcOther', 'var(--other)'],
];

export function groupSources(sources) {
  const grouped = { qr: 0, tg: 0, showroom: 0, other: 0 };
  for (const [source, people] of Object.entries(sources ?? {})) grouped[source in grouped ? source : 'other'] += people;
  return grouped;
}

const CSS = `
:root{color-scheme:light;--page:#f9f9f7;--surface:#fcfcfb;--ink:#0b0b0b;--ink2:#52514e;--muted:#898781;--grid:#e1e0d9;--axis:#c3c2b7;--ring:rgba(11,11,11,.1);
--series-1:#2a78d6;--series-2:#eb6834;--series-3:#1baf7a;--other:#c3c2b7;--track:#cde2fb;--good:#006300}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--page:#0d0d0d;--surface:#1a1a19;--ink:#f0efec;--ink2:#c3c2b7;--muted:#898781;--grid:#2c2c2a;--axis:#383835;--ring:rgba(255,255,255,.1);
--series-1:#3987e5;--series-2:#d95926;--series-3:#199e70;--other:#52514e;--track:#184f95;--good:#0ca30c}}
*{box-sizing:border-box}
body{margin:0;background:var(--page);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Noto Sans Ethiopic",Kefa,Nyala,Ebrima,sans-serif}
main{max-width:760px;margin:0 auto;padding:24px 16px 40px}
h1{font-size:26px;line-height:1.2;margin:0}
h2{font-size:17px;margin:0 0 12px}
p{margin:0}
.sub{color:var(--ink2);margin-top:4px}
.lead{font-size:18px;margin-top:16px}
.card{background:var(--surface);border:1px solid var(--ring);border-radius:12px;padding:16px;margin-top:16px}
.kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:16px}
@media (min-width:640px){.kpis{grid-template-columns:repeat(4,minmax(0,1fr))}}
.kpi{background:var(--surface);border:1px solid var(--ring);border-radius:12px;padding:14px}
.kpi__label{font-size:13px;color:var(--ink2);line-height:1.3;min-height:2.6em}
.kpi__value{font-size:34px;font-weight:600;line-height:1.15;margin-top:6px}
.kpi__note{font-size:13px;color:var(--ink2)}
.kpi__delta{font-size:13px;color:var(--ink2);margin-top:2px}
.kpi__delta--up{color:var(--good)}
table{width:100%;border-collapse:collapse;font-size:15px}
th,td{padding:8px 6px;text-align:right;border-bottom:1px solid var(--grid);font-variant-numeric:tabular-nums;vertical-align:middle}
th{font-size:13px;font-weight:600;color:var(--ink2)}
th:first-child,td:first-child{text-align:left;padding-left:0}
tr:last-child td{border-bottom:0}
.name{font-weight:600}
.code{display:block;font-size:12px;color:var(--muted);font-weight:400}
.quiet td{color:var(--muted)}
.bar{display:block;height:6px;margin-top:6px;background:var(--series-1);border-radius:0 3px 3px 0;min-width:2px}
.split{display:flex;gap:2px;height:8px;margin:4px 0 12px}
.split span{display:block;min-width:3px}
.split span:first-child{border-radius:4px 0 0 4px}
.split span:last-child{border-radius:0 4px 4px 0}
.split span:only-child{border-radius:4px}
.legend{list-style:none;margin:0;padding:0;display:grid;gap:6px;font-size:15px}
.legend li{display:flex;align-items:center;gap:8px}
.legend b{margin-left:auto;font-variant-numeric:tabular-nums}
.legend i{font-style:normal;color:var(--ink2);min-width:3.2em;text-align:right;font-variant-numeric:tabular-nums}
.swatch{width:12px;height:12px;border-radius:3px;flex:none}
figure{margin:0}
.plot{position:relative;height:170px;margin:26px 6px 26px 32px}
.plot svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.ytick,.xtick{position:absolute;font-size:11px;line-height:1;color:var(--muted);font-variant-numeric:tabular-nums;white-space:nowrap}
.ytick{left:-32px;width:26px;text-align:right;transform:translateY(-50%)}
.xtick{top:100%;margin-top:8px;transform:translateX(-50%)}
.mark{position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:var(--series-1);box-shadow:0 0 0 2px var(--surface)}
.peak{position:absolute;transform:translate(-50%,-100%);margin-top:-9px;font-size:12px;font-weight:600;white-space:nowrap}
.cross{position:absolute;top:0;bottom:0;width:1px;margin-left:-.5px;background:var(--axis);display:none}
#dot{display:none}
.hit{position:absolute;top:-12px;bottom:-12px;left:0;right:0;outline:none;cursor:crosshair}
.hit:focus-visible{outline:2px solid var(--series-1);outline-offset:2px}
details{margin-top:10px;font-size:14px}
summary{cursor:pointer;color:var(--ink2)}
.meter{height:8px;border-radius:4px;background:var(--track);overflow:hidden;margin:4px 0 10px}
.meter span{display:block;height:100%;background:var(--series-1);border-radius:4px}
.notes{color:var(--ink2);font-size:14px;padding-left:20px;margin:0;display:grid;gap:6px}
.foot{color:var(--muted);font-size:13px;margin-top:20px}
#tip{position:fixed;z-index:5;pointer-events:none;background:var(--ink);color:var(--surface);border-radius:8px;padding:6px 10px;font-size:13px;line-height:1.35;max-width:240px;display:none}
#tip b{display:block;font-size:15px}
[data-tip]{cursor:default}
[data-tip]:focus-visible{outline:2px solid var(--series-1);outline-offset:2px}
@media print{body{background:#fff}main{padding:0}.card,.kpi{break-inside:avoid}details,#tip{display:none!important}}
`;

// Hover and keyboard read-outs. Every value shown here is also printed on the page or in a table.
const SCRIPT = `
(function(){
  var tip=document.getElementById('tip');
  function show(value,label,x,y){tip.textContent='';var b=document.createElement('b');b.textContent=value;tip.appendChild(b);tip.appendChild(document.createTextNode(label));tip.style.display='block';
    var w=tip.offsetWidth,h=tip.offsetHeight;tip.style.left=Math.max(8,Math.min(window.innerWidth-w-8,x-w/2))+'px';tip.style.top=Math.max(8,y-h-12)+'px';}
  function hide(){tip.style.display='none';}
  var marks=document.querySelectorAll('[data-tip]');
  for(var i=0;i<marks.length;i++){(function(el){
    function at(e){var r=el.getBoundingClientRect();show(el.dataset.tip,el.dataset.tipLabel||'',e&&e.clientX?e.clientX:r.left+r.width/2,r.top);}
    el.addEventListener('pointermove',at);el.addEventListener('pointerleave',hide);el.addEventListener('focus',function(){at(null)});el.addEventListener('blur',hide);
  })(marks[i]);}
  var dataEl=document.getElementById('days');if(!dataEl)return;
  var days=JSON.parse(dataEl.textContent),plot=document.getElementById('plot'),hit=document.getElementById('line-hit'),cross=document.getElementById('cross'),dot=document.getElementById('dot'),index=-1;
  function point(i){var r=plot.getBoundingClientRect(),d=days.points[i];index=i;
    cross.style.left=d.x+'%';cross.style.display='block';dot.style.left=d.x+'%';dot.style.top=d.y+'%';dot.style.display='block';
    show(d.value+' '+days.unit,d.label,r.left+d.x/100*r.width,r.top+d.y/100*r.height);}
  function off(){cross.style.display='none';dot.style.display='none';hide();index=-1;}
  hit.addEventListener('pointermove',function(e){var r=plot.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*100,best=0;
    for(var i=1;i<days.points.length;i++)if(Math.abs(days.points[i].x-x)<Math.abs(days.points[best].x-x))best=i;point(best);});
  hit.addEventListener('pointerleave',off);hit.addEventListener('blur',off);
  hit.addEventListener('focus',function(){point(index<0?days.points.length-1:index)});
  hit.addEventListener('keydown',function(e){if(e.key==='ArrowLeft'){point(Math.max(0,index-1));e.preventDefault()}if(e.key==='ArrowRight'){point(Math.min(days.points.length-1,index+1));e.preventDefault()}});
})();
`;

function lineChart({ report, text, monthNames, today }) {
  // The axis spans the whole month, but the line stops at today: days that have not
  // happened yet are not "zero visitors".
  const allDays = eachDay(report.from, report.to);
  const days = allDays.filter((day) => !today || day <= today);
  if (days.length === 0) return '';
  const byDay = new Map(report.days.map((d) => [d.day, d]));
  const values = days.map((day) => byDay.get(day)?.visitors ?? 0);
  const yMax = niceMax(Math.max(...values, 0));
  // Positions are percentages of the plot box. The line is SVG stretched to the box (its stroke
  // stays 2 px); labels are HTML, so they keep a readable size on a phone and on a laptop.
  const r2 = (n) => Math.round(n * 100) / 100;
  const X = (i) => r2(allDays.length === 1 ? 50 : (i / (allDays.length - 1)) * 100);
  const Y = (v) => r2(100 - (v / yMax) * 100);
  const dayLabel = (day) => `${Number(day.slice(8))} ${monthNames[Number(day.slice(5, 7)) - 1]}`;
  const points = days.map((day, i) => ({ x: X(i), y: Y(values[i]), value: values[i], label: dayLabel(day) }));
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${r2(p.x * 10)} ${p.y}`).join('');
  const area = `${path}L${r2(points.at(-1).x * 10)} 100L${r2(points[0].x * 10)} 100Z`;
  const peak = points[values.indexOf(Math.max(...values))];
  const xTicks = allDays.map((day, i) => ({ day, i })).filter(({ day }) => [1, 8, 15, 22, 29].includes(Number(day.slice(8))));

  return html`<figure>
  <div class="plot" id="plot">
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
      ${[0, 50, 100].map((y) => html`<line x1="0" x2="1000" y1="${y}" y2="${y}" stroke="${y === 100 ? 'var(--axis)' : 'var(--grid)'}" stroke-width="1" vector-effect="non-scaling-stroke"/>`)}
      <path d="${area}" fill="var(--series-1)" fill-opacity="0.1"/>
      <path d="${path}" fill="none" stroke="var(--series-1)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    </svg>
    ${[[0, yMax], [50, yMax / 2], [100, 0]].map(([top, value]) => html`<span class="ytick" style="top:${top}%">${fmt(value)}</span>`)}
    ${xTicks.map(({ day, i }) => html`<span class="xtick" style="left:${X(i)}%">${Number(day.slice(8))}</span>`)}
    ${peak.value > 0 ? html`<span class="mark" style="left:${peak.x}%;top:${peak.y}%"></span><span class="peak" style="left:${peak.x}%;top:${peak.y}%">${fmt(peak.value)}</span>` : ''}
    <span class="cross" id="cross"></span>
    <span class="mark" id="dot"></span>
    <span class="hit" id="line-hit" tabindex="0" role="img" aria-label="${text.daily}"></span>
  </div>
  <details>
    <summary>${text.asTable}</summary>
    <table>
      <thead><tr><th>${text.day}</th><th>${text.colPeople}</th><th>${text.colAr}</th></tr></thead>
      <tbody>${days.map((day, i) => html`<tr><td>${dayLabel(day)}</td><td>${fmt(values[i])}</td><td>${fmt(byDay.get(day)?.arOpens ?? 0)}</td></tr>`)}</tbody>
    </table>
  </details>
  <script type="application/json" id="days">${jsonForScript({ unit: text.people, points })}</script>
</figure>`;
}

/**
 * @param {object} input
 * @param {object} input.site       data/site.json
 * @param {object} input.shop       the shop record (names of products come from here)
 * @param {object} input.report     shopReport() result for the period
 * @param {object} [input.previous] shopReport() result for the period before, for "more/fewer than"
 * @param {string} input.lang       "am" or "en"
 * @param {string} [input.month]    "YYYY-MM" when the period is a calendar month
 * @param {string} input.generatedOn "YYYY-MM-DD"
 * @returns {string} a complete HTML document
 */
export function renderReport({ site, shop, report, previous, lang, month, generatedOn }) {
  const text = Object.fromEntries(Object.entries(REPORT).map(([key, value]) => [key, value[lang] ?? value.en]));
  const monthNames = REPORT.months[lang] ?? REPORT.months.en;
  const name = (value) => (typeof value === 'string' ? value : value?.[lang] || value?.en || value?.am || '');
  const period = month ? `${monthNames[monthRange(month).monthIndex]} ${monthRange(month).year}` : `${report.from} – ${report.to}`;
  const previousName = month ? monthNames[monthRange(previousMonth(month)).monthIndex] : '';
  const totals = report.totals;
  const hadPrevious = previous && Object.values(previous.totals).some((value) => value > 0);

  const delta = (key) => {
    if (!hadPrevious || !previousName) return '';
    const change = totals[key] - previous.totals[key];
    if (change === 0) return html`<p class="kpi__delta">= ${fill(text.same, { month: previousName })}</p>`;
    return change > 0
      ? html`<p class="kpi__delta kpi__delta--up">▲ ${fill(text.up, { n: fmt(change), month: previousName })}</p>`
      : html`<p class="kpi__delta">▼ ${fill(text.down, { n: fmt(-change), month: previousName })}</p>`;
  };
  const tile = (label, key, share) => html`<div class="kpi">
    <p class="kpi__label">${label}</p>
    <p class="kpi__value">${fmt(totals[key])}</p>
    ${share ? html`<p class="kpi__note">${fill(text.ofVisitors, { p: pct(totals[key], totals.visitors) })}</p>` : ''}
    ${delta(key)}
  </div>`;

  // Every product of the shop gets a row, so "nobody opened this one" is visible too.
  const counted = new Map(report.products.map((entry) => [entry.code, entry]));
  const rows = (shop.products ?? [])
    .filter((product) => product.active !== false || counted.has(product.code))
    .map((product) => ({ product, n: counted.get(product.code) ?? { visitors: 0, views3d: 0, arOpens: 0, contacts: 0 } }))
    .sort((a, b) => b.n.visitors - a.n.visitors);
  const top = Math.max(1, ...rows.map((row) => row.n.visitors));

  const sources = groupSources(report.sources);
  const sourceTotal = Object.values(sources).reduce((sum, value) => sum + value, 0);
  const present = SOURCE_GROUPS.filter(([key]) => sources[key] > 0);

  const body = html`<main>
  <header>
    <h1>${name(shop.name)}</h1>
    <p class="sub">${text.title} · ${period}</p>
    <p class="lead">${totals.visitors === 0 ? text.empty : fill(text.lead, { visitors: fmt(totals.visitors), ar: fmt(totals.arOpens) })}</p>
  </header>

  <section class="kpis">
    ${tile(text.kpiVisitors, 'visitors', false)}
    ${tile(text.kpi3d, 'views3d', true)}
    ${tile(text.kpiAr, 'arOpens', true)}
    ${tile(text.kpiContact, 'contacts', true)}
  </section>

  <section class="card">
    <h2>${text.products}</h2>
    <table>
      <thead><tr><th>${text.colProduct}</th><th>${text.colPeople}</th><th>${text.col3d}</th><th>${text.colAr}</th><th>${text.colContact}</th></tr></thead>
      <tbody>
        ${rows.map(
          ({ product, n }) => html`<tr class="${n.visitors === 0 ? 'quiet' : ''}">
          <td><span class="name">${name(product.name)}</span><span class="code">${product.code}</span>
            ${n.visitors > 0 ? html`<span class="bar" style="width:${Math.max(2, (n.visitors / top) * 100)}%" data-tip="${fmt(n.visitors)} ${text.people}" data-tip-label="${name(product.name)} · ${fill(text.ofVisitors, { p: pct(n.visitors, totals.visitors) })}"></span>` : ''}</td>
          <td>${fmt(n.visitors)}</td><td>${fmt(n.views3d)}</td><td>${fmt(n.arOpens)}</td><td>${fmt(n.contacts)}</td>
        </tr>`,
        )}
      </tbody>
    </table>
    ${report.catalogueVisitors > 0 ? html`<p class="sub">${fill(text.catalogue, { n: fmt(report.catalogueVisitors) })}</p>` : ''}
  </section>

  ${sourceTotal > 0
    ? html`<section class="card">
    <h2>${text.sources}</h2>
    <div class="split" role="img" aria-label="${present.map(([key, label]) => `${text[label]}: ${sources[key]}`).join(', ')}">
      ${present.map(([key, label, colour]) => html`<span tabindex="0" style="flex:${sources[key]} 0 0;background:${raw(colour)}" data-tip="${fmt(sources[key])} ${text.people}" data-tip-label="${text[label]} · ${pct(sources[key], sourceTotal)}%"></span>`)}
    </div>
    <ul class="legend">
      ${SOURCE_GROUPS.map(([key, label, colour]) => html`<li><span class="swatch" style="background:${raw(colour)}"></span>${text[label]}<b>${fmt(sources[key])}</b><i>${pct(sources[key], sourceTotal)}%</i></li>`)}
    </ul>
  </section>`
    : ''}

  ${totals.visitors > 0 ? html`<section class="card"><h2>${text.daily}</h2>${lineChart({ report, text, monthNames, today: generatedOn })}</section>` : ''}

  ${report.phones.checked > 0
    ? html`<section class="card">
    <h2>${text.phones}</h2>
    <div class="meter" role="img" aria-label="${pct(report.phones.arButton, report.phones.checked)}%"><span style="width:${pct(report.phones.arButton, report.phones.checked)}%"></span></div>
    <p>${fill(text.phonesLine, { a: fmt(report.phones.arButton), b: fmt(report.phones.checked), p: pct(report.phones.arButton, report.phones.checked) })}</p>
  </section>`
    : ''}

  <section class="card">
    <h2>${text.notes}</h2>
    <ul class="notes"><li>${text.note1}</li><li>${text.note2}</li><li>${text.note3}</li></ul>
  </section>
  <p class="foot">${fill(text.footer, { brand: name(site.brand), date: generatedOn })}</p>
</main>
<div id="tip" role="status"></div>`;

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${String(html`${name(shop.name)} · ${text.title} · ${period}`)}</title>
<style>${CSS}</style>
</head>
<body>
${body}
<script>${SCRIPT}</script>
</body>
</html>
`;
}

/** The product table as CSV (opens in Excel or Google Sheets). */
export function reportCsv({ shop, report }) {
  const cell = (value) => (/[",\n]/.test(String(value)) ? `"${String(value).replaceAll('"', '""')}"` : String(value));
  const counted = new Map(report.products.map((entry) => [entry.code, entry]));
  const lines = [['code', 'name_en', 'name_am', 'people', 'viewed_3d', 'room_view_taps', 'room_view_opened', 'contact_taps', 'from_qr', 'from_telegram', 'from_showroom', 'from_other']];
  for (const product of shop.products ?? []) {
    const n = counted.get(product.code) ?? { visitors: 0, views3d: 0, arTaps: 0, arOpens: 0, contacts: 0, bySource: {} };
    const sources = groupSources(n.bySource);
    lines.push([product.code, product.name?.en ?? '', product.name?.am ?? '', n.visitors, n.views3d, n.arTaps, n.arOpens, n.contacts, sources.qr, sources.tg, sources.showroom, sources.other]);
  }
  return `﻿${lines.map((line) => line.map(cell).join(',')).join('\r\n')}\r\n`;
}
