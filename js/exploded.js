// 탭트레이 3D 분해도: 실물 치수(mm)로 만든 단순 모델
// 부품 5개: 헤드 덮개, 노란 하우징, 마개, 뚜껑과 통과 조명대, 바닥 몸통
// 막대를 밀면 조립 ↔ 분해, 끌면 회전, 부품에 커서를 올리면 이름이 뜸
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const box = document.getElementById('x3d');
const range = document.getElementById('x3dRange');
const tip = box.querySelector('.x3d-tip');
const list = document.querySelectorAll('.parts li');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const css = getComputedStyle(document.documentElement);
const col = n => new THREE.Color(css.getPropertyValue(n).trim());

// ---------- 렌더러, 장면, 카메라
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
box.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, 10, 5000);
scene.add(new THREE.HemisphereLight(0xfff6e8, 0x3a2e22, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.9);
sun.position.set(-250, 500, 400);
scene.add(sun);
const rim = new THREE.DirectionalLight(0xffd9a0, .7);
rim.position.set(300, 120, -300);
scene.add(rim);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableZoom = false;
controls.enablePan = false;
controls.enableDamping = true;
controls.minPolarAngle = .35;
controls.maxPolarAngle = 1.55;
controls.autoRotate = !reduce;
controls.autoRotateSpeed = .8;
renderer.domElement.style.touchAction = 'pan-y'; // 휴대폰에서 세로 스크롤은 그대로

// ---------- 재료
const white = () => new THREE.MeshStandardMaterial({ color: col('--c-paper'), roughness: .75 });
const yellow = () => new THREE.MeshStandardMaterial({ color: col('--c-yellow'), roughness: .5, emissive: col('--c-glow'), emissiveIntensity: .18 });

// ---------- 모양 도우미
function rrect(w, d, r) {             // 둥근 사각형 (가로 w, 세로 d)
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function rrectPath(w, d, r, dx = 0) {
  const p = new THREE.Path(), x = -w / 2 + dx, y = -d / 2;
  p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.quadraticCurveTo(x + w, y, x + w, y + r);
  p.lineTo(x + w, y + d - r); p.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  p.lineTo(x + r, y + d); p.quadraticCurveTo(x, y + d, x, y + d - r);
  p.lineTo(x, y + r); p.quadraticCurveTo(x, y, x + r, y);
  return p;
}
// 바닥 판처럼 위로 쌓는 모양: shape를 바닥에 눕혀 높이 h만큼 세움
function slab(shape, h, y0) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 24 });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
  return g;
}
// 헤드처럼 가로로 긴 모양: 단면 shape(가로 z, 세로 y)를 x 방향으로 길이 len만큼
function bar(shape, len, x0) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false, curveSegments: 24 });
  g.rotateY(Math.PI / 2); g.translate(x0, 0, 0);
  return g;
}
function arch(w, h) {                 // 위가 둥근 꽉 찬 단면
  const s = new THREE.Shape(), r = w / 2;
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r);
  s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0);
  return s;
}
function archShell(w, h, t) {         // 위가 둥글고 아래가 열린 껍데기 단면
  const s = new THREE.Shape(), r = w / 2;
  s.moveTo(-r, 0); s.lineTo(-r, h - r);
  s.absarc(0, h - r, r, Math.PI, 0, true);
  s.lineTo(r, 0); s.lineTo(r - t, 0); s.lineTo(r - t, h - r);
  s.absarc(0, h - r, r - t, 0, Math.PI, false);
  s.lineTo(-r + t, 0); s.lineTo(-r, 0);
  return s;
}

// ---------- 치수 (mm). 바닥 230 × 78, 전체 높이 230
const W = 230, D = 78, R = 18;
// 렌더 앞모습에서 잰 위치: 통 중심 x -71, 조명대는 통 안 뒤쪽 왼편, 헤드는 바닥 왼쪽 끝에서 197mm
const cupX = -71, postX = -86, postZ = -14;
const headY = 176, headH = 54, headW = 35, headL = 197, headX0 = -118;
const notch = [5, 49];                // U자 홈 x 범위 (폭 44)
const endDrop = 8;                    // 홈 오른쪽 끝 덩어리는 조금 낮음

const parts = [];
function part(name, meshes, offset) {
  const g = new THREE.Group();
  meshes.forEach(m => g.add(m));
  g.userData = { name, offset: new THREE.Vector3(...offset) };
  g.traverse(o => { if (o.isMesh) o.userData.part = g; });
  scene.add(g); parts.push(g);
  return g;
}

// 1 헤드 덮개: 위가 둥근 껍데기, U자 홈 자리에는 아래 벽만 남김
{
  const m = white(), t = 2.4, cut = 20;
  const zc = postZ;
  const left = new THREE.Mesh(bar(archShell(headW, headH, t), notch[0] - headX0, headX0), m);
  const right = new THREE.Mesh(bar(archShell(headW, headH - endDrop, t), headX0 + headL - notch[1], notch[1]), m);
  const wallShape = new THREE.Shape();
  wallShape.moveTo(-headW / 2, 0); wallShape.lineTo(-headW / 2 + t, 0); wallShape.lineTo(-headW / 2 + t, cut); wallShape.lineTo(-headW / 2, cut);
  const wallShape2 = new THREE.Shape();
  wallShape2.moveTo(headW / 2 - t, 0); wallShape2.lineTo(headW / 2, 0); wallShape2.lineTo(headW / 2, cut); wallShape2.lineTo(headW / 2 - t, cut);
  const w1 = new THREE.Mesh(bar(wallShape, notch[1] - notch[0], notch[0]), m);
  const w2 = new THREE.Mesh(bar(wallShape2, notch[1] - notch[0], notch[0]), m);
  // 오른쪽 끝 마감
  const end = new THREE.Mesh(bar(arch(headW, headH - endDrop), t, headX0 + headL - t), m);
  [left, right, w1, w2, end].forEach(o => o.position.set(0, headY, zc));
  part('헤드 덮개', [left, right, w1, w2, end], [0, 120, 0]);
}
// 2 노란 하우징: 빛이 나오는 노란 통
{
  const h = new THREE.Mesh(bar(arch(headW - 6, headH - 18), headL - 14, headX0 + 10), yellow());
  h.position.set(0, headY + 3, postZ);
  part('노란 하우징', [h], [0, 60, 0]);
}
// 3 마개: 하우징 왼쪽 끝을 막는 노란 뚜껑
{
  const c = new THREE.Mesh(bar(arch(headW - 6, headH - 18), 3, headX0 + 6), yellow());
  c.position.set(0, headY + 3, postZ);
  part('마개', [c], [-55, 60, 0]);
}
// 4 뚜껑과 통과 조명대: 트레이 판 + 펜꽂이 통 + 세로 기둥
{
  const m = white();
  const plate = new THREE.Mesh(slab(rrect(W, D, R), 3, 20), m);
  const tray = rrect(W, D, R);
  tray.holes.push(rrectPath(137, 62, 14, 41));
  const rim = new THREE.Mesh(slab(tray, 4, 23), m);
  const touch = new THREE.Mesh(new THREE.RingGeometry(28.5, 30, 64), new THREE.MeshStandardMaterial({ color: col('--c-line'), roughness: .9 }));
  touch.rotation.x = -Math.PI / 2; touch.position.set(70, 23.05, 0);
  const cupPts = [[28, 27], [30, 27], [30, 107], [28, 107], [28, 27]].map(([r, y]) => new THREE.Vector2(r, y));
  const cup = new THREE.Mesh(new THREE.LatheGeometry(cupPts, 64), m);
  cup.position.set(cupX, 0, 0);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, headY + 4 - 27, 32), m);
  post.position.set(postX, 27 + (headY + 4 - 27) / 2, postZ);
  part('뚜껑과 통, 조명대', [plate, rim, touch, cup, post], [0, 0, 0]);
}
// 5 바닥 몸통: 부품이 들어가는 아래 상자
{
  const m = white();
  const floor = new THREE.Mesh(slab(rrect(W, D, R), 2, 0), m);
  const ring = rrect(W, D, R);
  ring.holes.push(rrectPath(W - 5, D - 5, R - 2.5));
  const wall = new THREE.Mesh(slab(ring, 18, 2), m);
  part('바닥 몸통', [floor, wall], [0, -70, 0]);
}

// ---------- 조립 ↔ 분해
let t = 0, target = 0;
const ease = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
function place() {
  const e = ease(t);
  parts.forEach(p => p.position.copy(p.userData.offset).multiplyScalar(e));
  controls.target.set(0, 115 + 25 * e, 0);
}
range.addEventListener('input', () => { target = range.value / 100; if (reduce) t = target; });

// ---------- 크기
function size() {
  const w = box.clientWidth, h = box.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(size).observe(box);
size();
camera.position.set(340, 380, 930);
place();

// ---------- 커서를 올리면 부품 이름
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
let hover = null;
function highlight(p) {
  if (hover === p) return;
  hover = p;
  parts.forEach(q => q.traverse(o => { if (o.isMesh && o.material.emissive) {
    const base = q.userData.name.includes('하우징') || q.userData.name === '마개' ? .18 : 0;
    o.material.emissive.copy(q === p && !base ? col('--c-glow') : (base ? col('--c-glow') : new THREE.Color(0)));
    o.material.emissiveIntensity = q === p ? (base ? .55 : .22) : base;
  } }));
  list.forEach(li => li.classList.toggle('on', !!p && li.dataset.part === p.userData.name));
  controls.autoRotate = !reduce && !p;
}
renderer.domElement.addEventListener('pointermove', e => {
  const r = renderer.domElement.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObjects(parts, true)[0];
  const p = hit ? hit.object.userData.part : null;
  highlight(p);
  if (p) { tip.textContent = p.userData.name; tip.style.left = (e.clientX - r.left) + 'px'; tip.style.top = (e.clientY - r.top) + 'px'; }
  tip.classList.toggle('on', !!p);
});
renderer.domElement.addEventListener('pointerleave', () => { highlight(null); tip.classList.remove('on'); });
list.forEach(li => {
  li.addEventListener('mouseenter', () => highlight(parts.find(p => p.userData.name === li.dataset.part)));
  li.addEventListener('mouseleave', () => highlight(null));
});

// ---------- 화면에 보일 때만 그림. 처음 보이면 한 번 저절로 벌어짐
let visible = false, shown = false;
new IntersectionObserver(([en]) => {
  visible = en.isIntersecting;
  if (visible && !shown) {
    shown = true;
    if (!reduce) setTimeout(() => { target = 1; range.value = 100; }, 500);
  }
}, { threshold: .25 }).observe(box);

function loop() {
  requestAnimationFrame(loop);
  if (!visible) return;
  if (Math.abs(target - t) > .001) { t += (target - t) * .08; place(); }
  controls.update();
  renderer.render(scene, camera);
}
loop();
box.classList.add('ready');
