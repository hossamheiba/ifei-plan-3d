/* Materials made in the page: polished concrete, carpet, brushed aluminium, plaster, and the hall's own light for
   reflections. No image files are downloaded; every texture is drawn here, tileable, with its roughness and relief. */
import * as THREE from 'three';
import { C } from './config.js';

let maxAniso = 8;
export function setAnisotropy(n) { maxAniso = Math.min(8, n); }

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}
function tex(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  return t;
}

/* Tileable value noise: a lattice of `period` cells, smoothly interpolated, wrapping at the edges. */
function lattice(period, seed) {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const g = new Float32Array(period * period).map(() => rnd());
  return (u, v) => {
    const x = u * period;
    const y = v * period;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const at = (i, j) => g[((j % period + period) % period) * period + ((i % period + period) % period)];
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * sx;
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * sx;
    return a + (b - a) * sy;
  };
}
function fbm(octaves, seed) {
  const layers = octaves.map(([period, weight], i) => [lattice(period, seed + i * 101), weight]);
  const total = octaves.reduce((s, [, w]) => s + w, 0);
  return (u, v) => layers.reduce((sum, [f, w]) => sum + f(u, v) * w, 0) / total;
}

/* A normal map from a height field (Sobel), tileable. */
function normalFrom(height, size, strength) {
  const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size);
  const h = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (h(x + 1, y - 1) + 2 * h(x + 1, y) + h(x + 1, y + 1)) - (h(x - 1, y - 1) + 2 * h(x - 1, y) + h(x - 1, y + 1));
    const dy = (h(x - 1, y + 1) + 2 * h(x, y + 1) + h(x + 1, y + 1)) - (h(x - 1, y - 1) + 2 * h(x, y - 1) + h(x + 1, y - 1));
    let nx = -dx * strength;
    let ny = -dy * strength;
    let nz = 1;
    const l = Math.hypot(nx, ny, nz);
    nx /= l; ny /= l; nz /= l;
    const i = (y * size + x) * 4;
    img.data[i] = (nx * 0.5 + 0.5) * 255;
    img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
    img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(c, { srgb: false });
}

/* Polished concrete, one tile = 6 × 6 m with its control joint at the edges. */
export function concrete(size = 1024) {
  const mottle = fbm([[3, 1], [7, 0.6], [17, 0.35]], 11);
  const grain = fbm([[64, 1], [160, 0.7]], 29);
  const [c, g] = canvas(size, size);
  const [rc, rg] = canvas(size, size);
  const img = g.createImageData(size, size);
  const rim = rg.createImageData(size, size);
  const hs = 512;
  const height = new Float32Array(hs * hs);
  const joint = 2.2 / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size;
    const v = y / size;
    const m = mottle(u, v) - 0.5;
    const gr = grain(u, v) - 0.5;
    // No single-pixel specks and a soft joint four pixels wide: detail finer than a pixel at a distance is what
    // shimmered when the camera moved.
    const jd = Math.min(u, v, 1 - u, 1 - v) * size;
    const groove = jd < 4 ? (1 - jd / 4) ** 2 : 0;
    const k = 1 + m * 0.12 + gr * 0.025 - groove * 0.2;
    const i = (y * size + x) * 4;
    img.data[i] = Math.min(255, 186 * k);
    img.data[i + 1] = Math.min(255, 178 * k);
    img.data[i + 2] = Math.min(255, 163 * k);
    img.data[i + 3] = 255;
    const r = 0.36 + m * 0.12 + groove * 0.15;
    void joint;
    rim.data[i] = 255;
    rim.data[i + 1] = Math.max(0, Math.min(255, r * 255));
    rim.data[i + 2] = 255;
    rim.data[i + 3] = 255;
  }
  for (let y = 0; y < hs; y++) for (let x = 0; x < hs; x++) {
    const u = x / hs;
    const v = y / hs;
    const jd = Math.min(u, v, 1 - u, 1 - v) * hs;
    height[y * hs + x] = (mottle(u, v) - 0.5) * 0.5 - (jd < 2.5 ? (1 - jd / 2.5) ** 2 * 0.3 : 0);
  }
  g.putImageData(img, 0, 0);
  rg.putImageData(rim, 0, 0);
  return { map: tex(c), roughnessMap: tex(rc, { srgb: false }), normalMap: normalFrom(height, hs, 1.2) };
}

/* Needle-punch carpet: relief and roughness, coloured by the material, one tile = 1 m. */
export function carpet(size = 256) {
  const fibre = fbm([[48, 1], [96, 0.8], [192, 0.5]], 7);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) height[y * size + x] = fibre(x / size, y / size) + (Math.random() - 0.5) * 0.25;
  const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const k = 205 + (height[i] - 0.5) * 70;
    img.data[i * 4] = k; img.data[i * 4 + 1] = k; img.data[i * 4 + 2] = k; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return { map: tex(c, { srgb: false }), normalMap: normalFrom(height, size, 2.2) };
}

/* Brushed aluminium: fine streaks along the length. */
export function brushed(size = 256) {
  const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size);
  const row = Array.from({ length: size }, () => Math.random());
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = 0.28 + (row[y] - 0.5) * 0.16 + (Math.random() - 0.5) * 0.05;
    const i = (y * size + x) * 4;
    img.data[i] = 255; img.data[i + 1] = r * 255; img.data[i + 2] = 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(c, { srgb: false });
}

/* A contact shadow: dark at the edge it starts from (v = 0), fading to nothing (v = 1). Drawn in the world under
   walls, panels and carpets, so it holds still as the camera moves, unlike screen-space occlusion. */
export function contactShadow() {
  const [c, g] = canvas(8, 128);
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(10,30,32,0.55)');
  grad.addColorStop(0.35, 'rgba(10,30,32,0.22)');
  grad.addColorStop(1, 'rgba(10,30,32,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 8, 128);
  const t = tex(c, { repeat: false });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.flipY = false;   // v = 0, the dark edge, is the canvas's top row
  return t;
}

/* Diagonal stripes for a plot held back from sale. */
export function hatch() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#c9c3b5';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#8f9ea0';
  g.lineWidth = 18;
  for (let k = -128; k <= 256; k += 64) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 128, 128); g.stroke(); }
  return tex(c);
}

/* The light the hall reflects: a dim teal room under rows of warm ceiling panels, made once into an environment map. */
export function hallEnvironment(renderer) {
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color('#123f44'), side: THREE.BackSide }));
  room.scale.set(80, 16, 120);
  room.position.y = 7;
  env.add(room);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 120), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.ivory).multiplyScalar(0.55) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.9;
  env.add(floor);
  const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.92, 0.8).multiplyScalar(7), side: THREE.DoubleSide });
  for (let z = -48; z <= 48; z += 12) for (const x of [-18, 0, 18]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.6), warm);
    panel.rotation.x = Math.PI / 2;
    panel.position.set(x, 14.5, z);
    env.add(panel);
  }
  const side = new THREE.Mesh(new THREE.PlaneGeometry(40, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.95, 0.9).multiplyScalar(2.2), side: THREE.DoubleSide }));
  side.position.set(-39, 8, 0);
  side.rotation.y = Math.PI / 2;
  env.add(side);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(env, 0.035).texture;
  pmrem.dispose();
  return map;
}

/* ─── One texture for every word and logo on the plan ─── */
export class Atlas {
  /* `scale`: every picture is drawn at that fraction of the size asked for (its drawing code is unchanged). At full
     size the plan's atlas was 4096 × 5888 pixels, 122 MB on the graphics card with its mipmaps: far sharper than any
     view needs. At 0.6 it is about a third of that. */
  constructor(width = 4096, scale = 1) {
    this.width = width;
    this.scale = scale;
    this.items = [];
  }
  /* Ask for a w × h picture; `draw(g, w, h)` paints it. The returned handle gets its uv once built. */
  add(w, h, draw) {
    const item = { w: Math.ceil(w), h: Math.ceil(h), pw: Math.ceil(w * this.scale), ph: Math.ceil(h * this.scale), draw, uv: null };
    this.items.push(item);
    return item;
  }
  build() {
    const pad = 4;
    const sorted = [...this.items].sort((a, b) => b.ph - a.ph);
    let x = 0;
    let y = 0;
    let row = 0;
    for (const it of sorted) {
      if (x + it.pw + pad > this.width) { x = 0; y += row + pad; row = 0; }
      it.x = x;
      it.y = y;
      x += it.pw + pad;
      row = Math.max(row, it.ph);
    }
    const height = Math.min(8192, Math.ceil((y + row + pad) / 256) * 256);
    const [c, g] = canvas(this.width, height);
    for (const it of this.items) {
      g.save();
      g.translate(it.x, it.y);
      g.scale(it.pw / it.w, it.ph / it.h);
      g.beginPath();
      g.rect(0, 0, it.w, it.h);
      g.clip();
      it.draw(g, it.w, it.h);
      g.restore();
      it.uv = [it.x / this.width, 1 - (it.y + it.ph) / height, (it.x + it.pw) / this.width, 1 - it.y / height];
    }
    this.canvas = c;
    this.texture = tex(c, { repeat: false });
    this.texture.generateMipmaps = true;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    // Once on the graphics card, the page's own copy of the picture is let go (it held as much memory again).
    this.texture.onUpdate = () => { c.width = 1; c.height = 1; this.texture.onUpdate = null; };
    return this.texture;
  }
}

/* A batch of flat pictures (quads) cut from the atlas, drawn in one call. */
export class QuadBatch {
  constructor() { this.pos = []; this.uv = []; this.col = []; this.index = []; this.owner = []; }
  /* centre, right and up are THREE.Vector3; w and h in metres; uv from an atlas item; owner = booth index or -1. */
  add(centre, right, up, w, h, item, owner = -1) {
    const n = this.pos.length / 3;
    const r = right.clone().multiplyScalar(w / 2);
    const u = up.clone().multiplyScalar(h / 2);
    const corners = [centre.clone().sub(r).sub(u), centre.clone().add(r).sub(u), centre.clone().add(r).add(u), centre.clone().sub(r).add(u)];
    for (const p of corners) this.pos.push(p.x, p.y, p.z);
    const [u0, v0, u1, v1] = item.uv;
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    for (let k = 0; k < 4; k++) { this.col.push(1, 1, 1); this.owner.push(owner); }
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  mesh(material) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.index);
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, material);
    m.userData.owner = this.owner;
    return m;
  }
}
