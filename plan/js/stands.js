/* The 113 booths as stands, each from its own data:
   · where it stands, its size, its zone and its state come from the published plan;
   · inline, corner, peninsula or island comes from which of its sides touch a neighbour or a wall on the sheet;
   · lights only where the booth has electricity;
   · an available booth previews the equipped shell scheme (aluminium frame, panels on the closed sides, a name board
     on the open ones) or the bare space, as the visitor chooses; the choice is the exhibitor's at booking;
   · a booked booth is dressed: its exhibitor's name on the board, its logo on the back wall, a counter
     (the counter and screen are illustrative: the plan does not list a booth's furniture);
   · an allocated booth (held for sponsors, the organiser, the conference, or not offered) is a roped-off plot
     carrying the words the sheet writes in it.
   Every repeated part is one instanced draw; every word and logo comes from one atlas texture. */
import * as THREE from 'three';
import { C, ZONE, STATE, STAND_H, FASCIA_H } from './config.js';
import { stateOf } from './data.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
const SIDES = ['nx', 'px', 'nz', 'pz'];

export function side(b, s, inset) {
  const x0 = b.x + inset;
  const x1 = b.x + b.w - inset;
  const z0 = b.y + inset;
  const z1 = b.y + b.h - inset;
  const def = {
    nx: [V3(x0, 0, z0), V3(x0, 0, z1), V3(-1, 0, 0)],
    px: [V3(x1, 0, z0), V3(x1, 0, z1), V3(1, 0, 0)],
    nz: [V3(x0, 0, z0), V3(x1, 0, z0), V3(0, 0, -1)],
    pz: [V3(x0, 0, z1), V3(x1, 0, z1), V3(0, 0, 1)],
  }[s];
  return { a: def[0], b: def[1], n: def[2], len: def[0].distanceTo(def[1]), s };
}
/* A box lying along part of a side (from f0 to f1 of its length), y0..y1 high, `thick` deep, `inward` inside it. */
export function along(sd, f0, f1, y0, y1, thick, inward) {
  const a = sd.a.clone().lerp(sd.b, f0);
  const b = sd.a.clone().lerp(sd.b, f1);
  const mid = a.add(b).multiplyScalar(0.5).addScaledVector(sd.n, -inward);
  mid.y = (y0 + y1) / 2;
  const dir = sd.b.clone().sub(sd.a).normalize();
  const q = new THREE.Quaternion().setFromAxisAngle(UP, -Math.atan2(dir.z, dir.x));
  return new THREE.Matrix4().compose(mid, q, V3(sd.len * (f1 - f0), y1 - y0, thick));
}

export function buildStands(ctx) {
  const { data, atlas, mats, group, logos, words, axes } = ctx;
  const parts = {};
  const add = (name, m, colour = null, owner = -1) => (parts[name] ||= []).push({ m, colour, owner });
  const entries = [];

  data.booths.forEach((b, i) => {
    const state = stateOf(b);
    const inset = 0.04;
    const zone = new THREE.Color(ZONE[b.cat] || ZONE.unassigned);
    const cx = b.x + b.w / 2;
    const cz = b.y + b.h / 2;
    const w = b.w - inset * 2;
    const h = b.h - inset * 2;
    const built = state === 'booked' || (state === 'available' && ctx.equipped);
    const entry = { b, i, state, zone, built };
    entries.push(entry);

    // The floor of the booth.
    const floorM = new THREE.Matrix4().compose(V3(cx, 0.022, cz), new THREE.Quaternion(), V3(w, 0.044, h));
    if (state === 'held') add('held', floorM, new THREE.Color('#ffffff'), i);
    else if (built) add('carpet', floorM, zone.clone(), i);
    else {
      add('carpet', new THREE.Matrix4().compose(V3(cx, 0.004, cz), new THREE.Quaternion(), V3(w, 0.008, h)), zone.clone(), i);
      for (const s of SIDES) add('tape', along(side(b, s, inset), 0, 1, 0.009, 0.013, 0.06, 0.03), null, i);
    }
    entry.carpetPart = state === 'held' ? 'held' : 'carpet';
    // A soft contact shadow round a raised floor, drawn in the world.
    if (state === 'held' || built) for (const s of SIDES) { const sd = side(b, s, inset); ctx.contact(sd.a, sd.b, sd.n, 0.24, 0, 0.002); }
    entry.carpetIndex = parts[entry.carpetPart].length - 1;

    if (state === 'held') {
      // Stanchions at the corners and every few metres, a rope between them.
      const posts = [];
      for (const s of ['nz', 'px', 'pz', 'nx']) {
        const sd = side(b, s, 0.18);
        const n = Math.max(1, Math.round(sd.len / 3));
        const pts = Array.from({ length: n }, (_, k) => sd.a.clone().lerp(sd.b, k / n));
        posts.push(...(s === 'nz' || s === 'pz' ? pts : pts));
      }
      const ring = [];
      for (const s of ['nz', 'px']) { const sd = side(b, s, 0.18); const n = Math.max(1, Math.round(sd.len / 3)); for (let k = 0; k < n; k++) ring.push(sd.a.clone().lerp(sd.b, k / n)); }
      for (const s of ['pz', 'nx']) { const sd = side(b, s, 0.18); const n = Math.max(1, Math.round(sd.len / 3)); for (let k = n; k > 0; k--) ring.push(sd.a.clone().lerp(sd.b, k / n)); }
      ring.forEach((p, k) => {
        add('stanchion', new THREE.Matrix4().makeTranslation(p.x, 0.044 + 0.5, p.z), null, i);
        add('stanchionBase', new THREE.Matrix4().makeTranslation(p.x, 0.044 + 0.016, p.z), null, i);
        const q = ring[(k + 1) % ring.length];
        const len = p.distanceTo(q);
        const mid = p.clone().add(q).multiplyScalar(0.5);
        const dir = q.clone().sub(p).normalize();
        add('rope', new THREE.Matrix4().compose(V3(mid.x, 0.9, mid.z), new THREE.Quaternion().setFromAxisAngle(UP, -Math.atan2(dir.z, dir.x)), V3(len, 0.035, 0.035)), null, i);
      });
      void posts;
    }

    if (built) {
      const boardColour = state === 'booked' ? new THREE.Color(C.deep) : new THREE.Color('#fbfaf6');
      const stripe = state === 'booked' ? new THREE.Color(C.gold) : zone.clone();
      // Corner posts.
      for (const [x, z] of [[b.x + inset, b.y + inset], [b.x + b.w - inset, b.y + inset], [b.x + b.w - inset, b.y + b.h - inset], [b.x + inset, b.y + b.h - inset]]) {
        add('post', new THREE.Matrix4().compose(V3(x, STAND_H / 2, z), new THREE.Quaternion(), V3(1, STAND_H, 1)), null, i);
      }
      const label = fasciaItem(ctx, b, state);
      let back = null;
      let wall2 = null;
      for (const s of SIDES) {
        const sd = side(b, s, inset);
        if (b.closed[s]) {
          // Shell-scheme panels between posts, one module a metre, with a rail on top.
          const n = Math.max(1, Math.round(sd.len / 1));
          for (let k = 0; k < n; k++) {
            add('panel', along(sd, k / n + 0.012, (k + 1) / n - 0.012, 0.06, STAND_H - 0.04, 0.022, 0.03), null, i);
            if (k > 0) {
              const p = sd.a.clone().lerp(sd.b, k / n).addScaledVector(sd.n, -0.03);
              add('post', new THREE.Matrix4().compose(V3(p.x, STAND_H / 2, p.z), new THREE.Quaternion(), V3(0.8, STAND_H, 0.8)), null, i);
            }
          }
          // Rails and boards stop short of the corner posts, so two never overlap at a corner.
          const tr = 0.03 / sd.len;
          add('rail', along(sd, tr, 1 - tr, STAND_H - 0.05, STAND_H, 0.05, 0.03), null, i);
          ctx.contact(sd.a, sd.b, sd.n.clone().negate(), 0.7, 0.045, 0.047);
          if (!back || sd.len > back.len) { wall2 = back; back = sd; } else if (!wall2) wall2 = sd;
        } else {
          // The name board over the open side, its zone's line under it, and lights where there is power.
          const tr = 0.03 / sd.len;
          add('fascia', along(sd, tr, 1 - tr, STAND_H - FASCIA_H, STAND_H, 0.035, 0), boardColour, i);
          add('stripe', along(sd, tr, 1 - tr, STAND_H - FASCIA_H - 0.035, STAND_H - FASCIA_H, 0.04, 0), stripe, i);
          const pw = Math.min(sd.len - 0.2, 2.6);
          const ph = Math.min(FASCIA_H * 0.86, (pw * label.h) / label.w);
          const centre = sd.a.clone().lerp(sd.b, 0.5).addScaledVector(sd.n, 0.022);
          centre.y = STAND_H - FASCIA_H / 2;
          ctx.quad('boards', centre, new THREE.Vector3().crossVectors(sd.n.clone().negate(), UP), UP, (ph * label.w) / label.h, ph, label, i);
          if (b.power) {
            const n = Math.max(1, Math.round(sd.len / 1.6));
            for (let k = 0; k < n; k++) {
              const p = sd.a.clone().lerp(sd.b, (k + 0.5) / n).addScaledVector(sd.n, -0.22);
              add('spot', new THREE.Matrix4().compose(V3(p.x, STAND_H - FASCIA_H - 0.1, p.z), new THREE.Quaternion(), V3(1, 1, 1)), null, i);
              add('lens', new THREE.Matrix4().compose(V3(p.x, STAND_H - FASCIA_H - 0.165, p.z), new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), Math.PI / 2), V3(1, 1, 1)), null, i);
            }
          }
        }
      }
      if (state === 'booked') dress(ctx, b, i, back, wall2, add);
    }

    floorDecal(ctx, b, state, i, w, h);
  });

  // ─── One instanced mesh per part ───
  const metal = new THREE.MeshStandardMaterial({ color: '#dfe5e5', roughness: 0.32, metalness: 0.92, roughnessMap: mats.brushed, envMapIntensity: 1.2 });
  const hatchMap = mats.hatch.clone();
  hatchMap.repeat.set(2.5, 2.5);
  hatchMap.needsUpdate = true;
  const table = {
    carpet: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.96, envMapIntensity: 0.4 }), { shadow: false }],
    held: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', map: hatchMap, roughness: 0.9 }), { shadow: false }],
    tape: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: C.champagne, roughness: 0.5, metalness: 0.2 }), { shadow: false }],
    post: [new THREE.BoxGeometry(0.045, 1, 0.045), metal, {}],
    rail: [new THREE.BoxGeometry(1, 1, 1), metal, {}],
    panel: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#f6f3ec', roughness: 0.55, metalness: 0, envMapIntensity: 0.6 }), {}],
    fascia: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.05 }), {}],
    stripe: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0.5 }), {}],
    spot: [new THREE.CylinderGeometry(0.035, 0.05, 0.13, 12), new THREE.MeshStandardMaterial({ color: '#1d2628', roughness: 0.35, metalness: 0.7 }), { shadow: false }],
    lens: [new THREE.CircleGeometry(0.034, 12), new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#fff0d6', emissiveIntensity: 1.0 }), { shadow: false }],
    counter: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#f8f6f1', roughness: 0.4 }), {}],
    counterTop: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.25, metalness: 0.85 }), {}],
    screen: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#0a1416', roughness: 0.12, metalness: 0.4 }), {}],
    totem: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#f8f6f1', roughness: 0.5 }), {}],
    stanchion: [new THREE.CylinderGeometry(0.022, 0.026, 0.94, 12), new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.22, metalness: 0.9 }), {}],
    stanchionBase: [new THREE.CylinderGeometry(0.13, 0.15, 0.03, 20), new THREE.MeshStandardMaterial({ color: '#1d2628', roughness: 0.3, metalness: 0.6 }), {}],
    rope: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#174d53', roughness: 0.8 }), { shadow: false }],
  };
  const meshes = {};
  const pickables = [];
  for (const [name, list] of Object.entries(parts)) {
    const [geo, mat, opts] = table[name];
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((it, k) => {
      mesh.setMatrixAt(k, it.m);
      if (it.colour) mesh.setColorAt(k, it.colour);
    });
    mesh.castShadow = opts.shadow !== false;
    mesh.receiveShadow = true;
    mesh.userData.owner = list.map((it) => it.owner);
    mesh.userData.part = name;
    group.add(mesh);
    meshes[name] = mesh;
    if (name !== 'lens' && name !== 'rope') pickables.push(mesh);
  }

  const floorColour = new THREE.Color('#d9d2c3');
  const white = new THREE.Color('#ffffff');
  /* How the booths look now: pointed at, chosen, a zone kept (or the booths «اقترح لي جناح» found: `match`) and the
     rest quietened, coloured by zone or by state.
     Each floor's colour eases toward its new colour over about a fifth of a second (step), never jumps. */
  function paint({ hovered, selected, filter, match, colourMode }, instant = false) {
    const out = (b) => (filter && b.cat !== filter) || (match && !match.has(b.id));
    for (const e of entries) {
      const mesh = meshes[e.carpetPart];
      if (!mesh) continue;
      const c = e.carpetPart === 'held'
        ? (colourMode === 'state' ? new THREE.Color(STATE.held).lerp(white, 0.5) : white.clone())
        : (colourMode === 'state' ? new THREE.Color(STATE[e.state]) : e.zone.clone());
      if (out(e.b)) c.lerp(floorColour, 0.78);
      if (e.b.id === selected) c.lerp(white, 0.28);
      else if (e.b.id === hovered) c.lerp(white, 0.38);
      e.goal = c;
      if (instant || !e.cur) { e.cur = c.clone(); mesh.setColorAt(e.carpetIndex, e.cur); }
    }
    for (const m of Object.values(meshes)) if (m.instanceColor) m.instanceColor.needsUpdate = true;
    for (const q of ctx.quadMeshes || []) {
      const owner = q.userData.owner;
      const col = q.geometry.attributes.color;
      for (let v = 0; v < owner.length; v++) {
        const o = owner[v];
        const dim = o >= 0 && out(data.booths[o]) ? 0.32 : 1;
        col.setXYZ(v, dim, dim, dim);
      }
      col.needsUpdate = true;
    }
  }
  function step(dt) {
    let busy = false;
    const k = Math.min(1, dt * 14);
    for (const e of entries) {
      if (!e.goal || !e.cur) continue;
      const d = Math.abs(e.cur.r - e.goal.r) + Math.abs(e.cur.g - e.goal.g) + Math.abs(e.cur.b - e.goal.b);
      if (d === 0) continue;
      if (d < 0.003) e.cur.copy(e.goal); else e.cur.lerp(e.goal, k);
      meshes[e.carpetPart].setColorAt(e.carpetIndex, e.cur);
      busy = true;
    }
    if (busy) for (const m of [meshes.carpet, meshes.held]) if (m?.instanceColor) m.instanceColor.needsUpdate = true;
    return busy;
  }
  return { entries, meshes, pickables, paint, step };
}

/* A booked stand's dressing: the logo on its back wall, a counter at its front, a screen on a side wall where there is
   power; an island has a totem in the middle instead of a wall. */
function dress(ctx, b, i, back, wall2, add) {
  const logo = ctx.logos.get(b.id);
  const front = side(b, b.front, 0.04);
  const counterLen = Math.min(1.5, front.len * 0.45);
  add('counter', along(front, 0.5 - counterLen / front.len / 2, 0.5 + counterLen / front.len / 2, 0, 1.0, 0.55, 0.75), null, i);
  add('counterTop', along(front, 0.5 - counterLen / front.len / 2 - 0.01, 0.5 + counterLen / front.len / 2 + 0.01, 1.0, 1.035, 0.6, 0.75), null, i);
  const item = logoItem(ctx, b, logo);
  if (back) {
    const lw = Math.min(back.len * 0.72, 2.4);
    const lh = (lw * item.h) / item.w;
    const centre = back.a.clone().lerp(back.b, 0.5).addScaledVector(back.n, -(0.03 + 0.011 + 0.004));
    centre.y = 1.55;
    ctx.quad('boards', centre, new THREE.Vector3().crossVectors(back.n, UP), UP, lw, lh, item, i);
    if (b.power && wall2) {
      const sc = wall2.a.clone().lerp(wall2.b, 0.5).addScaledVector(wall2.n, -0.08);
      const dir = wall2.b.clone().sub(wall2.a).normalize();
      add('screen', new THREE.Matrix4().compose(V3(sc.x, 1.55, sc.z), new THREE.Quaternion().setFromAxisAngle(UP, -Math.atan2(dir.z, dir.x)), V3(Math.min(1.3, wall2.len * 0.45), 0.75, 0.06)), null, i);
    }
  } else {
    const cx = b.x + b.w / 2;
    const cz = b.y + b.h / 2;
    add('totem', new THREE.Matrix4().compose(V3(cx, 1.25, cz), new THREE.Quaternion(), V3(0.8, 2.5, 0.8)), null, i);
    for (const n of [front.n, front.n.clone().negate()]) {
      const centre = V3(cx, 1.7, cz).addScaledVector(n, 0.405);
      ctx.quad('boards', centre, new THREE.Vector3().crossVectors(n.clone().negate(), UP), UP, 0.7, (0.7 * item.h) / item.w, item, i);
    }
  }
}

function logoItem(ctx, b, logo) {
  const name = (b.org?.[ctx.lang] || b.org?.ar || '').split(/[.\n]/)[0].trim();
  return ctx.atlas.add(640, 400, (g, w, h) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
    if (logo) {
      const r = Math.min((w - 80) / logo.naturalWidth, (h - 120) / logo.naturalHeight);
      g.drawImage(logo, (w - logo.naturalWidth * r) / 2, 30 + (h - 120 - logo.naturalHeight * r) / 2, logo.naturalWidth * r, logo.naturalHeight * r);
    }
    g.fillStyle = C.deep;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.direction = /[؀-ۿ]/.test(name) ? 'rtl' : 'ltr';
    ctx.fitText(g, name, 800, 40, w - 60);
    g.fillText(name, w / 2, h - 45);
  });
}

function fasciaItem(ctx, b, state) {
  const ar = ctx.lang === 'ar';
  const booked = state === 'booked';
  const zoneCol = ZONE[b.cat] || ZONE.unassigned;
  const text = booked && b.org ? (b.org[ctx.lang] || b.org.ar).split(/[.\n]/)[0].trim() : `${ctx.zoneName(b.cat)} · ${b.area} ${ctx.words.sqm}`;
  return ctx.atlas.add(560, 64, (g, w, h) => {
    g.fillStyle = booked ? C.deep : '#fbfaf6';
    g.fillRect(0, 0, w, h);
    const tag = 120;
    g.fillStyle = booked ? C.gold : zoneCol;
    g.fillRect(ar ? w - tag : 0, 0, tag, h);
    g.fillStyle = booked ? C.deep : '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 40px Cairo, sans-serif';
    g.fillText(b.id, ar ? w - tag / 2 : tag / 2, h / 2 + 2);
    g.fillStyle = booked ? C.champagne : C.deep;
    g.direction = /[؀-ۿ]/.test(text) ? 'rtl' : 'ltr';
    ctx.fitText(g, text, 800, 30, w - tag - 30);
    g.fillText(text, ar ? (w - tag) / 2 : tag + (w - tag) / 2, h / 2 + 2);
  });
}

/* The booth's number on its floor, read the way the screen reads, with its area, its state or the sheet's words. */
function floorDecal(ctx, b, state, i, w, h) {
  const [sw, sh] = ctx.turned ? [h, w] : [w, h];
  const ppm = ctx.small ? 64 : 90;
  const cw = Math.min(360, Math.max(110, sw * ppm));
  const ch = Math.min(360, Math.max(110, sh * ppm));
  const sub = state === 'held'
    ? (b.note && !/^SPONSOR$/i.test(b.note) ? b.note : (b.held ? ctx.words.held : ctx.words.notOffered))
    : state === 'booked' ? ctx.words.booked : `${b.area} ${ctx.words.sqm}`;
  const dark = state === 'held';
  const item = ctx.atlas.add(cw, ch, (g, W, H) => {
    const s = Math.min(W, H);
    const n = s * 0.3;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = dark ? 'rgba(255,255,255,0.6)' : 'rgba(4,40,44,0.55)';
    g.shadowBlur = n * 0.12;
    g.fillStyle = dark ? C.deep : '#ffffff';
    g.font = `900 ${Math.round(n)}px Cairo, sans-serif`;
    const two = Math.min(sw, sh) >= 2.2;
    g.fillText(b.id, W / 2, two ? H / 2 - n * 0.3 : H / 2);
    if (two) {
      g.direction = /[؀-ۿ]/.test(sub) ? 'rtl' : 'ltr';
      ctx.fitText(g, sub, 700, n * 0.42, W * 0.92);
      g.fillText(sub, W / 2, H / 2 + n * 0.6);
    }
  });
  const scale = Math.min(sw * 0.9 / (cw / ppm), sh * 0.9 / (ch / ppm), 1);
  const built = state === 'booked' || (state === 'available' && ctx.equipped);
  const y = state === 'held' || built ? 0.05 : 0.014;
  ctx.quad('decals', V3(b.x + b.w / 2, y, b.y + b.h / 2), ctx.axes.right, ctx.axes.up, (cw / ppm) * scale, (ch / ppm) * scale, item, i);
}
