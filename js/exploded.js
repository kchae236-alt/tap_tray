// 탭트레이 3D 분해도: '접이식 램프 모델' 3D의 형태를 부품 5개로 나눔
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
const camera = new THREE.PerspectiveCamera(28, 1, 1, 500);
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
controls.autoRotateSpeed = .7;
renderer.domElement.style.touchAction = 'pan-y'; // 휴대폰에서 세로 스크롤은 그대로

// ---------- 모양: '접이식 램프 모델' 3D(바닥 B, 원통)의 형태를 그대로 옮김. 단위 cm
const white = () => { const m = new THREE.MeshStandardMaterial({ color: col('--c-paper'), roughness: .6 }); m.side = THREE.DoubleSide; return m; };
const yellow = () => new THREE.MeshStandardMaterial({ color: col('--c-yellow'), roughness: .45, emissive: col('--c-glow'), emissiveIntensity: .18 });

function rrShape(w, h, r, cx = 0, path) {          // 둥근 사각형 (가운데 cx)
  const s = path || new THREE.Shape(), x = cx - w / 2, y = -h / 2, P = Math.PI;
  r = Math.max(.01, Math.min(r, w / 2 - .001, h / 2 - .001));
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -P / 2, 0, false);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, P / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, P / 2, P, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, P, P * 1.5, false);
  return s;
}
function extrude(shape, depth, bev) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(depth - 2 * bev, .01), bevelEnabled: bev > 0,
    bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 24 });
  g.translate(0, 0, -(depth - 2 * bev) / 2);
  return g;
}
function slabY(shape, y0, y1, bev) {                // 바닥에 눕혀 y0~y1 높이로 세움
  const g = extrude(shape, y1 - y0, bev); g.rotateX(-Math.PI / 2); g.translate(0, (y0 + y1) / 2, 0); return g;
}
function alongX(shape, x0, x1, bev) {               // 단면을 x 방향으로 x0~x1만큼 뽑음
  const g = extrude(shape, x1 - x0, bev); g.rotateY(Math.PI / 2); g.translate((x0 + x1) / 2, 0, 0); return g;
}

// 치수 (cm)
const BASE_L = 26, BASE_W = 9, YB = .15;
const PB_FLOOR = YB + 2.6, PB_TOP = PB_FLOOR + .2, B_R = 3, B_F = .5, B_WALL = .3, CYL_H = 9.5;
const B_CX = -(BASE_L / 2) + .6 + B_R + B_F + .2, B_TOP = PB_TOP + CYL_H;
const TOUCH_X = 7.6, SPLIT = PB_FLOOR - .7;         // SPLIT: 바닥 몸통과 뚜껑이 나뉘는 높이
const POST_L = 20, POST_X = B_CX - (B_R - .9);
const HX0 = -2.4, HX1 = 18.6, HY0 = -3.2, HY1 = 1, HD = 3.9, WT = .3, BR = 1.5;
const WIN = { x0: 11.4, x1: 15.8, y0: -1.3, r: .5 };
const CY = HY1 - BR, HYB = HY1 + 1.2, CYB = HYB - BR;
const HEAD = new THREE.Vector3(POST_X, PB_TOP + 1.2 + POST_L, 0);   // 헤드 기준점 (조명대 끝)
const POST_TOP = POST_L + (HYB - WT);

const parts = [];
function part(name, meshes, offset, origin) {
  const g = new THREE.Group(), inner = new THREE.Group();
  if (origin) inner.position.copy(origin);
  meshes.forEach(m => inner.add(m)); g.add(inner);
  g.userData = { name, offset: new THREE.Vector3(...offset) };
  g.traverse(o => { if (o.isMesh) o.userData.part = g; });
  scene.add(g); parts.push(g);
  return g;
}
const M = (geo, mat) => new THREE.Mesh(geo, mat);

// 1 헤드 덮개: 판을 구부린 듯한 단면, 조명대 쪽은 1.2cm 높고, 오른쪽에 위와 옆이 함께 뚫린 U자 홈
{
  const m = white();
  function capShape(top) {
    const s = new THREE.Shape(), H = HD / 2, P = Math.PI, cx = H - BR, cy = top - BR, ri = BR - WT;
    s.moveTo(-H, cy); s.absarc(-cx, cy, BR, P, P / 2, true);
    s.lineTo(cx, cy + BR); s.absarc(cx, cy, BR, P / 2, 0, true);
    s.lineTo(H - WT, cy); s.absarc(cx, cy, ri, 0, P / 2, false);
    s.lineTo(-cx, cy + ri); s.absarc(-cx, cy, ri, P / 2, P, false);
    return s;
  }
  function sideWall() {
    const s = new THREE.Shape(), P = Math.PI, rb = .6, a = WIN.x0, b = WIN.x1, yb = WIN.y0, r = WIN.r;
    s.moveTo(HX0 + rb, HY0); s.lineTo(HX1 - rb, HY0); s.absarc(HX1 - rb, HY0 + rb, rb, -P / 2, 0, false);
    s.lineTo(HX1, CY); s.lineTo(b, CY); s.lineTo(b, yb + r); s.absarc(b - r, yb + r, r, 0, -P / 2, true);
    s.lineTo(a + r, yb); s.absarc(a + r, yb + r, r, -P / 2, -P, true);
    s.lineTo(a, CYB); s.lineTo(HX0, CYB); s.lineTo(HX0, HY0 + rb); s.absarc(HX0 + rb, HY0 + rb, rb, P, P * 1.5, false);
    return s;
  }
  const meshes = [M(alongX(capShape(HYB), HX0, WIN.x0, 0), m), M(alongX(capShape(HY1), WIN.x1, HX1, 0), m)];
  const sw = sideWall();
  [1, -1].forEach(k => { const w = M(extrude(sw, WT, 0), m); w.position.z = k * (HD / 2 - WT / 2); meshes.push(w); });
  part('헤드 덮개', meshes, [0, 9, 0], HEAD);
}
// 2 노란 하우징: 덮개 단면을 따라 위 모서리가 둥근 막대. 홈과 아랫면으로 보임
const IX0 = 1, IX1 = 17.2, IY0 = -3, IY1 = .6, ID = HD - 2 * WT - .02;
function hSection() {
  const s = new THREE.Shape(), h = ID / 2, rt = BR - WT, rb = .3, P = Math.PI;
  s.moveTo(-h + rb, IY0); s.lineTo(h - rb, IY0); s.absarc(h - rb, IY0 + rb, rb, -P / 2, 0, false);
  s.lineTo(h, IY1 - rt); s.absarc(h - rt, IY1 - rt, rt, 0, P / 2, false);
  s.lineTo(-h + rt, IY1); s.absarc(-h + rt, IY1 - rt, rt, P / 2, P, false);
  s.lineTo(-h, IY0 + rb); s.absarc(-h + rb, IY0 + rb, rb, P, P * 1.5, false);
  return s;
}
part('노란 하우징', [M(alongX(hSection(), IX0, IX1, .1), yellow())], [0, 4.5, 0], HEAD);
// 3 마개: 하우징 끝을 막는 얇은 노란 판
part('마개', [M(alongX(hSection(), IX0 - .35, IX0 - .05, 0), yellow())], [-5, 4.5, 0], HEAD);
// 4 뚜껑과 통, 조명대: 앞쪽을 움푹하게 판 트레이 판 + 밑동이 퍼지는 원통 + 지름 1.8cm 조명대
{
  const m = white();
  const TR_X0 = B_CX + B_R + B_F + .8, TR_X1 = BASE_L / 2 - .6, TR_CX = (TR_X0 + TR_X1) / 2, TR_W = TR_X1 - TR_X0;
  const plate = rrShape(BASE_L, BASE_W, 2.6);
  plate.holes.push(rrShape(TR_W, BASE_W - 1.2, 2, TR_CX, new THREE.Path()));
  const floor = rrShape(TR_W + .1, BASE_W - 1.1, 2.05, TR_CX);
  const hole = new THREE.Path(); hole.absarc(TOUCH_X, 0, 3.15, 0, Math.PI * 2, true); floor.holes.push(hole);
  const pad = new THREE.Shape(); pad.absarc(TOUCH_X, 0, 3, 0, Math.PI * 2, false);
  const cp = [[0, PB_TOP - .01]];
  for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; cp.push([B_R + B_F - B_F * Math.sin(a), PB_TOP + B_F - B_F * Math.cos(a)]); }
  cp.push([B_R, B_TOP - .15], [B_R - .05, B_TOP], [B_R - B_WALL + .05, B_TOP], [B_R - B_WALL, B_TOP - .15], [B_R - B_WALL, PB_TOP + .3], [0, PB_TOP + .3]);
  const cyl = M(new THREE.LatheGeometry(cp.map(([x, y]) => new THREE.Vector2(x, y)), 96), m); cyl.position.x = B_CX;
  const postG = new THREE.CylinderGeometry(.9, .9, POST_TOP + .5, 48); postG.translate(POST_X, PB_TOP + 1.2 + (POST_TOP - .5) / 2, 0);
  part('뚜껑과 통, 조명대', [M(slabY(plate, SPLIT, PB_TOP, 0), m), M(slabY(floor, SPLIT, PB_FLOOR, 0), m),
    M(slabY(pad, PB_FLOOR - .6, PB_FLOOR - .5, 0), m), cyl, M(postG, m)], [0, 0, 0]);
}
// 5 바닥 몸통: 전자부품이 들어가는 판 몸통
{
  const usb = new THREE.Mesh(new THREE.BoxGeometry(.6, .75, 1.25), new THREE.MeshStandardMaterial({ color: col('--c-night'), roughness: .6 }));
  usb.position.set(-BASE_L / 2 + .25, 1.25, 0);
  const pins = new THREE.Mesh(new THREE.BoxGeometry(.62, .22, .8), new THREE.MeshStandardMaterial({ color: 0xb9b6ae, roughness: .35, metalness: .7 }));
  pins.position.set(-BASE_L / 2 + .25, 1.25, 0);
  part('바닥 몸통', [M(slabY(rrShape(BASE_L, BASE_W, 2.6), YB, SPLIT, 0), white()), usb, pins], [0, -5, 0]);
}

// ---------- 조립 ↔ 분해
let t = 0, target = 0;
const ease = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
function place() {
  const e = ease(t);
  parts.forEach(p => p.position.copy(p.userData.offset).multiplyScalar(e));
  controls.target.set(0, 13 + 2 * e, 0);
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
camera.position.set(20, 28, 104);  // 메인 렌더처럼 거의 정면, 살짝 오른쪽 위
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
  controls.autoRotate = !reduce && !p;   // 부품을 볼 때는 잠깐 멈춤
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
