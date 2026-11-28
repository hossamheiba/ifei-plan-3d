/* مخطط المعرض · IFEi 2027 — the page: data, the built hall, its view, and the interface around it. */
import * as THREE from 'three';
import { ZONE, STAND_H, T } from './config.js';
import { loadData, stateOf } from './data.js';
import { concrete, carpet, brushed, hatch, contactShadow, hallEnvironment, setAnisotropy, Atlas, QuadBatch } from './materials.js';
import { buildHall } from './hall.js';
import { buildStands } from './stands.js';
import { buildGrid, bestRoute, drawRoute, clearRoute, animateRoute, currentRoute } from './route.js';
import { CameraRig } from './cameras.js';
import { createRenderer, addLights, Pipeline, styleScene } from './render.js';
import { createInteraction } from './interact.js';
import { logoBoard, bandedShot, shotCamera } from './trylogo.js';
import { createFinder } from './finder.js';
import { createTour } from './tour.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window */ } },
};

const app = $('[data-app]');
const stage = $('[data-stage]');
const canvas = $('[data-scene]');
const card = $('[data-card]');
const panel = $('[data-panel]');
const tip = $('[data-tip]');
const coarse = matchMedia('(pointer: coarse)').matches;
const small = Math.min(screen.width, screen.height) < 700;
const params = new URLSearchParams(location.search);
// Inside a page (the exhibition page's frame): the page decides when the plan is opened to full size.
const EMBED = params.has('embed');

const S = {
  lang: T[params.get('lang')] ? params.get('lang') : (store.get('plan-lang') || 'ar'),
  data: null, logos: new Map(), mats: null, renderer: null, pipeline: null, rig: null, scene: new THREE.Scene(),
  world: null, concept: null, stands: null, quadMeshes: [], ctx: null,
  selected: null, hovered: null, route: null, doorChoice: 'exhibition', filter: null,
  colourMode: 'zone', equipped: true, conceptOn: true, details: true,
  turned: true, awake: true,
};
if (!T[S.lang]) S.lang = 'ar';
const t = () => T[S.lang];
const fmt = (n, d = 0) => new Intl.NumberFormat('en-US', { maximumFractionDigits: d }).format(n);
const zoneName = (cat) => (cat === 'unassigned' ? t().general : S.data.categories[cat]?.[S.lang] || cat);
const wake = () => { S.awake = true; };
let ui = null;
let finder = null;
let tour = null;

/* ─── Text in the atlas ─── */
const measureCanvas = document.createElement('canvas').getContext('2d');
function measure(text, weight, px) { measureCanvas.font = `${weight} ${px}px Cairo, sans-serif`; return measureCanvas.measureText(text).width; }
function fitText(g, text, weight, px, width) {
  let size = px;
  g.font = `${weight} ${Math.round(size)}px Cairo, sans-serif`;
  while (size > 8 && g.measureText(text).width > width) { size *= 0.93; g.font = `${weight} ${Math.round(size)}px Cairo, sans-serif`; }
  return size;
}
const axes = () => (S.turned
  ? { right: V3(0, 0, -1), up: V3(-1, 0, 0), theta: Math.PI / 2 }
  : { right: V3(1, 0, 0), up: V3(0, 0, -1), theta: 0 });

/* ─── Building the world from the data ─── */
function dispose(obj) {
  const keep = new Set([S.mats.floor.map, S.mats.floor.roughnessMap, S.mats.floor.normalMap, S.mats.carpet.normalMap, S.mats.carpet.map, S.mats.brushed, S.mats.hatch]);
  obj.traverse((n) => {
    n.geometry?.dispose();
    for (const m of [].concat(n.material || [])) {
      for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k] && !keep.has(m[k])) m[k].dispose();
      m.dispose();
    }
  });
}
function buildWorld() {
  if (S.world) { S.scene.remove(S.world); dispose(S.world); }
  clearRoute(S.world || new THREE.Group());
  const world = new THREE.Group();
  const concept = new THREE.Group();
  world.add(concept);
  const pending = [];
  const contacts = [];
  S.details = true;
  const ctx = {
    data: S.data, lang: S.lang, words: t(), mats: S.mats, logos: S.logos, patron: S.patron, group: world, concept,
    atlas: new Atlas(4096, small ? 0.5 : 0.6), axes: axes(), turned: S.turned, small, equipped: S.equipped,
    zoneName, fitText, measure,
    quad: (batch, centre, right, up, w, h, item, owner) => pending.push({ batch, centre, right: right.clone(), up: up.clone(), w, h, item, owner }),
    /* A contact shadow on the floor along the line a→b, falling toward `dir`, `width` wide, starting `offset` out. */
    contact: (a, b, dir, width, offset, y) => contacts.push({ a: a.clone(), b: b.clone(), dir: dir.clone().normalize(), width, offset, y }),
  };
  buildHall(ctx);
  // A logo tried on a booth belonged to the world being replaced.
  S.logoMesh = null;
  S.logoOn = null;
  const stands = buildStands(ctx);
  ctx.atlas.build();
  const batches = { decals: new QuadBatch(), letters: new QuadBatch(), boards: new QuadBatch(), conceptBoards: new QuadBatch(), screens: new QuadBatch() };
  for (const q of pending) batches[q.batch].add(q.centre, q.right, q.up, q.w, q.h, q.item, q.owner);
  const tex = ctx.atlas.texture;
  // Booth numbers and the zones' painted names are soft-edged see-through layers lying on the floor. Each has a fixed
  // place in the drawing order (contact shadows 1, names 2, numbers 3, glass 5), so their order never changes as the
  // camera turns, and blending (not alpha-to-coverage) keeps small text from crawling.
  const decals = batches.decals.mesh(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, vertexColors: true, toneMapped: false }));
  decals.renderOrder = 3;
  const letters = batches.letters.mesh(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  letters.renderOrder = 2;
  const boards = batches.boards.mesh(new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.55, metalness: 0 }));
  const cboards = batches.conceptBoards.mesh(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }));
  const screens = batches.screens.mesh(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  world.add(decals, letters, boards, contactMesh(contacts));
  // The banners' words hang with the banners (hidden with them in the map view); the stage screen stays.
  (ctx.banners || concept).add(cboards);
  concept.add(screens);
  S.quadMeshes = [decals, boards];
  ctx.quadMeshes = S.quadMeshes;
  S.world = world;
  S.concept = concept;
  S.ctx = ctx;
  S.stands = stands;
  S.scene.add(world);
  concept.visible = S.conceptOn;
  paint();
  S.renderer.shadowMap.needsUpdate = true;
  wake();
}

/* Every contact shadow in one draw: flat strips with a gradient, drawn first among the see-through things. */
function contactMesh(list) {
  S.mats.contact ||= contactShadow();
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: S.mats.contact, transparent: true, depthWrite: false, side: THREE.DoubleSide }), list.length);
  const m = new THREE.Matrix4();
  list.forEach((c, i) => {
    const along = c.b.clone().sub(c.a);
    const mid = c.a.clone().add(c.b).multiplyScalar(0.5).addScaledVector(c.dir, c.offset + c.width / 2);
    mid.y = c.y;
    m.makeBasis(along, c.dir.clone().multiplyScalar(c.width), V3(0, 1, 0)).setPosition(mid);
    mesh.setMatrixAt(i, m);
  });
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  return mesh;
}

/* Parts thinner than a pixel at this distance (spot lamps, ropes, stanchions, posts) wait until the camera is near
   enough to draw them as lines: sub-pixel parts are what shimmer in motion. */
function details(cam) {
  S.ctx.cablesNear?.(cam.position);
  const h = S.rig.h || 1;
  const d = cam.position.distanceTo(S.rig.arch.target);
  const ppm = h / (2 * d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
  const want = S.details ? ppm > 14 : ppm > 18;
  const near = ppm > 34;
  if (S.ctx.seating && S.ctx.seating.chairs.visible !== near) {
    S.ctx.seating.chairs.visible = near;
    S.ctx.seating.benches.visible = !near;
    S.renderer.shadowMap.needsUpdate = true;
  }
  if (want === S.details) return;
  S.details = want;
  for (const k of DETAIL) if (S.stands.meshes[k]) S.stands.meshes[k].visible = want;
  if (S.ctx.wallBase) S.ctx.wallBase.visible = want;
}

/* The fine parts a distance hides. */
const DETAIL = ['spot', 'lens', 'rope', 'stanchion', 'post', 'rail', 'stripe'];

function paint() {
  S.stands?.paint({ hovered: S.hovered, selected: S.selected?.id, filter: S.filter, match: S.tourMatch || S.match,
    // On a zone of «جولة في المعرض» its booths show what is free (green) and what is taken: the figure, on the plan.
    colourMode: S.tourMatch ? 'state' : S.colourMode });
  wake();
}

/* ─── What covers the stage ─── */
function covers() {
  const s = stage.getBoundingClientRect();
  const out = { l: 0, r: 0, t: 0, b: 0 };
  const take = (rect) => {
    if (!rect || !rect.width || rect.top >= s.bottom || rect.bottom <= s.top || rect.left >= s.right || rect.right <= s.left) return;
    if (rect.width >= s.width * 0.8) {
      if (rect.top < s.top + s.height / 2) out.t = Math.max(out.t, rect.bottom - s.top + 8);
      else out.b = Math.max(out.b, s.bottom - rect.top + 8);
      return;
    }
    if (rect.left + rect.width / 2 > s.left + s.width / 2) out.r = Math.max(out.r, s.right - rect.left + 14);
    else out.l = Math.max(out.l, rect.right - s.left + 14);
  };
  take($('[data-bar]').getBoundingClientRect());
  if (!panel.classList.contains('is-closed')) take(panel.getBoundingClientRect());
  // «جولة في المعرض»: its caption at the bottom, whatever its width.
  const tr = $('[data-tour]');
  if (tr && !tr.hidden) out.b = Math.max(out.b, s.bottom - tr.getBoundingClientRect().top + 10);
  // «اقترح لي جناح» stands where the card does: beside the plan, or a sheet at the bottom on a phone.
  const fnd = $('[data-finder]');
  if (fnd && !fnd.hidden) {
    if (fnd.offsetWidth >= innerWidth * 0.8) out.b = Math.max(out.b, fnd.offsetHeight + 8);
    else take(fnd.getBoundingClientRect());
  }
  if (!card.hidden) {
    // On a phone the card is a sheet at the bottom, however tall it grows (taller than half the screen, the general
    // rule took it for a cover at the top, and the free part of the screen came out negative).
    if (card.offsetWidth >= innerWidth * 0.8) out.b = Math.max(out.b, card.offsetHeight + 8);
    else take(card.getBoundingClientRect());
  }
  if (!app.classList.contains('is-embed')) out.b = Math.max(out.b, 76);
  return out;
}
function hallPoints() {
  const { W, H } = S.data.frame;
  const pts = [];
  for (const [x, z] of [[0, 0], [W, 0], [0, H], [W, H]]) pts.push(V3(x, 0, z), V3(x, STAND_H, z));
  return pts;
}

/* ─── Choosing a booth ─── */
function select(id, { move = true } = {}) {
  const b = S.data.booths.find((x) => x.id === id);
  if (!b) return;
  if (S.logoOn && S.logoOn !== id) removeLogo();
  if (tour?.on) tour.stop({ back: false });
  finder?.hide();
  S.selected = b;
  S.fresh = false;
  // From the door chosen (the exhibition entrance unless the visitor picks another); the nearest if no aisle reaches it.
  S.route = bestRoute(b, S.doorChoice) || bestRoute(b, 'auto');
  drawRoute(S.world, S.route, b, STAND_H);
  fillCard(b, S.route);
  app.classList.add('has-selection');
  paint();
  S.rig.aim();
  history.replaceState(null, '', `${location.pathname}${location.search}#${id}`);
  if (move) {
    // The booth framed with its way from the door.
    const pts = (S.route?.points || []).map(([x, z]) => V3(x, 0, z));
    for (const [x, z] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) pts.push(V3(x, 0, z), V3(x, STAND_H + 2.6, z));
    S.rig.frame(pts);
  }
  updateDock();
  ui?.markList();
}
function deselect() {
  removeLogo();
  S.selected = null;
  S.route = null;
  clearRoute(S.world);
  card.hidden = true;
  app.classList.remove('has-selection');
  paint();
  S.rig.aim();
  history.replaceState(null, '', `${location.pathname}${location.search}`);
  updateDock();
  ui?.markList();
  // A booth opened from «اقترح لي جناح»: closing its card comes back to the list.
  finder?.back();
}
function fillCard(b, route) {
  const w = t();
  const state = stateOf(b);
  card.style.setProperty('--z', ZONE[b.cat] || ZONE.unassigned);
  $('[data-card-zone]', card).textContent = zoneName(b.cat);
  $('[data-card-id]', card).textContent = b.id;
  const badge = $('[data-card-badge]', card);
  badge.className = `badge badge--${state}`;
  badge.textContent = state === 'held' ? (b.held ? w.heldFor[b.held] || w.held : w.notOffered) : w[state];
  const note = $('[data-card-note]', card);
  note.hidden = !b.note;
  note.textContent = b.note;
  const org = $('[data-card-org]', card);
  org.hidden = !(state === 'booked' && b.org);
  if (!org.hidden) {
    const logo = $('[data-card-logo]', card);
    logo.hidden = !b.org.logo;
    if (b.org.logo) { logo.src = b.org.logo; logo.alt = b.org[S.lang] || b.org.ar; }
    $('[data-card-org-name]', card).textContent = b.org[S.lang] || b.org.ar;
  }
  // The sides in the order the sheet prints them, kept left to right inside Arabic text.
  $('[data-card-area]', card).textContent = `${b.area} ${w.sqm} · ⁦${fmt(b.mw, 1)}×${fmt(b.mh, 1)}⁩ ${w.metre}`;
  $('[data-card-type]', card).textContent = w.types[b.type];
  // What the position means, from the booth's own sides: those with no neighbour or wall against them (data.js).
  const open = b.closed ? Object.values(b.closed).filter((c) => !c).length : 0;
  const openNote = $('[data-card-open]', card);
  if (openNote) { openNote.hidden = !open; openNote.textContent = open ? w.openSides(open) : ''; }
  const priceRow = $('[data-card-price-row]', card);
  priceRow.hidden = state !== 'available' || !b.price;
  if (!priceRow.hidden) $('[data-card-price]', card).textContent = `${fmt(Number(b.price))} ⃁`;
  for (const [key, on, label] of [['power', b.power, w.power], ['wifi', b.wifi, w.wifi]]) {
    const mark = $(`[data-card-${key}]`, card);
    mark.classList.toggle('is-no', !on);
    mark.title = `${label}: ${on ? w.yes : w.no}`;
    mark.setAttribute('aria-label', mark.title);
  }
  $('[data-card-actions]', card)?.classList.toggle('has-price', !priceRow.hidden);
  $$('[data-door]', card).forEach((n) => n.setAttribute('aria-checked', String(n.dataset.door === S.doorChoice)));
  $('[data-route-line]', card).innerHTML = route ? w.walk(fmt(route.length), route.door[S.lang], w.time(route.length / 1.2)) : w.noRoute;
  const book = $('[data-card-book]', card);
  book.hidden = state !== 'available';
  book.href = `https://ifei-sa.com/${S.lang}/exhibition?booth=${encodeURIComponent(b.id)}#plan`;
  fillNear(b);
  fillLogo(b);
  card.hidden = false;
}

/* ─── «جيرانك»: booked booths with a published exhibitor within NEAR metres of this one, edge to edge (beside it, or
   across its aisle), nearest first. Only names the site publishes; nothing is guessed. ─── */
const NEAR = 3.5;
function neighbours(b) {
  const gap = (o) => Math.hypot(Math.max(0, o.x - (b.x + b.w), b.x - (o.x + o.w)), Math.max(0, o.y - (b.y + b.h), b.y - (o.y + o.h)));
  return S.data.booths
    .filter((o) => o !== b && o.org && stateOf(o) === 'booked' && gap(o) <= NEAR)
    .sort((a, c) => gap(a) - gap(c))
    .slice(0, 3);
}
function fillNear(b) {
  const box = $('[data-card-near]', card);
  if (!box) return;
  const list = $('[data-card-near-list]', card);
  const near = neighbours(b);
  box.hidden = !near.length;
  list.replaceChildren();
  for (const o of near) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'near__item';
    const name = (o.org[S.lang] || o.org.ar).split(/[.\n]/)[0].trim();
    if (o.org.logo) { const img = document.createElement('img'); img.src = o.org.logo; img.alt = ''; item.appendChild(img); }
    const span = document.createElement('span');
    span.textContent = name;
    const id = document.createElement('small');
    id.dir = 'ltr';
    id.textContent = o.id;
    item.append(span, id);
    item.title = `${name} · ${o.id}`;
    item.addEventListener('click', () => select(o.id));
    list.appendChild(item);
  }
}

/* ─── «جرّب شعارك على الجناح» (js/trylogo.js): only on an available booth; the logo stays in the browser ─── */
const logoFile = $('[data-logo-file]');
const mark = new Image();
mark.src = 'img/ifei-mark-white.svg';
function fillLogo(b) {
  const box = $('[data-trylogo]', card);
  if (!box) return;
  box.hidden = stateOf(b) !== 'available';
  if (box.hidden) return;
  const on = S.logoOn === b.id;
  $('[data-action="try-logo"]', card).hidden = on;
  $('[data-trylogo-done]', card).hidden = !on;
  $('[data-trylogo-label]', card).textContent = S.logoImg ? t().logoHere : t().tryLogo;
}
function removeLogo() {
  if (!S.logoMesh) { S.logoOn = null; return; }
  S.world.remove(S.logoMesh);
  S.logoMesh.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); } });
  S.logoMesh = null;
  S.logoOn = null;
  S.renderer.shadowMap.needsUpdate = true;
  wake();
}
function putLogo() {
  const b = S.selected;
  if (!b || !S.logoImg || stateOf(b) !== 'available') return;
  removeLogo();
  const { group, view, points } = logoBoard(b, S.logoImg, { maxAniso: S.renderer.capabilities.getMaxAnisotropy() });
  S.world.add(group);
  S.logoMesh = group;
  S.logoOn = b.id;
  S.logoView = { view, points };
  S.renderer.shadowMap.needsUpdate = true;
  S.fresh = false;
  // Far enough for the whole booth in the part of the screen the card leaves free (on a phone, above the card).
  const fit = S.rig.distanceToFit(points, view.target, view.phi, view.theta);
  S.rig.flyP({ ...view, r: fit < 60 ? Math.max(view.r, fit) : view.r }, 1300);
  fillLogo(b);
  wake();
}
function readLogo(file) {
  if (!file || !/^image\//.test(file.type)) return;
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    if (S.logoUrl) URL.revokeObjectURL(S.logoUrl);
    S.logoUrl = url;
    S.logoImg = img;
    putLogo();
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}
/* The picture: always 1600 × 1000 whatever the screen, the booth fitted in it, the route and the booth's tag set aside,
   a band naming the booth. The renderer is put back at once; only the encoding waits. */
async function logoShot() {
  const b = S.selected;
  if (!b || !S.logoView) return;
  const fx = currentRoute();
  if (fx) fx.group.visible = false;
  const dpr = S.renderer.getPixelRatio();
  S.renderer.setPixelRatio(1);
  S.renderer.setSize(1600, 1000, false);
  S.renderer.render(S.scene, shotCamera(S.rig.pcam, S.logoView.view, S.logoView.points, 1.6));
  const w = t();
  const picture = bandedShot(canvas, [`${w.booth} ${b.id} · ${zoneName(b.cat)}`, `${b.area} ${w.sqm} · ${w.subtitle}`], mark.complete ? mark : null);
  S.renderer.setPixelRatio(dpr);
  S.pipeline.resize(S.rig.w, S.rig.h);
  if (fx) fx.group.visible = true;
  wake();
  const blob = await new Promise((resolve) => picture.toBlob(resolve, 'image/png'));
  if (!blob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `IFEi2027-${b.id}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ─── Pointing ─── */
function shown(o) {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pick(x, y) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, S.rig.camera);
  // Only what is drawn can be pointed at: a hidden set of stands (the other view's) never catches the pointer.
  const hits = ray.intersectObjects([...S.stands.pickables, ...S.quadMeshes].filter(shown), false);
  for (const h of hits) {
    const owner = h.object.userData.owner;
    const i = h.instanceId !== undefined && h.object.isInstancedMesh ? owner[h.instanceId] : owner?.[h.face?.a];
    if (i >= 0) return S.data.booths[i].id;
    if (h.object.isInstancedMesh && owner) continue;
    break;
  }
  return null;
}
function setupPointer() {
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, b: e.button }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || down.b !== 0) { down = null; return; }
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 6) return;
    const id = pick(e.clientX, e.clientY);
    if (id) select(id);
  });
  let pending = null;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) { hover(null); return; }
    const first = !pending;
    pending = e;
    if (first) requestAnimationFrame(() => { const p = pending; pending = null; hover(pick(p.clientX, p.clientY), p.clientX, p.clientY); });
  });
  canvas.addEventListener('pointerleave', () => hover(null));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}
function hover(id, x, y) {
  if (id !== S.hovered) { S.hovered = id; paint(); canvas.style.cursor = id ? 'pointer' : ''; }
  if (!id) { tip.hidden = true; return; }
  const b = S.data.booths.find((q) => q.id === id);
  const state = stateOf(b);
  const who = b.org && state === 'booked' ? ` · ${(b.org[S.lang] || b.org.ar).split(/[.\n]/)[0]}` : '';
  tip.textContent = `${b.id} · ${b.area} ${t().sqm} · ${t()[state]}${who}`;
  tip.dataset.state = state;
  const r = stage.getBoundingClientRect();
  tip.style.left = `${x - r.left}px`;
  tip.style.top = `${y - r.top}px`;
  tip.hidden = false;
}

/* ─── The panel: figures, zones, view ─── */
function buildZones() {
  const list = $('[data-zones]');
  list.replaceChildren();
  const cats = [...new Set(S.data.booths.map((b) => b.cat))].sort((a, b) => (a === 'unassigned') - (b === 'unassigned') || zoneName(a).localeCompare(zoneName(b), S.lang));
  for (const cat of cats) {
    const all = S.data.booths.filter((b) => b.cat === cat);
    const free = all.filter((b) => stateOf(b) === 'available').length;
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.setProperty('--z', ZONE[cat] || ZONE.unassigned);
    btn.setAttribute('aria-pressed', String(S.filter === cat));
    btn.innerHTML = '<i class="dot"></i><span></span><small dir="ltr"></small>';
    btn.children[1].textContent = zoneName(cat);
    btn.children[2].textContent = `${free}/${all.length}`;
    btn.addEventListener('click', () => setFilter(S.filter === cat ? null : cat));
    li.appendChild(btn);
    list.appendChild(li);
  }
}
function setFilter(cat) {
  S.filter = cat;
  buildZones();
  ui?.buildList();
  paint();
  if (cat) {
    const pts = [];
    for (const b of S.data.booths.filter((x) => x.cat === cat)) pts.push(V3(b.x, 0, b.y), V3(b.x + b.w, 0, b.y + b.h), V3(b.x, STAND_H, b.y), V3(b.x + b.w, STAND_H, b.y + b.h));
    S.rig.frame(pts, { minRadius: 28 });
  } else if (!S.selected) S.rig.home();
}
function stats() {
  const n = (s) => S.data.booths.filter((b) => stateOf(b) === s).length;
  $('[data-stat="total"]').textContent = S.data.booths.length;
  $('[data-stat="available"]').textContent = n('available');
  $('[data-stat="booked"]').textContent = n('booked');
  $('[data-stat="held"]').textContent = n('held');
}
function setSeg(name, value) {
  $$(`[data-seg="${name}"] button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === value)));
}
function applyWords() {
  const w = t();
  document.documentElement.lang = S.lang;
  document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
  document.title = `${w.title} · IFEi 2027`;
  $$('[data-t]').forEach((n) => { const v = w[n.dataset.t]; if (typeof v === 'string') n.textContent = v; });
  $$('[data-t-placeholder]').forEach((n) => { n.placeholder = w[n.dataset.tPlaceholder]; });
  $$('[data-t-label]').forEach((n) => { n.setAttribute('aria-label', w[n.dataset.tLabel]); n.title = w[n.dataset.tLabel]; });
  hint();
  const when = new Intl.DateTimeFormat(S.lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(S.data.generated));
  $('[data-foot]').textContent = w.foot(S.data.revision.number, S.data.revision.label, when);
}
function hint() {
  const w = t();
  $('[data-hint]').textContent = coarse ? w.hintTouch : w.hint;
}
function updateDock() { hint(); }

/* ─── Search ─── */
function setupSearch() {
  const input = $('#search');
  const list = $('#results');
  let active = -1;
  let items = [];
  const close = () => { list.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false'); };
  const render = () => {
    list.replaceChildren();
    if (!items.length) { const li = document.createElement('li'); li.textContent = t().none; list.appendChild(li); }
    items.forEach((b, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === active));
      li.style.setProperty('--z', ZONE[b.cat] || ZONE.unassigned);
      li.innerHTML = '<i class="dot"></i><b></b><span></span><small></small>';
      li.children[1].textContent = b.id;
      li.children[2].textContent = b.org ? (b.org[S.lang] || b.org.ar) : zoneName(b.cat);
      li.children[3].textContent = t()[stateOf(b)];
      li.addEventListener('mousedown', (e) => { e.preventDefault(); choose(b); });
      list.appendChild(li);
    });
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };
  const choose = (b) => { input.value = ''; close(); input.blur(); select(b.id); };
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    if (!q) { close(); return; }
    items = S.data.booths.filter((b) => b.id.toLowerCase().startsWith(q) || (b.org && `${b.org.ar} ${b.org.en}`.toLowerCase().includes(q)) || zoneName(b.cat).toLowerCase().includes(q) || (b.note || '').toLowerCase().includes(q)).slice(0, 8);
    active = items.length ? 0 : -1;
    render();
  });
  input.addEventListener('keydown', (e) => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { active = Math.min(items.length - 1, active + 1); render(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { active = Math.max(0, active - 1); render(); e.preventDefault(); }
    if (e.key === 'Enter' && items[active]) { choose(items[active]); e.preventDefault(); }
    if (e.key === 'Escape') close();
  });
  input.addEventListener('blur', () => setTimeout(close, 120));
}

/* ─── The frame loop: draws only when something moves ─── */
let last = performance.now();
let lastAmbient = 0;
let cutLook = null;
function loop(time) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (time - last) / 1000);
  last = time;
  let busy = S.rig.update(dt, time);
  if (S.ctx.updateWalls(dt)) busy = true;
  if (S.stands.step(dt)) busy = true;
  // The route's arrows and the booth's tag move on their own: while nothing else moves they are drawn 30 times a
  // second, not 60 (half the graphics card's work while a booth is chosen and the view is still).
  let ambient = false;
  if (currentRoute() && (busy || S.awake || time - lastAmbient >= 32)) { animateRoute(time, S.rig.camera, S.rig.h || innerHeight); ambient = true; lastAmbient = time; }
  if (busy || S.awake || ambient) {
    const look = S.rig.look();
    const topDown = S.rig.pcam.position.y - S.rig.arch.target.y > 0.98 * S.rig.pcam.position.distanceTo(S.rig.arch.target);
    S.ctx.cutaway(look, !topDown);
    // The fog only takes what lies beyond the hall, however far the camera stands.
    const cam = S.rig.camera;
    const d = cam.position.distanceTo(S.rig.arch.target);
    S.scene.fog.near = d + 70;
    S.scene.fog.far = d + 420;
    details(cam);
    S.pipeline.setCamera(cam);
    S.pipeline.render();
    S.awake = false;
    void cutLook;
  }
  ui?.frame(busy);
}

/* ─── Start ─── */
async function loadLogos() {
  await Promise.all(S.data.booths.filter((b) => b.org?.logo).map(async (b) => {
    const img = new Image();
    img.src = b.org.logo;
    try { await img.decode(); S.logos.set(b.id, img); } catch { /* the name stays */ }
  }).concat((async () => {
    // The patron's portrait for the conference stage's banner (the site's own cut-out, made smaller).
    const img = new Image();
    img.src = 'img/patron.webp';
    try { await img.decode(); S.patron = img; } catch { S.patron = null; }
  })()));
}

/* ─── Sharing a booth ───
   The plan's own address for the booth: never the frame's ?embed one, which opened alone waits for a page. */
function boothLink() {
  const u = new URL(location.href);
  u.searchParams.delete('embed');
  u.hash = S.selected ? S.selected.id : '';
  return u.toString();
}
// A phone shares through its own sheet (WhatsApp and the rest); a computer copies the link.
const nativeShare = coarse && typeof navigator.share === 'function';
function setupShare() {
  const btn = $('[data-action="share"]');
  if (!btn) return;
  const span = btn.querySelector('span');
  if (nativeShare) {
    btn.classList.add('is-native');
    span.dataset.t = 'shareNative';
    btn.dataset.tLabel = 'shareNative';
    // The words were set before this (applyWords ran first): set them again.
    span.textContent = t().shareNative;
    btn.setAttribute('aria-label', t().shareNative);
    btn.title = t().shareNative;
  }
  btn.addEventListener('click', async () => {
    const b = S.selected;
    const url = boothLink();
    if (nativeShare && b) {
      const w = t();
      try {
        await navigator.share({ title: `${w.booth} ${b.id} · IFEi 2027`, text: `${w.booth} ${b.id} · ${zoneName(b.cat)} · ${b.area} ${w.sqm}`, url });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;   // the visitor closed the sheet
      }
    }
    try { await navigator.clipboard.writeText(url); } catch { /* no clipboard */ }
    span.textContent = t().copied;
    btn.classList.add('is-done');
    btn.title = t().copied;
    setTimeout(() => { span.textContent = t()[span.dataset.t]; btn.classList.remove('is-done'); btn.title = t()[btn.dataset.tLabel]; }, 2000);
  });
}

async function main() {
  try { S.renderer = createRenderer(canvas); } catch (e) { console.error(e); $('[data-loading]').textContent = t().noWebGL; return; }
  const [data] = await Promise.all([
    loadData(),
    document.fonts.load('900 48px Cairo', 'A01 منطقة'),
    document.fonts.load('800 48px Cairo', 'A01 منطقة'),
    document.fonts.load('700 48px Cairo', 'A01 منطقة م²'),
  ]);
  S.data = data;
  if (innerWidth < 760) { panel.classList.add('is-closed'); $('[data-action="panel"]').setAttribute('aria-expanded', 'false'); }
  buildGrid(data);
  await loadLogos();
  applyWords();
  stats();
  buildZones();
  setAnisotropy(S.renderer.capabilities.getMaxAnisotropy());
  S.mats = { floor: concrete(small ? 512 : 1024), carpet: carpet(), brushed: brushed(), hatch: hatch() };
  styleScene(S.scene, hallEnvironment(S.renderer));
  S.lights = addLights(S.scene, data.frame);

  S.turned = stage.clientWidth >= stage.clientHeight;
  S.rig = new CameraRig(canvas, {
    covers, wake, hallPoints, frame: () => S.data.frame,
    defaultTheta: () => (S.turned ? Math.PI / 2 : 0),
  }, { touch: coarse });
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  S.rig.setSize(w, h);
  buildWorld();
  S.pipeline = new Pipeline(S.renderer, S.scene, S.rig.camera, { w, h });
  setSeg('colour', S.colourMode);
  setSeg('stands', S.equipped ? 'equipped' : 'space');
  S.rig.aim(true);

  // The first view: high over the hall, square to it, filling the free space (the map's framing the owner chose).
  S.rig.start();
  $('[data-loading]').hidden = true;
  updateDock();

  setupSearch();
  setupPointer();
  ui = createInteraction({ S, select, t, zoneName, wake, fmt });
  ui.buildList();
  S.zoneColour = (cat) => ZONE[cat] || ZONE.unassigned;
  S.closeCard = deselect;
  finder = createFinder({ S, select, t, zoneName, fmt, paint, bestRoute, stateOf, wake, standH: STAND_H });
  tour = createTour({ S, t, zoneName, fmt, stateOf, paint, standH: STAND_H, finder, before: () => { if (S.selected) deselect(); finder?.close(); } });
  requestAnimationFrame(loop);

  // Controls.
  $('[data-action="zoom-in"]').addEventListener('click', () => S.rig.zoom(0.7));
  $('[data-action="zoom-out"]').addEventListener('click', () => S.rig.zoom(1 / 0.7));
  $('[data-action="turn-left"]').addEventListener('click', () => S.rig.turn(-Math.PI / 6));
  $('[data-action="turn-right"]').addEventListener('click', () => S.rig.turn(Math.PI / 6));
  $('[data-action="fit"]').addEventListener('click', () => S.rig.home());
  $('[data-action="close"]').addEventListener('click', deselect);
  // (Guarded: an older cached page without these buttons must still run the plan.)
  $('[data-action="try-logo"]')?.addEventListener('click', () => (S.logoImg ? putLogo() : logoFile?.click()));
  $('[data-action="logo-change"]')?.addEventListener('click', () => logoFile?.click());
  $('[data-action="logo-remove"]')?.addEventListener('click', () => { removeLogo(); if (S.selected) fillLogo(S.selected); });
  $('[data-action="logo-shot"]')?.addEventListener('click', logoShot);
  logoFile?.addEventListener('change', () => { readLogo(logoFile.files?.[0]); logoFile.value = ''; });
  $('[data-action="panel"]').addEventListener('click', () => {
    const closed = panel.classList.toggle('is-closed');
    $('[data-action="panel"]').setAttribute('aria-expanded', String(!closed));
    setTimeout(() => S.rig.aim(), 320);
  });
  $('[data-action="fullscreen"]').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else (document.documentElement.requestFullscreen?.() || document.documentElement.webkitRequestFullscreen?.());
  });
  $('[data-action="lang"]').addEventListener('click', () => {
    S.lang = S.lang === 'ar' ? 'en' : 'ar';
    store.set('plan-lang', S.lang);
    applyWords();
    buildZones();
    buildWorld();
    ui.buildList();
    if (S.selected) select(S.selected.id, { move: false });
    finder?.words();
    tour?.words();
  });
  setupShare();
  $$('[data-door]', card).forEach((n) => n.addEventListener('click', () => { S.doorChoice = n.dataset.door; if (S.selected) select(S.selected.id); }));
  $$('[data-seg="colour"] button').forEach((b) => b.addEventListener('click', () => { S.colourMode = b.dataset.v; setSeg('colour', S.colourMode); paint(); }));
  $$('[data-seg="stands"] button').forEach((b) => b.addEventListener('click', () => {
    S.equipped = b.dataset.v === 'equipped';
    setSeg('stands', b.dataset.v);
    buildWorld();
    if (S.selected) select(S.selected.id, { move: false });
  }));
  $('[data-action="concept"]').addEventListener('click', (e) => {
    S.conceptOn = !S.conceptOn;
    e.currentTarget.setAttribute('aria-checked', String(S.conceptOn));
    S.concept.visible = S.conceptOn;
    S.renderer.shadowMap.needsUpdate = true;
    wake();
  });
  addEventListener('keydown', (e) => {
    if (tour?.key(e)) return;
    if (e.key === 'Escape' && S.selected) deselect();
    else if (e.key === 'Escape' && finder && !$('[data-finder]').hidden) finder.close();
    else if (e.key === 'Escape' && EMBED && !app.classList.contains('is-embed')) parent.postMessage({ type: 'plan:close-request' }, '*');
    // «/» goes to the search box from anywhere but a text field.
    if (e.key === '/' && !e.target.closest?.('input, textarea')) { e.preventDefault(); $('#search').focus(); }
  });
  new ResizeObserver(() => {
    const w2 = stage.clientWidth;
    const h2 = stage.clientHeight;
    if (!w2 || !h2) return;
    S.rig.setSize(w2, h2);
    S.pipeline.resize(w2, h2);
    const want = w2 >= h2;
    if (want !== S.turned) { S.turned = want; ui?.relayout(); buildWorld(); if (S.selected) select(S.selected.id, { move: false }); if (tour?.on) tour.replay(); else S.rig.home(); }
    // Until the visitor moves the hall, it stays framed whatever the size (a frame opening to full size, a window).
    if (S.fresh) { S.rig.aim(true); S.rig.start(); } else S.rig.aim();
    wake();
  }).observe(stage);
  document.addEventListener('fullscreenchange', () => setTimeout(() => S.rig.aim(), 200));

  const fromHash = decodeURIComponent(location.hash.slice(1)).toUpperCase();
  setTimeout(() => {
    if (fromHash && data.booths.some((b) => b.id === fromHash)) select(fromHash);
  }, 300);
  // The first touch of the controls: from then on the visitor's own view is kept when the size changes.
  S.fresh = true;
  S.rig.arch.addEventListener('start', () => { S.fresh = false; });
  // Inside a page: still until the page opens it; opened, the plan's own tools and a way back.
  const setEmbedded = (on) => {
    app.classList.toggle('is-embed', on);
    $('[data-action="leave"]').hidden = on || !EMBED;
    S.rig.arch.enabled = !on;
    if (on) { tour?.stop({ back: false }); finder?.close(); }
    if (on && S.selected) deselect();
    S.fresh = true;
    requestAnimationFrame(() => { S.rig.aim(true); S.rig.start(); });
  };
  if (EMBED) {
    setEmbedded(true);
    addEventListener('message', (e) => {
      if (e.source !== parent) return;
      if (e.data?.type === 'plan:open') setEmbedded(false);
      if (e.data?.type === 'plan:close') setEmbedded(true);
      // The page can open the plan on a zone (its zone cards) or on a booth.
      if (e.data?.type === 'plan:zone' && S.data.booths.some((b) => b.cat === e.data.zone)) { S.fresh = false; setFilter(e.data.zone); }
      if (e.data?.type === 'plan:booth' && S.data.booths.some((b) => b.id === e.data.id)) select(e.data.id);
    });
    $('[data-action="leave"]').addEventListener('click', () => parent.postMessage({ type: 'plan:close-request' }, '*'));
    parent.postMessage({ type: 'plan:ready' }, '*');
  }
  window.__plan = { S, select, tour, version: 'one-view' };
}

main().catch((e) => {
  console.error(e);
  const l = $('[data-loading]');
  l.hidden = false;
  l.textContent = 'تعذّر تحميل المخطط · The plan could not be loaded';
});
