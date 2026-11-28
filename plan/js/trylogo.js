/* «جرّب شعارك على الجناح»: an exhibitor puts their own logo on an available booth and sees it in 3D, and can take a
   picture of it. The logo never leaves the browser: it is read from the visitor's own file and drawn on a canvas.
   The logo stands on a backdrop board just inside the booth's back edge (clear of the shell scheme's panels, which
   stand 3 cm in), facing the booth's open front, so it reads from the aisle and from the camera brought before it. */
import * as THREE from 'three';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const NORMAL = { nx: [-1, 0], px: [1, 0], nz: [0, -1], pz: [0, 1] };

/* The booth's front: the way out to its aisle, as a unit vector on the floor. */
export function frontOf(b) {
  const [x, z] = NORMAL[b.front] || [0, 1];
  return V3(x, 0, z);
}

/* The logo, contained on a white board of the given proportions, with a margin. */
function boardTexture(img, aspect, maxAniso) {
  const W = 1024;
  const H = Math.round(W / aspect);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, W, H);
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const k = Math.min((W * 0.8) / iw, (H * 0.72) / ih);
  g.drawImage(img, (W - iw * k) / 2, (H - ih * k) / 2, iw * k, ih * k);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

/* The backdrop with the logo, placed in the booth. Returns the group and the view to bring the camera to. */
export function logoBoard(b, img, { maxAniso = 8 } = {}) {
  const n = frontOf(b);
  const alongX = Math.abs(n.z) > 0.5;          // the front faces ±z: the board runs along x
  const len = alongX ? b.w : b.h;              // the booth's width as seen from its front
  const depth = alongX ? b.h : b.w;
  const width = Math.min(len * 0.72, 3.4);
  const height = Math.min(2.15, Math.max(1.3, width * 0.62));
  const centre = V3(b.x + b.w / 2, 0, b.y + b.h / 2);
  const back = centre.clone().addScaledVector(n, -(depth / 2 - 0.2));
  const g = new THREE.Group();
  g.position.copy(back);
  g.rotation.y = Math.atan2(n.x, n.z);
  const edge = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.6 });
  const face = new THREE.MeshStandardMaterial({ map: boardTexture(img, width / height, maxAniso), roughness: 0.5 });
  // A box's faces: +x, -x, +y, -y, +z (the front, toward the aisle), -z.
  const board = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.06), [edge, edge, edge, edge, face, edge]);
  board.position.set(0, 0.35 + height / 2, 0);
  board.castShadow = true;
  board.receiveShadow = true;
  // Two slim feet, so it stands rather than floats.
  const foot = new THREE.MeshStandardMaterial({ color: '#18383D', roughness: 0.5, metalness: 0.3 });
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.3), foot);
    leg.position.set(s * (width / 2 - 0.12), 0.18, 0);
    g.add(leg);
  }
  g.add(board);
  // The camera: before the booth, a little above; how far is fitted to the screen (the booth's corners, at its
  // walls' height and the board's, must all be in view).
  const view = {
    target: centre.clone().setY(1.15),
    phi: 1.08,
    theta: Math.atan2(n.x, n.z),
    r: Math.min(17, Math.max(8, Math.max(len, depth) * 1.3 + 3)),
  };
  const points = [];
  for (const [x, z] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) points.push(V3(x, 0, z), V3(x, 2.7, z));
  return { group: g, view, points };
}

/* A camera for the picture, whatever the screen: the same view, at a fixed landscape shape, the booth fitted in it. */
export function shotCamera(base, view, points, aspect) {
  const cam = base.clone();
  cam.aspect = aspect;
  cam.clearViewOffset();
  cam.updateProjectionMatrix();
  const dir = new THREE.Vector3().setFromSpherical(new THREE.Spherical(1, view.phi, view.theta));
  const fits = (d) => {
    cam.position.copy(view.target).addScaledVector(dir, d);
    cam.lookAt(view.target);
    cam.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    return points.every((p) => { v.copy(p).project(cam); return Math.abs(v.x) < 0.84 && Math.abs(v.y) < 0.8 && v.z < 1; });
  };
  let lo = 3;
  let hi = 80;
  for (let i = 0; i < 24; i++) { const d = (lo + hi) / 2; if (fits(d)) hi = d; else lo = d; }
  fits(hi);
  return cam;
}

/* A picture of the scene as it is drawn now, with a band under it naming the booth (drawn at once, so the caller can
   put the renderer back right after). */
export function bandedShot(canvas, lines, mark) {
  const w = canvas.width;
  const h = canvas.height;
  const band = Math.round(Math.max(90, h * 0.11));
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h + band;
  const g = out.getContext('2d');
  g.drawImage(canvas, 0, 0);
  g.fillStyle = '#08393E';
  g.fillRect(0, h, w, band);
  g.fillStyle = '#04B293';
  g.fillRect(0, h, w, Math.max(3, band * 0.05));
  const pad = band * 0.32;
  const mh = band * 0.56;
  const mw = mark ? (mh * (mark.naturalWidth || 228)) / (mark.naturalHeight || 100) : 0;
  if (mark) g.drawImage(mark, pad, h + (band - mh) / 2, mw, mh);
  // The words keep clear of the mark: smaller if they must be.
  const room = w - pad * 3 - mw;
  const line = (text, weight, size, colour, y) => {
    let px = size;
    g.font = `${weight} ${Math.round(px)}px Cairo, sans-serif`;
    while (px > 10 && g.measureText(text).width > room) { px *= 0.92; g.font = `${weight} ${Math.round(px)}px Cairo, sans-serif`; }
    g.fillStyle = colour;
    g.fillText(text, w - pad, y);
  };
  g.direction = 'rtl';
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  line(lines[0], 800, band * 0.3, '#ffffff', h + band * 0.4);
  line(lines[1], 600, band * 0.19, '#E3CFA4', h + band * 0.74);
  return out;
}
