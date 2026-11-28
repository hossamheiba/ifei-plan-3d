/* The hall: its floor, the walls the approved sheet draws, the two doorways, the conference room and the workshop
   rooms, the zones' outlines and names on the floor. Overhead (trusses, lights, banners) and the conference room's
   stage and seats are illustrative and live in their own group, so they can be hidden or replaced by the CAD model. */
import * as THREE from 'three';
import { C, ZONE, HALL_WALL_H, ROOM_WALL_H, TRUSS_Y, CONFERENCE_ROOM, WORKSHOPS_X } from './config.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);

export function buildHall(ctx) {
  const { data, mats, group, concept } = ctx;
  const { W, H } = data.frame;

  // ─── The floor: polished concrete, a joint every 6 m from the hall's corner ───
  const fm = mats.floor;
  for (const t of [fm.map, fm.roughnessMap, fm.normalMap]) t.repeat.set(W / 6, H / 6);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({
    map: fm.map, roughnessMap: fm.roughnessMap, normalMap: fm.normalMap, normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 1, metalness: 0, envMapIntensity: 0.85,
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(W / 2, 0, H / 2);
  floor.receiveShadow = true;
  floor.userData.floor = true;
  group.add(floor);
  ctx.floor = floor;
  // Outside: the ground in the background's warm black, a little lighter under the hall (a soft pool, like a studio
  // backdrop), fading out to exactly the background's colour, so ground and sky meet with no line. Unlit and not
  // tone-mapped (lit, it turned grey), and dithered, so the gentle gradient shows no bands.
  const gc = document.createElement('canvas');
  gc.width = gc.height = 512;
  const gg = gc.getContext('2d');
  const grad = gg.createRadialGradient(256, 256, 0, 256, 256, 256);
  grad.addColorStop(0, '#3A342C');
  grad.addColorStop(0.18, '#2B2721');
  grad.addColorStop(0.42, '#201D19');
  grad.addColorStop(0.7, C.night);
  grad.addColorStop(1, C.night);
  gg.fillStyle = grad;
  gg.fillRect(0, 0, 512, 512);
  const groundMap = new THREE.CanvasTexture(gc);
  groundMap.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ map: groundMap, toneMapped: false, dithering: true }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(W / 2, -0.04, H / 2);
  group.add(ground);

  buildWalls(ctx);
  buildDoors(ctx);
  buildConferenceRoom(ctx);
  buildWorkshops(ctx);
  buildZones(ctx);
  buildOverhead(ctx);
}

/* ─── Walls: the sheet's lines, extruded; the hall's outer walls step down when they stand between you and the floor ─── */
function buildWalls(ctx) {
  const { data, group, mats } = ctx;
  const all = [...data.walls, ...data.hallWalls];
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: C.ivory2, roughness: 0.88, metalness: 0, envMapIntensity: 0.5 }), all.length);
  const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.6 }), all.length);
  const base = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: C.deep, roughness: 0.6 }), all.length);
  // The walls do not cast the sun's shadow: they step down when they face the camera, and a shadow that changed with
  // them would jump while the view turns. Their contact shadow on the floor is drawn in the world instead.
  body.castShadow = false;
  body.receiveShadow = true;
  const walls = [];
  all.forEach((w, i) => {
    // Walls that meet or overlap on the sheet must not share a face: each gets a hair of its own height and thickness
    // (millimetres), so no two faces are ever coplanar and nothing z-fights where walls join.
    const eh = (i % 9) * 0.0025;
    const et = (i % 5) * 0.003;
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) + w.t;
    const height = (w.perimeter ? HALL_WALL_H : ROOM_WALL_H) + eh;
    const angle = -Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
    const entry = { i, len, height, base: height, eh, angle, t: Math.max(w.t, 0.18) + et, cx: (w.x1 + w.x2) / 2, cz: (w.y1 + w.y2) / 2, out: w.perimeter ? V3(w.out[0], 0, w.out[1]) : null, cut: false, h: height, target: height };
    walls.push(entry);
    place(entry, height);
    // Contact shadow along the wall's foot, on the inside of the hall's outer walls and on both sides of the rest.
    const a = V3(w.x1, 0, w.y1);
    const b = V3(w.x2, 0, w.y2);
    const along = b.clone().sub(a).normalize();
    const n = V3(-along.z, 0, along.x);
    const sides = w.perimeter ? [V3(-w.out[0], 0, -w.out[1])] : [n, n.clone().negate()];
    for (const s of sides) ctx.contact(a, b, s, 0.9, entry.t / 2, 0.003);
  });
  function place(e, h) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromAxisAngle(UP, e.angle);
    body.setMatrixAt(e.i, m.compose(V3(e.cx, h / 2, e.cz), q, V3(e.len, h, e.t)));
    caps.setMatrixAt(e.i, m.compose(V3(e.cx, h + 0.03, e.cz), q, V3(e.len + 0.004, 0.06, e.t + 0.04)));
    caps.setColorAt(e.i, new THREE.Color(e.cut ? C.deep : C.champagne));
    base.setMatrixAt(e.i, m.compose(V3(e.cx, 0.07 + e.eh / 2, e.cz), q, V3(e.len + 0.03, 0.14 + e.eh, e.t + 0.03)));
  }
  group.add(body, caps, base);
  ctx.wallBase = base;
  ctx.wallBody = body;   // the dark skirting: a detail drawn only when near enough to be more than a hairline
  /* The outer walls that face the camera go down to a low section, as in an architect's cutaway: smoothly, over a
     third of a second, never in one jump. */
  ctx.cutaway = (look, enabled) => {
    for (const e of walls) {
      if (!e.out) continue;
      e.cut = enabled && e.out.dot(look) > 0.3;
      e.target = e.cut ? 1.1 + e.eh : e.height;
    }
  };
  ctx.updateWalls = (dt) => {
    let moving = false;
    for (const e of walls) {
      if (Math.abs(e.h - e.target) < 0.002) { if (e.h !== e.target) { e.h = e.target; place(e, e.h); moving = true; } continue; }
      e.h += (e.target - e.h) * Math.min(1, dt * 9);
      place(e, e.h);
      moving = true;
    }
    if (moving) {
      body.instanceMatrix.needsUpdate = true;
      caps.instanceMatrix.needsUpdate = true;
      caps.instanceColor.needsUpdate = true;
      base.instanceMatrix.needsUpdate = true;
    }
    return moving;
  };
  ctx.wallMeshes = [body];
  void mats;
}

/* ─── The two doorways: a champagne-gold frame with the door's name, and a mat of light inside ─── */
function buildDoors(ctx) {
  const { data, group, atlas, words } = ctx;
  // Satin gold, not mirror gold: a sharp highlight on a narrow pylon sparkled as the camera moved.
  const gold = new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.42, metalness: 0.7, envMapIntensity: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: C.deep, roughness: 0.5, metalness: 0.2 });
  ctx.doorFx = [];
  for (const d of data.entrances) {
    const g = new THREE.Group();
    const conf = d.id === 'conference';
    const [a, b] = conf ? [V3(d.x, 0, CONFERENCE_ROOM.h + 0.2), V3(d.x + d.w, 0, CONFERENCE_ROOM.h + 0.2)] : [V3(-0.35, 0, d.y), V3(-0.35, 0, d.y + d.h)];
    const inward = conf ? V3(0, 0, 1) : V3(1, 0, 0);
    const tall = conf ? ROOM_WALL_H + 0.3 : HALL_WALL_H + 0.4;
    const span = a.distanceTo(b);
    for (const p of [a, b]) {
      // The pylons rise 4 cm above the beam: the beam's top and theirs were one plane, and flickered.
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(conf ? 0.45 : 0.7, tall + 0.04, conf ? 0.7 : 0.45), gold);
      pylon.position.set(p.x, (tall + 0.04) / 2, p.z);
      pylon.castShadow = true;
      g.add(pylon);
    }
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const beamH = conf ? 0.7 : 1.1;
    // The conference beam's ends stop inside the pylons (they were flush with the pylons' outer faces).
    const beam = new THREE.Mesh(new THREE.BoxGeometry(conf ? span + 0.36 : 0.6, beamH, conf ? 0.6 : span + 0.7), dark);
    beam.position.set(mid.x, tall - beamH / 2, mid.z);
    beam.castShadow = true;
    g.add(beam);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(conf ? span + 0.5 : 0.66, 0.06, conf ? 0.66 : span + 0.75), gold);
    trim.position.set(mid.x, tall - beamH - 0.03, mid.z);
    g.add(trim);
    // The name, on both faces of the beam.
    const name = d[ctx.lang];
    const pxW = 1024;
    const pxH = 160;
    const item = atlas.add(pxW, pxH, (cg, w, h) => {
      cg.fillStyle = C.deep;
      cg.fillRect(0, 0, w, h);
      cg.fillStyle = C.champagne;
      cg.textAlign = 'center';
      cg.textBaseline = 'middle';
      cg.direction = ctx.lang === 'ar' ? 'rtl' : 'ltr';
      ctx.fitText(cg, name, 900, 92, w - 80);
      cg.fillText(name, w / 2, h / 2 + 4);
    });
    const boardH = beamH * 0.8;
    const boardW = Math.min(span * 0.92, (boardH * pxW) / pxH);
    for (const s of [1, -1]) {
      const n = inward.clone().multiplyScalar(s);
      const right = new THREE.Vector3().crossVectors(UP, n);
      const centre = mid.clone().addScaledVector(n, (conf ? 0.3 : 0.3) + 0.01);
      centre.y = tall - beamH / 2;
      ctx.quad('boards', centre, right, UP, boardW, boardH, item, -1);
    }
    // A mat inside the doorway.
    const mat = new THREE.Mesh(new THREE.BoxGeometry(conf ? span * 0.9 : 2.6, 0.012, conf ? 2.6 : span * 0.9), new THREE.MeshStandardMaterial({ color: C.deep, roughness: 0.95 }));
    mat.position.copy(mid).addScaledVector(inward, 1.6);
    mat.position.y = 0.006;
    mat.receiveShadow = true;
    g.add(mat);
    group.add(g);
    ctx.doorFx.push({ id: d.id, gold, mid, inward });
  }
}

/* ─── The conference room: the sheet's outline in glass, its carpet; stage, screen and seats are illustrative ─── */
function buildConferenceRoom(ctx) {
  const { data, group, concept, mats } = ctx;
  const room = CONFERENCE_ROOM;
  const cf = data.entrances.find((d) => d.id === 'conference');
  const x0 = room.x;
  const x1 = WORKSHOPS_X;
  const carpetMat = new THREE.MeshStandardMaterial({ color: '#174d53', roughness: 0.95, normalMap: mats.carpet.normalMap, normalScale: new THREE.Vector2(0.6, 0.6) });
  carpetMat.normalMap = mats.carpet.normalMap.clone();
  carpetMat.normalMap.repeat.set((x1 - x0) / 1, room.h / 1);
  carpetMat.normalMap.needsUpdate = true;
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, room.h), carpetMat);
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set((x0 + x1) / 2, 0.01, room.h / 2);
  carpet.receiveShadow = true;
  group.add(carpet);
  // Glass where the sheet draws the room's outline and no solid wall.
  const runs = [[x0, 0, x0, room.h], [x0, room.h, 19.6, room.h], [34.64, room.h, x1, room.h]];
  glass(ctx, runs, ROOM_WALL_H, group);

  // Illustrative: a stage and screen at the far wall, facing the gate; rows of seats with an aisle in line with it.
  // The stage takes the free length of the north wall: the sheet draws a small room in the north-east corner (walls at
  // x 36.64 to 41.93, 3.6 m deep), and a stage across the whole room stood on it and hid the screen behind its wall.
  // The free length is read from the sheet's walls; the stage's middle then falls in line with the gate's aisle.
  const blocks = data.walls.filter((w) => !w.perimeter && Math.min(w.y1, w.y2) < 5 && Math.min(w.x1, w.x2) > x0 + 4 && Math.max(w.x1, w.x2) < x1 + 0.5);
  const free = blocks.length ? Math.min(...blocks.map((w) => Math.min(w.x1, w.x2))) - 1 : x1;
  const sx = (x0 + free) / 2;
  const stageMat = new THREE.MeshStandardMaterial({ color: '#122427', roughness: 0.55, metalness: 0.1 });
  const stage = new THREE.Mesh(new THREE.BoxGeometry(16, 0.6, 4.4), stageMat);
  stage.position.set(sx, 0.3, 2.7);
  stage.castShadow = true;
  stage.receiveShadow = true;
  concept.add(stage);
  // The stage's face: a lit champagne band set a little in from both ends, standing 2 cm proud of the face.
  const champagne = new THREE.MeshStandardMaterial({ color: C.champagne, emissive: C.champagne, emissiveIntensity: 0.35, roughness: 0.4, metalness: 0.3 });
  const band = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.12, 0.04), champagne);
  band.position.set(sx, 0.36, 4.9 + 0.02);
  concept.add(band);
  // Three steps up at each end of the stage's front, and a lectern on it.
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const h = 0.45 - k * 0.15;
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.4 + k * 0.006, h, 0.32), stageMat);
      step.position.set(sx + s * 7.05, h / 2, 4.89 + 0.16 + k * 0.3);
      step.receiveShadow = true;
      concept.add(step);
    }
  }
  const lectern = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.1, 0.5), new THREE.MeshStandardMaterial({ color: '#0c1d20', roughness: 0.4, metalness: 0.2 }));
  lectern.position.set(sx + 5.2, 0.6 + 0.55, 3.7);
  lectern.castShadow = true;
  concept.add(lectern);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.02), champagne);
  plate.position.set(sx + 5.2, 0.6 + 0.78, 3.7 + 0.26);
  concept.add(plate);
  // Dark wings either side of the screen, each with a champagne edge toward it.
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.58, 4.7, 0.16), stageMat);
    wing.position.set(sx + s * 7.19, 0.6 + 2.35, 0.62);
    concept.add(wing);
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.3, 0.04), champagne);
    line.position.set(sx + s * 6.55, 0.6 + 2.35, 0.72);
    concept.add(line);
  }
  const item = ctx.atlas.add(1600, 520, (g, w, h) => drawPatronBanner(ctx, g, w, h));
  ctx.quad('screens', V3(sx, 3.25, 0.62), V3(1, 0, 0), UP, 12, 3.9, item, -1);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(12.4, 4.3, 0.2), new THREE.MeshStandardMaterial({ color: '#0a1f22', roughness: 0.3, metalness: 0.6 }));
  frame.position.set(sx, 3.25, 0.5);
  concept.add(frame);
  const seat = chairGeometry();
  const gateX = cf ? cf.x + cf.w / 2 : sx;
  const spots = [];
  for (let z = 7.6; z < room.h - 2.4; z += 0.95) {
    for (let x = x0 + 1.4; x < x1 - 1.2; x += 0.6) {
      if (Math.abs(x - gateX) < 1.3) continue;
      spots.push([x, z]);
    }
  }
  // Champagne upholstery on a dark frame: the forum's gold on its teal carpet, and rows that read clearly from above.
  const fabric = new THREE.MeshStandardMaterial({ color: '#b39a6c', roughness: 0.85 });
  const cushions = new THREE.InstancedMesh(seat, fabric, spots.length);
  const frames = new THREE.InstancedMesh(chairFrameGeometry(), new THREE.MeshStandardMaterial({ color: '#1b2325', roughness: 0.5, metalness: 0.3 }), spots.length);
  const m = new THREE.Matrix4();
  spots.forEach(([x, z], i) => { m.makeTranslation(x, 0, z); cushions.setMatrixAt(i, m); frames.setMatrixAt(i, m); });
  for (const mesh of [cushions, frames]) { mesh.castShadow = true; mesh.receiveShadow = true; }
  const seats = new THREE.Group();
  seats.add(cushions, frames);
  // Far away a row is drawn as one continuous bench: hundreds of chairs each smaller than a pixel is what shimmered.
  const rows = {};
  for (const [x, z] of spots) (rows[z.toFixed(2)] ||= []).push(x);
  const benchRuns = [];
  for (const [z, xs] of Object.entries(rows)) {
    xs.sort((a, b) => a - b);
    let start = xs[0];
    let prev = xs[0];
    for (const x of [...xs.slice(1), Infinity]) {
      if (x - prev > 0.7) { benchRuns.push([start, prev, Number(z)]); start = x; }
      prev = x;
    }
  }
  const benchParts = [];
  const bseat = new THREE.BoxGeometry(1, 0.07, 0.46); bseat.translate(0, 0.45, 0); benchParts.push(bseat);
  const bback = new THREE.BoxGeometry(1, 0.5, 0.06); bback.translate(0, 0.72, 0.21); benchParts.push(bback);
  const bskirt = new THREE.BoxGeometry(1, 0.42, 0.04); bskirt.translate(0, 0.21, -0.18); benchParts.push(bskirt);
  const benches = new THREE.InstancedMesh(mergeBoxes(benchParts), fabric, benchRuns.length);
  benchRuns.forEach(([a, b, z], i) => benches.setMatrixAt(i, m.compose(V3((a + b) / 2, 0, z), new THREE.Quaternion(), V3(b - a + 0.48, 1, 1))));
  benches.castShadow = true;
  benches.receiveShadow = true;
  seats.visible = false;
  concept.add(seats, benches);
  ctx.seating = { chairs: seats, benches };
}

/* A theatre seat, upholstered: a cushion and a high back leaning a little. Its frame (a pedestal and one armrest, shared
   with the next seat) is a second, dark mesh. No thin legs: parts thinner than a pixel are what shimmer. */
function chairGeometry() {
  const parts = [];
  const seat = new THREE.BoxGeometry(0.5, 0.1, 0.46); seat.translate(0, 0.46, -0.01); parts.push(seat);
  const back = new THREE.BoxGeometry(0.5, 0.66, 0.09); back.rotateX(-0.12); back.translate(0, 0.84, 0.22); parts.push(back);
  return mergeBoxes(parts);
}
function chairFrameGeometry() {
  const parts = [];
  const pedestal = new THREE.BoxGeometry(0.34, 0.41, 0.3); pedestal.translate(0, 0.205, 0.02); parts.push(pedestal);
  const arm = new THREE.BoxGeometry(0.07, 0.07, 0.44); arm.translate(-0.3, 0.66, 0.02); parts.push(arm);
  const post = new THREE.BoxGeometry(0.07, 0.62, 0.12); post.translate(-0.3, 0.31, 0.14); parts.push(post);
  return mergeBoxes(parts);
}

/* The banner on the conference stage's screen: the forum's patron, with the patronage in the site's own words, and
   the forum's name. The portrait is the site's (assets/patronage/patron-cutout.webp), cut out on a gold glow. */
function drawPatronBanner(ctx, g, w, h) {
  const ar = ctx.lang === 'ar';
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0a2e32');
  grad.addColorStop(1, '#041a1c');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  const photoW = ctx.patron ? Math.round((h * 0.98 * ctx.patron.width) / ctx.patron.height) : 0;
  const px = ar ? w - photoW - 40 : 40;
  if (ctx.patron) {
    const glow = g.createRadialGradient(px + photoW / 2, h * 0.55, 10, px + photoW / 2, h * 0.55, photoW * 0.75);
    glow.addColorStop(0, 'rgba(227, 207, 164, 0.42)');
    glow.addColorStop(1, 'rgba(227, 207, 164, 0)');
    g.fillStyle = glow;
    g.fillRect(px - photoW * 0.4, 0, photoW * 1.8, h);
    g.drawImage(ctx.patron, px, h - h * 0.98, photoW, h * 0.98);
  }
  // The words, beside the portrait.
  const edge = ar ? px - 50 : px + photoW + 50;
  const width = w - photoW - 150;
  g.textAlign = ar ? 'right' : 'left';
  g.textBaseline = 'middle';
  g.direction = ar ? 'rtl' : 'ltr';
  const line = (text, weight, px0, colour, y) => {
    ctx.fitText(g, text, weight, px0, width);
    g.fillStyle = colour;
    g.fillText(text, edge, y);
  };
  line(ar ? 'تحت رعاية صاحب السمو الملكي' : 'Under the patronage of His Royal Highness', 700, 48, C.champagne, h * 0.2);
  line(ar ? 'الأمير سعود بن نايف بن عبدالعزيز' : 'Prince Saud bin Naif bin Abdulaziz', 900, 84, '#ffffff', h * 0.38);
  line(ar ? 'أمير المنطقة الشرقية' : 'Prince of the Eastern Province', 700, 46, C.champagne, h * 0.55);
  g.fillStyle = C.gold;
  g.fillRect(ar ? edge - width : edge, h * 0.67, width, 4);
  line('IFEi 2027', 900, 92, '#ffffff', h * 0.81);
  // The forum's name at the far end of the same line.
  g.textAlign = ar ? 'left' : 'right';
  ctx.fitText(g, ar ? 'الملتقى الدولي للتعليم والاستثمار' : 'International Forum for Education and Investment', 700, 44, width * 0.62);
  g.fillStyle = C.champagne;
  g.fillText(ar ? 'الملتقى الدولي للتعليم والاستثمار' : 'International Forum for Education and Investment', ar ? edge - width : edge + width, h * 0.82);
}
export function mergeBoxes(parts) {
  let count = 0;
  for (const p of parts) count += p.index.count;
  const pos = [];
  const nor = [];
  const index = [];
  let offset = 0;
  for (const p of parts) {
    pos.push(...p.attributes.position.array);
    nor.push(...p.attributes.normal.array);
    for (const i of p.index.array) index.push(i + offset);
    offset += p.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(index);
  void count;
  return g;
}

function glass(ctx, runs, height, parent) {
  const pane = new THREE.MeshPhysicalMaterial({ color: '#cfe9e3', roughness: 0.04, metalness: 0, transmission: 0, transparent: true, opacity: 0.16, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide });
  const metal = new THREE.MeshStandardMaterial({ color: '#d7dcdc', roughness: 0.3, metalness: 0.9, map: null, roughnessMap: ctx.mats.brushed });
  runs.forEach(([x1, z1, x2, z2], run) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.2) return;
    const angle = -Math.atan2(z2 - z1, x2 - x1);
    const mid = V3((x1 + x2) / 2, height / 2, (z1 + z2) / 2);
    const e = run * 0.004;   // rails of runs that meet at a corner never share a face
    const p = new THREE.Mesh(new THREE.BoxGeometry(len, height, 0.03), pane);
    p.position.copy(mid);
    p.rotation.y = angle;
    p.renderOrder = 5;   // after every floor-lying see-through layer, always in the same order
    parent.add(p);
    for (const y of [0.05 + e, height + e]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08 + e, 0.08 + e), metal);
      rail.position.set(mid.x, y, mid.z);
      rail.rotation.y = angle;
      rail.castShadow = true;
      parent.add(rail);
    }
    const n = Math.max(1, Math.round(len / 1.5));
    for (let k = 0; k <= n; k++) {
      const f = k / n;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05 + e, height, 0.06 + e), metal);
      post.position.set(x1 + (x2 - x1) * f, height / 2, z1 + (z2 - z1) * f);
      post.rotation.y = angle;
      parent.add(post);
    }
  });
}

/* ─── Workshop rooms: the sheet's six-metre rooms; a table and chairs in each are illustrative ─── */
function buildWorkshops(ctx) {
  const { data, concept, group } = ctx;
  const rooms = data.zones.filter((z) => z.cat === 'workshop');
  if (!rooms.length) return;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(57.65 - WORKSHOPS_X, 29.1), new THREE.MeshStandardMaterial({ color: '#2a6b66', roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((WORKSHOPS_X + 57.65) / 2, 0.011, 0.2 + 29.1 / 2);
  floor.receiveShadow = true;
  group.add(floor);
  const table = new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: 0.55 });
  const chair = chairGeometry();
  const chairs = [];
  for (const r of rooms) {
    const cx = r.x + r.w / 2;
    const cz = r.y + r.h / 2;
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 1.0), table);
    top.position.set(cx, 0.74, cz);
    top.castShadow = true;
    concept.add(top);
    for (const dz of [-0.75, 0.75]) for (const dx of [-0.8, 0, 0.8]) chairs.push([cx + dx, cz + dz, dz > 0 ? Math.PI : 0]);
  }
  const seats = new THREE.InstancedMesh(chair, new THREE.MeshStandardMaterial({ color: '#2f6f74', roughness: 0.7 }), chairs.length);
  const m = new THREE.Matrix4();
  chairs.forEach(([x, z, a], i) => seats.setMatrixAt(i, m.compose(V3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(UP, a), V3(1, 1, 1))));
  seats.castShadow = true;
  concept.add(seats);
}

/* ─── Zones: a champagne inlay round each group of a zone's booths, and the zone's name where the plan writes it ─── */
function buildZones(ctx) {
  const { data, group, atlas, words } = ctx;
  // Groups of booths of one zone standing together (gaps under 1.2 m).
  const byCat = {};
  for (const b of data.booths) if (b.cat !== 'unassigned') (byCat[b.cat] ||= []).push(b);
  const strips = [];
  for (const list of Object.values(byCat)) {
    const parent = list.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      const gx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
      const gz = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
      if (gx < 1.2 && gz < 1.2) parent[find(i)] = find(j);
    }
    const groups = {};
    list.forEach((b, i) => (groups[find(i)] ||= []).push(b));
    for (const g of Object.values(groups)) {
      const pad = 0.5;
      const x0 = Math.min(...g.map((b) => b.x)) - pad;
      const z0 = Math.min(...g.map((b) => b.y)) - pad;
      const x1 = Math.max(...g.map((b) => b.x + b.w)) + pad;
      const z1 = Math.max(...g.map((b) => b.y + b.h)) + pad;
      // A 10 cm inlay: wide enough to stay a clean line from across the hall. The long sides run past the short
      // ones by nothing: the short sides are trimmed so no two strips overlap.
      const w = 0.1;
      strips.push([x0, z0, x1 - x0, w], [x0, z1 - w, x1 - x0, w], [x0, z0 + w, w, z1 - z0 - 2 * w], [x1 - w, z0 + w, w, z1 - z0 - 2 * w]);
    }
  }
  const inlay = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.25, metalness: 0.9, envMapIntensity: 1.3 }), strips.length);
  const m = new THREE.Matrix4();
  strips.forEach(([x, z, w, d], i) => inlay.setMatrixAt(i, m.compose(V3(x + w / 2, 0.004, z + d / 2), new THREE.Quaternion(), V3(w, 0.008, d))));
  inlay.receiveShadow = true;
  group.add(inlay);

  // The plan's own zone names, lettered on the floor along their strips.
  for (const z of data.zones) {
    if (z.cat === 'workshop') continue;
    const name = z[ctx.lang] || words.general;
    const colour = new THREE.Color(ZONE[z.cat] || ZONE.unassigned).lerp(new THREE.Color(C.deep), 0.25).getStyle();
    const alongX = z.w >= z.h;
    const long = Math.max(z.w, z.h);
    const short = Math.min(z.w, z.h);
    const px = 120;
    const item = atlas.add(Math.min(2048, ctx.measure(name, 900, px) + px), px * 1.4, (g, w, h) => {
      g.globalAlpha = 0.62;
      g.fillStyle = colour;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.direction = ctx.lang === 'ar' ? 'rtl' : 'ltr';
      ctx.fitText(g, name, 900, px, w - 20);
      g.fillText(name, w / 2, h / 2 + 4);
    });
    let hgt = Math.min(short * 0.55, 1.9);
    let wid = (hgt * item.w) / item.h;
    if (wid > long * 0.92) { hgt *= (long * 0.92) / wid; wid = long * 0.92; }
    const along = alongX ? V3(1, 0, 0) : V3(0, 0, 1);
    const ax = ctx.axes;
    const onScreen = Math.abs(along.dot(ax.right)) > 0.5;
    const right = onScreen ? ax.right : ax.up;
    const up = onScreen ? ax.up : ax.right.clone().negate();
    ctx.quad('letters', V3(z.x + z.w / 2, 0.015, z.y + z.h / 2), right, up, wid, hgt, item, -1);
  }
}

/* ─── Overhead (illustrative): a banner over each zone ─── */
function buildOverhead(ctx) {
  const { data, concept, atlas, words } = ctx;

  // Banners: the zone's name, hung over its strip, both faces.
  const banners = new THREE.Group();
  const cables = [];
  /* The cables reach up to where a hall's rigging would hang them (illustrative). */
  ctx.hangBanners = (top) => {
    for (const r of cables) {
      const low = r.userData.cable.low;
      r.scale.y = top - low;
      r.position.y = (top + low) / 2;
    }
  };
  const cable = new THREE.MeshStandardMaterial({ color: '#2c3d40', roughness: 0.5, metalness: 0.6 });
  for (const z of data.zones) {
    if (z.cat === 'workshop') continue;
    const name = z[ctx.lang] || words.general;
    const colour = ZONE[z.cat] || ZONE.unassigned;
    const item = atlas.add(900, 220, (g, w, h) => {
      g.fillStyle = C.deep;
      g.fillRect(0, 0, w, h);
      g.fillStyle = colour;
      g.fillRect(0, h - 18, w, 18);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.direction = ctx.lang === 'ar' ? 'rtl' : 'ltr';
      ctx.fitText(g, name, 900, 96, w - 70);
      g.fillText(name, w / 2, h / 2 - 4);
    });
    const along = z.w >= z.h ? V3(1, 0, 0) : V3(0, 0, 1);
    const n = new THREE.Vector3().crossVectors(along, UP).normalize();
    const c = V3(z.x + z.w / 2, 5.4, z.y + z.h / 2);
    const bw = 4.2;
    const bh = (bw * 220) / 900;
    const board = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.08, bh + 0.08, 0.06), new THREE.MeshStandardMaterial({ color: C.deep, roughness: 0.5 }));
    board.position.copy(c);
    board.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, UP, n));
    banners.add(board);
    for (const s of [1, -1]) {
      const face = n.clone().multiplyScalar(s);
      ctx.quad('conceptBoards', c.clone().addScaledVector(face, 0.035), new THREE.Vector3().crossVectors(UP, face), UP, bw, bh, item, -1);
    }
    for (const s of [-1, 1]) {
      const rodM = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1), cable);
      rodM.position.copy(c).addScaledVector(along, s * bw * 0.42);
      rodM.userData.cable = { low: c.y + bh / 2 };
      banners.add(rodM);
      cables.push(rodM);
    }
  }
  concept.add(banners);
  ctx.banners = banners;
  /* A cable is a line 1.6 cm thick: far away it is thinner than a pixel and shimmered where it crossed the ceiling's
     light. Each is drawn only within 28 m of the camera, where it is wide enough to hold still. */
  ctx.cablesNear = (eye) => {
    let changed = false;
    for (const r of cables) {
      const near = Math.hypot(r.position.x - eye.x, r.position.z - eye.z) < 28;
      if (r.visible !== near) { r.visible = near; changed = true; }
    }
    return changed;
  };
  ctx.hangBanners(TRUSS_Y);
}
