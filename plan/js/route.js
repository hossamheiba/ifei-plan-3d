/* The way to a booth: along the aisles, at right angles, around every booth and every wall the sheet draws.
   A* over (cell, heading) on a quarter-metre grid, a price on each turn and on hugging the stands. Drawn as a plain
   green lane with white arrows that travel it, a green outline round the booth and a gold marker over it. */
import * as THREE from 'three';
import { C, RES, CLEAR, AISLE, TURN, CONFERENCE_ROOM } from './config.js';

let grid = null;
let data = null;

export function buildGrid(plan) {
  data = plan;
  const { W, H } = plan.frame;
  const cols = Math.ceil(W / RES);
  const rows = Math.ceil(H / RES);
  const blocked = new Uint8Array(cols * rows);
  const room = CONFERENCE_ROOM;
  const block = (x0, y0, x1, y1) => {
    const c0 = Math.max(0, Math.floor(x0 / RES));
    const c1 = Math.min(cols - 1, Math.floor(x1 / RES));
    const r0 = Math.max(0, Math.floor(y0 / RES));
    const r1 = Math.min(rows - 1, Math.floor(y1 / RES));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) blocked[r * cols + c] = 1;
  };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = (c + 0.5) * RES;
    const y = (r + 0.5) * RES;
    if ((x > room.x - CLEAR && y < room.y + room.h + CLEAR) || y < CLEAR || y > H - CLEAR || x < CLEAR || x > W - CLEAR) blocked[r * cols + c] = 1;
  }
  for (const b of plan.booths) block(b.x - CLEAR, b.y - CLEAR, b.x + b.w + CLEAR, b.y + b.h + CLEAR);
  for (const w of [...plan.walls, ...plan.hallWalls]) {
    const t = w.t / 2 + CLEAR;
    block(Math.min(w.x1, w.x2) - t, Math.min(w.y1, w.y2) - t, Math.max(w.x1, w.x2) + t, Math.max(w.y1, w.y2) + t);
  }
  const n = cols * rows;
  const clear = new Float32Array(n);
  for (let i = 0; i < n; i++) clear[i] = blocked[i] ? 0 : 1e9;
  const a = RES;
  const d = RES * Math.SQRT2;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (!clear[i]) continue;
    if (c > 0) clear[i] = Math.min(clear[i], clear[i - 1] + a);
    if (r > 0) {
      clear[i] = Math.min(clear[i], clear[i - cols] + a);
      if (c > 0) clear[i] = Math.min(clear[i], clear[i - cols - 1] + d);
      if (c < cols - 1) clear[i] = Math.min(clear[i], clear[i - cols + 1] + d);
    }
  }
  for (let r = rows - 1; r >= 0; r--) for (let c = cols - 1; c >= 0; c--) {
    const i = r * cols + c;
    if (!clear[i]) continue;
    if (c < cols - 1) clear[i] = Math.min(clear[i], clear[i + 1] + a);
    if (r < rows - 1) {
      clear[i] = Math.min(clear[i], clear[i + cols] + a);
      if (c < cols - 1) clear[i] = Math.min(clear[i], clear[i + cols + 1] + d);
      if (c > 0) clear[i] = Math.min(clear[i], clear[i + cols - 1] + d);
    }
  }
  grid = { cols, rows, blocked, clear };
  return grid;
}

const cellOf = ([x, y]) => [Math.min(grid.cols - 1, Math.max(0, Math.floor(x / RES))), Math.min(grid.rows - 1, Math.max(0, Math.floor(y / RES)))];
const centre = (i) => [((i % grid.cols) + 0.5) * RES, (Math.floor(i / grid.cols) + 0.5) * RES];
const distToRect = (x, y, b) => Math.hypot(Math.max(b.x - x, 0, x - (b.x + b.w)), Math.max(b.y - y, 0, y - (b.y + b.h)));
const manhattanToRect = (x, y, b) => Math.max(b.x - x, 0, x - (b.x + b.w)) + Math.max(b.y - y, 0, y - (b.y + b.h));

function nearestFree(point) {
  const [c0, r0] = cellOf(point);
  for (let rad = 0; rad < 40; rad++) {
    let best = -1;
    let bestD = Infinity;
    for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || c < 0 || r >= grid.rows || c >= grid.cols) continue;
      const i = r * grid.cols + c;
      if (grid.blocked[i]) continue;
      const d = Math.hypot(dr, dc);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best >= 0) return best;
  }
  return -1;
}

/* A* over (cell, heading) to the first free cell beside `target` (a rectangle; a point is one of size 0). */
export function findWay(fromPoint, target) {
  const { cols, rows, blocked, clear } = grid;
  const start = nearestFree(fromPoint);
  if (start < 0) return null;
  const N = cols * rows * 4;
  const g = new Float32Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const hf = [];
  const hs = [];
  const push = (s, f) => {
    hf.push(f); hs.push(s);
    let k = hf.length - 1;
    while (k > 0) { const p = (k - 1) >> 1; if (hf[p] <= hf[k]) break; [hf[p], hf[k]] = [hf[k], hf[p]]; [hs[p], hs[k]] = [hs[k], hs[p]]; k = p; }
  };
  const pop = () => {
    const top = hs[0];
    const lf = hf.pop();
    const ls = hs.pop();
    if (hf.length) {
      hf[0] = lf; hs[0] = ls;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let m = k;
        if (l < hf.length && hf[l] < hf[m]) m = l;
        if (r < hf.length && hf[r] < hf[m]) m = r;
        if (m === k) break;
        [hf[m], hf[k]] = [hf[k], hf[m]];
        [hs[m], hs[k]] = [hs[k], hs[m]];
        k = m;
      }
    }
    return top;
  };
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const reach = target.w || target.h ? CLEAR + RES * 2.2 : RES * 1.5;
  const h = (cell) => { const [x, y] = centre(cell); return Math.max(0, manhattanToRect(x, y, target) - reach - RES); };
  for (let dir = 0; dir < 4; dir++) { g[start * 4 + dir] = 0; push(start * 4 + dir, h(start)); }
  let goal = -1;
  while (hf.length) {
    const s = pop();
    if (closed[s]) continue;
    closed[s] = 1;
    const cell = s >> 2;
    const dir = s & 3;
    const [x, y] = centre(cell);
    if (distToRect(x, y, target) <= reach) { goal = s; break; }
    const c = cell % cols;
    const r = (cell - c) / cols;
    for (let nd = 0; nd < 4; nd++) {
      if (nd === (dir ^ 1)) continue;
      const nc = c + DIRS[nd][0];
      const nr = r + DIRS[nd][1];
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const next = nr * cols + nc;
      if (blocked[next]) continue;
      const ns = next * 4 + nd;
      if (closed[ns]) continue;
      const hug = Math.max(0, AISLE - clear[next]) / AISLE;
      const ng = g[s] + RES * (1 + 1.4 * hug) + (nd !== dir ? TURN : 0);
      if (ng < g[ns]) { g[ns] = ng; came[ns] = s; push(ns, ng + h(next)); }
    }
  }
  if (goal < 0) return null;
  const states = [];
  for (let s = goal; s >= 0; s = came[s]) states.push(s);
  states.reverse();
  const corners = [centre(states[0] >> 2)];
  for (let k = 1; k < states.length - 1; k++) if ((states[k] & 3) !== (states[k + 1] & 3)) corners.push(centre(states[k] >> 2));
  corners.push(centre(states[states.length - 1] >> 2));
  return corners;
}

/* Where a way begins: on the doorway's own line, at the middle of the opening; and the first free point inside. */
export function doorPoints(d) {
  if (d.id === 'conference') return { wall: [d.x + d.w / 2, CONFERENCE_ROOM.h - 0.3], start: [d.x + d.w / 2, d.y + d.h / 2] };
  return { wall: [-0.6, d.y + d.h / 2], start: [d.x + 1.5, d.y + d.h / 2] };
}

function routeTo(booth, door) {
  const p = doorPoints(door);
  const corners = findWay(p.start, booth);
  if (!corners) return null;
  const last = corners[corners.length - 1];
  const edge = [Math.min(Math.max(last[0], booth.x), booth.x + booth.w), Math.min(Math.max(last[1], booth.y), booth.y + booth.h)];
  const first = corners[0];
  const wall = door.id === 'conference' ? [first[0], p.wall[1]] : [p.wall[0], first[1]];
  const pts = [wall, ...corners, edge].filter((q, i, all) => !i || Math.hypot(q[0] - all[i - 1][0], q[1] - all[i - 1][1]) > 0.05);
  let length = 0;
  for (let k = 1; k < pts.length; k++) length += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
  return { door, points: pts, length };
}

export function bestRoute(booth, choice) {
  const doors = choice === 'auto' ? data.entrances : data.entrances.filter((d) => d.id === choice);
  let best = null;
  for (const d of doors) {
    const r = routeTo(booth, d);
    if (r && (!best || r.length < best.length)) best = r;
  }
  return best;
}

/* Corners rounded, then a point every 0.2 m. */
export function densePath(points, radius = 1.2) {
  const rough = [points[0]];
  for (let k = 1; k < points.length - 1; k++) {
    const [a, b, c] = [points[k - 1], points[k], points[k + 1]];
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const r = Math.min(radius, l1 / 2, l2 / 2);
    const p1 = [b[0] - ((b[0] - a[0]) / l1) * r, b[1] - ((b[1] - a[1]) / l1) * r];
    const p2 = [b[0] + ((c[0] - b[0]) / l2) * r, b[1] + ((c[1] - b[1]) / l2) * r];
    for (let i = 0; i <= 12; i++) {
      const s = i / 12;
      rough.push([(1 - s) * (1 - s) * p1[0] + 2 * (1 - s) * s * b[0] + s * s * p2[0], (1 - s) * (1 - s) * p1[1] + 2 * (1 - s) * s * b[1] + s * s * p2[1]]);
    }
  }
  rough.push(points[points.length - 1]);
  const out = [rough[0]];
  let carry = 0;
  for (let k = 1; k < rough.length; k++) {
    const [a, b] = [rough[k - 1], rough[k]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-6) continue;
    let s = 0.2 - carry;
    while (s <= len) { out.push([a[0] + ((b[0] - a[0]) * s) / len, a[1] + ((b[1] - a[1]) * s) / len]); s += 0.2; }
    carry = len - (s - 0.2);
  }
  const end = rough[rough.length - 1];
  if (Math.hypot(end[0] - out[out.length - 1][0], end[1] - out[out.length - 1][1]) > 0.04) out.push(end);
  return out;
}

function ribbon(pts, width, y) {
  const n = pts.length;
  const pos = new Float32Array(n * 6);
  const index = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0];
    let tz = b[1] - a[1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l; tz /= l;
    pos.set([pts[i][0] - (tz * width) / 2, y, pts[i][1] + (tx * width) / 2, pts[i][0] + (tz * width) / 2, y, pts[i][1] - (tx * width) / 2], i * 6);
    if (i) { const k = (i - 1) * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

let arrowGeo = null;
function arrowGeometry() {
  if (arrowGeo) return arrowGeo;
  const shape = new THREE.Shape();
  shape.moveTo(-0.34, 0.5);
  shape.lineTo(0.3, 0);
  shape.lineTo(-0.34, -0.5);
  shape.lineTo(-0.1, 0);
  shape.closePath();
  arrowGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  arrowGeo.rotateX(-Math.PI / 2);
  return arrowGeo;
}

let fx = null;
export function clearRoute(world) {
  if (!fx) return;
  world.remove(fx.group);
  fx.group.traverse((n) => { if (n.geometry && n.geometry !== arrowGeo && !n.isSprite) n.geometry.dispose(); n.material?.map?.dispose?.(); n.material?.dispose?.(); });
  fx = null;
}

export function drawRoute(world, route, booth, standH) {
  clearRoute(world);
  if (!booth) return null;
  const group = new THREE.Group();
  fx = { group, booth, standH, pts: null, cum: null, length: 0, arrows: null, pin: null };
  if (route) {
    const pts = densePath(route.points);
    const lane = new THREE.Mesh(ribbon(pts, 0.9, 0.07), new THREE.MeshStandardMaterial({ color: C.em, roughness: 0.45, metalness: 0, side: THREE.DoubleSide }));
    lane.renderOrder = 4;
    group.add(lane);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const length = cum[cum.length - 1];
    const count = Math.max(2, Math.floor(length / 1.9));
    const arrows = new THREE.InstancedMesh(arrowGeometry(), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 }), count);
    arrows.renderOrder = 5;
    // Its instances move every frame: culling by a bounding sphere computed once would hide them at random.
    arrows.frustumCulled = false;
    group.add(arrows);
    Object.assign(fx, { pts, cum, length, arrows, count });
  }
  const pad = 0.2;
  const frame = new THREE.MeshStandardMaterial({ color: C.em, roughness: 0.4 });
  for (const [w, d, x, z] of [
    [booth.w + pad * 2, 0.14, booth.x + booth.w / 2, booth.y - pad], [booth.w + pad * 2, 0.14, booth.x + booth.w / 2, booth.y + booth.h + pad],
    [0.14, booth.h + pad * 2, booth.x - pad, booth.y + booth.h / 2], [0.14, booth.h + pad * 2, booth.x + booth.w + pad, booth.y + booth.h / 2],
  ]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), frame);
    bar.position.set(x, 0.08, z);
    group.add(bar);
  }
  // The booth's tag, over its middle; its pointer's tip is the sprite's anchor.
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTexture(booth.id), depthWrite: false, transparent: true }));
  tag.center.set(0.5, 0);
  tag.renderOrder = 10;
  group.add(tag);
  fx.pin = tag;
  world.add(group);
  return fx;
}

/* The tag's picture: the booth's number on a dark plate with a champagne edge, and a pointer below it. */
const TAG = { w: 360, h: 230, plate: 160 };
function tagTexture(id) {
  const c = document.createElement('canvas');
  c.width = TAG.w;
  c.height = TAG.h;
  const g = c.getContext('2d');
  const r = 34;
  const x0 = 10;
  const y0 = 10;
  const x1 = TAG.w - 10;
  const y1 = TAG.plate;
  const mid = TAG.w / 2;
  g.beginPath();
  g.moveTo(x0 + r, y0);
  g.arcTo(x1, y0, x1, y1, r);
  g.arcTo(x1, y1, x0, y1, r);
  g.lineTo(mid + 30, y1);
  g.lineTo(mid, TAG.h - 8);
  g.lineTo(mid - 30, y1);
  g.arcTo(x0, y1, x0, y0, r);
  g.arcTo(x0, y0, x1, y0, r);
  g.closePath();
  g.fillStyle = C.deep;
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = C.champagne;
  g.stroke();
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 112;
  g.font = `900 ${size}px Cairo, sans-serif`;
  while (g.measureText(id).width > x1 - x0 - 50 && size > 40) { size -= 4; g.font = `900 ${size}px Cairo, sans-serif`; }
  g.fillText(id, mid, (y0 + y1) / 2 + 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const dummy = new THREE.Object3D();
/* One frame of the route's motion; `cam` and the view's height in pixels keep the tag the same size on the screen. */
export function animateRoute(time, cam, viewH = 800) {
  if (!fx) return false;
  if (fx.arrows) {
    const gap = fx.length / fx.count;
    for (let i = 0; i < fx.count; i++) {
      const s = (i * gap + (time / 1000) * 2.2) % fx.length;
      let k = 1;
      while (k < fx.cum.length - 1 && fx.cum[k] < s) k++;
      const a = fx.pts[k - 1];
      const b = fx.pts[k];
      const f = (s - fx.cum[k - 1]) / (fx.cum[k] - fx.cum[k - 1] || 1);
      const fade = Math.min(1, s / 1.2, (fx.length - s) / 1.2);
      dummy.position.set(a[0] + (b[0] - a[0]) * f, 0.13, a[1] + (b[1] - a[1]) * f);
      dummy.rotation.set(0, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), 0);
      dummy.scale.setScalar(Math.max(0.001, fade));
      dummy.updateMatrix();
      fx.arrows.setMatrixAt(i, dummy.matrix);
    }
    fx.arrows.instanceMatrix.needsUpdate = true;
  }
  const b = fx.booth;
  // A slow, small float (it used to bounce): 12 cm up and down over four seconds.
  fx.pin.position.set(b.x + b.w / 2, fx.standH + 1.1 + Math.sin(time / 640) * 0.12, b.y + b.h / 2);
  // About 62 pixels tall on the screen, whatever the distance or the view (capped close up, so it never fills it).
  let perPixel = 0.03;
  if (cam?.isOrthographicCamera) perPixel = (cam.top - cam.bottom) / cam.zoom / viewH;
  else if (cam) perPixel = (2 * cam.position.distanceTo(fx.pin.position) * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) / viewH;
  const height = Math.min(3.2, 62 * perPixel);
  fx.pin.scale.set((height * TAG.w) / TAG.h, height, 1);
  return true;
}
export const currentRoute = () => fx;
