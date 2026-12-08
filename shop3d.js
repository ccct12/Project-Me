/* PROJECT ME — 상점 3D 미리보기 (시범 · exp/3d-shop)
 *
 * · 입구 태블릿 상점의 '🔄 3D로 돌려 보기'에서 열림. 손가락으로 끌어 360° 돌리기, 두 손가락으로 조금 확대
 * · 모델: img/3d/<단계>.glb (TRELLIS로 2D 그림에서 만든 것). 없으면 그 단계는 버튼이 안 보임
 * · 모자 색: 모델 텍스처에 2D와 같은 '파란 부분 바꿔 칠하기'(PMAvatar.recolorData)
 * · 표정: 얼굴 앞면에 표정 그림을 붙임(DecalGeometry). 위치는 MODELS[단계].face 로 맞춤
 * · 손 소품은 시범판에서는 안 보임
 * · Three.js r160 (vendor/three, MIT) — CDN 없이 저장소에서 바로 불러옴
 */
import * as THREE from 'three';
import { GLTFLoader } from './vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from './vendor/three/examples/jsm/controls/OrbitControls.js';
import { DecalGeometry } from './vendor/three/examples/jsm/geometries/DecalGeometry.js';

// 단계별 모델 · 얼굴 위치 (모델을 높이 1로 맞춘 뒤의 좌표: x 좌우, y 아래 0 → 위 1, size 얼굴 너비)
export const MODELS = {
  lv3: { file: 'img/3d/lv3.glb', face: { x: 0.02, y: 0.625, size: 0.3 } }
};

let R = null;   // { renderer, scene, camera, controls, root, decal, raf, base(원래 텍스처 픽셀), key }
const cache = {};

export function has(stage) { return !!MODELS[stage]; }

function loadModel(stage) {
  if (cache[stage]) return cache[stage];
  cache[stage] = new Promise(function (res, rej) {
    new GLTFLoader().load(MODELS[stage].file, function (g) { res(g.scene); }, undefined, rej);
  });
  return cache[stage];
}

/** 모델 크기를 높이 1, 발바닥 y=0, 가운데 x·z=0으로 맞춤 */
function normalize(obj) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = 1 / size.y;
  obj.scale.setScalar(k);
  obj.position.set(-c.x * k, -box.min.y * k, -c.z * k);
}

function meshesOf(obj) { const out = []; obj.traverse(function (o) { if (o.isMesh) out.push(o); }); return out; }

/** 텍스처 이미지 → 원래 픽셀 (색을 바꿀 때마다 여기서 다시 칠함) */
function pixelsOf(tex) {
  const img = tex.image, cv = document.createElement('canvas');
  cv.width = img.width; cv.height = img.height;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  return { cv: cv, cx: cx, data: cx.getImageData(0, 0, cv.width, cv.height) };
}

/** 2D(avatar.js recolor)와 같은 계산이지만, 3D 텍스처는 청록빛 반사가 많아 색 범위를 넓힘 (파랑~청록, 옅은 채도까지) */
function recolor3d(d, ramp) {
  if (!ramp) return;
  const c0 = ramp[0], c1 = ramp[1], c2 = ramp[2];
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (b <= r) continue;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), dd = mx - mn;
    if (dd < 1) continue;
    let h;
    if (mx === b) h = 240 + 60 * (r - g) / dd; else if (mx === g) h = 120 + 60 * (b - r) / dd; else continue;
    const sat = dd / mx, v = mx / 255;
    const w = Math.max(0, Math.min(1, 1 - Math.abs(h - 212) / 52)) * Math.max(0, Math.min(1, (sat - 0.08) / 0.14)) * Math.max(0, Math.min(1, (v - 0.12) / 0.10));
    if (w <= 0.001) continue;
    const t = Math.max(0, Math.min(1, ((0.299 * r + 0.587 * g + 0.114 * b) / 255 - 0.12) / 0.8));
    let tr, tg, tb, u;
    if (t < 0.45) { u = t / 0.45; tr = c0[0] + (c1[0] - c0[0]) * u; tg = c0[1] + (c1[1] - c0[1]) * u; tb = c0[2] + (c1[2] - c0[2]) * u; }
    else if (t < 0.82) { u = (t - 0.45) / 0.37; tr = c1[0] + (c2[0] - c1[0]) * u; tg = c1[1] + (c2[1] - c1[1]) * u; tb = c1[2] + (c2[2] - c1[2]) * u; }
    else { u = (t - 0.82) / 0.18; tr = c2[0] + (255 - c2[0]) * u; tg = c2[1] + (255 - c2[1]) * u; tb = c2[2] + (255 - c2[2]) * u; }
    d[i] = Math.round(r + (tr - r) * w); d[i + 1] = Math.round(g + (tg - g) * w); d[i + 2] = Math.round(b + (tb - b) * w);
  }
}

function paint(color) {
  const A = window.PMAvatar;
  R.mats.forEach(function (m) {
    const b = m.userData.base;
    if (!b) return;
    const copy = new ImageData(new Uint8ClampedArray(b.data.data), b.data.width, b.data.height);
    recolor3d(copy.data, A.rampOf(color));
    b.cx.putImageData(copy, 0, 0);
    if (!m.userData.canvasTex) {
      const t = new THREE.CanvasTexture(b.cv);
      t.flipY = m.map.flipY; t.colorSpace = m.map.colorSpace; t.wrapS = m.map.wrapS; t.wrapT = m.map.wrapT;
      t.channel = m.map.channel;
      m.userData.canvasTex = t; m.map = t; m.emissiveMap = t;
    }
    m.userData.canvasTex.needsUpdate = true;
    m.needsUpdate = true;
  });
}

function putFace(stage, face) {
  if (R.decal) { R.scene.remove(R.decal); R.decal.geometry.dispose(); R.decal = null; }
  const f = MODELS[stage].face;
  const A = window.PMAvatar;
  new THREE.TextureLoader().load(A.faceUrl(face), function (tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    // 앞(+z)에서 얼굴 쪽으로 쏘아 맞은 곳에 붙임
    const target = R.meshes;
    const ray = new THREE.Raycaster(new THREE.Vector3(f.x, f.y, 5), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObjects(target, false)[0];
    if (!hit) return;
    const ratio = tex.image.height / tex.image.width;
    const size = new THREE.Vector3(f.size, f.size * ratio, f.size);
    const geo = new DecalGeometry(hit.object, hit.point, new THREE.Euler(0, 0, 0), size);
    // 표정 그림은 바탕이 투명 → 일반 투명 합성 (곱하기 합성은 투명 부분이 네모로 보였음)
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.02, depthTest: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false });
    R.decal = new THREE.Mesh(geo, mat);
    R.scene.add(R.decal);
  });
}

/** 열기: box(요소) 안에 그림. look = { stage, color, face } */
export async function open(box, look) {
  close();
  const W = box.clientWidth, H = box.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(W, H);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  box.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.05, 20);
  camera.position.set(0, 0.6, 2.6);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c8a8, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(1.5, 2.5, 2.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xfff0d0, 0.6); rim.position.set(-2, 1.5, -2); scene.add(rim);
  // 받침대
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.06, 64), new THREE.MeshStandardMaterial({ color: 0xF4E3B8, roughness: 0.5, metalness: 0.1 }));
  ped.position.y = -0.03; scene.add(ped);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.5, 0);
  controls.enablePan = false; controls.enableDamping = true;
  controls.minDistance = 1.6; controls.maxDistance = 3.4;
  controls.minPolarAngle = Math.PI * 0.25; controls.maxPolarAngle = Math.PI * 0.6;
  controls.autoRotate = true; controls.autoRotateSpeed = 1.6;
  controls.addEventListener('start', function () { controls.autoRotate = false; });
  R = { renderer: renderer, scene: scene, camera: camera, controls: controls, box: box };
  const loop = function () { if (!R) return; R.raf = requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); };
  loop();

  const src = await loadModel(look.stage);
  if (!R) return;
  const root = src.clone(true);
  normalize(root);
  root.updateMatrixWorld(true);
  scene.add(root);
  R.root = root; R.meshes = meshesOf(root);
  R.mats = [];
  R.meshes.forEach(function (m) {
    // TRELLIS 모델은 면 방향(법선)이 없어 각지고 어둡게 보임 → 계산해서 넣음 (표정 붙이기에도 필요)
    if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
    m.material = m.material.clone();
    const mat = m.material;
    // 텍스처에 이미 그늘이 그려져 있어 조명은 약하게, 원래 색이 잘 보이도록 텍스처를 은은한 발광으로도 씀
    mat.roughness = 0.85; mat.metalness = 0;
    if (mat.map) { mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = mat.map; mat.emissiveIntensity = 0.55; }
    if (mat.map && mat.map.image) { mat.userData.base = pixelsOf(mat.map); R.mats.push(mat); }
  });
  paint(look.color);
  putFace(look.stage, look.face);
}

export function update(look) { if (!R || !R.root) return; paint(look.color); putFace(look.stage, look.face); }

export function close() {
  if (!R) return;
  cancelAnimationFrame(R.raf);
  R.controls.dispose();
  R.renderer.dispose();
  if (R.renderer.domElement.parentNode) R.renderer.domElement.parentNode.removeChild(R.renderer.domElement);
  R = null;
}

/** 카메라를 각도 a(라디안, 0 = 정면)로 — 점검용 */
export function view(a) {
  if (!R) return;
  R.controls.autoRotate = false;
  const d = R.camera.position.distanceTo(R.controls.target);
  R.camera.position.set(Math.sin(a) * d, R.camera.position.y, Math.cos(a) * d);
  R.controls.update();
}
export function ready() { return !!(R && R.root); }
