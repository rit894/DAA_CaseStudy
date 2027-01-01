import * as THREE from 'three';

const PANEL_WIDTH = 3.2;
const PANEL_HEIGHT = 1.8;
const CORNER_RADIUS = 0.14;
const SLAB_DEPTH = 0.068;
const BEVEL_SIZE = 0.016;
const BEVEL_THICKNESS = 0.016;

// Preset chromatic moods inspired by the dark crystalline reference direction:
// charcoal core, cyan reflections, violet depth, restrained rose accents.
const PANEL_PRESETS = {
  'beam duel': {
    id: 'opening', eyebrow: '01  /  DAA CASE STUDY',
    accentA: '#54f0e4', accentB: '#ffbd72', accentC: '#d692bc',
    tint: '#071318', rimBias: 0, phase: 0, variant: 2,
  },
  'group 10': {
    id: 'team', eyebrow: '02  /  BEAM DUEL',
    accentA: '#ffbd72', accentB: '#54f0e4', accentC: '#dc94bd',
    tint: '#0c101b', rimBias: .35, phase: 1.9, variant: 1,
  },
};

function clamp01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function resolvePreset(title) {
  const key = String(title || '').trim().toLowerCase();
  if (PANEL_PRESETS[key]) return PANEL_PRESETS[key];
  const h = hashString(key);
  return {
    id: 'generic',
    eyebrow: 'CASE STUDY',
    accentA: '#54f0e4',
    accentB: '#907cff',
    accentC: '#d692bc',
    tint: '#081219',
    rimBias: ((h % 100) / 100) * 0.7,
    phase: ((h >> 8) % 628) / 100,
  };
}

function createRoundedRectShape(width, height, radius, inset = 0) {
  const w = width - inset * 2;
  const h = height - inset * 2;
  const r = Math.min(Math.max(0.01, radius - inset * 0.5), w / 2 - 0.005, h / 2 - 0.005);
  const hw = w / 2;
  const hh = h / 2;
  const shape = new THREE.Shape();

  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createRoundedFrameGeometry(outerW, outerH, outerR, thickness, depth) {
  const shape = createRoundedRectShape(outerW, outerH, outerR, 0);
  const inner = createRoundedRectShape(
    outerW - thickness * 2,
    outerH - thickness * 2,
    Math.max(0.015, outerR - thickness * 0.8),
    0
  );
  shape.holes.push(inner);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.004,
    bevelThickness: 0.005,
    curveSegments: 28,
  });
  geo.center();
  return geo;
}

function createGlassSlabGeometry() {
  // Subtract bevel expansion on X/Y so total outer footprint is strictly 3.2 × 1.8.
  const coreW = PANEL_WIDTH - BEVEL_SIZE * 2;
  const coreH = PANEL_HEIGHT - BEVEL_SIZE * 2;
  const shape = createRoundedRectShape(coreW, coreH, CORNER_RADIUS - BEVEL_SIZE * 0.5);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: SLAB_DEPTH,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: BEVEL_SIZE,
    bevelThickness: BEVEL_THICKNESS,
    curveSegments: 28,
  });
  geo.center();
  return geo;
}

function createUvPlaneGeometry(width, height, radius, segments = 24) {
  const shape = createRoundedRectShape(width, height, radius);
  const geo = new THREE.ShapeGeometry(shape, segments);
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const hw = width / 2;
  const hh = height / 2;
  for (let i = 0; i < pos.count; i += 1) {
    uv[i * 2] = (pos.getX(i) + hw) / width;
    uv[i * 2 + 1] = (pos.getY(i) + hh) / height;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function createLineLoopGeometry(width, height, radius, zOffset = 0) {
  const shape = createRoundedRectShape(width, height, radius);
  const pts = shape.getPoints(96).map((p) => new THREE.Vector3(p.x, p.y, zOffset));
  return new THREE.BufferGeometry().setFromPoints(pts);
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function hexToRgba(hex, alpha) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(
    c.b * 255
  )}, ${alpha})`;
}

// ---------- Original Procedural Graphic Layers (1024 × 576) ----------

function drawSubtleBlueprintGrid(ctx, w, h, colorHex) {
  ctx.save();
  ctx.strokeStyle = hexToRgba(colorHex, 0.085);
  ctx.lineWidth = 1;
  const step = 48;
  for (let x = step; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = step; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  // Corner calibration ticks
  ctx.strokeStyle = hexToRgba(colorHex, 0.28);
  ctx.lineWidth = 1.5;
  const m = 28;
  const l = 18;
  for (const [cx, cy, sx, sy] of [
    [m, m, 1, 1],
    [w - m, m, -1, 1],
    [m, h - m, 1, -1],
    [w - m, h - m, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * l);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * l, cy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGenericGraphic(ctx, w, h, preset) {
  drawSubtleBlueprintGrid(ctx, w, h, preset.accentA);
  ctx.save();
  ctx.translate(w * 0.74, h * 0.5);
  if (preset.variant) {
    // Layered line studies for the four design samples.
    const n = preset.variant;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 2;
    for (let ring = 0; ring < 23; ring++) {
      ctx.strokeStyle = hexToRgba(ring < 12 ? preset.accentA : preset.accentB, .58);
      ctx.beginPath();
      for (let j = 0; j <= 360; j++) {
        const a = j * Math.PI / 180;
        const r = 81 + ring * 2.4 + 29 * Math.sin(a * (n + 2) + ring * .19);
        const x = n === 2 ? 134 * Math.cos(a + ring * .035) : r * Math.cos(a);
        const y = n === 2 ? 110 * Math.sin(2*a) : r * Math.sin(a);
        ctx.lineTo(x,y);
      }
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  for (let i = 1; i <= 4; i += 1) {
    ctx.strokeStyle = hexToRgba(i % 2 ? preset.accentA : preset.accentB, 0.55 - i * 0.08);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, i * 40, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function buildGraphicTexture(preset) {
  const w = 1024;
  const h = 576;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  if (!preset.board) drawGenericGraphic(ctx, w, h, preset);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// ---------- High-Resolution Crisp Typography Texture (1280 × 720) ----------

function wrapLines(ctx, text, maxWidth, maxLines = 3) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        // Fit remaining text cleanly with ellipsis if overflowing maxLines
        let tail = words.slice(i).join(' ');
        while (ctx.measureText(tail).width > maxWidth && tail.length > 3) {
          tail = `${tail.slice(0, -2).trimEnd()}…`;
        }
        lines.push(tail);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

function buildTypographyTexture(title, subtitle, preset) {
  const w = 1280;
  const h = 720;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Soft directional charcoal scrim behind the center-left reading field
  // keeps text crisp even when bright moving geometry crosses behind the glass.
  const scrim = ctx.createLinearGradient(0, 0, w * 0.72, 0);
  scrim.addColorStop(0, 'rgba(6, 14, 19, 0.76)');
  scrim.addColorStop(0.56, 'rgba(6, 14, 19, 0.62)');
  scrim.addColorStop(0.84, 'rgba(6, 14, 19, 0.16)');
  scrim.addColorStop(1, 'rgba(6, 14, 19, 0)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, w, h);

  // Keep center scrim rich for legibility while gently lifting top/bottom transparency
  ctx.globalCompositeOperation = 'destination-in';
  const vMask = ctx.createLinearGradient(0, 0, 0, h);
  vMask.addColorStop(0, 'rgba(255,255,255,0.46)');
  vMask.addColorStop(0.11, 'rgba(255,255,255,0.98)');
  vMask.addColorStop(0.89, 'rgba(255,255,255,0.98)');
  vMask.addColorStop(1, 'rgba(255,255,255,0.46)');
  ctx.fillStyle = vMask;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';

  const left = 96;
  const maxTextWidth = preset.board ? 490 : 610;

  const team = preset.id === 'team';
  ctx.save();
  if (team) ctx.translate(0, -76);
  // Eyebrow badge dot + monospace label
  ctx.fillStyle = preset.accentA;
  ctx.beginPath();
  ctx.arc(left + 6, 208, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = hexToRgba(preset.accentA, 0.96);
  ctx.fillText(preset.eyebrow, left + 22, 208);

  // Main editorial display title (Georgia serif)
  ctx.textBaseline = 'alphabetic';
  const displayTitle = String(title || '').trim() || 'Untitled panel';
  let fontSize = 98;
  ctx.font = `400 ${fontSize}px Georgia, "Times New Roman", serif`;
  while (ctx.measureText(displayTitle).width > maxTextWidth && fontSize > 60) {
    fontSize -= 4;
    ctx.font = `400 ${fontSize}px Georgia, "Times New Roman", serif`;
  }
  const titleLines = wrapLines(ctx, displayTitle, maxTextWidth, 2);

  let y = titleLines.length === 1 ? 336 : 302;
  const lineStep = fontSize * 1.04;
  ctx.save();
  ctx.shadowColor = 'rgba(2, 10, 14, 0.85)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#f2fbff';
  for (const line of titleLines) {
    ctx.fillText(line, left, y);
    y += lineStep;
  }
  ctx.restore();

  // Luminous hairline rule beneath title
  const ruleY = y - lineStep + 34;
  const ruleGrad = ctx.createLinearGradient(left, ruleY, left + 240, ruleY);
  ruleGrad.addColorStop(0, preset.accentA);
  ruleGrad.addColorStop(0.6, hexToRgba(preset.accentB, 0.82));
  ruleGrad.addColorStop(1, hexToRgba(preset.accentC, 0.05));
  ctx.fillStyle = ruleGrad;
  ctx.fillRect(left, ruleY, 240, 3);

  // Subtitle copy
  if (team) {
    subtitle.split('\n').forEach((row, i) => {
      const [name, roll] = row.split(/ {2,}/);
      const baseline = ruleY + 68 + i * 58;
      ctx.font = '600 34px system-ui, sans-serif';
      ctx.fillStyle = '#f2fbff';
      ctx.fillText(name, left, baseline);
      ctx.font = '32px monospace';
      ctx.fillStyle = preset.accentA;
      ctx.fillText(roll, left + 248, baseline);
    });
  } else if (subtitle) {
    ctx.font = '400 36px system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = 'rgba(218, 238, 242, 0.94)';
    const subLines = wrapLines(ctx, subtitle, maxTextWidth, 3);
    let sy = ruleY + 56;
    ctx.save();
    ctx.shadowColor = 'rgba(2, 8, 12, 0.88)';
    ctx.shadowBlur = 14;
    for (const line of subLines) {
      ctx.fillText(line, left, sy);
      sy += 44;
    }
    ctx.restore();
  }

  ctx.restore();
  // Subtle bottom hairline metadata tick
  ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = 'rgba(184, 214, 220, 0.62)';
  ctx.fillText('BEAM DUEL  ·  DAA CASE STUDY', left, h - 72);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// ---------- Custom GLSL Shaders (Purely Deterministic in time, focus, hover) ----------

const GLASS_VERTEX = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPosWorld = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const GLASS_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFocus;
  uniform float uHover;
  uniform float uPhase;
  uniform vec3 uTint;
  uniform vec3 uAccentA;
  uniform vec3 uAccentB;
  uniform vec3 uAccentC;
  uniform vec2 uHalfSize;

  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  varying vec3 vLocalPos;

  float sdRoundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vPosWorld);
    float ndv = abs(dot(N, V));
    float fresnel = pow(1.0 - ndv, 2.35);

    // Rounded signed-distance edge proximity for crystal-translucent rim vs readable center
    float sdf = sdRoundBox(vLocalPos.xy, uHalfSize, 0.13);
    float rimMask = smoothstep(-0.42, -0.005, sdf);
    float innerEdgeLine = smoothstep(-0.045, -0.015, sdf) * (1.0 - smoothstep(-0.015, 0.0, sdf));

    // Chromatic angle shift: cyan -> violet -> restrained rose
    float wave = 0.5 + 0.5 * sin(uTime * 0.35 + uPhase + vLocalPos.x * 1.15 - vLocalPos.y * 0.9);
    vec3 irid = mix(uAccentA, uAccentB, wave);
    irid = mix(irid, uAccentC, 0.28 + 0.24 * sin(uTime * 0.24 + uPhase * 1.7 + vLocalPos.y * 2.1));

    // Soft sweeping glass sheen driven purely by time, focus & hover
    float sweepPos = sin(uTime * 0.42 + uPhase) * 2.6;
    float sheenCoord = vLocalPos.x * 0.72 + vLocalPos.y * 0.52;
    float sweep = exp(-pow((sheenCoord - sweepPos) * 1.55, 2.0));
    float hoverGlow = uHover * exp(-pow((sheenCoord - sin(uTime * 0.9) * 0.85) * 1.35, 2.0));

    // Subtle charcoal depth darkening at center for high legibility
    vec2 normUv = vLocalPos.xy / uHalfSize;
    float centerWeight = 1.0 - smoothstep(0.15, 1.08, length(normUv * vec2(0.86, 1.0)));

    vec3 baseCol = uTint * (0.95 + 0.25 * uFocus);
    // Faint translucent tint lift toward top corner
    baseCol += mix(uAccentA, uAccentB, 0.5) * 0.045 * (0.4 + 0.6 * normUv.y);
    // Bevel & Fresnel chromatic catchlight
    baseCol += irid * (fresnel * (0.55 + 0.35 * uFocus + 0.3 * uHover) + innerEdgeLine * 0.58);
    // Specular sweep across surface
    baseCol += mix(vec3(0.92, 0.98, 1.0), irid, 0.35) * (sweep * (0.06 + 0.06 * uFocus) + hoverGlow * 0.14);

    // Subtle film grain to prevent gradient banding
    float grain = (hash12(gl_FragCoord.xy + fract(uTime * 0.17) * 100.0) - 0.5) * 0.02;
    baseCol += grain;

    // Readable tinted core, noticeably more translucent around perimeter & bevel
    float coreAlpha = mix(0.68, 0.84, uFocus * 0.65 + centerWeight * 0.35);
    float edgeAlpha = mix(0.28, 0.44, uFocus + uHover * 0.35);
    float alpha = mix(coreAlpha, edgeAlpha, rimMask);
    alpha = clamp(alpha + fresnel * 0.26 + innerEdgeLine * 0.22 + hoverGlow * 0.08, 0.18, 0.94);

    gl_FragColor = vec4(baseCol, alpha);
  }
`;

const BEVEL_VERTEX = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPosWorld = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const BEVEL_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFocus;
  uniform float uHover;
  uniform float uPhase;
  uniform vec3 uAccentA;
  uniform vec3 uAccentB;
  uniform vec3 uAccentC;

  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vPosWorld);
    float fresnel = pow(1.0 - abs(dot(N, V)), 1.55);

    // Traveling optical glint circulating around the rounded bevel
    float angle = atan(vLocalPos.y * 1.45, vLocalPos.x);
    float orbit1 = 0.5 + 0.5 * cos(angle - uTime * 0.55 - uPhase);
    float orbit2 = 0.5 + 0.5 * cos(angle + uTime * 0.38 - uPhase * 0.6 + 2.4);

    float glint = pow(orbit1, 6.0) * (0.34 + 0.36 * uFocus + 0.38 * uHover);
    float roseHighlight = pow(orbit2, 3.0) * 0.44;

    vec3 rimCol = mix(uAccentA, uAccentB, 0.5 + 0.5 * sin(angle * 2.0 + uTime * 0.3 + uPhase));
    rimCol = mix(rimCol, uAccentC, roseHighlight);
    rimCol = mix(rimCol, vec3(0.9, 0.98, 1.0), glint * 0.46);

    float alpha = (0.28 + 0.28 * fresnel + glint * 0.34) * (0.62 + 0.34 * uFocus + 0.24 * uHover);
    gl_FragColor = vec4(rimCol * (0.76 + 0.42 * glint), clamp(alpha, 0.12, 0.78));
  }
`;

const ART_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vPosWorld;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPosWorld = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const ART_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uFocus;
  uniform float uHover;
  uniform float uPhase;
  uniform vec3 uAccentA;
  uniform vec3 uParallax;

  varying vec2 vUv;
  varying vec3 vPosWorld;

  void main() {
    // Subtle view-driven parallax shifts the embedded diagram inside the glass slab
    vec2 shiftedUv = vUv + uParallax.xy * 0.012;
    vec4 tex = texture2D(uMap, shiftedUv);
    if (tex.a < 0.01) discard;

    // Gentle travelling luminous shimmer over the diagram lines
    float wave = exp(-pow((vUv.x * 1.1 - vUv.y * 0.35 - (fract(uTime * 0.14 + uPhase * 0.16) * 1.8 - 0.4)) * 5.0, 2.0));
    float intensity = 0.72 + 0.28 * uFocus + 0.24 * uHover;
    vec3 col = tex.rgb * intensity + uAccentA * wave * 0.14 * tex.a * (0.5 + 0.5 * uFocus);

    float alpha = tex.a * (0.64 + 0.32 * uFocus + 0.16 * uHover);
    gl_FragColor = vec4(col, alpha);
  }
`;

// ---------- Public Factory Contract ----------

export function createPanel({ title = '', subtitle = '', variant = 0, eyebrow, board = false } = {}) {
  const preset = { ...resolvePreset(title) };
  if (variant > 0) {
    preset.variant = variant;
    preset.accentA = ['#c1afff','#ffb877','#68f9ff','#ff9dcd'][variant-1];
    preset.accentB = ['#65fbff','#ff7d96','#93a3ff','#ffde95'][variant-1];
  }
  preset.board = board;
  if (eyebrow) preset.eyebrow = eyebrow;
  const group = new THREE.Group();
  group.name = `gallery-panel-${preset.id}`;

  const disposables = {
    geometries: [],
    materials: [],
    textures: [],
  };

  const accentA = new THREE.Color(preset.accentA);
  const accentB = new THREE.Color(preset.accentB);
  const accentC = new THREE.Color(preset.accentC);
  const tint = new THREE.Color(preset.tint);

  // 1. Smoked recessed rear glass plate (gives physical slab thickness & clean backface)
  const backGeo = createUvPlaneGeometry(
    PANEL_WIDTH - 0.08,
    PANEL_HEIGHT - 0.08,
    CORNER_RADIUS - 0.03
  );
  const backMat = new THREE.MeshBasicMaterial({
    color: tint,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const backMesh = new THREE.Mesh(backGeo, backMat);
  backMesh.position.z = -0.042;
  backMesh.renderOrder = 0;
  group.add(backMesh);
  disposables.geometries.push(backGeo);
  disposables.materials.push(backMat);

  // 2. Main beveled translucent glass volume (strictly 3.2 × 1.8 footprint)
  const slabGeo = createGlassSlabGeometry();
  const slabUniforms = {
    uTime: { value: 0 },
    uFocus: { value: 0 },
    uHover: { value: 0 },
    uPhase: { value: preset.phase },
    uTint: { value: tint },
    uAccentA: { value: accentA },
    uAccentB: { value: accentB },
    uAccentC: { value: accentC },
    uHalfSize: { value: new THREE.Vector2(PANEL_WIDTH / 2, PANEL_HEIGHT / 2) },
  };
  const slabMat = new THREE.ShaderMaterial({
    uniforms: slabUniforms,
    vertexShader: GLASS_VERTEX,
    fragmentShader: GLASS_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const slabMesh = new THREE.Mesh(slabGeo, slabMat);
  slabMesh.renderOrder = 1;
  group.add(slabMesh);
  disposables.geometries.push(slabGeo);
  disposables.materials.push(slabMat);

  // 3. Recessed original diagram artwork plate (parallax shader)
  const artTex = buildGraphicTexture(preset);
  const artGeo = createUvPlaneGeometry(
    PANEL_WIDTH - 0.14,
    PANEL_HEIGHT - 0.14,
    CORNER_RADIUS - 0.05
  );
  const artUniforms = {
    uMap: { value: artTex },
    uTime: { value: 0 },
    uFocus: { value: 0 },
    uHover: { value: 0 },
    uPhase: { value: preset.phase },
    uAccentA: { value: accentA },
    uParallax: { value: new THREE.Vector2(0, 0) },
  };
  const artMat = new THREE.ShaderMaterial({
    uniforms: artUniforms,
    vertexShader: ART_VERTEX,
    fragmentShader: ART_FRAGMENT,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const artMesh = new THREE.Mesh(artGeo, artMat);
  artMesh.position.z = 0.012;
  artMesh.renderOrder = 2;
  group.add(artMesh);
  disposables.textures.push(artTex);
  disposables.geometries.push(artGeo);
  disposables.materials.push(artMat);

  // 4. Crisp front typography plate (title, subtitle, subtle readability scrim)
  const textTex = buildTypographyTexture(title, subtitle, preset);
  const textGeo = createUvPlaneGeometry(
    PANEL_WIDTH - 0.08,
    PANEL_HEIGHT - 0.08,
    CORNER_RADIUS - 0.03
  );
  const textMat = new THREE.MeshBasicMaterial({
    map: textTex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    toneMapped: false,
  });
  const textMesh = new THREE.Mesh(textGeo, textMat);
  textMesh.position.z = 0.044;
  textMesh.renderOrder = 3;
  group.add(textMesh);
  disposables.textures.push(textTex);
  disposables.geometries.push(textGeo);
  disposables.materials.push(textMat);

  // 5. Fine luminous outer bevel rim (strictly within 3.2 × 1.8 outer bounds)
  const bevelGeo = createRoundedFrameGeometry(
    PANEL_WIDTH - 0.01,
    PANEL_HEIGHT - 0.01,
    CORNER_RADIUS,
    0.014,
    0.074
  );
  const bevelUniforms = {
    uTime: { value: 0 },
    uFocus: { value: 0 },
    uHover: { value: 0 },
    uPhase: { value: preset.phase },
    uAccentA: { value: accentA },
    uAccentB: { value: accentB },
    uAccentC: { value: accentC },
  };
  const bevelMat = new THREE.ShaderMaterial({
    uniforms: bevelUniforms,
    vertexShader: BEVEL_VERTEX,
    fragmentShader: BEVEL_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bevelMesh = new THREE.Mesh(bevelGeo, bevelMat);
  bevelMesh.renderOrder = 4;
  group.add(bevelMesh);
  disposables.geometries.push(bevelGeo);
  disposables.materials.push(bevelMat);

  // 6. Whisper-thin optical inner hairline loop on front & back faces for crisp depth cues
  const frontLineGeo = createLineLoopGeometry(
    PANEL_WIDTH - 0.095,
    PANEL_HEIGHT - 0.095,
    CORNER_RADIUS - 0.036,
    0.052
  );
  const backLineGeo = createLineLoopGeometry(
    PANEL_WIDTH - 0.095,
    PANEL_HEIGHT - 0.095,
    CORNER_RADIUS - 0.036,
    -0.052
  );
  const lineMat = new THREE.LineBasicMaterial({
    color: accentA,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const frontLine = new THREE.LineLoop(frontLineGeo, lineMat);
  const backLine = new THREE.LineLoop(backLineGeo, lineMat);
  frontLine.renderOrder = 5;
  backLine.renderOrder = 5;
  group.add(frontLine, backLine);
  disposables.geometries.push(frontLineGeo, backLineGeo);
  disposables.materials.push(lineMat);

  let disposed = false;

  // Deterministic update: strictly a pure function of (time, focus, hover).
  // Supports paused, forward, and reversed time with zero drift or jump.
  function update({ time = 0, focus = 0, hover = 0 } = {}) {
    if (disposed) return;
    const t = Number.isFinite(Number(time)) ? Number(time) : 0;
    const f = clamp01(focus);
    const h = clamp01(hover);

    slabUniforms.uTime.value = t;
    slabUniforms.uFocus.value = f;
    slabUniforms.uHover.value = h;

    bevelUniforms.uTime.value = t;
    bevelUniforms.uFocus.value = f;
    bevelUniforms.uHover.value = h;

    artUniforms.uTime.value = t;
    artUniforms.uFocus.value = f;
    artUniforms.uHover.value = h;
    // Gentle deterministic breathing parallax on the embedded diagram layer
    artUniforms.uParallax.value.set(
      Math.sin(t * 0.32 + preset.phase) * 0.35,
      Math.cos(t * 0.27 + preset.phase) * 0.25
    );

    // Subtle lift in glass opacity & typography luminance on focus/hover
    backMat.opacity = 0.38 + 0.16 * f + 0.04 * h;
    textMat.opacity = Math.min(1, 0.8 + 0.2 * f + 0.08 * h);
    lineMat.opacity = 0.24 + 0.28 * f + 0.22 * h;
    // Gently shift depth separation subtly forward on hover without altering outer footprint
    textMesh.position.z = 0.044 + 0.008 * h;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const tex of disposables.textures) tex.dispose();
    for (const mat of disposables.materials) mat.dispose();
    for (const geo of disposables.geometries) geo.dispose();
    group.clear();
  }

  // Initialize cleanly at t=0, focus=0, hover=0
  update({ time: 0, focus: 0, hover: 0 });

  return { group, update, dispose };
}
