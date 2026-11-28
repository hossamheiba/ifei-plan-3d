/* The renderer, its lights, and one fixed picture quality (the approved «متوسطة»):
   up to 1.5 pixels a dot, 4× multisampled edges, soft shadows from one 2048 map that is drawn only when the scene
   changes, never while the camera moves.
   Stability decisions (see STABILITY.md):
   · a logarithmic depth buffer: surfaces a few millimetres apart (decals on carpets, inlays on the floor) keep their
     order at every distance and through the narrow-lens move into the map, so nothing z-fights;
   · no screen-space effects: GTAO's per-pixel noise crawled across the floor as the camera moved, and bloom made
     sub-pixel lamps sparkle; contact shadows are now drawn in the world (stable) instead. */
import * as THREE from 'three';
import { C } from './config.js';

export const QUALITY = { dpr: 1.5, shadow: 2048 };

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false, logarithmicDepthBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  // 1.5 pixels a dot on every screen: capped on high-density screens, and above 1 on ordinary ones, where the extra
  // samples (with MSAA) are what keeps thin edges from crawling while the camera moves.
  renderer.setPixelRatio(QUALITY.dpr);
  return renderer;
}

export function addLights(scene, frame) {
  const { W, H } = frame;
  const hemi = new THREE.HemisphereLight('#f3ede2', '#0b3a3f', 0.42);
  scene.add(hemi);
  // The key light: high and warm, as from the hall's roof. Its shadow camera is fixed on the hall, so the shadows
  // do not swim when the view moves.
  const sun = new THREE.DirectionalLight('#ffeed6', 3.0);
  sun.position.set(W / 2 + 26, 62, H / 2 - 34);
  sun.target.position.set(W / 2, 0, H / 2);
  sun.castShadow = true;
  const half = Math.hypot(W, H) / 2 + 2;
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 20, far: 140 });
  sun.shadow.mapSize.set(QUALITY.shadow, QUALITY.shadow);
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.012;
  sun.shadow.radius = 2;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight('#cfe9e4', 0.5);
  fill.position.set(W / 2 - 40, 30, H / 2 + 50);
  scene.add(fill);
  return { sun, hemi };
}

export class Pipeline {
  constructor(renderer, scene, camera, size) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.resize(size.w, size.h);
  }
  setCamera(camera) { this.camera = camera; }
  resize(w, h) {
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
  }
  render() { this.renderer.render(this.scene, this.camera); }
}

export function styleScene(scene, envMap) {
  scene.background = new THREE.Color(C.night);
  scene.fog = new THREE.Fog(C.night, 170, 520);
  scene.environment = envMap;
  scene.environmentIntensity = 0.62;
}
