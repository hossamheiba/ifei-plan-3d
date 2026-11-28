/* Moving about the hall: ready views (the whole hall, the entrance, the conference gate, the conference room, each
   zone), and the list of every booth for the keyboard and screen readers. Nothing here invents a place: every view is
   framed on the plan's own booths, doors and rooms. */
import * as THREE from 'three';
import { CONFERENCE_ROOM, WORKSHOPS_X, STAND_H } from './config.js';
import { stateOf } from './data.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const $ = (s, r = document) => r.querySelector(s);

export function createInteraction({ S, select, t, zoneName }) {
  /* ─── Ready views ─── */
  const viewsBtn = $('[data-action="views"]');
  const viewsBox = $('[data-views]');
  function views() {
    const d = S.data;
    const out = [{ id: 'whole', label: t().viewWhole }];
    if (d.entrances.some((e) => e.id === 'exhibition')) out.push({ id: 'entrance', label: t().viewEntrance });
    if (d.entrances.some((e) => e.id === 'conference')) out.push({ id: 'gate', label: t().viewGate }, { id: 'conference', label: t().conferenceHall });
    const cats = [...new Set(d.booths.map((b) => b.cat))].filter((c) => c !== 'unassigned').sort((a, b) => zoneName(a).localeCompare(zoneName(b), S.lang));
    for (const cat of cats) out.push({ id: `zone:${cat}`, cat, label: zoneName(cat) });
    return out;
  }
  function go(view) {
    const rig = S.rig;
    const d = S.data;
    if (view.id === 'whole') { rig.home(); return; }
    const ex = d.entrances.find((e) => e.id === 'exhibition');
    const cf = d.entrances.find((e) => e.id === 'conference');
    let box;
    if (view.id === 'entrance') box = [0, ex.y - 8, 18, ex.y + ex.h + 8];
    else if (view.id === 'gate') box = [cf.x - 10, 22, cf.x + cf.w + 10, 42];
    else if (view.id === 'conference') box = [CONFERENCE_ROOM.x, 0, WORKSHOPS_X, CONFERENCE_ROOM.h];
    else {
      const list = d.booths.filter((b) => b.cat === view.cat);
      const x0 = Math.min(...list.map((b) => b.x));
      const z0 = Math.min(...list.map((b) => b.y));
      const x1 = Math.max(...list.map((b) => b.x + b.w));
      const z1 = Math.max(...list.map((b) => b.y + b.h));
      box = [x0, z0, x1, z1];
    }
    const pts = [V3(box[0], 0, box[1]), V3(box[2], 0, box[3]), V3(box[0], STAND_H, box[1]), V3(box[2], STAND_H, box[3])];
    rig.frame(pts, { minRadius: 18 });
  }
  function openViews(open) {
    viewsBox.hidden = !open;
    viewsBtn.setAttribute('aria-expanded', String(open));
    if (!open) return;
    viewsBox.replaceChildren();
    for (const v of views()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.textContent = v.label;
      b.addEventListener('click', () => { openViews(false); go(v); });
      viewsBox.appendChild(b);
    }
    viewsBox.querySelector('button')?.focus();
  }
  viewsBtn.addEventListener('click', () => openViews(viewsBox.hidden));
  document.addEventListener('pointerdown', (e) => { if (!viewsBox.hidden && !e.target.closest('[data-views], [data-action="views"]')) openViews(false); });
  viewsBox.addEventListener('keydown', (e) => {
    const items = [...viewsBox.querySelectorAll('button')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { items[(i + 1) % items.length].focus(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { items[(i - 1 + items.length) % items.length].focus(); e.preventDefault(); }
    if (e.key === 'Escape') { openViews(false); viewsBtn.focus(); }
  });

  /* ─── Every booth, as a list ─── */
  const ul = $('[data-booth-list]');
  function buildList() {
    ul.replaceChildren();
    const list = S.data.booths.filter((b) => !S.filter || b.cat === S.filter).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
    for (const b of list) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.id = b.id;
      const st = stateOf(b);
      btn.innerHTML = '<b dir="ltr"></b><span></span><small></small>';
      btn.children[0].textContent = b.id;
      btn.children[1].textContent = b.org ? (b.org[S.lang] || b.org.ar).split(/[.\n]/)[0] : zoneName(b.cat);
      btn.children[2].textContent = t()[st];
      btn.children[2].className = `s-${st}`;
      btn.setAttribute('aria-label', [`${t().booth} ${b.id}`, `${b.area} ${t().sqm}`, t()[st], zoneName(b.cat)].join(S.lang === 'ar' ? '، ' : ', '));
      btn.addEventListener('click', () => select(b.id));
      li.appendChild(btn);
      ul.appendChild(li);
    }
    markList();
  }
  function markList() {
    for (const btn of ul.querySelectorAll('button')) {
      if (btn.dataset.id === S.selected?.id) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    }
  }

  return { buildList, markList, frame() {}, relayout() {} };
}
