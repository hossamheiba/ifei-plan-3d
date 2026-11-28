/* One view of the hall (the owner, 2026-11-28: «نخليه معماري بس»): a perspective camera that opens high over the
   hall, square to it, filling the space the panels leave (the framing the owner chose for the map: 63° above the
   floor; the long side across a wide screen, along a tall one), and from there orbits, pans and zooms.
   With a mouse it handles like a map (the owner, 2026-11-28): press anywhere and drag, and the hall moves with the
   mouse; the right button turns it, the wheel zooms toward the pointer. On a touch screen: one finger moves the hall,
   two fingers zoom and turn. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// The opening view's angle from straight down: 0.48 rad (63° above the floor), measured from the view the owner chose.
const START_PHI = 0.48;
const FOV = 34;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const lerp = (a, b, k) => a + (b - a) * k;
const dirOf = (phi, theta) => new THREE.Vector3().setFromSpherical(new THREE.Spherical(1, phi, theta));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class CameraRig {
  constructor(canvas, hooks, { touch = false } = {}) {
    this.canvas = canvas;
    this.hooks = hooks;
    this.pcam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1500);
    this.active = this.pcam;
    this.mode = 'arch';
    this.view = { dx: 0, dy: 0, tx: 0, ty: 0 };
    this.flight = null;
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const arch = new OrbitControls(this.pcam, canvas);
    Object.assign(arch, { enableDamping: true, dampingFactor: 0.085, minDistance: 3, maxDistance: 340, maxPolarAngle: 1.4, zoomToCursor: true, screenSpacePanning: false });
    arch.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    arch.touches = touch ? { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE } : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    arch.addEventListener('start', () => { this.flight = null; });
    arch.addEventListener('change', () => hooks.wake());
    this.arch = arch;
  }

  get camera() { return this.pcam; }

  setSize(w, h) {
    this.w = w;
    this.h = h;
    this.pcam.aspect = w / h;
    this.applyOffset();
  }
  applyOffset() {
    const { w = 1, h = 1 } = this;
    this.pcam.setViewOffset(w, h, -this.view.dx, -this.view.dy, w, h);
  }
  /* The part of the screen the panels leave free: the view's centre moves into it. */
  aim(immediate = false) {
    const c = this.hooks.covers();
    this.view.tx = (c.l - c.r) / 2;
    this.view.ty = (c.t - c.b) / 2;
    if (immediate) { this.view.dx = this.view.tx; this.view.dy = this.view.ty; this.applyOffset(); }
    this.hooks.wake();
  }

  /* ─── Framing ─── */
  fitsOn(probe, points, c, margin) {
    const v = new THREE.Vector3();
    for (const p of points) {
      v.copy(p).project(probe);
      const x = ((v.x + 1) / 2) * this.w;
      const y = ((1 - v.y) / 2) * this.h;
      if (v.z > 1 || v.z < -1 || x < c.l + margin || x > this.w - c.r - margin || y < c.t + margin || y > this.h - c.b - margin) return false;
    }
    return true;
  }
  withFinalOffset(fn) {
    const c = this.hooks.covers();
    const keep = { ...this.view };
    this.view.dx = (c.l - c.r) / 2;
    this.view.dy = (c.t - c.b) / 2;
    this.applyOffset();
    const out = fn(c);
    Object.assign(this.view, keep);
    this.applyOffset();
    return out;
  }
  distanceToFit(points, target, phi, theta, margin = 0.035) {
    return this.withFinalOffset((c) => {
      const probe = this.pcam.clone();
      probe.fov = FOV;
      probe.updateProjectionMatrix();
      const dir = dirOf(phi, theta);
      let lo = 2;
      let hi = 600;
      for (let i = 0; i < 26; i++) {
        const d = (lo + hi) / 2;
        probe.position.copy(target).addScaledVector(dir, d);
        probe.lookAt(target);
        probe.updateMatrixWorld(true);
        if (this.fitsOn(probe, points, c, Math.min(this.w, this.h) * margin)) hi = d; else lo = d;
      }
      return hi;
    });
  }

  /* ─── Flights ─── */
  archState() {
    const s = new THREE.Spherical().setFromVector3(this.pcam.position.clone().sub(this.arch.target));
    return { target: this.arch.target.clone(), r: s.radius, phi: s.phi, theta: s.theta };
  }
  /* `curve` replaces the usual ease (a slow drift wants a softer one); `arc` lifts the camera on the way, by that share
     of its distance at the midpoint (a long way over the hall rises and comes down again). */
  flyP(to, ms, { then = null, curve = null, arc = 0 } = {}) {
    const from = this.archState();
    to = { ...from, ...to };
    to.theta = from.theta + wrap(to.theta - from.theta);
    this.flight = {
      t0: performance.now(), ms: this.reduce ? 1 : ms, then, curve,
      step: (e) => {
        const target = from.target.clone().lerp(to.target, e);
        const r = from.r * Math.pow(to.r / from.r, e) * (1 + arc * Math.sin(Math.PI * e));
        this.arch.target.copy(target);
        this.pcam.position.copy(target).addScaledVector(dirOf(lerp(from.phi, to.phi, e), lerp(from.theta, to.theta, e)), r);
        this.pcam.lookAt(target);
      },
    };
    this.hooks.wake();
  }

  /* ─── The opening view ───
     High over the hall, square to it (the plan's own default side, straightened), the whole hall in the free space. */
  startPose() {
    const { W, H } = this.hooks.frame();
    const target = V3(W / 2, 0, H / 2);
    const q = Math.PI / 2;
    const theta = Math.round(this.hooks.defaultTheta() / q) * q;
    const r = this.distanceToFit(this.hooks.hallPoints(), target, START_PHI, theta, 0.022);
    return { target, phi: START_PHI, theta, r };
  }
  /* Straight onto the opening view, with no flight. */
  start() {
    const { target, phi, theta, r } = this.startPose();
    this.arch.target.copy(target);
    this.pcam.position.copy(target).addScaledVector(dirOf(phi, theta), r);
    this.pcam.lookAt(target);
    this.arch.update();
    this.hooks.wake();
  }
  /* «القاعة كاملة»: back to the opening view. */
  home() { this.flyP(this.startPose(), 1100); }
  /* Bring points into view. */
  frame(points, { minRadius = 22 } = {}) {
    const box = new THREE.Box3().setFromPoints(points);
    const target = box.getCenter(new THREE.Vector3());
    target.y = 0;
    const s = this.archState();
    const phi = Math.min(s.phi, 1.05);
    this.flyP({ target, phi, r: Math.max(minRadius, this.distanceToFit(points, target, phi, s.theta)) }, 1200);
  }
  turn(angle) {
    if (this.flight) return;
    const s = this.archState();
    this.flyP({ theta: s.theta + angle }, 650);
  }
  zoom(factor) { this.flyP({ r: this.archState().r * factor }, 380); }

  /* One frame: flights, damping, the view's centre easing toward the free part of the screen. */
  update(dt, time) {
    let busy = false;
    if (this.flight) {
      const f = this.flight;
      const k = Math.min(1, (time - f.t0) / f.ms);
      f.step((f.curve || ease)(k));
      if (k >= 1) { this.flight = null; f.then?.(); }
      busy = true;
    }
    if (this.arch.update()) busy = true;
    if (Math.abs(this.view.dx - this.view.tx) > 0.3 || Math.abs(this.view.dy - this.view.ty) > 0.3) {
      const k = this.reduce ? 1 : Math.min(1, dt * 7);
      this.view.dx = lerp(this.view.dx, this.view.tx, k);
      this.view.dy = lerp(this.view.dy, this.view.ty, k);
      this.applyOffset();
      busy = true;
    }
    return busy;
  }
  /* The horizontal direction from the view's centre toward the camera (for the walls' cutaway). */
  look() {
    const v = this.pcam.position.clone().sub(this.arch.target);
    v.y = 0;
    return v.lengthSq() > 1e-6 ? v.normalize() : V3(0, 0, 0);
  }
  height() { return this.pcam.position.y; }
}
