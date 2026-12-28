import * as THREE from 'three';
import { createPanel } from './panel.js';

const PANELS_DATA = [
  {
    title: 'The puzzle',
    subtitle: 'Pair every tree with one tent on a bounded grid.',
  },
  {
    title: 'Placement rules',
    subtitle: 'No touching tents — orthogonal or diagonal — and exact totals.',
  },
  {
    title: 'Walkthrough',
    subtitle: 'Step through a candidate, a conflict, undo, and a valid solve.',
  },
];

const stage = document.getElementById('stage');
const motionBtn = document.getElementById('motionBtn');
const timeReadout = document.getElementById('timeReadout');
const timeScrub = document.getElementById('timeScrub');
const resetTimeBtn = document.getElementById('resetTimeBtn');
const fallbackNotice = document.getElementById('fallbackNotice');
const liveStatus = document.getElementById('liveStatus');
const tabs = [...document.querySelectorAll('.panel-card')];

const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const prefersReduced = motionQuery.matches;
let paused = prefersReduced;
let scrubbing = false;
let currentTime = 0;
let activeIndex = 1;
const hovered = [0, 0, 0];
const smoothFocus = [0, 1, 0];
const smoothHover = [0, 0, 0];
const pointer = { x: 0, y: 0 };
const smoothPointer = { x: 0, y: 0 };

function announce(msg) {
  liveStatus.textContent = msg;
}

function updateMotionUi() {
  motionBtn.textContent = paused ? 'Enable motion' : 'Pause motion';
  motionBtn.setAttribute('aria-pressed', String(paused));
}

function updateTabsUi() {
  tabs.forEach((tab, i) => {
    tab.setAttribute('aria-pressed', String(i === activeIndex));
  });
}

function setActiveIndex(idx, shouldAnnounce = true) {
  const next = ((idx % PANELS_DATA.length) + PANELS_DATA.length) % PANELS_DATA.length;
  activeIndex = next;
  updateTabsUi();
  if (shouldAnnounce) {
    const item = PANELS_DATA[next];
    announce(`Focused panel ${next + 1} of 3: ${item.title}. ${item.subtitle}`);
  }
}

updateMotionUi();
updateTabsUi();

function showFallback() {
  document.body.classList.add('no-webgl');
  fallbackNotice.hidden = false;
  stage.innerHTML = '';
  renderer?.setAnimationLoop(null);
  tabs.forEach(tab => tab.disabled = true);
}

// Seeded PRNG for deterministic background dust & crystal layout
function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
} catch {
  showFallback();
}

if (renderer) {
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x040910, 0.058);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  camera.position.set(0, 0.25, 6.2);

  // Subtle ambient & directional studio lighting for the moving test sculpture
  scene.add(new THREE.HemisphereLight(0x9cefff, 0x241838, 1.05));
  const keyLight = new THREE.DirectionalLight(0x74fff4, 2.3);
  keyLight.position.set(-4, 5, 3);
  scene.add(keyLight);
  const rimViolet = new THREE.DirectionalLight(0x9a84ff, 2.2);
  rimViolet.position.set(5, -1, -4);
  scene.add(rimViolet);
  const roseAccent = new THREE.PointLight(0xd993be, 14, 14);
  roseAccent.position.set(2.5, -2.2, -1.6);
  scene.add(roseAccent);

  // ---------- Moving Test Geometry Behind Glass (strictly behind panel plane!) ----------
  // Positioned at z = -4.6 so even the largest sweeping ring (radius ~3.23) stays strictly behind z = -1.2.
  const testGroup = new THREE.Group();
  testGroup.position.set(0, 0.05, -4.6);
  scene.add(testGroup);

  const vertebrae = [];
  const vertMatCyan = new THREE.MeshStandardMaterial({
    color: 0x16444e,
    emissive: 0x1d7f84,
    emissiveIntensity: 0.55,
    metalness: 0.78,
    roughness: 0.2,
    flatShading: true,
  });
  const vertMatViolet = new THREE.MeshStandardMaterial({
    color: 0x261d4a,
    emissive: 0x523fa8,
    emissiveIntensity: 0.52,
    metalness: 0.74,
    roughness: 0.22,
    flatShading: true,
  });

  const bodyGeo = new THREE.OctahedronGeometry(0.56, 0);
  const wingGeo = new THREE.BoxGeometry(1.9, 0.09, 0.26);
  const spineCount = 13;
  for (let i = 0; i < spineCount; i += 1) {
    const seg = new THREE.Group();
    const mat = i % 2 === 0 ? vertMatCyan : vertMatViolet;
    const core = new THREE.Mesh(bodyGeo, mat);
    core.scale.set(1.08, 0.56, 0.92);
    const wing = new THREE.Mesh(wingGeo, mat);
    wing.rotation.y = i % 2 ? 0.22 : -0.22;
    seg.add(core, wing);
    seg.position.y = (i - (spineCount - 1) / 2) * 0.72;
    testGroup.add(seg);
    vertebrae.push({ seg, index: i, baseY: seg.position.y });
  }

  // Sleek translucent orbital arcs sweeping behind the glass (always strictly behind panels)
  const ringGeo = new THREE.TorusGeometry(2.75, 0.026, 16, 140);
  const ringCyanMat = new THREE.MeshBasicMaterial({
    color: 0x54f0e4,
    transparent: true,
    opacity: 0.42,
  });
  const ringRoseMat = new THREE.MeshBasicMaterial({
    color: 0xd993be,
    transparent: true,
    opacity: 0.34,
  });
  const ringA = new THREE.Mesh(ringGeo, ringCyanMat);
  const ringB = new THREE.Mesh(ringGeo, ringRoseMat);
  ringB.scale.setScalar(1.16);
  testGroup.add(ringA, ringB);

  // Subtle luminous rod gliding behind the translucent panel centers to stress-test readability
  const sweepBarGeo = new THREE.CylinderGeometry(0.032, 0.032, 9.6, 16);
  const sweepBarMat = new THREE.MeshBasicMaterial({
    color: 0x8ef9f2,
    transparent: true,
    opacity: 0.46,
  });
  const sweepBar = new THREE.Mesh(sweepBarGeo, sweepBarMat);
  sweepBar.position.set(0, 0, -2.15);
  sweepBar.rotation.z = 0.62;
  scene.add(sweepBar);

  // Seeded particle field (scaled down on narrow/portrait devices)
  const rng = createRng(20261228);
  const particleCount = innerWidth < 650 ? 480 : 1100;
  const positions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);
  const palette = [
    new THREE.Color('#54f0e4'),
    new THREE.Color('#9a84ff'),
    new THREE.Color('#d993be'),
    new THREE.Color('#cbe7ec'),
  ];
  for (let i = 0; i < particleCount; i += 1) {
    positions[i * 3] = (rng() - 0.5) * 18;
    positions[i * 3 + 1] = (rng() - 0.5) * 10;
    positions[i * 3 + 2] = -7 + rng() * 10.5;
    const c = palette[Math.floor(rng() * palette.length)];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.048,
    vertexColors: true,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  // ---------- Mount the Three Glass Panels via panel.js ----------
  const panels = PANELS_DATA.map((item) => {
    const instance = createPanel(item);
    scene.add(instance.group);
    return instance;
  });

  let layout;
  function getLayoutSlots(aspect) {
    const portrait = aspect < 1.06;
    if (portrait) {
      // Portrait framing: front panel spans ~82% width while both oblique neighbors sit clearly in frame
      return {
        camZ: Math.max(8.65, 5.25 / aspect),
        camY: 0.1,
        center: { x: 0, y: 0.18, z: 0.55, ry: 0, rx: 0, s: 0.98 },
        left: { x: -0.68, y: 2.32, z: -1.15, ry: 0.44, rx: 0.16, s: 0.72 },
        right: { x: 0.68, y: -1.78, z: -1.15, ry: -0.44, rx: -0.14, s: 0.72 },
      };
    }
    // Desktop landscape framing: heroic center panel + both oblique neighbors framed cleanly edge-to-edge
    
    return {
      camZ: Math.max(5.4, 13.55 / aspect - 0.6),
      camY: -0.02,
      center: { x: 0, y: 0.2, z: 0.55, ry: 0, rx: 0, s: 1.0 },
      left: { x: -3.46, y: 0.22, z: -0.95, ry: 0.62, rx: 0.03, s: 0.77 },
      right: { x: 3.46, y: 0.22, z: -0.95, ry: -0.62, rx: -0.03, s: 0.77 },
    };
  }

  function resize() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    // Frame the panels between the header and dock, leaving the backdrop full bleed.
    const top = document.querySelector('.topbar').getBoundingClientRect().bottom + 8;
    const bottom = document.querySelector('.dock').getBoundingClientRect().top - 8;
    const height = Math.max(100, bottom - top);
    layout = getLayoutSlots(w / height);
    camera.setViewOffset(w, height, 0, -top, w, h);
  }

  function applySceneAtTime(t, dtLerp) {
    const slots = layout;

    // Deterministic moving test geometry behind the panels
    for (const v of vertebrae) {
      const wave = Math.sin(t * 0.65 + v.index * 0.48);
      v.seg.position.x = Math.sin(t * 0.36 + v.index * 0.34) * 1.15;
      v.seg.position.y = v.baseY + Math.cos(t * 0.45) * 0.14;
      v.seg.rotation.y = t * 0.42 + v.index * 0.36;
      v.seg.rotation.z = wave * 0.18;
    }
    ringA.rotation.x = 0.72 + Math.sin(t * 0.34) * 0.38;
    ringA.rotation.y = t * 0.28;
    ringB.rotation.x = -0.55 + Math.cos(t * 0.29) * 0.35;
    ringB.rotation.y = -t * 0.22 + 0.8;

    // Bright diagonal sweep rod crosses directly behind the reading center of the active panel
    sweepBar.position.x = Math.sin(t * 0.46) * 2.8;
    sweepBar.position.y = Math.cos(t * 0.31) * 0.45;
    sweepBar.rotation.z = 0.56 + Math.sin(t * 0.22) * 0.18;

    dust.rotation.y = t * 0.025;
    dust.position.y = Math.sin(t * 0.24) * 0.22;

    // Gentle damped pointer drift (disabled when paused / reduced motion)
    const driftTargetX = paused ? 0 : pointer.x * 0.26;
    const driftTargetY = paused ? 0 : pointer.y * 0.16;
    smoothPointer.x += (driftTargetX - smoothPointer.x) * dtLerp;
    smoothPointer.y += (driftTargetY - smoothPointer.y) * dtLerp;
    camera.position.set(smoothPointer.x, slots.camY - smoothPointer.y, slots.camZ);
    camera.lookAt(0, 0.08, -0.35);

    // Position the three panels in a smooth orbit around the active index
    const total = panels.length;
    for (let i = 0; i < total; i += 1) {
      const rel = (i - activeIndex + total) % total;
      const slot = rel === 0 ? slots.center : rel === 1 ? slots.right : slots.left;
      const g = panels[i].group;
      const floatY = motionQuery.matches ? 0 : Math.sin(t * 0.58 + i * 2.1) * 0.045;
      const targetFocus = rel === 0 ? 1 : 0.22;
      const targetHover = hovered[i];

      smoothFocus[i] += (targetFocus - smoothFocus[i]) * dtLerp;
      smoothHover[i] += (targetHover - smoothHover[i]) * dtLerp;

      if (dtLerp >= 1) {
        g.position.set(slot.x, slot.y + floatY, slot.z);
        g.rotation.set(slot.rx, slot.ry, 0);
        g.scale.setScalar(slot.s);
      } else {
        g.position.x += (slot.x - g.position.x) * dtLerp;
        g.position.y += (slot.y + floatY - g.position.y) * dtLerp;
        g.position.z += (slot.z - g.position.z) * dtLerp;
        g.rotation.x += (slot.rx - g.rotation.x) * dtLerp;
        g.rotation.y += (slot.ry - g.rotation.y) * dtLerp;
        const sc = g.scale.x + (slot.s - g.scale.x) * dtLerp;
        g.scale.setScalar(sc);
      }

      panels[i].update({
        time: t,
        focus: smoothFocus[i],
        hover: smoothHover[i],
      });
    }

    timeReadout.textContent = `t = ${t.toFixed(1)}s`;
    if (!scrubbing) {
      const clamped = Math.max(-6, Math.min(12, t));
      timeScrub.value = clamped.toFixed(2);
    }

    renderer.render(scene, camera);
  }

  // UI event wiring
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => setActiveIndex(i));
    tab.addEventListener('mouseenter', () => { hovered[i] = 1; });
    tab.addEventListener('mouseleave', () => { hovered[i] = 0; });
    tab.addEventListener('focus', () => { hovered[i] = 1; });
    tab.addEventListener('blur', () => { hovered[i] = 0; });
  });

  motionBtn.addEventListener('click', () => {
    if (paused && currentTime >= 12) currentTime = -6;
    paused = !paused;
    updateMotionUi();
    announce(paused ? 'Motion paused.' : 'Motion resumed.');
  });

  timeScrub.addEventListener('input', () => {
    scrubbing = true;
    paused = true;
    updateMotionUi();
    currentTime = Number(timeScrub.value);
    applySceneAtTime(currentTime, 1);
  });

  timeScrub.addEventListener('change', () => {
    scrubbing = false;
  });

  resetTimeBtn.addEventListener('click', () => {
    currentTime = 0;
    timeScrub.value = '0';
    applySceneAtTime(0, 1);
    announce('Time reset to 0.0 seconds.');
  });

  window.addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    pointer.y = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  });

  window.addEventListener('keydown', (e) => {
    if (e.target === timeScrub || document.body.classList.contains('no-webgl')) return;
    if (e.key === 'ArrowRight') {
      setActiveIndex(activeIndex + 1);
    } else if (e.key === 'ArrowLeft') {
      setActiveIndex(activeIndex - 1);
    } else return;
    e.preventDefault();
    if (tabs.includes(e.target)) tabs[activeIndex].focus();
  });

  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    showFallback();
  });

  const observer = new ResizeObserver(resize);
  for (const node of document.querySelectorAll('.topbar, .dock')) observer.observe(node);
  window.addEventListener('resize', resize);
  motionQuery.addEventListener('change', () => {
    paused = motionQuery.matches;
    updateMotionUi();
  });

  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    observer.disconnect();
    renderer.setAnimationLoop(null);
    for (const p of panels) p.dispose();
    bodyGeo.dispose();
    wingGeo.dispose();
    ringGeo.dispose();
    sweepBarGeo.dispose();
    dustGeo.dispose();
    vertMatCyan.dispose();
    vertMatViolet.dispose();
    ringCyanMat.dispose();
    ringRoseMat.dispose();
    sweepBarMat.dispose();
    dustMat.dispose();
    renderer.dispose();
  });

  resize();
  // Snap cleanly to initial composition on first frame
  applySceneAtTime(currentTime, 1);

  let lastNow = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - lastNow) * 0.001, 0.05);
    lastNow = now;
    if (!paused) {
      currentTime += dt;
      // Stop at the endpoint instead of cutting to an unrelated pose.
      if (currentTime >= 12) {
        currentTime = 12;
        paused = true;
        updateMotionUi();
      }
    }
    const lerp = paused ? 1 : Math.min(1, dt * 6.5);
    applySceneAtTime(currentTime, lerp);
  });
}
