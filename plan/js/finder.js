/* «اقترح لي جناح»: the visitor says what they can spend, the size they need and the zone they want; the plan lights
   the available booths that fit and quietens the rest, frames them, and lists them, cheapest first or nearest a door.
   Everything comes from the plan's own data (price before VAT, area, zone, state); nothing is estimated. A booth from
   the list opens its card; closing the card comes back to the list. */
import * as THREE from 'three';

const $ = (s, r = document) => r.querySelector(s);

export function createFinder({ S, select, t, zoneName, fmt, paint, bestRoute, stateOf, wake, standH }) {
  const box = $('[data-finder]');
  const btn = $('[data-action="finder"]');
  const budget = $('[data-budget]', box);
  const budgetOut = $('[data-budget-out]', box);
  const areasBox = $('[data-areas]', box);
  const zoneSel = $('[data-fzone]', box);
  const count = $('[data-fcount]', box);
  const list = $('[data-flist]', box);
  const choice = { budget: Infinity, area: 0, zone: '', sort: 'price' };
  const doorWay = new Map();   // booth id → metres from its nearest door (found once, when asked to sort by it)
  let active = false;

  const available = () => S.data.booths.filter((b) => stateOf(b) === 'available' && b.price);
  const price = (b) => Number(b.price);
  const metres = (b) => {
    if (!doorWay.has(b.id)) doorWay.set(b.id, bestRoute(b, 'auto')?.length ?? Infinity);
    return doorWay.get(b.id);
  };

  /* The choices, built from what is on offer now. */
  function build() {
    const av = available();
    const lo = Math.floor(Math.min(...av.map(price)) / 1000) * 1000;
    const hi = Math.ceil(Math.max(...av.map(price)) / 1000) * 1000;
    Object.assign(budget, { min: lo, max: hi, step: 1000 });
    budget.value = Number.isFinite(choice.budget) ? Math.min(hi, Math.max(lo, choice.budget)) : hi;
    areasBox.replaceChildren();
    const areas = [...new Set(av.map((b) => b.area))].sort((a, b) => a - b);
    for (const a of [0, ...areas]) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'finder__chip';
      chip.setAttribute('aria-pressed', String(choice.area === a));
      chip.textContent = a ? `${a} ${t().sqm}` : t().anyArea;
      chip.addEventListener('click', () => { choice.area = a; build(); run(true); });
      areasBox.appendChild(chip);
    }
    zoneSel.replaceChildren();
    const zones = [...new Set(av.map((b) => b.cat))].sort((a, b) => (a === 'unassigned') - (b === 'unassigned') || zoneName(a).localeCompare(zoneName(b), S.lang));
    for (const z of ['', ...zones]) {
      const o = document.createElement('option');
      o.value = z;
      o.textContent = z ? zoneName(z) : t().anyZone;
      o.selected = choice.zone === z;
      zoneSel.appendChild(o);
    }
    for (const b of box.querySelectorAll('[data-sort] button')) b.setAttribute('aria-checked', String(b.dataset.v === choice.sort));
    showBudget();
  }
  function showBudget() {
    const max = Number(budget.max);
    budgetOut.textContent = Number(budget.value) >= max ? t().anyBudget : `${t().upTo} ${fmt(Number(budget.value))} ⃁`;
  }

  /* The booths that fit; lit on the plan, framed, listed. */
  function run(frame) {
    const cap = Number(budget.value) >= Number(budget.max) ? Infinity : Number(budget.value);
    choice.budget = cap;
    const found = available().filter((b) => price(b) <= cap && (!choice.area || b.area === choice.area) && (!choice.zone || b.cat === choice.zone));
    found.sort(choice.sort === 'door' ? (a, b) => metres(a) - metres(b) || price(a) - price(b) : (a, b) => price(a) - price(b) || b.area - a.area);
    S.match = new Set(found.map((b) => b.id));
    paint();
    count.textContent = found.length ? t().found(found.length) : t().foundNone;
    list.replaceChildren();
    for (const b of found.slice(0, 8)) {
      const li = document.createElement('li');
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'finder__row';
      row.style.setProperty('--z', S.zoneColour(b.cat));
      const way = choice.sort === 'door' && Number.isFinite(metres(b)) ? ` · ${fmt(metres(b))} ${t().metre} ${t().fromDoor}` : '';
      row.innerHTML = '<b dir="ltr"></b><span></span><em></em>';
      row.children[0].textContent = b.id;
      row.children[1].textContent = `${zoneName(b.cat)} · ${b.area} ${t().sqm}${way}`;
      row.children[2].textContent = `${fmt(price(b))} ⃁`;
      row.addEventListener('click', () => { hide(); select(b.id); });
      li.appendChild(row);
      list.appendChild(li);
    }
    if (found.length > 8) {
      const li = document.createElement('li');
      li.className = 'finder__more';
      li.textContent = t().foundMore(found.length - 8);
      list.appendChild(li);
    }
    if (frame && found.length) {
      const pts = [];
      for (const b of found) pts.push(new THREE.Vector3(b.x, 0, b.y), new THREE.Vector3(b.x + b.w, 0, b.y + b.h), new THREE.Vector3(b.x, standH, b.y), new THREE.Vector3(b.x + b.w, standH, b.y + b.h));
      S.fresh = false;
      S.rig.frame(pts, { minRadius: 26 });
    }
    wake();
  }

  function show() {
    if (S.selected) S.closeCard?.();
    active = true;
    box.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    build();
    run(true);
    S.rig.aim();
  }
  function hide() {
    box.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    S.rig.aim();
  }
  /* Done with it: the whole plan back as it was. */
  function close() {
    active = false;
    hide();
    S.match = null;
    paint();
    wake();
  }

  btn.addEventListener('click', () => (box.hidden ? show() : close()));
  $('[data-action="finder-close"]', box).addEventListener('click', close);
  $('[data-action="finder-reset"]', box).addEventListener('click', () => { Object.assign(choice, { budget: Infinity, area: 0, zone: '', sort: 'price' }); build(); run(true); });
  budget.addEventListener('input', () => { showBudget(); run(false); });
  budget.addEventListener('change', () => run(true));
  zoneSel.addEventListener('change', () => { choice.zone = zoneSel.value; run(true); });
  for (const b of box.querySelectorAll('[data-sort] button')) b.addEventListener('click', () => { choice.sort = b.dataset.v; build(); run(false); });

  return {
    get active() { return active; },
    show, hide, close,
    /* After a booth's card closes: back to the list, if the list brought it. */
    back() { if (active) { box.hidden = false; btn.setAttribute('aria-expanded', 'true'); run(false); S.rig.aim(); } },
    words() { if (!box.hidden) { build(); run(false); } },
  };
}
