/* The plan as the preview reads it: the published booths with the website's rules, the sheet's walls, and what
   each booth's position makes of it (inline, corner, peninsula, island). Nothing here is invented: types come from
   which sides touch a neighbour or a wall on the approved sheet. */
import { CONFERENCE_ROOM } from './config.js';

/* Available, Reserved (booked) or Allocated (held for the sponsors, the organiser, the conference, or not offered). */
export const stateOf = (b) => (b.held || !b.offered ? 'held' : b.status === 'available' ? 'available' : 'booked');

export async function loadData() {
  const [plan, sheet] = await Promise.all([
    fetch('data/plan.json').then((r) => r.json()),
    fetch('data/walls.json').then((r) => r.json()),
  ]);
  plan.walls = sheet.walls.map(([x1, y1, x2, y2, t]) => ({ x1, y1, x2, y2, t, vertical: Math.abs(x2 - x1) < 0.01 }));
  plan.hallWalls = hallWalls(plan);
  for (const b of plan.booths) Object.assign(b, classify(b, plan));
  return plan;
}

const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/* Which sides of a booth are closed (a neighbour or a wall against it); the rest are open to an aisle. */
function classify(b, plan) {
  const near = 0.45;
  const closed = { nx: false, px: false, nz: false, pz: false };
  for (const o of plan.booths) {
    if (o === b) continue;
    if (overlap(b.y, b.y + b.h, o.y, o.y + o.h) >= Math.min(b.h, o.h) * 0.45) {
      if (Math.abs(o.x + o.w - b.x) < near) closed.nx = true;
      if (Math.abs(b.x + b.w - o.x) < near) closed.px = true;
    }
    if (overlap(b.x, b.x + b.w, o.x, o.x + o.w) >= Math.min(b.w, o.w) * 0.45) {
      if (Math.abs(o.y + o.h - b.y) < near) closed.nz = true;
      if (Math.abs(b.y + b.h - o.y) < near) closed.pz = true;
    }
  }
  const wallNear = 0.85;
  for (const w of [...plan.walls, ...plan.hallWalls]) {
    if (w.vertical) {
      if (overlap(b.y, b.y + b.h, Math.min(w.y1, w.y2), Math.max(w.y1, w.y2)) < b.h * 0.45) continue;
      if (Math.abs(w.x1 - b.x) < wallNear && w.x1 <= b.x + 0.1) closed.nx = true;
      if (Math.abs(w.x1 - (b.x + b.w)) < wallNear && w.x1 >= b.x + b.w - 0.1) closed.px = true;
    } else {
      if (overlap(b.x, b.x + b.w, Math.min(w.x1, w.x2), Math.max(w.x1, w.x2)) < b.w * 0.45) continue;
      if (Math.abs(w.y1 - b.y) < wallNear && w.y1 <= b.y + 0.1) closed.nz = true;
      if (Math.abs(w.y1 - (b.y + b.h)) < wallNear && w.y1 >= b.y + b.h - 0.1) closed.pz = true;
    }
  }
  const room = CONFERENCE_ROOM;
  if (overlap(b.x, b.x + b.w, room.x, room.x + room.w) > b.w * 0.45 && b.y >= room.h - 0.2 && b.y - room.h < wallNear) closed.nz = true;
  if (b.y < room.h && b.x + b.w <= room.x + 0.2 && room.x - (b.x + b.w) < wallNear) closed.px = true;
  const sides = ['nx', 'px', 'nz', 'pz'];
  if (sides.every((s) => closed[s])) {
    // Closed all round on the sheet: the side with the most floor before it is its front.
    const best = sides.map((s) => [s, freeDistance(b, s, plan)]).sort((a, c) => c[1] - a[1])[0][0];
    closed[best] = false;
  }
  const open = sides.filter((s) => !closed[s]);
  const adjacent = open.length === 2 && (open.includes('nx') || open.includes('px')) && (open.includes('nz') || open.includes('pz'));
  const type = open.length >= 4 ? 'island' : open.length === 3 ? 'peninsula' : adjacent ? 'corner' : 'inline';
  // The front: the open side facing the most floor.
  const front = open.map((s) => [s, freeDistance(b, s, plan)]).sort((a, c) => c[1] - a[1])[0][0];
  return { closed, type, front };
}

/* How far the floor runs out from one side of a booth before another booth or a wall (up to 8 m). */
function freeDistance(b, side, plan) {
  const cx = b.x + b.w / 2;
  const cz = b.y + b.h / 2;
  const [dx, dz, x0, z0] = side === 'nx' ? [-1, 0, b.x, cz] : side === 'px' ? [1, 0, b.x + b.w, cz] : side === 'nz' ? [0, -1, cx, b.y] : [0, 1, cx, b.y + b.h];
  for (let d = 0.3; d <= 8; d += 0.3) {
    const x = x0 + dx * d;
    const z = z0 + dz * d;
    if (x < 0 || z < 0 || x > plan.frame.W || z > plan.frame.H) return d;
    if (plan.booths.some((o) => o !== b && x > o.x && x < o.x + o.w && z > o.y && z < o.y + o.h)) return d;
  }
  return 8;
}

/* The hall's outer walls: the sheet's own where it draws them; along a side of the published boundary where the
   sheet draws almost nothing (north, east), a plain wall on the boundary line, marked as such. */
function hallWalls(plan) {
  const { W, H } = plan.frame;
  const sides = [
    { line: 0, vertical: true, len: H, out: [-1, 0] },
    { line: W, vertical: true, len: H, out: [1, 0] },
    { line: 0, vertical: false, len: W, out: [0, -1] },
    { line: H, vertical: false, len: W, out: [0, 1] },
  ];
  const fill = [];
  for (const side of sides) {
    const runs = plan.walls
      .filter((w) => w.vertical === side.vertical && Math.abs((side.vertical ? w.x1 : w.y1) - side.line) < 1.3)
      .map((w) => (side.vertical ? [Math.min(w.y1, w.y2), Math.max(w.y1, w.y2)] : [Math.min(w.x1, w.x2), Math.max(w.x1, w.x2)]))
      .sort((a, b) => a[0] - b[0]);
    const covered = runs.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, side.len) - Math.max(a, 0)), 0);
    // Mark the sheet's walls on this side as the hall's own, facing out.
    for (const w of plan.walls) {
      if (w.vertical === side.vertical && Math.abs((side.vertical ? w.x1 : w.y1) - side.line) < 1.3) { w.perimeter = true; w.out = side.out; }
    }
    if (covered > side.len * 0.5) continue;
    let at = 0;
    for (const [a, b] of [...runs, [side.len, side.len]]) {
      if (a - at > 0.5) {
        fill.push(side.vertical
          ? { x1: side.line, y1: at, x2: side.line, y2: a, t: 0.3, vertical: true, perimeter: true, out: side.out, boundary: true }
          : { x1: at, y1: side.line, x2: a, y2: side.line, t: 0.3, vertical: false, perimeter: true, out: side.out, boundary: true });
      }
      at = Math.max(at, b);
    }
  }
  return fill;
}
