/* «جولة في المعرض»: a calm guided flight for a meeting room. From the whole hall the camera goes zone by zone (from
   the exhibition entrance, each time to the nearest zone not yet seen; the general area, spread over the hall, last),
   lights that zone and quietens the rest, names it with the booths available in it, drifts slowly round it, and ends
   on the whole hall again with what is available now. Every figure is counted from the plan's own data when it is
   shown; zones with nothing offered (the organiser's booth, the photographers') are passed by.
   Pause, back, on, or end at any time (also Space, the arrow keys and Escape, as a presenter's clicker sends them);
   moving the hall pauses it, and «متابعة» picks the zone up again. */
import * as THREE from 'three';

const $ = (s, r = document) => r.querySelector(s);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const FLY = 2600;      // from one zone to the next
const HOLD = 5200;     // on a zone, drifting round it
const OPEN = 4200;     // the whole hall, first
const PHI = 0.9;       // 38° above the floor: low enough for the stands to read as stands, high enough for the aisles
// On a tall screen the camera looks along the rows' fronts, and a booth that turns its back to it hides its floor behind
// its neighbour's 2.5 m wall (at 38° that is 3.2 m, more than a booth's 3 m depth): from higher, 58° above the floor.
const PHI_TALL = 0.55;
// A zone spread over most of the hall (the general area) is seen from higher too: from the side, the booths along the
// far walls stand behind everything else.
const PHI_WIDE = 0.62;
const WIDE = 35;       // metres: a zone longer than this is «spread over the hall»
const SWING = 0.3;     // each zone seen a little from one side, then swept to the other
const soft = (k) => 0.5 - Math.cos(Math.PI * k) / 2;

export function createTour({ S, t, zoneName, fmt, stateOf, paint, standH, before, finder }) {
  const box = $('[data-tour]');
  const btn = $('[data-action="tour"]');
  if (!box || !btn) return null;
  const app = $('[data-app]');
  const name = $('[data-tour-name]', box);
  const num = $('[data-tour-num]', box);
  const line = $('[data-tour-line]', box);
  const dots = $('[data-tour-dots]', box);
  const bar = $('[data-tour-bar]', box);
  const ctl = $('[data-tour-ctl]', box);
  const last = $('[data-tour-last]', box);
  const pauseBtn = $('[data-action="tour-pause"]', box);
  let stops = [];
  let at = 0;
  let on = false;
  let paused = false;
  let timer = null;
  let token = 0;      // a newer stop, a pause or the end makes the older one's pending steps void
  let counting = 0;

  /* ─── The stops, from the data ─── */
  function plan() {
    const d = S.data;
    const free = (b) => stateOf(b) === 'available';
    const zones = [];
    for (const cat of new Set(d.booths.map((b) => b.cat))) {
      const list = d.booths.filter((b) => b.cat === cat);
      if (list.every((b) => stateOf(b) === 'held')) continue;
      const cx = list.reduce((s, b) => s + b.x + b.w / 2, 0) / list.length;
      const cz = list.reduce((s, b) => s + b.y + b.h / 2, 0) / list.length;
      zones.push({ kind: 'zone', cat, list, all: list.length, free: list.filter(free).length, c: [cx, cz] });
    }
    const general = zones.filter((z) => z.cat === 'unassigned');
    const rest = zones.filter((z) => z.cat !== 'unassigned');
    const ex = d.entrances.find((e) => e.id === 'exhibition') || d.entrances[0];
    let here = ex ? [ex.x + ex.w / 2, ex.y + ex.h / 2] : [0, 0];
    const far = (z) => Math.hypot(z.c[0] - here[0], z.c[1] - here[1]);
    const order = [];
    while (rest.length) {
      let k = 0;
      rest.forEach((z, i) => { if (far(z) < far(rest[k])) k = i; });
      const [z] = rest.splice(k, 1);
      order.push(z);
      here = z.c;
    }
    order.push(...general);
    return [
      { kind: 'open', total: d.booths.length, zones: order.length },
      ...order,
      { kind: 'close', total: d.booths.length, free: d.booths.filter(free).length },
    ];
  }

  /* Where the camera stands for a stop. */
  function pose(stop, i) {
    if (stop.kind !== 'zone') return { ...S.rig.startPose(), side: 0 };
    const pts = [];
    for (const b of stop.list) pts.push(V3(b.x, 0, b.y), V3(b.x + b.w, 0, b.y + b.h), V3(b.x, standH, b.y), V3(b.x + b.w, standH, b.y + b.h));
    const target = new THREE.Box3().setFromPoints(pts).getCenter(V3(0, 0, 0));
    target.y = 0;
    const q = Math.PI / 2;
    const side = i % 2 ? 1 : -1;
    const theta = Math.round(S.rig.hooks.defaultTheta() / q) * q + side * SWING;
    const size = new THREE.Box3().setFromPoints(pts).getSize(V3(0, 0, 0));
    const phi = !S.turned ? PHI_TALL : Math.max(size.x, size.z) > WIDE ? PHI_WIDE : PHI;
    const r = Math.max(22, S.rig.distanceToFit(pts, target, phi, theta, 0.08));
    return { target, phi, theta, r, side, pts };
  }
  const holdOf = (stop) => (stop.kind === 'zone' ? HOLD : stop.kind === 'open' ? OPEN : 0);

  /* ─── The caption ─── */
  function buildDots() {
    dots.replaceChildren();
    stops.forEach((s, i) => {
      if (s.kind !== 'zone') return;
      const d = document.createElement('button');
      d.type = 'button';
      d.style.setProperty('--z', S.zoneColour(s.cat));
      d.setAttribute('aria-label', zoneName(s.cat));
      d.title = zoneName(s.cat);
      d.dataset.i = i;
      d.addEventListener('click', () => go(i));
      dots.appendChild(d);
    });
  }
  function countTo(n) {
    const me = ++counting;
    const t0 = performance.now();
    const ms = S.rig.reduce ? 1 : 900;
    const step = (now) => {
      if (me !== counting) return;
      const k = Math.min(1, (now - t0) / ms);
      num.textContent = fmt(Math.round(n * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function caption(stop, { fresh = true } = {}) {
    const w = t();
    box.style.setProperty('--z', stop.kind === 'zone' ? S.zoneColour(stop.cat) : '#E3CFA4');
    name.textContent = stop.kind === 'zone' ? zoneName(stop.cat) : stop.kind === 'open' ? w.tourOpen : w.tourClose;
    const n = stop.kind === 'open' ? stop.total : stop.free;
    num.hidden = stop.kind === 'zone' && !stop.free;
    $('[data-tour-key]', box).hidden = stop.kind !== 'zone';
    $('[data-tour-held]', box).hidden = stop.kind !== 'zone' || !stop.list.some((b) => stateOf(b) === 'held');
    line.textContent = stop.kind === 'open' ? w.tourOpenLine(stop.total, stop.zones)
      : stop.kind === 'close' ? w.tourCloseLine(stop.free, stop.total)
        : stop.free ? w.tourFree(stop.free, stop.all) : w.tourNone;
    if (fresh) { countTo(n); box.classList.remove('is-new'); void box.offsetWidth; box.classList.add('is-new'); } else num.textContent = fmt(n);
    for (const d of dots.children) d.setAttribute('aria-current', String(Number(d.dataset.i) === at));
    const end = stop.kind === 'close';
    last.hidden = !end;
    pauseBtn.hidden = end;
    $('[data-action="tour-next"]', box).hidden = end;
    $('[data-action="tour-prev"]', box).disabled = at === 0;
    showPaused();
  }
  function showPaused() {
    pauseBtn.dataset.state = paused ? 'play' : 'pause';
    const label = paused ? t().tourPlay : t().tourPause;
    pauseBtn.setAttribute('aria-label', label);
    pauseBtn.title = label;
    box.classList.toggle('is-paused', paused);
  }
  function runBar(ms) {
    bar.style.transition = 'none';
    bar.style.transform = 'scaleX(0)';
    void bar.offsetWidth;
    bar.style.transition = `transform ${ms}ms linear`;
    bar.style.transform = 'scaleX(1)';
  }
  function freezeBar() {
    const m = getComputedStyle(bar).transform;
    bar.style.transition = 'none';
    bar.style.transform = m === 'none' ? 'scaleX(0)' : m;
  }

  /* ─── Going round ─── */
  function go(i) {
    if (!on) return;
    clearTimeout(timer);
    const me = ++token;
    at = Math.max(0, Math.min(stops.length - 1, i));
    paused = false;
    const stop = stops[at];
    caption(stop);
    S.tourMatch = stop.kind === 'zone' ? new Set(stop.list.map((b) => b.id)) : null;
    paint();
    const p = pose(stop, at);
    const from = S.rig.archState();
    const ms = stop.kind === 'zone' ? FLY : 2200;
    const hold = holdOf(stop);
    // A long way between two zones rises over the hall and comes down again.
    const arc = Math.min(0.55, from.target.distanceTo(p.target) / (from.r + p.r));
    S.rig.flyP(p, ms, {
      arc,
      then: () => {
        if (me !== token || paused || !hold || S.rig.reduce) return;
        // A slow sweep to the other side, a little nearer; never so near that the zone leaves the screen.
        let to = { theta: p.theta + 0.12, r: p.r * 0.97 };
        if (stop.kind === 'zone') {
          const theta = p.theta - p.side * SWING * 1.1;
          to = { theta, r: Math.max(p.r * 0.94, S.rig.distanceToFit(p.pts, p.target, p.phi, theta, 0.05)) };
        }
        S.rig.flyP(to, hold, { curve: soft });
      },
    });
    if (stop.kind === 'close') { bar.style.transition = 'none'; bar.style.transform = 'scaleX(1)'; return; }
    runBar(ms + hold);
    timer = setTimeout(() => { if (me === token) go(at + 1); }, ms + hold);
  }
  function pause() {
    if (!on || paused || stops[at].kind === 'close') return;
    paused = true;
    token++;
    clearTimeout(timer);
    S.rig.flight = null;
    freezeBar();
    showPaused();
  }
  function toggle() { if (paused) go(at); else pause(); }

  function start() {
    if (on) return;
    before();
    on = true;
    stops = plan();
    at = 0;
    buildDots();
    app.classList.add('is-touring');
    btn.setAttribute('aria-pressed', 'true');
    box.hidden = false;
    S.fresh = false;
    // The panel and the dock make way first, so each zone is framed in the screen the caption leaves.
    requestAnimationFrame(() => { S.rig.aim(); go(0); });
  }
  function stop({ back = true } = {}) {
    if (!on) return;
    on = false;
    paused = false;
    token++;
    counting++;
    clearTimeout(timer);
    box.hidden = true;
    app.classList.remove('is-touring');
    btn.setAttribute('aria-pressed', 'false');
    S.tourMatch = null;
    paint();
    S.rig.aim();
    if (back) S.rig.home();
  }

  btn.addEventListener('click', () => (on ? stop() : start()));
  pauseBtn.addEventListener('click', toggle);
  $('[data-action="tour-prev"]', box).addEventListener('click', () => go(at - 1));
  $('[data-action="tour-next"]', box).addEventListener('click', () => go(at + 1));
  $('[data-action="tour-end"]', box).addEventListener('click', () => stop());
  $('[data-action="tour-again"]', box).addEventListener('click', () => go(0));
  $('[data-action="tour-find"]', box)?.addEventListener('click', () => { stop({ back: false }); finder?.show(); });
  // Moving the hall is taking the camera: the tour waits (and, at its end, simply steps aside).
  S.rig.arch.addEventListener('start', () => {
    if (!on) return;
    if (stops[at].kind === 'close') stop({ back: false });
    else pause();
  });

  return {
    get on() { return on; },
    start, stop, pause,
    /* The screen turned (a tablet on its side): the current stop again, framed for the new shape. */
    replay() { if (on && !paused) go(at); },
    words() { if (on) { buildDots(); caption(stops[at], { fresh: false }); } },
    /* A presenter's keys. Returns true when the tour used the key. */
    key(e) {
      if (!on || e.target.closest?.('input, textarea, select')) return false;
      const rtl = document.documentElement.dir === 'rtl';
      const fwd = rtl ? 'ArrowLeft' : 'ArrowRight';
      const bwd = rtl ? 'ArrowRight' : 'ArrowLeft';
      if (e.key === 'Escape') stop();
      else if (e.key === ' ' && !e.target.closest?.('button, a')) toggle();
      else if (e.key === fwd || e.key === 'PageDown') { if (stops[at].kind !== 'close') go(at + 1); }
      else if (e.key === bwd || e.key === 'PageUp') go(at - 1);
      else return false;
      e.preventDefault();
      return true;
    },
  };
}
