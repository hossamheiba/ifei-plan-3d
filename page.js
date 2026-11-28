/* The booths page: the hero plays in (stripes drawn, title rising, the ticket turning in, its numbers counting, the
   landmark line drawn right to left); the figures and the zones come from the plan's own data, by the plan's own
   rules; the 3D plan sits in the page still, and opens to the whole screen (on a zone, from a zone's card). */
import { stateOf } from './plan/js/data.js';
import { ZONE } from './plan/js/config.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NS = 'http://www.w3.org/2000/svg';
const fmt = (n) => Math.round(n).toLocaleString('en-US');

/* ─── the landmark line (design 2's panorama): drawn right to left, then the artwork fades in over the pen ─── */
function sky(svg, draw) {
  const SKY = window.IFEI2_SKYLINE;
  if (!SKY || !svg) return;
  svg.setAttribute('viewBox', `${SKY.box[0]} ${SKY.box[1] - 2} ${SKY.box[2]} ${SKY.box[3] + 4}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMax meet');
  const fill = document.createElementNS(NS, 'g');
  fill.setAttribute('class', 's-fill');
  fill.innerHTML = `<path class="s-deep" fill-rule="evenodd" d="${SKY.deep}"/><path class="s-acc" fill-rule="evenodd" d="${SKY.accent}"/>`;
  svg.appendChild(fill);
  if (!draw || REDUCED) return;
  const pen = document.createElementNS(NS, 'g');
  pen.setAttribute('class', 's-draw');
  const pieces = [];
  for (const [k, cls] of [['deep', 'd-deep'], ['accent', 'd-acc']]) {
    for (const d of SKY[k].split(/(?=M)/)) {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('class', cls);
      p.setAttribute('pathLength', '1');
      pen.appendChild(p);
      pieces.push({ p, x: parseFloat(d.slice(1)) });
    }
  }
  svg.appendChild(pen);
  fill.style.opacity = '0';
  pieces.sort((a, b) => b.x - a.x);
  const span = 1.9;
  pieces.forEach(({ p }, i) => { p.style.transition = `stroke-dashoffset 1.1s cubic-bezier(.45,0,.55,1) ${0.9 + (i / pieces.length) * span}s`; });
  requestAnimationFrame(() => requestAnimationFrame(() => { for (const { p } of pieces) p.style.strokeDashoffset = '0'; }));
  const done = (0.9 + span + 0.8) * 1000;
  setTimeout(() => { fill.style.transition = 'opacity .9s ease'; fill.style.opacity = '1'; pen.style.transition = 'opacity .7s ease .25s'; pen.style.opacity = '0'; }, done);
}

/* ─── a number counting up ─── */
function count(el, to, ms = 1400, delay = 0) {
  if (!el) return;
  if (REDUCED) { el.textContent = fmt(to); return; }
  el.textContent = '0';
  setTimeout(() => {
    const t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      el.textContent = fmt(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, delay);
}

/* ─── the plan's frame: still in the page; opened, it grows to the whole screen ─── */
function planFrame() {
  const box = $('[data-p3d]');
  const slot = $('#planSlot');
  const frame = box.querySelector('iframe');
  let ready = false;
  const queue = [];
  const load = () => { if (!frame.src) frame.src = new URL(frame.dataset.src, location.href).href; };
  new IntersectionObserver((e, o) => { if (e.some((x) => x.isIntersecting)) { load(); o.disconnect(); } }, { rootMargin: '700px' }).observe(slot);
  const post = (msg) => { if (ready) frame.contentWindow.postMessage(msg, '*'); else queue.push(msg); };
  addEventListener('message', (e) => {
    if (e.source !== frame.contentWindow || !e.data) return;
    if (e.data.type === 'plan:ready') { ready = true; for (const m of queue.splice(0)) frame.contentWindow.postMessage(m, '*'); }
    if (e.data.type === 'plan:close-request') close();
  });
  const place = (r) => Object.assign(box.style, { top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, height: `${r.height}px` });
  let open = false;
  function openPlan(then) {
    load();
    if (open) { if (then) post(then); return; }
    open = true;
    place(slot.getBoundingClientRect());
    box.classList.add('is-moving');
    document.documentElement.style.overflow = 'hidden';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      box.classList.add('is-open');
      place({ top: 0, left: 0, width: innerWidth, height: innerHeight });
      post({ type: 'plan:open' });
      frame.focus();
      // A zone or a booth to show, once the frame has reached its full size.
      if (then) setTimeout(() => post(then), REDUCED ? 60 : 560);
    }));
  }
  function close() {
    if (!open) return;
    open = false;
    post({ type: 'plan:close' });
    box.classList.remove('is-open');
    place(slot.getBoundingClientRect());
    setTimeout(() => { box.classList.remove('is-moving'); box.removeAttribute('style'); document.documentElement.style.overflow = ''; }, REDUCED ? 0 : 520);
  }
  box.querySelector('[data-p3d-open]').addEventListener('click', () => openPlan());
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  addEventListener('resize', () => { if (open) place({ top: 0, left: 0, width: innerWidth, height: innerHeight }); });
  // «افتح المخطط التفاعلي» in the hero: down to the plan, then open it.
  for (const a of $$('[data-open-plan]')) a.addEventListener('click', (e) => {
    e.preventDefault();
    slot.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'center' });
    setTimeout(() => openPlan(), REDUCED ? 0 : 750);
  });
  return { openPlan };
}

/* ─── the zones, from the plan's data, by the plan's rules ─── */
function zones(data, plan) {
  const ul = $('[data-zones]');
  const name = (cat) => (cat === 'unassigned' ? 'منطقة عامة' : data.categories[cat]?.ar || cat);
  const cats = [...new Set(data.booths.map((b) => b.cat))].sort((a, b) => (a === 'unassigned') - (b === 'unassigned') || name(a).localeCompare(name(b), 'ar'));
  cats.forEach((cat, i) => {
    const all = data.booths.filter((b) => b.cat === cat);
    const free = all.filter((b) => stateOf(b) === 'available').length;
    const li = document.createElement('li');
    li.innerHTML = `<button type="button" class="bzone" style="--z:${ZONE[cat] || ZONE.unassigned};--f:${all.length ? free / all.length : 0};--d:${(i % 4) * 0.08}s">
      <span class="bzone__name"></span>
      <span class="bzone__count"><b class="num">${free}</b> متاح من <span class="num">${all.length}</span></span>
      <span class="bzone__bar"><u></u></span>
      <span class="bzone__go">على المخطط <i class="arr"></i></span></button>`;
    li.querySelector('.bzone__name').textContent = name(cat);
    li.querySelector('button').addEventListener('click', () => plan.openPlan({ type: 'plan:zone', zone: cat }));
    ul.appendChild(li);
  });
}

/* ─── the header: solid once the page moves; the menu on narrow screens ─── */
function header() {
  const hdr = $('#hdr');
  const solid = () => hdr.classList.toggle('is-solid', scrollY > 8);
  addEventListener('scroll', solid, { passive: true });
  solid();
  const burger = $('.hdr__burger');
  const menu = $('#menu');
  const set = (open) => { document.body.classList.toggle('menu-open', open); burger.setAttribute('aria-expanded', String(open)); menu.setAttribute('aria-hidden', String(!open)); };
  burger.addEventListener('click', () => set(!document.body.classList.contains('menu-open')));
  for (const a of $$('.menu a')) a.addEventListener('click', () => set(false));
}

/* ─── things that come as they are reached ─── */
function reveals() {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  for (const el of $$('.rv, .bzone')) io.observe(el);
}

async function main() {
  header();
  const plan = planFrame();
  $$('.bhero__stripes line').forEach((l, i) => { l.setAttribute('pathLength', '1'); l.style.setProperty('--i', i); });
  const data = await fetch('plan/data/plan.json').then((r) => r.json()).catch(() => null);
  try { await document.fonts.ready; } catch { /* the page shows anyway */ }
  document.body.classList.remove('is-loading');
  document.body.classList.add('is-ready');
  sky($('#heroSky'), true);
  sky($('#footSky'), false);
  if (data) {
    const n = (s) => data.booths.filter((b) => stateOf(b) === s).length;
    $('[data-rev]').textContent = data.revision?.number ?? '';
    count($('[data-count="total"]'), data.booths.length, 1500, 900);
    count($('[data-count="available"]'), n('available'), 1300, 1150);
    count($('[data-count="booked"]'), n('booked'), 1100, 1250);
    count($('[data-count="held"]'), n('held'), 1100, 1350);
    const when = new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Riyadh' }).format(new Date(data.generated));
    $('[data-when]').textContent = `حالة الأجنحة كما في الموقع: ${when}`;
    zones(data, plan);
  }
  reveals();
}
main();
