import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeFields, makeTextures } from './plantTextures.js';

/*
  12 TPD plant, built to scale from layout drawing VFBE-01.
  Positions are read off the drawing in its own pixels; P() turns them into metres.
*/
const PX = 4.25;
const P = (px, py) => [(px - 640) / PX, (py - 1010) / PX];
const D2R = Math.PI / 180;

const BOUNDARY = [[430, 347], [966, 360], [986, 393], [981, 452], [1018, 458], [960, 973], [798, 978], [766, 1275], [772, 1277], [703, 1897], [706, 1898], [687, 2078], [265, 2032]];
const NORTH = [[478, 410], [905, 416], [940, 436], [946, 482], [978, 492], [975, 520], [934, 905], [908, 940], [768, 945], [409, 893], [444, 470], [452, 428]];
const MIDDLE = [[409, 899], [766, 951], [764, 990], [718, 1408], [690, 1440], [388, 1414], [362, 1388], [376, 1225], [386, 1216], [418, 1216], [418, 1183], [384, 1170]];
const SOUTH = [[372, 1440], [690, 1468], [713, 1500], [712, 1525], [654, 2068], [300, 2030], [326, 1905], [341, 1700], [352, 1462]];


/* Tour stops: where the camera looks, from where, and which roof lifts */
export const STOPS = [
  { key: 'raw', at: [640, 470], y: 2, dist: 92, az: -22, el: 50, label: 9, roof: ['raw'] },
  { key: 'digester', at: [610, 715], y: 5, dist: 138, az: -34, el: 30, label: 17, labelAt: [528, 623] },
  { key: 'balloon', at: [655, 1068], y: 4, dist: 62, az: 28, el: 24, label: 13 },
  { key: 'purification', at: [632, 1184], y: 3, dist: 66, az: 14, el: 50, label: 12, roof: ['purification'] },
  { key: 'co2', at: [616, 1312], y: 3, dist: 64, az: 20, el: 42, label: 12, roof: ['co2'] },
  { key: 'cascade', at: [528, 1205], y: 2, dist: 46, az: -42, el: 25, label: 7 },
  { key: 'heat', at: [479, 957], y: 2, dist: 38, az: -52, el: 28, label: 8 },
  { key: 'products', at: [452, 1560], y: 3, dist: 100, az: -52, el: 44, label: 11, roof: ['pellet', 'fertilizer'] },
];
const OVERVIEW = { at: [600, 1228], y: 0, dist: 362, az: -72, el: 36 };

export const CAMERA_PRESETS = {
  overview: { at: [600, 1228], y: 0, dist: 362, az: -72, el: 36 },
  top: { at: [610, 1210], y: 0, dist: 455, az: 0, el: 84 },
  iso: { at: [605, 1180], y: 4, dist: 340, az: 45, el: 35 },
  front: { at: [615, 1140], y: 6, dist: 270, az: -2, el: 22 },
  side: { at: [605, 1180], y: 6, dist: 330, az: -90, el: 20 },
};

const LIGHTING = {
  day: {
    sunPos: [-150, 168, -112],
    sunColor: 0xffe9c8,
    sunIntensity: 5.0,
    haze: 0xc9d6da,
    zenith: [0.17, 0.36, 0.68],
    sunGlow: [1.0, 0.86, 0.62],
    exposure: 0.86,
    envIntensity: 0.85,
  },
  golden: {
    sunPos: [-230, 56, 95],
    sunColor: 0xffb36c,
    sunIntensity: 4.6,
    haze: 0xe6b891,
    zenith: [0.22, 0.25, 0.48],
    sunGlow: [1.0, 0.66, 0.34],
    exposure: 0.92,
    envIntensity: 0.72,
  },
};


const HAZE = 0xc9d6da;

/* Lets the page scroll and draw between the building steps */
const breathe = () => new Promise((done) => { setTimeout(done, 0); });

export async function createPlant(canvas, { phone, onFrame, onDrag }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, phone ? 1.5 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.86;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(HAZE, 400, 1500);
  const camera = new THREE.PerspectiveCamera(32, 1, 2, 3200);
  const tex = await makeTextures(Math.min(8, renderer.capabilities.getMaxAnisotropy()), breathe);
  const uTime = { value: 0 }, uFlameTime = { value: 0 }, uNoise = { value: tex.noise };
  const flareExtras = [];
  let flareLight = null;

  /* ── Sky and sun. The sky also lights the plant and shows in its metal ── */
  const SUN = new THREE.Vector3(-150, 168, -112);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uSun: { value: SUN.clone().normalize() },
      uNoise,
      uHaze: { value: new THREE.Color(HAZE) },
      uZenith: { value: new THREE.Color(...LIGHTING.day.zenith) },
      uSunColor: { value: new THREE.Color(...LIGHTING.day.sunGlow) },
    },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uSun, uHaze, uZenith, uSunColor; uniform sampler2D uNoise;
      void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0);
        vec3 c = mix(uHaze, uZenith, pow(h, 0.5));
        vec2 p = d.xz / (h + 0.16); float n = texture2D(uNoise, p * 0.11).r * 0.62 + texture2D(uNoise, p * 0.31 + 0.3).r * 0.38;
        c = mix(c, vec3(0.97), smoothstep(0.5, 0.74, n) * smoothstep(0.02, 0.22, h) * 0.75);
        float s = max(dot(d, uSun), 0.0); c += uSunColor * (pow(s, 9.0) * 0.18 + pow(s, 260.0) * 2.5);
        c = mix(c, vec3(0.2, 0.21, 0.13), smoothstep(0.0, -0.12, d.y));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 24), skyMat);
  const skyRoom = new THREE.Scene(); skyRoom.add(sky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(skyRoom, 0.01, 1, 4000);
  pmrem.dispose();
  scene.add(sky);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.85;

  const sun = new THREE.DirectionalLight(0xffe9c8, 5);
  sun.position.copy(SUN);
  sun.target.position.set(0, 0, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(phone ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -190, right: 270, top: 170, bottom: -170, near: 10, far: 620 });
  sun.shadow.normalBias = 0.16;
  sun.shadow.bias = -0.0003;
  sun.shadow.radius = 1.6;
  scene.add(sun, sun.target);

  /* ── Materials ── */
  const mats = {};
  /* Real plants are dusty near the ground and never one even colour. `flow` sends a pulse of light along a pipe */
  const weather = (m, dirt, flow) => {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uNoise, uTime });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;${flow ? 'attribute float along; varying float vAlong;' : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;${flow ? 'vAlong = along;' : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform sampler2D uNoise; uniform float uTime;${flow ? 'varying float vAlong;' : ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float big = texture2D(uNoise, vW.xz * 0.021 + vW.y * 0.013).r, low = 1.0 - smoothstep(0.0, 2.4, vW.y - big * 1.6);
          diffuseColor.rgb *= 1.0 + (big - 0.5) * ${(dirt * 0.55).toFixed(2)};
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.59, 0.49), low * ${dirt.toFixed(2)});`);
      if (flow) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float k = fract((vAlong - uTime * 8.0) / 15.0); totalEmissiveRadiance += diffuseColor.rgb * smoothstep(0.35, 0.92, k) * smoothstep(1.0, 0.94, k) * 0.9;`);
    };
    m.customProgramCacheKey = () => `w${dirt}${flow ? 'f' : ''}`;
    return m;
  };
  const mat = (name, color, roughness, metalness, surface, { dirt = 0.5, flow = false, bump = 1, repeat, ...extra } = {}) => {
    const t = surface ? tex[surface] : {};
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, map: t.map || null, normalMap: t.normalMap || null, ...extra });
    if (t.normalMap) m.normalScale.setScalar(bump);
    mats[name] = weather(m, dirt, flow);
    return m;
  };
  const M = {
    roof: mat('roof', 0x43806d, 0.48, 0.15, 'sheet'), roofBlue: mat('roofBlue', 0x3c6b8c, 0.42, 0.25, 'sheet'),
    clad: mat('clad', 0xe6e8e2, 0.5, 0.12, 'sheet'), sky: mat('sky', 0xdfeae6, 0.25, 0, 'sheet', { dirt: 0.2 }),
    tank: mat('tank', 0x55a085, 0.3, 0.08, 'panel', { dirt: 0.45, bump: 0.8 }), dome: mat('dome', 0xf0f0ea, 0.55, 0, 'membrane', { dirt: 0.12 }),
    plaster: mat('plaster', 0xe4dfd0, 0.9, 0, 'plaster', { dirt: 0.85 }), concrete: mat('concrete', 0xc2beb2, 0.92, 0, 'concrete', { dirt: 0.35 }),
    galv: mat('galv', 0xb4babb, 0.4, 0.75, 'metal', { dirt: 0.3 }), inox: mat('inox', 0xdadfe0, 0.2, 0.95, 'metal', { dirt: 0.12 }),
    white: mat('white', 0xeceeeb, 0.38, 0.05, 'metal', { dirt: 0.3 }), grey: mat('grey', 0x7d8686, 0.5, 0.3, 'metal'),
    dark: mat('dark', 0x33393a, 0.6, 0.3, 'metal'), rubber: mat('rubber', 0x1c1d1d, 0.9, 0),
    green: mat('green', 0x3a7e68, 0.42, 0.15, 'metal'), blue: mat('blue', 0x2f6ea3, 0.42, 0.15, 'metal'),
    red: mat('red', 0xb23a2a, 0.45, 0.1, 'metal'), yellow: mat('yellow', 0xe0a81c, 0.45, 0.05, 'metal', { dirt: 0.25 }),
    straw: mat('straw', 0xddd0ae, 1, 0, 'straw', { dirt: 0.25 }), pellet: mat('pellet', 0xa08a66, 1, 0, 'straw'), manure: mat('manure', 0x5e5142, 1, 0, 'straw'),
    bag: mat('bag', 0xe9e5d8, 0.85, 0, 'plaster', { dirt: 0.2 }), slurry: mat('slurry', 0x4a3821, 0.16, 0, 'membrane', { dirt: 0, bump: 0.5 }),
    water: mat('water', 0x2b5a5f, 0.06, 0.1, 'membrane', { dirt: 0, bump: 0.3 }), glass: mat('glass', 0x2c4048, 0.08, 0.6, null, { dirt: 0 }),
    louver: mat('louver', 0xc9cecb, 0.5, 0.4, 'louver'), bark: mat('bark', 0x6a5846, 0.95, 0, 'plaster', { dirt: 0.1 }),
    skin: mat('skin', 0x8a5f43, 0.8, 0, null, { dirt: 0 }), vest: mat('vest', 0xf07018, 0.8, 0, null, { dirt: 0 }), cloth: mat('cloth', 0x2d3b52, 0.9, 0, null, { dirt: 0 }),
    lamp: mat('lamp', 0xfff6dc, 0.3, 0, null, { dirt: 0, emissive: 0xffe9b8, emissiveIntensity: 0.5 }),
    gasPipe: mat('gasPipe', 0xe2ac1f, 0.42, 0.05, 'metal', { dirt: 0.2, flow: true }), cngPipe: mat('cngPipe', 0x2c7a60, 0.42, 0.1, 'metal', { dirt: 0.2, flow: true }),
    co2Pipe: mat('co2Pipe', 0xb9d3df, 0.35, 0.3, 'metal', { dirt: 0.2, flow: true }), slurryPipe: mat('slurryPipe', 0x5d5348, 0.55, 0.2, 'metal', { flow: true }),
    hotPipe: mat('hotPipe', 0xd5dada, 0.28, 0.85, 'metal', { dirt: 0.15, flow: true }),
  };
  const leafMat = new THREE.MeshStandardMaterial({ map: tex.leaf, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.7, vertexColors: true });
  // Leaves take the light of the whole crown, not of each flat card
  leafMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;'); };
  mats.leaf = leafMat;

  /* ── Parts are collected per material and merged once, so the draw count stays low ── */
  const bins = new Map();
  const m4 = new THREE.Matrix4();
  const skin = (geo, dx = 0, dy = 0, dz = 0) => { // lays a surface on in real metres, facing each side of the part
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!geo.userData.keep) {
      const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i += 1) {
        const x = p.getX(i) + dx, y = p.getY(i) + dy, z = p.getZ(i) + dz, ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
        if (ay > ax && ay > az) { uv[i * 2] = x; uv[i * 2 + 1] = z; } else if (ax > az) { uv[i * 2] = z; uv[i * 2 + 1] = y; } else { uv[i * 2] = x; uv[i * 2 + 1] = y; }
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    return g;
  };
  const put = (material, geo, x = 0, y = 0, z = 0, ry = 0, group = null) => {
    const g = skin(geo, x, y, z);
    if (ry) g.applyMatrix4(m4.makeRotationY(ry));
    g.translate(x, y, z);
    if (group) g.applyMatrix4(group);
    if (!bins.has(material)) bins.set(material, []);
    bins.get(material).push(g);
    geo.dispose();
  };
  const keep = (geo, su, sv) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); geo.userData.keep = true; return geo; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const soft = (w, h, d, r = 0.1, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
  const cyl = (r, h, seg = 32, r2 = r) => new THREE.CylinderGeometry(r2, r, h, seg);
  const lying = (r, l, seg = 14) => new THREE.CylinderGeometry(r, r, l, seg).rotateZ(Math.PI / 2);
  const across = (r, l, seg = 14) => new THREE.CylinderGeometry(r, r, l, seg).rotateX(Math.PI / 2);
  const cap = (r, squash = 0.5, seg = 24) => new THREE.SphereGeometry(r, seg, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, squash, 1);
  const UP = new THREE.Vector3(0, 1, 0), va = new THREE.Vector3(), vb = new THREE.Vector3(), q4 = new THREE.Quaternion();
  const bar = (material, a, b, r, group, seg = 6) => {
    va.set(...a); vb.set(...b); const len = va.distanceTo(vb);
    const g = new THREE.CylinderGeometry(r, r, len, seg, 1, seg < 8).applyQuaternion(q4.setFromUnitVectors(UP, vb.clone().sub(va).normalize()));
    put(material, g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 0, group);
  };
  const frame = (px, py, deg) => {
    const [x, z] = P(px, py);
    return new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(deg * D2R));
  };
  const rail = (pts, group, material = M.yellow) => { // safety handrail
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(len / 1.4));
      [0.55, 1.05].forEach((h) => bar(material, [a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.035, group, 5));
      for (let j = i ? 1 : 0; j <= n; j += 1) { const t = j / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; bar(material, p, [p[0], p[1] + 1.05, p[2]], 0.035, group, 5); }
    }
  };
  const ladder = (x, z, y0, y1, nx, nz, group) => {
    const s = 0.24, tx = -nz * s, tz = nx * s;
    [-1, 1].forEach((k) => bar(M.yellow, [x + tx * k, y0, z + tz * k], [x + tx * k, y1 + 1, z + tz * k], 0.035, group, 5));
    for (let y = y0 + 0.3; y < y1; y += 0.32) bar(M.yellow, [x + tx, y, z + tz], [x - tx, y, z - tz], 0.022, group, 4);
  };
  const flange = (material, r, x, y, z, dir, group) => { const g = cyl(r, 0.14, 16).applyQuaternion(q4.setFromUnitVectors(UP, va.set(...dir).normalize())); put(material, g, x, y, z, 0, group); };
  const valve = (x, y, z, r, group) => { put(M.blue, new THREE.SphereGeometry(r * 1.45, 12, 8), x, y, z, 0, group); bar(M.galv, [x, y, z], [x, y + r * 3, z], r * 0.25, group); put(M.red, new THREE.TorusGeometry(r * 1.2, r * 0.18, 5, 14).rotateX(Math.PI / 2), x, y + r * 3, z, 0, group); };

  await breathe();

  /* ── Ground, painted from the drawing ── */
  const X0 = 240, Y0 = 320, W = 800, H = 1790, S = phone ? 1.4 : 2.2, S2 = 1.4;
  const rounded = (pts, r) => {
    const out = [];
    pts.forEach((p, i) => {
      const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
      const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
      const s = [p[0] + ((a[0] - p[0]) / la) * Math.min(r, la / 2.2), p[1] + ((a[1] - p[1]) / la) * Math.min(r, la / 2.2)], e = [p[0] + ((b[0] - p[0]) / lb) * Math.min(r, lb / 2.2), p[1] + ((b[1] - p[1]) / lb) * Math.min(r, lb / 2.2)];
      for (let k = 0; k <= 5; k += 1) { const t = k / 5, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]); }
    });
    return out;
  };
  const paper = document.createElement('canvas'), mask = document.createElement('canvas');
  paper.width = W * S; paper.height = H * S; mask.width = W * S2; mask.height = H * S2;
  const g2 = paper.getContext('2d'), gm = mask.getContext('2d');
  g2.setTransform(S, 0, 0, S, -X0 * S, -Y0 * S); gm.setTransform(S2, 0, 0, S2, -X0 * S2, -Y0 * S2);
  const trace = (g, pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...p)); g.closePath(); };
  const lay = (pts, kind) => { // kind: grass, paved, road
    trace(g2, pts); g2.fillStyle = { grass: '#6d7748', paved: '#b3aea1', road: '#5b5c5b', gravel: '#9b9382' }[kind]; g2.fill();
    trace(gm, pts); gm.fillStyle = { grass: '#f00', paved: '#0f0', road: '#00f', gravel: '#00f' }[kind]; gm.fill();
  };
  lay([[X0, Y0], [X0 + W, Y0], [X0 + W, Y0 + H], [X0, Y0 + H]], 'road');
  const blocks = [NORTH, MIDDLE, SOUTH].map((b) => rounded(b, 16));
  lay(blocks[0], 'paved'); lay(blocks[1], 'grass'); lay(blocks[2], 'grass');
  lay([[430, 350], [962, 362], [980, 388], [980, 384], [420, 378]], 'grass');
  [[[418, 1092], [530, 1092], [530, 1285], [448, 1285], [414, 1268], [414, 1216], [418, 1183]], [[536, 1140], [728, 1140], [715, 1356], [520, 1356]], [[356, 1450], [560, 1456], [540, 1640], [425, 1712], [345, 1700]], [[592, 1892], [676, 1892], [668, 2045], [588, 2038]]].forEach((p) => lay(rounded(p, 9), 'paved'));
  [[528, 623], [711, 625], [506, 806], [690, 806]].forEach(([x, y]) => { const ring = []; for (let i = 0; i < 48; i += 1) ring.push([x + Math.cos(i * 0.1309) * 84, y + Math.sin(i * 0.1309) * 84]); lay(ring, 'gravel'); });
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // Worn patches, oil and tyre marks
  for (let i = 0; i < 420; i += 1) {
    const x = X0 + rnd() * W, y = Y0 + rnd() * H, r = 3 + rnd() * 20, g = g2.createRadialGradient(x, y, 0, x, y, r), c = rnd() > 0.5 ? '96,82,58' : '28,28,26';
    g.addColorStop(0, `rgba(${c},${0.05 + rnd() * 0.15})`); g.addColorStop(1, `rgba(${c},0)`); g2.fillStyle = g; g2.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const LANES = [[[282, 2020], [427, 420], [470, 392], [930, 402], [960, 440], [998, 474], [945, 955], [784, 962], [672, 2060]], [[345, 1428], [738, 1454]]];
  const DRIVES = [[[396, 1200], [520, 1192]], [[372, 1236], [470, 1236]], [[430, 1452], [447, 1700]], [[620, 545], [620, 890]]];
  g2.lineJoin = 'round';
  [...LANES, ...DRIVES].forEach((line) => [-6.5, -2.5, 3, 7].forEach((o) => { g2.strokeStyle = `rgba(22,21,19,${o < 0 ? 0.13 : 0.09})`; g2.lineWidth = 1.7; g2.beginPath(); line.forEach((p) => g2.lineTo(p[0] + o, p[1] + o * 0.9)); g2.stroke(); }));
  g2.strokeStyle = 'rgba(238,236,226,.72)'; g2.lineWidth = 0.65; g2.setLineDash([12, 12]);
  LANES.forEach((line) => { g2.beginPath(); line.forEach((p) => g2.lineTo(...p)); g2.stroke(); });
  g2.setLineDash([]);
  // Soft darkness where a building meets the ground
  const ground = (px, py, w, d, deg, dark = 0.55) => {
    g2.save(); g2.translate(px, py); g2.rotate(-deg * D2R); g2.shadowColor = `rgba(18,17,12,${dark})`; g2.shadowBlur = 11 * S; g2.fillStyle = 'rgba(40,38,32,.55)';
    if (d) g2.fillRect((-w * PX) / 2, (-d * PX) / 2, w * PX, d * PX); else { g2.beginPath(); g2.arc(0, 0, w * PX, 0, 7); g2.fill(); }
    g2.restore();
  };
  const groundTex = new THREE.CanvasTexture(paper), maskTex = new THREE.CanvasTexture(mask);
  groundTex.colorSpace = THREE.SRGBColorSpace; groundTex.anisotropy = 8;

  /* Blends real grass, concrete and asphalt under the painted plan */
  const land = (map, kinds) => {
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.96 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uNoise, uKinds: { value: kinds }, tG: { value: tex.grass.map }, tC: { value: tex.concrete.map }, tA: { value: tex.asphalt.map } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D uNoise, uKinds, tG, tC, tA;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 kind = ${kinds ? 'texture2D(uKinds, vMapUv).rgb' : 'vec3(1.0, 0.0, 0.0)'}; vec2 q = vW.xz; vec3 cloudy = texture2D(uNoise, q * 0.013).rgb;
          vec3 grass = texture2D(tG, q * 0.23).rgb * texture2D(tG, q.yx * 0.061 + 0.2).rgb * 4.1 * mix(vec3(0.8, 0.88, 0.8), vec3(1.34, 1.12, 1.02), smoothstep(0.32, 0.68, cloudy.r));
          vec3 slab = texture2D(tC, q * 0.1667).rgb * 1.45, road = texture2D(tA, q * 0.23).rgb * 1.6;
          diffuseColor.rgb *= (grass * kind.r + slab * kind.g + road * kind.b) / max(kind.r + kind.g + kind.b, 0.01) * (0.8 + cloudy.g * 0.4);`);
    };
    m.customProgramCacheKey = () => `land${kinds ? 1 : 0}`;
    return m;
  };
  const flat = (pts, y) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([px, py]) => { const [x, z] = P(px, py); return new THREE.Vector2(x, -z); })));
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i += 1) uv.setXY(i, (pos.getX(i) * PX + 640 - X0) / W, 1 - (-pos.getY(i) * PX + 1010 - Y0) / H);
    return g.rotateX(-Math.PI / 2).translate(0, y, 0);
  };
  const groundMat = land(groundTex, maskTex);
  const floor = new THREE.Mesh(flat(BOUNDARY, 0), groundMat); floor.receiveShadow = true; scene.add(floor);
  const fieldTex = makeFields(phone ? 1024 : 2048), fieldMat = land(fieldTex, null);
  const fields = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2).translate(0, -0.3, 0), fieldMat); fields.receiveShadow = true; scene.add(fields);

  // Kerbs
  blocks.forEach((pts) => pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length], [x1, z1] = P(...a), [x2, z2] = P(...b), len = Math.hypot(x2 - x1, z2 - z1);
    if (len > 0.05) put(M.concrete, box(len + 0.1, 0.22, 0.28), (x1 + x2) / 2, 0.09, (z1 + z2) / 2, -Math.atan2(z2 - z1, x2 - x1));
  }));

  await breathe();
  /* ── Boundary wall, gates and the village road outside ── */
  const wall = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), a = -Math.atan2(z2 - z1, x2 - x1), n = Math.max(1, Math.round(len / 4));
    put(M.plaster, box(len, 2.4, 0.23), (x1 + x2) / 2, 0.9, (z1 + z2) / 2, a);
    put(M.concrete, box(len, 0.12, 0.36), (x1 + x2) / 2, 2.14, (z1 + z2) / 2, a);
    for (let i = 0; i <= n; i += 1) { const x = x1 + ((x2 - x1) * i) / n, z = z1 + ((z2 - z1) * i) / n; put(M.plaster, box(0.42, 2.7, 0.42), x, 0.95, z, a); if (!phone) bar(M.galv, [x, 2.2, z], [x, 2.85, z], 0.025, null, 4); }
    if (!phone) [2.5, 2.8].forEach((y) => bar(M.galv, [x1, y, z1], [x2, y, z2], 0.018, null, 3));
  };
  BOUNDARY.forEach((a, i) => {
    const b = BOUNDARY[(i + 1) % BOUNDARY.length], [x1, z1] = P(...a), [x2, z2] = P(...b), len = Math.hypot(x2 - x1, z2 - z1);
    if (i !== BOUNDARY.length - 1) { wall(x1, z1, x2, z2); return; }
    const t = (m) => [x1 + ((x2 - x1) * m) / len, z1 + ((z2 - z1) * m) / len], ang = -Math.atan2(z2 - z1, x2 - x1);
    wall(...t(1), ...t(4)); wall(...t(14), ...t(len - 14)); wall(...t(len - 4), ...t(len - 1));
    [9, len - 9].forEach((m) => {
      const [x, z] = t(m), g = new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(ang));
      [-5.3, 5.3].forEach((o) => { put(M.plaster, box(0.9, 3.4, 0.9), o, 1.6, 0, 0, g); put(M.concrete, box(1.15, 0.18, 1.15), o, 3.35, 0, 0, g); put(M.lamp, new THREE.SphereGeometry(0.2, 10, 8), o, 3.65, 0, 0, g); });
      for (let s = -4.7; s <= 1; s += 0.3) bar(M.green, [s, 0.2, 0.5], [s, 2.1, 0.5], 0.03, g, 4);
      [0.25, 1.2, 2.1].forEach((y) => bar(M.green, [-4.8, y, 0.5], [1.1, y, 0.5], 0.05, g, 4));
    });
  });
  { const [x1, z1] = P(430, 347), [x2, z2] = P(265, 2032), len = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / len, uz = (z2 - z1) / len, cx = (x1 + x2) / 2 + uz * -9.5, cz = (z1 + z2) / 2 + ux * 9.5, a = -Math.atan2(uz, ux);
    const strip = (material, w, y, o, l = 1900) => put(material, box(l, 0.1, w), cx - uz * o, y, cz + ux * o, a);
    mats.lane = weather(new THREE.MeshStandardMaterial({ color: 0x626361, roughness: 0.95, map: tex.asphalt.map }), 0.3); mats.verge = weather(new THREE.MeshStandardMaterial({ color: 0x9a8865, roughness: 1, map: tex.concrete.map }), 0.3);
    strip(mats.verge, 12, -0.31, 0); strip(mats.lane, 7, -0.25, 0);
    for (let s = -300; s < 300; s += 9) put(M.white, box(3, 0.1, 0.13), cx + ux * s, -0.24, cz + uz * s, a);
    [9, len - 9].forEach((m) => put(mats.lane, box(10, 0.12, 9), x1 + ux * m - uz * 4.4, -0.08, z1 + uz * m + ux * 4.4, a)); }

  /* ── Sheds: steel frame, profiled sheet, gutters, shutters ── */
  const lifts = {};
  const roofGeo = (w, d, rise, over = 0.8) => {
    const s = new THREE.Shape([new THREE.Vector2(-d / 2 - over, 0), new THREE.Vector2(0, rise), new THREE.Vector2(d / 2 + over, 0), new THREE.Vector2(d / 2 + over, -0.12), new THREE.Vector2(0, rise - 0.12), new THREE.Vector2(-d / 2 - over, -0.12)]);
    return new THREE.ExtrudeGeometry(s, { depth: w + over * 2, bevelEnabled: false }).translate(0, 0, -w / 2 - over).rotateY(Math.PI / 2);
  };
  const shed = (px, py, w, d, h, deg, { open, roof = M.roof, liftKey } = {}) => {
    const f = frame(px, py, deg), eave = h - 1.6, rise = 1.9, n = Math.max(3, Math.round(w / 7)), bay = w / n, ang = Math.atan2(rise, d / 2);
    ground(px, py, w + 0.6, d + 0.6, deg);
    put(M.concrete, box(w + 0.8, 0.3, d + 0.8), 0, 0.05, 0, 0, f);
    // Portal frames stay in place when the roof lifts
    for (let i = 0; i <= n; i += 1) {
      const x = -w / 2 + bay * i;
      [-1, 1].forEach((s) => { put(M.grey, box(0.16, eave, 0.34), x, eave / 2, s * (d / 2 - 0.22), 0, f); put(M.grey, box(0.44, 0.06, 0.6), x, 0.23, s * (d / 2 - 0.22), 0, f); put(M.grey, box(0.13, 0.3, d / 2 / Math.cos(ang)).rotateX(s * ang), x, eave + rise / 2 - 0.3, (s * d) / 4, 0, f); });
    }
    for (let k = 0; k <= 4; k += liftKey ? 2 : 4) [-1, 1].forEach((s) => put(M.galv, box(w, 0.13, 0.07), 0, eave + rise - (rise * k) / 4 - 0.16, (s * d * k) / 8, 0, f));
    if (open) {
      put(M.plaster, box(w, 1.5, 0.23), 0, 0.75, -d / 2, 0, f);
      [[-w / 2, -w / 2 + bay], [w / 2 - bay, w / 2]].forEach(([a, b]) => { bar(M.galv, [a, 0.4, d / 2 - 0.2], [b, eave, d / 2 - 0.2], 0.04, f, 5); bar(M.galv, [b, 0.4, d / 2 - 0.2], [a, eave, d / 2 - 0.2], 0.04, f, 5); });
    } else {
      const side = (len, x, z, ry) => { const g = f.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0, z)).multiply(new THREE.Matrix4().makeRotationY(ry)); put(M.plaster, box(len, 1.2, 0.26), 0, 0.6, 0, 0, g); put(M.clad, box(len, eave - 1.2, 0.14), 0, 1.2 + (eave - 1.2) / 2, 0, 0, g); const c = Math.floor(len / 5); for (let i = 0; i < c; i += 1) { put(M.louver, box(1.8, 0.9, 0.2), (i - (c - 1) / 2) * 5, eave - 1.1, 0, 0, g); } };
      side(w, 0, -d / 2, 0); side(d, -w / 2, 0, Math.PI / 2); side(d, w / 2, 0, Math.PI / 2);
      [-1, 1].forEach((s) => { const g = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise - 0.15)]); put(M.clad, new THREE.ExtrudeGeometry(g, { depth: 0.1, bevelEnabled: false }).rotateY(Math.PI / 2), (s * w) / 2 - 0.05, eave, 0, 0, f); });
      for (let i = 0; i <= n; i += 1) { const pw = i === 0 || i === n ? 1 : 1.5; put(M.plaster, box(pw, eave, 0.26), -w / 2 + bay * i + (i === 0 ? pw / 2 : i === n ? -pw / 2 : 0), eave / 2, d / 2, 0, f); }
      put(M.clad, box(w, 1.1, 0.16), 0, eave - 0.55, d / 2 + 0.06, 0, f);
      for (let i = 0; i < n; i += 1) { // rolling shutters, some up and some part way down
        const x = -w / 2 + bay * (i + 0.5), down = [0.5, 1.2, 0.5, 2.6][i % 4];
        put(M.galv, lying(0.24, bay - 1.5, 10), x, eave - 1.3, d / 2 - 0.2, 0, f); put(M.louver, box(bay - 1.5, down, 0.06), x, eave - 1.3 - down / 2, d / 2 - 0.05, 0, f);
      }
      for (let i = 1; i < n; i += 2) put(M.lamp, box(0.5, 0.12, 0.3), -w / 2 + bay * i, eave - 1.25, d / 2 + 0.35, 0, f);
    }
    [-1, 1].forEach((s) => { put(M.galv, box(w + 1.6, 0.2, 0.2), 0, eave - 0.1, s * (d / 2 + 0.86), 0, f); [-1, 1].forEach((e) => bar(M.galv, [e * (w / 2 - 0.4), eave - 0.1, s * (d / 2 + 0.8)], [e * (w / 2 - 0.4), 0.2, s * (d / 2 + 0.22)], 0.07, f)); });
    // Roof: sheet, clear strips, ridge cap and wind ventilators
    const parts = [[roof, roofGeo(w, d, rise)]];
    const slope = (material, ww, len, x, s, up, thick) => { const g = box(ww, thick, len).rotateX(s * ang); g.translate(x, rise / 2 + up, (s * d) / 4); parts.push([material, g]); };
    for (let i = 0; i < n; i += 1) [-1, 1].forEach((s) => { if (i % 2) slope(M.sky, 1, (d / 2) * 0.72, -w / 2 + bay * (i + 0.5), s, 0.03, 0.05); });
    [-1, 1].forEach((s) => parts.push([roof, box(w + 1.7, 0.05, 0.7).rotateX(s * ang).translate(0, rise + 0.01, s * 0.3)]));
    for (let i = 0; i < Math.floor(n / 2); i += 1) { const x = -w / 2 + bay * (2 * i + 1.5); parts.push([M.galv, cyl(0.3, 0.6, 12).translate(x, rise + 0.3, 0)], [M.inox, new THREE.SphereGeometry(0.5, 14, 10).scale(1, 0.85, 1).translate(x, rise + 0.85, 0)]); }
    if (liftKey) {
      const group = new THREE.Group(), byMat = new Map(); group.applyMatrix4(f); group.position.y = eave;
      parts.forEach(([m, g]) => { if (!byMat.has(m)) byMat.set(m, []); byMat.get(m).push(skin(g)); g.dispose(); });
      const own = [];
      byMat.forEach((list, m) => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.transparent = true; mats[`lift-${liftKey}-${own.length}`] = c; own.push(c); const mesh = new THREE.Mesh(mergeGeometries(list), c); list.forEach((g) => g.dispose()); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); });
      scene.add(group); lifts[liftKey] = { group, mats: own, base: eave, t: 0 };
    } else parts.forEach(([m, g]) => put(m, g, 0, eave, 0, 0, f));
    return f;
  };

  await breathe();
  /* ── Machines ── */
  const legs = (x, z, w, d, h, fr) => [-1, 1].forEach((a) => [-1, 1].forEach((b) => put(M.dark, box(0.14, h, 0.14), x + (a * w) / 2, h / 2 + 0.2, z + (b * d) / 2, 0, fr)));
  const tower = (material, r, h, x, z, fr, top = true) => { // pressure vessel standing on a skirt
    put(M.concrete, cyl(r * 1.25, 0.3, 20), x, 0.3, z, 0, fr); put(M.grey, cyl(r * 0.96, 0.9, 24), x, 0.85, z, 0, fr);
    put(material, cyl(r, h, 32), x, 1.3 + h / 2, z, 0, fr); put(material, cap(r), x, 1.3 + h, z, 0, fr); put(material, cap(r).rotateX(Math.PI), x, 1.3, z, 0, fr);
    [0, 0.34, 0.68, 1].forEach((k) => put(M.grey, cyl(r * 1.015, 0.05, 32), x, 1.3 + h * k, z, 0, fr));
    put(M.galv, cyl(0.16, 0.7, 12), x, 1.3 + h + r * 0.5 + 0.2, z, 0, fr); put(M.galv, cyl(0.28, 0.1, 14), x, 1.3 + h + r * 0.5 + 0.5, z, 0, fr);
    put(M.inox, across(0.34, 0.25, 16), x, 2.3, z + r, 0, fr); put(M.galv, across(0.42, 0.08, 16), x, 2.3, z + r + 0.1, 0, fr);
    put(M.white, across(0.14, 0.08, 12), x + r * 0.55, 3, z + r * 0.9, 0, fr);
    if (top) ladder(x - r * 0.75, z + r * 0.85, 0.4, h + 1.2, -0.5, 0.8, fr);
  };
  const drum = (material, r, l, x, y, z, fr, band) => { // lying vessel on saddles
    put(material, lying(r, l, 32), x, y, z, 0, fr);
    [-1, 1].forEach((s) => put(material, cap(r).rotateZ((-s * Math.PI) / 2), x + (s * l) / 2, y, z, 0, fr));
    [-0.5, -0.17, 0.17, 0.5].forEach((k) => put(M.grey, lying(r * 1.012, 0.05, 32), x + k * l, y, z, 0, fr));
    [-0.3, 0.3].forEach((k) => { put(M.dark, box(0.35, y - r * 0.4, r * 1.5), x + k * l, (y - r * 0.4) / 2 + 0.1, z, 0, fr); });
    if (band) put(band, lying(r * 1.02, l * 0.09, 32), x, y, z, 0, fr);
    put(M.galv, cyl(0.26, 0.4, 14), x + l * 0.2, y + r + 0.1, z, 0, fr); put(M.galv, cyl(0.36, 0.08, 14), x + l * 0.2, y + r + 0.3, z, 0, fr);
    put(M.galv, cyl(0.07, 0.6, 8), x - l * 0.2, y + r + 0.25, z, 0, fr); put(M.red, cyl(0.1, 0.25, 8), x - l * 0.2, y + r + 0.62, z, 0, fr);
    put(M.white, across(0.15, 0.08, 12), x + l * 0.36, y + 0.2, z + r + 0.02, 0, fr);
  };
  const motor = (x, y, z, r, l, fr, material = M.blue) => { put(material, lying(r, l, 18), x, y, z, 0, fr); for (let i = 0; i < 7; i += 1) put(material, lying(r * 1.09, 0.03, 14), x - l * 0.36 + (i * l * 0.72) / 6, y, z, 0, fr); put(M.dark, lying(r * 0.85, 0.16, 16), x - l / 2 - 0.08, y, z, 0, fr); put(material, box(l * 0.35, r * 0.5, r * 0.7), x, y + r * 1.05, z, 0, fr); };
  const pump = (x, z, fr, s = 1) => { put(M.concrete, box(1.7 * s, 0.25, 0.7 * s), x, 0.3, z, 0, fr); motor(x - 0.35 * s, 0.42 + 0.3 * s, z, 0.23 * s, 0.8 * s, fr); put(M.red, across(0.33 * s, 0.26 * s, 18), x + 0.45 * s, 0.42 + 0.3 * s, z, 0, fr); put(M.galv, cyl(0.1 * s, 0.6 * s, 10), x + 0.45 * s, 0.9 * s + 0.4, z, 0, fr); };
  const cabinet = (x, z, fr, w = 1.2, ry = 0) => { put(M.grey, soft(w, 2, 0.6, 0.04), x, 1.25, z, ry, fr); put(M.dark, box(w * 0.4, 0.3, 0.02), x, 1.75, z + 0.31, 0, fr); [M.red, M.yellow, M.green].forEach((m, i) => put(m, across(0.04, 0.04, 8), x - 0.2 + i * 0.2, 1.42, z + 0.31, 0, fr)); };
  const fan = (x, y, z, r, fr) => { put(M.galv, new THREE.CylinderGeometry(r, r * 1.08, 0.34, 24, 1, true), x, y, z, 0, fr); put(M.dark, cyl(r * 0.97, 0.05, 24), x, y - 0.1, z, 0, fr); for (let i = 0; i < 5; i += 1) put(M.galv, box(r * 1.7, 0.03, 0.16), x, y + 0.02, z, i * 0.63, fr); put(M.dark, cyl(r * 0.22, 0.2, 10), x, y + 0.04, z, 0, fr); };
  const compressor = (x, z, fr) => {
    put(M.dark, box(5.4, 0.28, 2.6), x, 0.42, z, 0, fr); put(M.dark, box(5.5, 0.1, 0.16), x, 0.6, z + 1.25, 0, fr);
    motor(x - 1.5, 1.35, z, 0.62, 1.7, fr); put(M.yellow, lying(0.36, 0.5, 14), x - 0.35, 1.3, z, 0, fr);
    put(M.green, soft(1.5, 1.15, 1, 0.08), x + 0.75, 1.2, z, 0, fr);
    [-1, 1].forEach((s) => [0.35, 1.15].forEach((o) => { put(M.green, across(0.33, 0.8, 16), x + o, 1.25, z + s * 0.85, 0, fr); put(M.galv, across(0.4, 0.08, 16), x + o, 1.25, z + s * 1.25, 0, fr); }));
    [0.35, 1.15].forEach((o) => { put(M.inox, cyl(0.24, 1.2, 16), x + o, 2.5, z, 0, fr); put(M.inox, cap(0.24, 0.6, 14), x + o, 3.1, z, 0, fr); });
    bar(M.inox, [x + 0.35, 2.9, z], [x + 2.2, 2.9, z], 0.08, fr, 8); put(M.louver, box(0.9, 2, 2.1), x + 2.2, 1.6, z, 0, fr);
    cabinet(x - 2.2, z + 1.7, fr, 0.9);
  };
  const chiller = (x, z, fr, l = 3.8) => { put(M.dark, box(l + 0.1, 0.2, 2.3), x, 0.35, z, 0, fr); put(M.louver, box(l, 1.6, 2.1), x, 1.25, z, 0, fr); put(M.white, box(l + 0.08, 0.16, 2.2), x, 2.1, z, 0, fr); [-1, 1].forEach((s) => [-1, 1].forEach((k) => put(M.white, box(0.14, 1.7, 0.14), x + (s * l) / 2, 1.3, z + k * 1.02, 0, fr))); [-l / 4, l / 4].forEach((o) => fan(x + o, 2.32, z, 0.72, fr)); };
  const worker = (px, py, deg = 0, y = 0.2) => {
    const w = frame(px, py, deg);
    [-0.1, 0.1].forEach((o) => { put(M.cloth, cyl(0.075, 0.82, 8, 0.1), 0, y + 0.42, o, 0, w); put(M.rubber, box(0.27, 0.1, 0.1), 0.05, y + 0.05, o, 0, w); });
    put(M.vest, soft(0.27, 0.62, 0.44, 0.1), 0, y + 1.12, 0, 0, w); put(M.white, box(0.275, 0.06, 0.445), 0, y + 1.05, 0, 0, w);
    [-0.28, 0.28].forEach((o) => bar(M.cloth, [0, y + 1.36, o], [0.1, y + 0.82, o * 1.08], 0.055, w, 6));
    put(M.skin, new THREE.SphereGeometry(0.12, 10, 8), 0, y + 1.6, 0, 0, w); put(M.yellow, cap(0.155, 0.9, 12), 0, y + 1.63, 0, 0, w); put(M.yellow, cyl(0.19, 0.02, 12), 0.03, y + 1.63, 0, 0, w);
  };
  const bale = (x, y, z, w, h, d, fr) => { put(M.straw, soft(w, h, d, 0.16, 1), x, y, z, (rnd() - 0.5) * 0.07, fr); if (!phone) [-0.28, 0.28].forEach((k) => put(M.pellet, box(0.04, h + 0.03, d + 0.03), x + k * w, y, z, 0, fr)); };
  const sack = (x, y, z, fr, full) => { put(M.bag, soft(1.15, 1.15, 1.15, 0.24, 1), x, y + 0.6, z, (rnd() - 0.5) * 0.3, fr); put(full, soft(0.8, 0.16, 0.8, 0.08, 1), x, y + 1.16, z, 0, fr); [-1, 1].forEach((a) => [-1, 1].forEach((b) => bar(M.blue, [x + a * 0.42, y + 1.1, z + b * 0.42], [x + a * 0.3, y + 1.42, z + b * 0.3], 0.03, fr, 4))); };
  const pallet = (x, z, fr, full, high = 1) => { put(M.pellet, box(2.6, 0.14, 2.6), x, 0.28, z, 0, fr); for (let k = 0; k < high; k += 1) [-0.63, 0.63].forEach((a) => [-0.63, 0.63].forEach((b) => sack(x + a, 0.35 + k * 1.2, z + b, fr, full))); };
  const heap = (material, r, h, x, z, fr) => { const g = new THREE.ConeGeometry(r, h, 40, 9), p = g.attributes.position; for (let i = 0; i < p.count; i += 1) { const px = p.getX(i), pz = p.getZ(i), rr = Math.hypot(px, pz) / r, n = Math.sin(px * 2.7 + pz * 1.3) * 0.1 + Math.sin(pz * 4.1 - px * 2.2) * 0.07; p.setY(i, h * (Math.cos(Math.min(1, rr) * Math.PI) * 0.5 + 0.5) ** 0.8 - h / 2 + n * (1 - rr)); } g.computeVertexNormals(); put(material, g, x, h / 2 + 0.2, z, 0, fr); };
  const belt = (x1, y1, x2, y2, z, fr, w = 0.8) => { const len = Math.hypot(x2 - x1, y2 - y1), a = Math.atan2(y2 - y1, x2 - x1), mx = (x1 + x2) / 2, my = (y1 + y2) / 2; put(M.rubber, box(len, 0.08, w).rotateZ(a), mx, my, z, 0, fr); [-1, 1].forEach((s) => put(M.yellow, box(len, 0.24, 0.07).rotateZ(a), mx, my, z + (s * w) / 2, 0, fr)); const n = Math.ceil(len / 2.5); for (let i = 0; i <= n; i += 1) { const t = i / n, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t; [-1, 1].forEach((s) => bar(M.grey, [x, 0.2, z + (s * w) / 2], [x, y, z + (s * w) / 2], 0.05, fr, 5)); } };

  /* Raw material shed: straw bales, a loose heap and a loader */
  let f = shed(612, 460, 62, 18, 6.7, -1.7, { open: true, liftKey: 'raw' });
  for (let i = 0; i < 15; i += 1) for (let j = 0; j < 5; j += 1) for (let k = 0; k < 4 - ((i * 7 + j) % 5 === 0 ? 2 : i > 11 ? 1 : 0); k += 1) bale(-28.5 + i * 2.55, 0.72 + k * 1.02, -7 + j * 2.3, 2.45, 1, 2.2, f);
  heap(M.straw, 5.4, 2.7, 16, -1.8, f); heap(M.manure, 3.8, 1.9, 25.6, -3.2, f);

  /* Purification shed */
  f = shed(632, 1183, 42, 18, 7.6, -2, { liftKey: 'purification' });
  [-15.4, -12.2, -9, -5.8].forEach((x, i) => { tower(i % 2 ? M.inox : M.white, 1.05, 3.8, x, -5.2, f); bar(M.yellow, [x, 1, -3.4], [x, 1, -4.4], 0.12, f, 10); valve(x, 1, -3.7, 0.17, f); bar(M.inox, [x, 6, -5.2], [x, 6.25, -5.2], 0.12, f, 10); });
  bar(M.yellow, [-17, 1, -3.3], [-4, 1, -3.3], 0.2, f, 12); bar(M.inox, [-16.5, 6.25, -5.2], [-3.4, 6.25, -5.2], 0.16, f, 12); bar(M.inox, [-3.4, 6.25, -5.2], [-3.4, 1.5, -5.2], 0.16, f, 12); bar(M.inox, [-3.4, 1.5, -5.2], [0, 1.5, -5.2], 0.16, f, 12);
  for (let x = -16.5; x < -4; x += 3.2) flange(M.galv, 0.32, x, 1, -3.3, [1, 0, 0], f);
  put(M.galv, box(13.6, 0.06, 0.9), -10.4, 3.5, -3.65, 0, f); rail([[-17.2, 3.5, -3.25], [-3.7, 3.5, -3.25]], f); [-17, -12.6, -8.2, -3.9].forEach((x) => bar(M.grey, [x, 0.2, -3.3], [x, 3.5, -3.3], 0.06, f));
  compressor(3, -5, f); compressor(9.6, -5, f);
  [-15, -8.4, -1.8].forEach((x) => { drum(M.white, 0.85, 4.4, x, 1.65, 3.2, f, M.green); pump(x - 0.6, 5.2, f, 1.1); }); bar(M.yellow, [-17.6, 3.1, 3.2], [3, 3.1, 3.2], 0.13, f, 10);
  for (let x = -17; x < 4; x += 5) bar(M.grey, [x, 0.2, 3.9], [x, 3.1, 3.2], 0.05, f);
  put(M.louver, box(3.4, 2, 1.8), 6.4, 1.3, 3.4, 0, f); fan(5.6, 2.5, 3.4, 0.62, f); fan(7.2, 2.5, 3.4, 0.62, f);
  // Control room
  put(M.plaster, box(0.18, 3.9, 17.4), 13.4, 2.1, 0, 0, f); put(M.glass, box(0.22, 1.3, 9), 13.4, 2.3, -1.5, 0, f); [-5.9, -3.1, -0.3, 2.9].forEach((z) => put(M.white, box(0.26, 1.4, 0.08), 13.4, 2.3, z, 0, f));
  put(M.white, box(1, 0.08, 8.4), 16.6, 1.05, -1, 0, f); [-4.4, -1, 2.6].forEach((z) => put(M.dark, box(0.7, 0.75, 0.1), 16.6, 0.6, z, 0, f)); [-4, -2.4, -0.8, 0.8, 2.3].forEach((z) => { put(M.dark, box(0.07, 0.6, 1.05), 16.9, 1.5, z, 0, f); put(M.lamp, box(0.02, 0.5, 0.95), 16.85, 1.5, z, 0, f); });
  [-3.2, 0].forEach((z) => { put(M.dark, soft(0.55, 0.1, 0.55, 0.04), 15.4, 0.7, z, 0, f); put(M.dark, soft(0.1, 0.65, 0.5, 0.04), 15.1, 1.1, z, 0, f); bar(M.galv, [15.4, 0.2, z], [15.4, 0.7, z], 0.05, f); });
  for (let i = 0; i < 4; i += 1) put(M.grey, soft(0.9, 2.1, 0.7, 0.04), 14.6 + i * 1, 1.25, 7.6, 0, f);
  [[-17.8, 0.9], [12.6, 0.9]].forEach(([x]) => put(M.yellow, box(0.12, 0.02, 14), x, 0.21, 0, 0, f)); put(M.yellow, box(30.4, 0.02, 0.12), -2.6, 0.21, 0.6, 0, f);

  await breathe();
  /* CO2 shed: cold tanks, columns and chillers */
  f = shed(616, 1312, 42, 18, 7.6, -1.5, { liftKey: 'co2' });
  [-13, -2].forEach((x) => { drum(M.white, 1.6, 7.4, x, 2.55, -5, f, M.blue); ladder(x + 2.6, -3.3, 0.2, 3.9, 0, 1, f); bar(M.inox, [x, 4.6, -5], [x, 5.3, -5], 0.11, f, 10); });
  bar(M.inox, [-13, 5.3, -5], [16.2, 5.3, -5], 0.13, f, 12);
  [8.6, 11.8, 15].forEach((x, i) => { tower(i === 1 ? M.inox : M.white, 0.85, 4.2, x, -5.6, f); valve(x, 1.1, -3.9, 0.15, f); }); bar(M.inox, [7, 1.1, -3.9], [16.6, 1.1, -3.9], 0.13, f, 12);
  [-15.4, -9.9, -4.4].forEach((x) => chiller(x, 3.8, f)); compressor(3, 3.6, f); compressor(10, 3.6, f); cabinet(15.6, 5.4, f, 2.2); cabinet(18, 5.4, f, 2.2); pump(5, -5.4, f, 1.2);
  put(M.yellow, box(36, 0.02, 0.12), -1.6, 0.21, 0.9, 0, f); put(M.yellow, box(36, 0.02, 0.12), -1.6, 0.21, -1.4, 0, f);

  shed(878, 832, 30, 18, 6.7, 84.6, { roof: M.roof });

  await breathe();
  /* Pellet line */
  f = shed(400, 1580, 61, 18, 6.7, 82.5, { liftKey: 'pellet' });
  heap(M.straw, 3.6, 1.9, -26, -4.4, f); belt(-23.6, 0.6, -20.4, 3.6, -4, f);
  [-19, -9, 1].forEach((x, i) => {
    put(M.dark, box(3.8, 0.3, 2.8), x, 0.35, -4, 0, f); put(M.green, soft(1.7, 1.5, 1.7, 0.1), x + 0.5, 1.25, -4, 0, f); put(M.inox, cyl(0.72, 0.8, 24), x + 0.5, 2.3, -4, 0, f); motor(x - 1.05, 1.1, -4, 0.45, 1.2, f);
    put(M.galv, new THREE.CylinderGeometry(1.1, 0.35, 1.2, 4, 1).rotateY(Math.PI / 4), x + 0.5, 3.3, -4, 0, f); put(M.galv, cyl(0.22, 1, 10), x + 0.5, 4.2, -4, 0, f);
    if (i < 2) belt(x + 1.6, 0.8, x + 8.4, 3.7, -4, f, 0.7); cabinet(x - 1, -7.6, f);
  });
  belt(2.8, 0.9, 8.6, 1.4, -4, f, 0.7); put(M.inox, cyl(1.1, 2.1, 24), 9.8, 2.3, -4, 0, f); put(M.inox, cyl(0.3, 1.1, 24, 1.1).rotateX(0), 9.8, 1, -4, 0, f); legs(9.8, -4, 1.7, 1.7, 1.6, f);
  put(M.galv, cyl(0.7, 1.7, 18), -4, 4.2, -7.4, 0, f); put(M.galv, cyl(0.15, 1.5, 18, 0.7), -4, 2.6, -7.4, 0, f); bar(M.galv, [-19, 4.9, -7.4], [-4, 4.9, -7.4], 0.2, f, 12);
  for (let i = 0; i < 6; i += 1) for (let j = 0; j < 2; j += 1) pallet(13.6 + i * 3, -6 + j * 3.2, f, M.pellet, (i + j) % 2 ? 2 : 1);
  heap(M.pellet, 2.6, 1.6, -26, 4.4, f);
  /* Organic manure and bagging */
  f = shed(508, 1542, 42, 18, 6.7, 83.5, { liftKey: 'fertilizer' });
  heap(M.manure, 4.2, 2.9, -15, -3, f); heap(M.manure, 3.7, 2.4, -7.6, -3.6, f); belt(-5, 0.7, 0.6, 3.3, -3.6, f); put(M.green, new THREE.CylinderGeometry(1.2, 0.4, 1.5, 4, 1).rotateY(Math.PI / 4), 1.4, 3, -3.6, 0, f); legs(1.4, -3.6, 1.7, 1.7, 2.6, f); sack(1.4, 0.3, -3.6, f, M.manure);
  for (let i = 0; i < 5; i += 1) for (let j = 0; j < 2; j += 1) pallet(6 + i * 3, -6 + j * 3.2, f, M.manure, (i + j) % 2 ? 2 : 1);
  f = frame(458, 1562, 83);
  for (let i = 0; i < 9; i += 1) if (i !== 4) pallet(-17 + i * 4.1, 0, f, i % 2 ? M.manure : M.pellet, i % 3 ? 2 : 1);

  await breathe();
  /* ── Digesters ── */
  const TANKS = [[528, 623], [711, 625], [506, 806], [690, 806]].map((p) => P(...p));
  [[528, 623], [711, 625], [506, 806], [690, 806]].forEach(([px, py], n) => {
    const [x, z] = P(px, py), t = new THREE.Matrix4().makeTranslation(x, 0, z), at = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
    ground(px, py, 16.6, 0, 0, 0.7);
    put(M.concrete, cyl(16.9, 0.55, 72), 0, 0.27, 0, 0, t);
    put(M.tank, keep(new THREE.CylinderGeometry(16, 16, 9.6, phone ? 72 : 100, 1, true), 20, 4), 0, 5.3, 0, 0, t);
    [3.4, 6.7].forEach((y) => put(M.galv, new THREE.TorusGeometry(16.06, 0.1, 5, 90).rotateX(Math.PI / 2), 0, y, 0, 0, t));
    put(M.galv, new THREE.TorusGeometry(16.1, 0.2, 8, 90).rotateX(Math.PI / 2), 0, 10.1, 0, 0, t); put(M.rubber, new THREE.TorusGeometry(15.95, 0.16, 6, 90).rotateX(Math.PI / 2), 0, 10.33, 0, 0, t);
    // Clamp plates round the rim
    for (let i = 0; i < (phone ? 40 : 80); i += 1) { const a = (i / (phone ? 40 : 80)) * 6.2832; put(M.galv, box(0.14, 0.62, 0.3), ...at(a, 16.14, 9.95), -a, t); }
    // Double membrane gas dome: a cap 6 m high on a 16 m radius
    const R = (16 * 16 + 6 * 6) / 12;
    put(M.dome, keep(new THREE.SphereGeometry(R, 96, 24, 0, Math.PI * 2, 0, Math.asin(16 / R)), 26, 3), 0, 10.25 + 6 - R, 0, 0, t);
    put(M.galv, cyl(1, 0.12, 24), 0, 16.28, 0, 0, t); put(M.galv, cyl(0.5, 0.7, 18), 0, 16.6, 0, 0, t);
    // Mixers through the wall, each with motor, plate and hoist post
    [0.5, 1.9, 5.3].forEach((a0) => { const a = a0 + n * 0.05, g = t.clone().multiply(new THREE.Matrix4().makeRotationY(-a)); put(M.galv, box(0.12, 1.5, 1.5), 16.1, 6.9, 0, 0, g); put(M.blue, lying(0.42, 1.5, 18), 17, 6.9, 0, 0, g); for (let i = 0; i < 5; i += 1) put(M.blue, lying(0.47, 0.03, 14), 16.7 + i * 0.2, 6.9, 0, 0, g); bar(M.yellow, [16.5, 0.5, 0.9], [16.5, 10.6, 0.9], 0.08, g); bar(M.yellow, [16.5, 10.6, 0.9], [18, 10.6, 0.1], 0.06, g); bar(M.galv, [16.12, 0.6, -0.9], [16.12, 6.2, -0.9], 0.07, g); });
    // Manholes, level glass and heating header
    [1.15, 4.4].forEach((a) => { const g = t.clone().multiply(new THREE.Matrix4().makeRotationY(-a)); put(M.galv, lying(0.62, 0.3, 24), 16.1, 1.9, 0, 0, g); put(M.inox, lying(0.72, 0.09, 24), 16.3, 1.9, 0, 0, g); for (let i = 0; i < 12; i += 1) put(M.dark, lying(0.04, 0.16, 6), 16.34, 1.9 + Math.cos(i * 0.5236) * 0.62, Math.sin(i * 0.5236) * 0.62, 0, g); });
    { const pts = []; for (let i = 0; i <= 26; i += 1) pts.push(new THREE.Vector3(...at(2.35 + i * 0.045, 16.4, 1.1))); const c = new THREE.CatmullRomCurve3(pts); [0, 0.45].forEach((o) => put(M.inox, new THREE.TubeGeometry(c, 40, 0.13, 10), 0, o, 0, 0, t)); }
    // Stair with handrail, landing at the rim
    const A0 = 3.4, steps = 40, da = 0.018, inner = [], outer = [];
    for (let i = 0; i < steps; i += 1) { const a = A0 + i * da, yy = 0.55 + i * 0.235; put(M.galv, box(1, 0.05, 0.32), ...at(a, 16.75, yy), -a, t); if (i % 3 === 0 || i === steps - 1) { inner.push(at(a, 16.28, yy)); outer.push(at(a, 17.24, yy)); } }
    [inner, outer].forEach((l) => l.slice(1).forEach((p, i) => bar(M.grey, [l[i][0], l[i][1] - 0.1, l[i][2]], [p[0], p[1] - 0.1, p[2]], 0.07, t)));
    rail(outer, t);
    const top = A0 + steps * da + 0.045, land1 = 0.55 + steps * 0.235; put(M.galv, box(1.4, 0.08, 2.1), ...at(top, 16.95, land1), -top, t);
    rail([at(top - 0.06, 17.6, land1), at(top + 0.06, 17.6, land1), at(top + 0.062, 16.4, land1)], t); [-0.05, 0.05].forEach((o) => bar(M.grey, at(top + o, 17.55, 0.4), at(top + o, 17.55, land1), 0.07, t));
    // Blower that keeps the outer skin full
    { const a = 5.9, g = t.clone().multiply(new THREE.Matrix4().makeRotationY(-a)); put(M.concrete, box(1.4, 0.3, 1.8), 18.2, 0.15, 0, 0, g); put(M.green, across(0.46, 0.4, 20), 18.2, 0.95, 0.3, 0, g); put(M.blue, across(0.24, 0.7, 14), 18.2, 0.95, -0.35, 0, g); bar(M.rubber, [17.9, 1.2, 0.3], [16.3, 10.4, 0.3], 0.13, g, 10); }
  });

  await breathe();
  /* ── Mixing and feed tanks ── */
  [[789, 440], [841, 440], [893, 440], [789, 506], [854, 506], [919, 506]].forEach(([px, py], i) => {
    const feed = i === 3 || i === 4, t = frame(px, py, i * 23);
    ground(px, py, 4.7, 0, 0);
    put(feed ? M.tank : M.concrete, feed ? keep(new THREE.CylinderGeometry(4.5, 4.5, 4, 56, 1, true), 6, 1.6) : new THREE.CylinderGeometry(4.5, 4.5, 4, 56, 1, true), 0, 2, 0, 0, t);
    put(M.concrete, new THREE.CylinderGeometry(4.22, 4.22, 4, 48, 1, true).scale(-1, 1, 1), 0, 2, 0, 0, t); put(feed ? M.galv : M.concrete, new THREE.RingGeometry(4.2, 4.52, 56).rotateX(-Math.PI / 2), 0, 4.01, 0, 0, t);
    put(M.slurry, cyl(4.2, 0.1, 40), 0, 3.3, 0, 0, t);
    // Bridge with the mixer drive
    [-0.55, 0.55].forEach((z) => put(M.grey, box(9.6, 0.26, 0.12), 0, 4.2, z, 0, t)); put(M.galv, box(9.6, 0.05, 1), 0, 4.34, 0, 0, t);
    [-0.6, 0.6].forEach((z) => rail([[-4.7, 4.35, z], [4.7, 4.35, z]], t));
    put(M.green, soft(0.9, 0.5, 0.8, 0.08), 0, 4.65, 0, 0, t); put(M.blue, cyl(0.3, 0.9, 16), 0, 5.3, 0, 0, t); put(M.dark, cyl(0.32, 0.12, 16), 0, 5.8, 0, 0, t); bar(M.inox, [0, 4.2, 0], [0, 3.2, 0], 0.09, t, 8);
    ladder(4.62, 0, 0.1, 4.2, 1, 0, t); cabinet(-5.6, 1.4, t, 0.8);
  });
  { const t = frame(771, 893, 0); ground(771, 893, 5.2, 0, 0); put(M.concrete, new THREE.CylinderGeometry(5, 5, 3, 48, 1, true), 0, 1.5, 0, 0, t); put(M.concrete, new THREE.CylinderGeometry(4.7, 4.7, 3, 48, 1, true).scale(-1, 1, 1), 0, 1.5, 0, 0, t); put(M.concrete, new THREE.RingGeometry(4.68, 5.02, 48).rotateX(-Math.PI / 2), 0, 3.01, 0, 0, t); put(M.slurry, cyl(4.68, 0.1, 40), 0, 2.2, 0, 0, t); put(M.galv, box(10.4, 0.06, 1), 0, 3.15, 0, 0, t); [-0.5, 0.5].forEach((z) => rail([[-5, 3.15, z], [5, 3.15, z]], t)); put(M.blue, cyl(0.28, 0.8, 14), 0, 3.6, 0, 0, t); }
  /* Slurry pond with a walkway and a railing round it */
  f = frame(880, 652, -5.4); ground(880, 652, 25.6, 45.6, -5.4);
  [-22.25, 22.25].forEach((z) => put(M.concrete, box(25.5, 3, 0.5), 0, 1.5, z, 0, f)); [-12.5, 12.5].forEach((x) => put(M.concrete, box(0.5, 3, 45), x, 1.5, 0, 0, f));
  for (let z = -20; z <= 20; z += 5) [-12.9, 12.9].forEach((x) => put(M.concrete, box(0.4, 2.7, 0.45), x, 1.35, z, 0, f));
  put(M.slurry, box(24.6, 0.2, 44.2), 0, 1.9, 0, 0, f); rail([[-12.5, 3, -22.25], [12.5, 3, -22.25], [12.5, 3, 22.25], [-12.5, 3, 22.25], [-12.5, 3, -22.25]], f);
  [-9, 9].forEach((z) => { put(M.galv, box(25, 0.08, 1), 0, 3.1, z, 0, f); [-0.5, 0.5].forEach((o) => rail([[-12.3, 3.1, z + o], [12.3, 3.1, z + o]], f)); put(M.blue, cyl(0.35, 1.1, 14), 0, 3.8, z, 0, f); });
  /* Fire water tank and pump house */
  f = frame(586, 977, 0); ground(586, 977, 8.4, 10.4, 0);
  [-4.75, 4.75].forEach((z) => put(M.concrete, box(8, 3, 0.4), 0, 1.5, z, 0, f)); [-3.8, 3.8].forEach((x) => put(M.concrete, box(0.4, 3, 9.6), x, 1.5, 0, 0, f)); put(M.water, box(7.3, 0.1, 9.2), 0, 2.6, 0, 0, f); ladder(-4.05, 2, 0.1, 3, -1, 0, f);
  put(M.plaster, box(3, 2.5, 6), 6.8, 1.25, 0, 0, f); put(M.concrete, box(3.5, 0.18, 6.5), 6.8, 2.58, 0, 0, f); put(M.red, box(0.06, 2, 1.6), 8.32, 1.1, 1.2, 0, f); put(M.louver, box(0.08, 0.9, 1.4), 8.32, 1.6, -1.4, 0, f); bar(M.red, [8.6, 0.5, -2.6], [8.6, 0.5, -9], 0.12, f, 10); bar(M.red, [5.3, 0.7, 2.2], [4, 0.7, 2.2], 0.14, f, 10);

  await breathe();
  /* ── Gas balloons ── */
  [[611, 1073], [697, 1073]].forEach(([px, py], n) => {
    const t = frame(px, py, n * 40); ground(px, py, 6.4, 0, 0, 0.75);
    put(M.concrete, cyl(7, 0.6, 56), 0, 0.3, 0, 0, t);
    put(M.dome, keep(new THREE.SphereGeometry(6.5, 72, 40), 14, 4), 0, 6, 0, 0, t);
    const ringR = Math.sqrt(6.5 * 6.5 - 5.1 * 5.1); put(M.galv, new THREE.TorusGeometry(ringR + 0.12, 0.17, 8, 60).rotateX(Math.PI / 2), 0, 0.92, 0, 0, t);
    for (let i = 0; i < 28; i += 1) { const a = i * 0.2244; put(M.galv, box(0.7, 0.12, 0.26), Math.cos(a) * (ringR + 0.35), 0.68, Math.sin(a) * (ringR + 0.35), -a, t); put(M.dark, cyl(0.05, 0.3, 6), Math.cos(a) * (ringR + 0.55), 0.8, Math.sin(a) * (ringR + 0.55), 0, t); }
    put(M.galv, cyl(0.7, 0.08, 20), 0, 12.5, 0, 0, t); put(M.white, cyl(0.24, 0.5, 14), 0, 12.75, 0, 0, t);
    // Air blower and hose, and the water seal pot
    put(M.concrete, box(1.6, 0.25, 1.4), 7.9, 0.12, 2, 0, t); put(M.green, across(0.5, 0.45, 20), 7.9, 0.95, 2, 0, t); put(M.blue, across(0.26, 0.6, 14), 7.9, 0.95, 1.45, 0, t);
    put(M.galv, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[7.7, 1.3, 2], [7.4, 2, 1.95], [6.6, 2.7, 1.7], [5.2, 3, 1.4]].map((p) => new THREE.Vector3(...p))), 20, 0.15, 8), 0, 0, 0, 0, t);
    put(M.inox, cyl(0.4, 1.7, 18), -7.7, 1.1, -1, 0, t); put(M.inox, cap(0.4), -7.7, 1.95, -1, 0, t); bar(M.inox, [-7.7, 2.1, -1], [-7.7, 3.6, -1], 0.08, t, 8);
  });

  /* ── H2S scrubber, flare, electric hot water generator ── */
  { const t = frame(713, 999, 0); ground(713, 999, 10, 8, 0); put(M.concrete, box(10, 0.4, 8), 0, 0.2, 0, 0, t);
    [-2.4, 2.4].forEach((o) => tower(o < 0 ? M.white : M.inox, 1.3, 7, o, 0, t)); put(M.galv, box(7.8, 0.06, 1.1), 0, 6.4, 1.95, 0, t); rail([[-3.9, 6.4, 1.45], [-3.9, 6.4, 2.45], [3.9, 6.4, 2.45], [3.9, 6.4, 1.45]], t); [-3.8, 0, 3.8].forEach((x) => bar(M.grey, [x, 0.4, 2.4], [x, 6.4, 2.4], 0.07, t)); pump(-2.4, 3.2, t, 1); pump(2.4, 3.2, t, 1); put(M.blue, cyl(0.7, 1.5, 20), 4.2, 1.15, -2.6, 0, t); }
  {
    const t = frame(462, 1050, 0);
    ground(462, 1050, 2.6, 2.6, 0);
    put(M.concrete, box(2.6, 0.4, 2.6), 0, 0.2, 0, 0, t);
    bar(M.yellow, [0, 0.4, 0], [0, 7.6, 0], 0.18, t, 12);
    put(M.inox, new THREE.CylinderGeometry(0.62, 0.5, 2.1, 20, 1, true), 0, 8.5, 0, 0, t);
    put(M.dark, cyl(0.48, 0.1, 18), 0, 8.2, 0, 0, t);
    [0, 2.09, 4.19].forEach((a) => bar(M.galv, [0, 7, 0], [Math.cos(a) * 3.4, 0.1, Math.sin(a) * 3.4], 0.025, t, 4));
    put(M.grey, box(0.7, 1.1, 0.4), 1, 1, 0.9, 0, t);

    // ── Live Burning Flare Effect (animated volumetric shader + sparks + flickering light) ──
    const flareGroup = new THREE.Group();
    flareGroup.applyMatrix4(t);

    const flameMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: { uTime: uFlameTime, uNoise },
      vertexShader: `
        varying vec2 vUv;
        varying float vH;
        uniform float uTime;
        void main() {
          vUv = uv;
          float h = clamp(uv.y, 0.0, 1.0);
          vH = h;
          vec3 p = position;
          // Gentle wind lean & turbulent flicker growing toward the tip
          float sway = sin(uTime * 5.2 + h * 4.5) * 0.18 + sin(uTime * 11.7 + h * 8.0) * 0.09;
          p.x += (0.28 * h * h) + sway * h * h;
          p.z += cos(uTime * 4.4 + h * 5.0) * 0.14 * h * h;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying float vH;
        uniform float uTime;
        uniform sampler2D uNoise;
        void main() {
          vec2 uv1 = vec2(vUv.x * 2.4, vUv.y * 1.6 - uTime * 2.4);
          vec2 uv2 = vec2(vUv.x * 4.2 + 0.37, vUv.y * 2.8 - uTime * 3.8);
          float n = texture2D(uNoise, uv1).r * 0.62 + texture2D(uNoise, uv2).r * 0.38;

          // Carve jagged licking tongues near the top
          float edge = 1.0 - smoothstep(0.18, 0.96, vH + (n - 0.5) * 0.65);
          float baseFade = smoothstep(0.0, 0.12, vH);
          float alpha = clamp(edge * baseFade * 1.45, 0.0, 1.0);
          if (alpha < 0.02) discard;

          // Realistic BioCNG/methane color ramp: blue-white base -> bright gold -> deep orange tip
          vec3 cBlue = vec3(0.35, 0.68, 1.0);
          vec3 cWhite = vec3(1.0, 0.97, 0.85);
          vec3 cGold = vec3(1.0, 0.68, 0.12);
          vec3 cRed = vec3(0.95, 0.22, 0.03);

          vec3 col = mix(cBlue, cWhite, smoothstep(0.02, 0.22, vH));
          col = mix(col, cGold, smoothstep(0.20, 0.52, vH + (n - 0.5) * 0.2));
          col = mix(col, cRed, smoothstep(0.55, 0.92, vH));

          gl_FragColor = vec4(col * (1.25 + n * 0.75), alpha);
        }
      `,
    });

    // Outer & inner volumetric tapered flame shells rising clearly above the 9.55 m shroud
    const outerGeo = new THREE.CylinderGeometry(0.06, 0.52, 4.1, 20, 18, true);
    outerGeo.translate(0, 2.05, 0);
    const outerFlame = new THREE.Mesh(outerGeo, flameMat);
    outerFlame.position.y = 8.4;

    const innerGeo = new THREE.CylinderGeometry(0.04, 0.34, 2.75, 16, 14, true);
    innerGeo.translate(0, 1.375, 0);
    const innerFlame = new THREE.Mesh(innerGeo, flameMat);
    innerFlame.position.y = 8.35;
    innerFlame.rotation.y = Math.PI * 0.5;

    // Crossed billboard sheets for rich silhouette from overhead & side angles
    const sheetGeo = new THREE.PlaneGeometry(1.15, 3.85, 4, 16);
    sheetGeo.translate(0, 1.925, 0);
    const sheetA = new THREE.Mesh(sheetGeo, flameMat);
    sheetA.position.y = 8.4;
    const sheetB = new THREE.Mesh(sheetGeo, flameMat);
    sheetB.position.y = 8.4;
    sheetB.rotation.y = Math.PI * 0.5;

    // Soft additive heat halo around the burner mouth
    const glowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: { uTime: uFlameTime },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          mv.xy += position.xy;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float pulse = 0.88 + sin(uTime * 8.5) * 0.08 + cos(uTime * 14.3) * 0.05;
          float a = pow(max(0.0, 1.0 - d), 2.4) * 0.55 * pulse;
          gl_FragColor = vec4(vec3(1.0, 0.55, 0.14), a);
        }
      `,
    });
    const haloGeo = new THREE.PlaneGeometry(4.6, 4.6);
    const halo = new THREE.Mesh(haloGeo, glowMat);
    halo.position.y = 9.95;

    // Rising glowing sparks / embers
    const sparkCount = 28;
    const sparkPos = new Float32Array(sparkCount * 3);
    const sparkSeed = new Float32Array(sparkCount);
    for (let i = 0; i < sparkCount; i += 1) {
      sparkSeed[i] = Math.random();
      sparkPos[i * 3] = (Math.random() - 0.5) * 0.55;
      sparkPos[i * 3 + 1] = 8.9 + Math.random() * 5.0;
      sparkPos[i * 3 + 2] = (Math.random() - 0.5) * 0.55;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    sparkGeo.setAttribute('aSeed', new THREE.BufferAttribute(sparkSeed, 1));
    const sparkMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: { uTime: uFlameTime },
      vertexShader: `
        attribute float aSeed;
        uniform float uTime;
        varying float vLife;
        void main() {
          float life = fract(aSeed + uTime * (0.42 + aSeed * 0.25));
          vLife = life;
          vec3 p = position;
          p.y = 9.0 + life * 5.6;
          p.x += life * 0.85 + sin(uTime * 5.0 + aSeed * 18.0) * 0.28 * life;
          p.z += cos(uTime * 4.3 + aSeed * 23.0) * 0.25 * life;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((24.0 * (1.0 - life * 0.65)) / -mv.z, 2.0, 7.0);
        }
      `,
      fragmentShader: `
        varying float vLife;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = max(0.0, 1.0 - d * d) * (1.0 - vLife);
          vec3 col = mix(vec3(1.0, 0.92, 0.55), vec3(1.0, 0.35, 0.05), vLife);
          gl_FragColor = vec4(col * 1.4, a);
        }
      `,
    });
    const sparks = new THREE.Points(sparkGeo, sparkMat);

    // Warm flickering point light illuminating the shroud & yellow stack
    flareLight = new THREE.PointLight(0xff8c2b, 14, 24, 1.6);
    flareLight.position.set(0, 10.6, 0);

    flareGroup.add(outerFlame, innerFlame, sheetA, sheetB, halo, sparks, flareLight);
    scene.add(flareGroup);
    flareExtras.push(flameMat, glowMat, sparkMat, outerGeo, innerGeo, sheetGeo, haloGeo, sparkGeo);
  }
  f = frame(479, 957, 0); ground(479, 957, 12, 8, 0);
  put(M.concrete, box(12, 0.4, 8), 0, 0.2, 0, 0, f); put(M.dark, box(11, 0.2, 3), 0, 0.5, -1.9, 0, f);
  put(M.white, soft(11, 2.9, 2.9, 0.06), 0, 2.05, -1.9, 0, f); put(M.galv, box(11.3, 0.1, 3.2), 0, 3.55, -1.9, 0, f);
  [-5.5, 5.5].forEach((x) => [-3.35, -0.45].forEach((z) => put(M.grey, box(0.16, 2.95, 0.16), x, 2.05, z, 0, f)));
  [-3.9, -1.5].forEach((x) => { put(M.louver, box(1.9, 1.7, 0.06), x, 2.15, -0.43, 0, f); }); [0.9, 2.3].forEach((x) => { put(M.grey, box(1.3, 2.4, 0.06), x, 1.85, -0.43, 0, f); put(M.dark, box(0.08, 0.36, 0.08), x + 0.45, 1.8, -0.38, 0, f); }); put(M.yellow, new THREE.CylinderGeometry(0.24, 0.24, 0.02, 3).rotateX(Math.PI / 2), 0.9, 2.6, -0.38, 0, f);
  put(M.dark, box(1.4, 0.8, 0.05), 4.3, 2.45, -0.42, 0, f); [M.red, M.yellow, M.green].forEach((m, i) => put(m, across(0.05, 0.05, 8), 3.95 + i * 0.3, 1.85, -0.41, 0, f)); [-3.4, 3.4].forEach((x) => fan(x, 3.75, -1.9, 0.7, f));
  [-2.9, 2.9].forEach((x) => { drum(M.inox, 0.95, 3.6, x, 1.8, 2, f); });
  bar(M.inox, [-2.2, 3.1, 2], [3.6, 3.1, 2], 0.12, f, 10); bar(M.inox, [0, 3.1, 2], [0, 3.1, -0.5], 0.12, f, 10); [-0.4, 0.5].forEach((z) => pump(-0.1, 2.9 + z, f, 0.8));
  /* Transformer yard beside it: the heat comes from electricity */
  f = frame(420, 1003, -5); ground(420, 1003, 7, 5.4, -5); put(M.concrete, box(7, 0.35, 5.4), 0, 0.17, 0, 0, f);
  put(M.grey, soft(2.2, 1.8, 1.3, 0.05), -0.6, 1.4, 0, 0, f); [-1, 1].forEach((s) => { for (let i = 0; i < 9; i += 1) put(M.grey, box(0.05, 1.4, 0.5), -1.5 + i * 0.22, 1.35, s * 0.9, 0, f); }); put(M.grey, lying(0.3, 1.5, 16), -0.6, 2.85, 0.3, 0, f); [-0.6, 0, 0.6].forEach((o) => { for (let k = 0; k < 4; k += 1) put(M.red, cyl(0.13 - k * 0.012, 0.09, 10), -0.6 + o, 2.4 + k * 0.13, -0.35, 0, f); }); put(M.grey, soft(1.6, 2, 0.8, 0.04), 2, 1.35, 0, 0, f);
  { const c = [[-3.4, -2.6], [3.4, -2.6], [3.4, 2.6], [-3.4, 2.6], [-3.4, -2.6]]; for (let i = 0; i < 4; i += 1) { const [ax, az] = c[i], [bx, bz] = c[i + 1], n = Math.round(Math.hypot(bx - ax, bz - az) / 0.28); [0.5, 1.4, 2.2].forEach((y) => bar(M.galv, [ax, y, az], [bx, y, bz], 0.025, f, 4)); for (let j = 0; j <= n; j += 1) { const x = ax + ((bx - ax) * j) / n, z = az + ((bz - az) * j) / n; bar(M.galv, [x, 0.35, z], [x, 2.2, z], j % 8 ? 0.012 : 0.05, f, 4); } } }

  await breathe();
  /* ── Cascades and vehicles ── */
  const bottle = (l, r = 0.26) => { const h = l / 2, p = [[0.001, -h], [r * 0.6, -h + 0.03], [r, -h + 0.2], [r, h - 0.34], [r * 0.72, h - 0.14], [r * 0.3, h - 0.03], [r * 0.3, h + 0.12], [0.001, h + 0.12]].map((q) => new THREE.Vector2(...q)); return new THREE.LatheGeometry(p, phone ? 9 : 14).rotateZ(-Math.PI / 2); };
  const rack = (fr, x, y, z, l, rows, cols) => {
    for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) { const yy = y + r * 0.6, zz = z + (c - (cols - 1) / 2) * 0.6; put(M.white, bottle(l), x, yy, zz, 0, fr); put(M.yellow, box(0.1, 0.13, 0.13), x + l / 2 + 0.14, yy, zz, 0, fr); }
    const w = cols * 0.6, h = rows * 0.6;
    [-0.5, -0.17, 0.17, 0.5].forEach((u) => { const xx = x + u * (l - 0.9); [-1, 1].forEach((s) => put(M.green, box(0.13, h + 0.2, 0.09), xx, y + (rows - 1) * 0.3, z + s * (w / 2 + 0.03), 0, fr)); for (let r = 0; r <= rows; r += 1) put(M.green, box(0.11, 0.06, w), xx, y - 0.3 + r * 0.6, z, 0, fr); });
    [-1, 1].forEach((s) => [0, 1].forEach((k) => put(M.green, box(l - 0.8, 0.09, 0.09), x, y - 0.33 + k * (h + 0.06), z + s * (w / 2 + 0.03), 0, fr)));
    for (let c = 0; c < cols; c += 1) bar(M.inox, [x + l / 2 + 0.24, y, z + (c - (cols - 1) / 2) * 0.6], [x + l / 2 + 0.24, y + h - 0.6, z + (c - (cols - 1) / 2) * 0.6], 0.022, fr, 5);
    bar(M.inox, [x + l / 2 + 0.24, y, z - w / 2 + 0.3], [x + l / 2 + 0.24, y, z + w / 2 - 0.3], 0.03, fr, 5);
  };
  const wheel = (x, z, r, t) => { const s = Math.sign(z); put(M.rubber, new THREE.TorusGeometry(r * 0.76, r * 0.27, 10, 26).scale(1, 1, 1.1), x, r, z, 0, t); put(M.galv, across(r * 0.56, 0.16, 20), x, r, z + s * 0.03, 0, t); put(M.dark, across(r * 0.4, 0.05, 16), x, r, z + s * 0.12, 0, t); put(M.galv, across(r * 0.17, 0.14, 10), x, r, z + s * 0.13, 0, t); };
  const truck = (px, py, deg, load) => {
    const t = frame(px, py, deg); ground(px, py, 14, 2.3, deg, 0.7);
    [-0.45, 0.45].forEach((z) => put(M.dark, box(12, 0.24, 0.14), 0.6, 0.98, z, 0, t)); put(M.dark, box(9.2, 0.14, 2.35), -0.2, 1.2, 0, 0, t);
    // Cab
    const cabShape = new THREE.Shape([[4.75, 0.75], [6.95, 0.75], [7.02, 1.75], [6.72, 2.95], [6.5, 3.12], [4.85, 3.12], [4.75, 3]].map((p) => new THREE.Vector2(...p)));
    const paintM = load === 'gas' ? M.green : M.blue; put(paintM, new THREE.ExtrudeGeometry(cabShape, { depth: 2.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 2 }).translate(0, 0, -1.1), 0, 0, 0, 0, t);
    put(M.glass, box(0.04, 1.02, 2).rotateZ(0.245), 6.94, 2.38, 0, 0, t); [-1, 1].forEach((s) => { put(M.glass, box(1.15, 0.82, 0.04), 5.98, 2.42, s * 1.165, 0, t); put(M.dark, box(0.03, 2, 0.02), 5.2, 1.9, s * 1.165, 0, t); put(M.dark, soft(0.12, 0.5, 0.25, 0.04), 7, 2.45, s * 1.42, 0, t); put(M.lamp, box(0.06, 0.2, 0.36), 7.06, 1.12, s * 0.82, 0, t); put(M.dark, box(1.35, 0.1, 0.4), 5.85, 1.18, s * 1.03, 0, t); });
    put(M.dark, box(0.08, 0.46, 1.5), 7.03, 1.5, 0, 0, t); put(M.white, box(0.22, 0.3, 2.35), 7.08, 0.76, 0, 0, t); put(M.galv, lying(0.3, 1, 16), 3.2, 0.82, 1, 0, t); bar(M.galv, [4.55, 0.9, -1], [4.55, 3.3, -1], 0.07, t, 8);
    [-3.6, -2.3, 5.85].forEach((x) => [-1.02, 1.02].forEach((z) => wheel(x, z, 0.52, t))); put(M.red, box(0.05, 0.15, 0.3), -4.83, 1.15, 0.9, 0, t); put(M.red, box(0.05, 0.15, 0.3), -4.83, 1.15, -0.9, 0, t);
    if (load === 'gas') rack(t, 0, 1.65, 0, 8.3, 4, 4);
    else { [-1.18, 1.18].forEach((z) => { put(M.yellow, box(9, 1.3, 0.07), -0.2, 1.95, z, 0, t); for (let i = 0; i < 8; i += 1) put(M.blue, box(0.1, 1.36, 0.13), -4.5 + i * 1.23, 1.95, z, 0, t); }); [-4.7, 4.3].forEach((x) => put(M.yellow, box(0.07, 1.3, 2.36), x, 1.95, 0, 0, t)); for (let i = 0; i < 4; i += 1) for (let k = 0; k < 2; k += 1) bale(-3.6 + i * 2.2, 1.85 + k * 0.98, 0, 2.1, 0.95, 2.15, t); }
  };
  f = frame(557, 1238, 0); ground(557, 1238, 11, 7, 0); put(M.concrete, box(11.4, 0.35, 7), 0, 0.17, 0, 0, f);
  [-1.7, 1.7].forEach((z) => rack(f, 0, 0.78, z, 9, 5, 4)); put(M.concrete, box(12, 3.4, 0.25), 0, 1.7, 4, 0, f);
  { const t = frame(502, 1222, 0); [-3, 3].forEach((x) => { put(M.concrete, box(1.6, 0.2, 1), x, 0.1, 0, 0, t); put(M.white, soft(0.9, 2, 0.6, 0.08), x, 1.2, 0, 0, t); put(M.green, box(0.92, 0.35, 0.62), x, 2.02, 0, 0, t); put(M.dark, box(0.55, 0.3, 0.02), x, 1.55, -0.31, 0, t); put(M.rubber, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[x + 0.45, 1.5, 0], [x + 1, 1.9, -0.6], [x + 0.9, 1, -2], [x + 0.2, 1.5, -2.9]].map((p) => new THREE.Vector3(...p))), 18, 0.045, 6), 0, 0, 0, 0, t); }); [[-4.4], [0], [4.4]].forEach(([x]) => bar(M.yellow, [x, 0, -0.9], [x, 1, -0.9], 0.09, t, 10)); }
  truck(488, 1190, 90, 'gas'); truck(515, 1190, 90, 'gas');
  truck(318, 1820, 85, 'straw'); truck(700, 398, 0, 'straw'); truck(740, 1700, 263, 'gas');
  { // Front loader feeding the mixing tanks
    const t = frame(742, 520, 155); ground(742, 520, 5.4, 2.2, 155, 0.7); [-1.3, 1.3].forEach((x) => [-0.95, 0.95].forEach((z) => wheel(x, z, 0.68, t))); put(M.yellow, soft(2.1, 1, 1.5, 0.14), -1.3, 1.6, 0, 0, t); put(M.yellow, box(1.8, 0.5, 1.2), 0.7, 1.1, 0, 0, t); put(M.glass, soft(1.25, 1.35, 1.35, 0.08), 0.2, 2.5, 0, 0, t); put(M.yellow, box(1.45, 0.12, 1.5), 0.2, 3.22, 0, 0, t);
    [-0.6, 0.6].forEach((z) => { bar(M.yellow, [0.8, 1.7, z], [2.6, 1, z], 0.12, t); bar(M.galv, [0.9, 1.2, z], [2.4, 1.3, z], 0.06, t); }); put(M.dark, new THREE.CylinderGeometry(0.75, 0.75, 2.3, 14, 1, false, 0, Math.PI).rotateX(Math.PI / 2), 2.9, 0.85, 0, 0, t); heap(M.straw, 0.95, 0.6, 2.9, 0, t.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.65, 0))); bar(M.dark, [-1.5, 2, 0.4], [-1.5, 2.9, 0.4], 0.05, t); }
  const car = (px, py, deg, m) => { const t = frame(px, py, deg); ground(px, py, 4, 1.7, deg, 0.7); const s = new THREE.Shape([[-1.95, 0.35], [1.95, 0.35], [2, 0.78], [1.1, 0.95], [-1.9, 0.98], [-2, 0.7]].map((p) => new THREE.Vector2(...p))), c = new THREE.Shape([[-1.7, 0.95], [1.05, 0.93], [0.4, 1.48], [-1.2, 1.5]].map((p) => new THREE.Vector2(...p))), o = { depth: 1.5, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.09, bevelSegments: 3 }; put(m, new THREE.ExtrudeGeometry(s, o).translate(0, 0, -0.75), 0, 0, 0, 0, t); put(M.glass, new THREE.ExtrudeGeometry(c, { ...o, depth: 1.25 }).translate(0, 0, -0.625), 0, 0, 0, 0, t); put(m, soft(1.55, 0.06, 1.3, 0.03), -0.4, 1.57, 0, 0, t); [-1.2, 1.25].forEach((x) => [-0.8, 0.8].forEach((z) => wheel(x, z, 0.32, t))); };
  car(611, 1905, 84, M.white); car(624, 1906, 84, M.grey); car(637, 1880, 175, M.red);

  await breathe();
  /* ── Buildings ── */
  const building = (px, py, w, d, floors, deg) => {
    const t = frame(px, py, deg), h = floors * 3.3; ground(px, py, w, d, deg, 0.7);
    put(M.plaster, box(w, h, d), 0, h / 2, 0, 0, t); put(M.concrete, box(w + 0.3, 0.5, d + 0.3), 0, 0.2, 0, 0, t); put(M.concrete, box(w + 0.5, 0.2, d + 0.5), 0, h, 0, 0, t);
    [-1, 1].forEach((s) => { put(M.plaster, box(w + 0.1, 0.8, 0.2), 0, h + 0.45, s * (d / 2 - 0.05), 0, t); put(M.plaster, box(0.2, 0.8, d), s * (w / 2 - 0.05), h + 0.45, 0, 0, t); });
    for (let fl = 0; fl < floors; fl += 1) { const y = fl * 3.3 + 1.85; if (fl) put(M.green, box(w + 0.12, 0.22, d + 0.12), 0, fl * 3.3, 0, 0, t);
      [[w, d, 0], [d, w, 1]].forEach(([len, off, turn]) => { const n = Math.max(1, Math.floor(len / 3)); for (let i = 0; i < n; i += 1) [-1, 1].forEach((s) => { const u = (i - (n - 1) / 2) * (len / n), g = t.clone().multiply(new THREE.Matrix4().makeRotationY(turn ? Math.PI / 2 : 0)); if (fl === 0 && i === (n >> 1) && s < 0) { put(M.glass, box(1.5, 2.3, 0.1), u, 1.5, s * (off / 2 + 0.02), 0, g); put(M.concrete, box(2.6, 0.16, 1.5), u, 2.9, s * (off / 2 + 0.7), 0, g); return; } put(M.white, box(1.66, 1.46, 0.1), u, y, s * (off / 2 + 0.01), 0, g); put(M.glass, box(1.5, 1.3, 0.1), u, y, s * (off / 2 + 0.04), 0, g); put(M.white, box(0.05, 1.3, 0.12), u, y, s * (off / 2 + 0.05), 0, g); put(M.concrete, box(1.9, 0.1, 0.55), u, y + 0.85, s * (off / 2 + 0.27), 0, g); }); }); }
    return [t, h];
  };
  let [t, top] = building(633, 1988, 16, 22, 2, -6);
  [-6, -2, 2].forEach((z) => { for (let i = 0; i < 4; i += 1) put(M.glass, box(1.7, 0.05, 2.8).rotateX(0.35), -5.4 + i * 1.8, top + 0.9, z, 0, t); }); put(M.rubber, cyl(0.75, 1.5, 20), 5.6, top + 0.9, 7.4, 0, t); put(M.rubber, cyl(0.75, 1.5, 20), 3.8, top + 0.9, 7.4, 0, t);
  building(645, 1915, 10, 9, 1, -6); building(337, 1999, 9, 4.6, 1, -6);

  /* ── Detailed Power Utility Zone: Transformer (8×4 m), Electrical Room (6×10 m), D.G. Set (6×3 m) ── */
  const makeSign = (title, subtitle, bg = '#0f3d30', accent = '#f2c14e') => {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 144;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 144);
    ctx.fillStyle = accent; ctx.fillRect(0, 0, 512, 14);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, 504, 136);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 46px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 68);
    ctx.fillStyle = accent; ctx.font = '600 24px "IBM Plex Mono", monospace';
    ctx.fillText(subtitle, 256, 114);
    const tx = new THREE.CanvasTexture(cv);
    tx.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.45, metalness: 0.08 });
    flareExtras.push(tx, m);
    return m;
  };
  const putSign = (mat_, w, h, x, y, z, ry, fr) => {
    const g = new THREE.PlaneGeometry(w, h);
    const mesh = new THREE.Mesh(g, mat_);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.applyMatrix4(fr);
    scene.add(mesh);
    flareExtras.push(g);
  };
  const makeSignHazard = () => {
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#f2c14e'; ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#111'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, 118, 118);
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.moveTo(74, 18); ctx.lineTo(36, 70); ctx.lineTo(62, 70); ctx.lineTo(52, 110); ctx.lineTo(94, 56); ctx.lineTo(66, 56); ctx.closePath(); ctx.fill();
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.4, metalness: 0.1 });
    flareExtras.push(tx, m);
    return m;
  };
  const hazardMat = makeSignHazard();

  // 1) TRANSFORMER YARD — 8 × 4 m at (408, 1291, 8°)
  {
    const tf = frame(408, 1291, 8);
    ground(408, 1291, 8.6, 4.6, 8, 0.7);
    // Concrete oil-containment plinth & gravel soak bed
    put(M.concrete, box(8, 0.36, 4), 0, 0.18, 0, 0, tf);
    put(M.dark, box(7.2, 0.08, 3.2), 0, 0.38, 0, 0, tf);
    // Outer raised oil curb
    [-1.92, 1.92].forEach((z) => put(M.concrete, box(8, 0.24, 0.16), 0, 0.48, z, 0, tf));
    [-3.92, 3.92].forEach((x) => put(M.concrete, box(0.16, 0.24, 4), x, 0.48, 0, 0, tf));
    // Two oil-immersed transformer units / bays inside yard
    [-1.8, 1.4].forEach((ox, idx) => {
      const sc = idx === 0 ? 1 : 0.78;
      // Main transformer tank
      put(M.blue, soft(1.8 * sc, 1.75 * sc, 1.35 * sc, 0.05), ox, 0.4 + 0.875 * sc, 0, 0, tf);
      // Top bolted cover plate
      put(M.dark, box(1.92 * sc, 0.1 * sc, 1.46 * sc), ox, 0.4 + 1.8 * sc, 0, 0, tf);
      // Cooling radiator fin banks (front & back)
      [-1, 1].forEach((sz) => {
        for (let k = -3; k <= 3; k += 1) {
          put(M.grey, box(0.05, 1.25 * sc, 0.42 * sc), ox + k * 0.22 * sc, 0.4 + 0.9 * sc, sz * 0.88 * sc, 0, tf);
        }
        put(M.grey, box(1.5 * sc, 0.08, 0.08), ox, 0.4 + 1.45 * sc, sz * 0.82 * sc, 0, tf);
        put(M.grey, box(1.5 * sc, 0.08, 0.08), ox, 0.4 + 0.35 * sc, sz * 0.82 * sc, 0, tf);
      });
      // Conservator expansion drum on top
      put(M.grey, lying(0.32 * sc, 1.5 * sc, 16), ox, 0.4 + 2.28 * sc, -0.35 * sc, 0, tf);
      bar(M.dark, [ox - 0.35 * sc, 0.4 + 1.8 * sc, -0.35 * sc], [ox - 0.35 * sc, 0.4 + 2.15 * sc, -0.35 * sc], 0.04, tf, 6);
      bar(M.dark, [ox + 0.35 * sc, 0.4 + 1.8 * sc, -0.35 * sc], [ox + 0.35 * sc, 0.4 + 2.15 * sc, -0.35 * sc], 0.04, tf, 6);
      // 3 HV porcelain insulator bushings + 3 LV bushings
      [-0.5, 0, 0.5].forEach((bx) => {
        for (let r = 0; r < 4; r += 1) {
          put(M.red, cyl((0.12 - r * 0.012) * sc, 0.13 * sc, 10), ox + bx * sc, 0.4 + (1.92 + r * 0.13) * sc, 0.25 * sc, 0, tf);
        }
        put(M.galv, cyl(0.03, 0.18 * sc, 8), ox + bx * sc, 0.4 + 2.52 * sc, 0.25 * sc, 0, tf);
      });
      // Side marshalling / OLTC control box
      put(M.white, box(0.42, 0.72, 0.62), ox + 1.02 * sc, 0.4 + 0.72 * sc, 0.15, 0, tf);
    });
    // Overhead steel gantry portal & busbar conductors
    [-3.1, 3.1].forEach((px) => bar(M.galv, [px, 0.36, -1.25], [px, 3.85, -1.25], 0.09, tf, 8));
    bar(M.galv, [-3.25, 3.85, -1.25], [3.25, 3.85, -1.25], 0.075, tf, 8);
    [-2.3, -1.8, -1.3, 1.0, 1.4, 1.8].forEach((bx) => {
      put(M.red, cyl(0.08, 0.28, 8), bx, 3.68, -1.25, 0, tf);
      bar(M.dark, [bx, 3.55, -1.25], [bx, 2.9, 0.25], 0.018, tf, 4);
    });
    // Perimeter galvanized chain-link safety fence (1.9 m high)
    const fc = [[-3.95, -1.95], [3.95, -1.95], [3.95, 1.95], [-3.95, 1.95], [-3.95, -1.95]];
    for (let i = 0; i < 4; i += 1) {
      const [ax, az] = fc[i], [bx, bz] = fc[i + 1];
      const steps = Math.round(Math.hypot(bx - ax, bz - az) / 0.42);
      [0.95, 1.85, 2.3].forEach((yy) => bar(M.galv, [ax, yy, az], [bx, yy, bz], 0.024, tf, 4));
      for (let j = 0; j <= steps; j += 1) {
        const px = ax + ((bx - ax) * j) / steps;
        const pz = az + ((bz - az) * j) / steps;
        bar(j % 4 === 0 ? M.yellow : M.galv, [px, 0.36, pz], [px, 2.3, pz], j % 4 === 0 ? 0.04 : 0.012, tf, 4);
      }
    }
    // Signboards (front & road-facing side) + hazard triangle
    const tfSign = makeSign('TRANSFORMER', '8.0 × 4.0 m YARD', '#123d32', '#f2c14e');
    putSign(tfSign, 3.6, 0.98, 0, 1.55, 2.02, 0, tf);
    putSign(tfSign, 3.6, 0.98, 0, 1.55, -2.02, Math.PI, tf);
    putSign(hazardMat, 0.55, 0.55, -2.5, 1.55, 2.03, 0, tf);
    putSign(hazardMat, 0.55, 0.55, -4.02, 1.55, 0, -Math.PI / 2, tf);
  }

  // 2) ELECTRICAL ROOM — 6 × 10 m at (399, 1332, -4°)
  {
    const ef = frame(399, 1332, -4);
    const w = 6, d = 10, h = 3.8;
    ground(399, 1332, w, d, -4, 0.7);
    // Concrete plinth + building shell + crisp parapet
    put(M.concrete, box(w + 0.4, 0.5, d + 0.4), 0, 0.25, 0, 0, ef);
    put(M.plaster, box(w, h, d), 0, h / 2, 0, 0, ef);
    put(M.green, box(w + 0.14, 0.32, d + 0.14), 0, h - 0.16, 0, 0, ef);
    put(M.concrete, box(w + 0.55, 0.22, d + 0.55), 0, h + 0.08, 0, 0, ef);
    [-1, 1].forEach((s) => {
      put(M.plaster, box(w + 0.1, 0.65, 0.2), 0, h + 0.46, s * (d / 2 - 0.06), 0, ef);
      put(M.plaster, box(0.2, 0.65, d), s * (w / 2 - 0.06), h + 0.46, 0, 0, ef);
    });
    // Heavy double steel switchgear doors (plant-facing +X and road-facing -X)
    [-1, 1].forEach((s) => {
      put(M.dark, box(0.14, 2.5, 2.1), s * (w / 2 + 0.02), 1.48, 0, 0, ef);
      put(M.grey, box(0.12, 2.38, 0.96), s * (w / 2 + 0.05), 1.46, -0.5, 0, ef);
      put(M.grey, box(0.12, 2.38, 0.96), s * (w / 2 + 0.05), 1.46, 0.5, 0, ef);
      // Rain canopy & access steps
      put(M.concrete, box(1.3, 0.16, 2.9), s * (w / 2 + 0.65), 2.9, 0, 0, ef);
      put(M.concrete, box(1.2, 0.25, 2.6), s * (w / 2 + 0.58), 0.12, 0, 0, ef);
      // Industrial ventilation louver grilles flanking the door
      [-3.1, 3.1].forEach((lz) => {
        put(M.dark, box(0.12, 1.5, 1.9), s * (w / 2 + 0.02), 2.15, lz, 0, ef);
        for (let l = 0; l < 6; l += 1) {
          put(M.louver, box(0.14, 0.12, 1.72), s * (w / 2 + 0.05), 1.58 + l * 0.22, lz, 0, ef);
        }
        put(M.concrete, box(0.45, 0.1, 2.15), s * (w / 2 + 0.22), 2.96, lz, 0, ef);
      });
    });
    // End louvers
    [-1, 1].forEach((sz) => {
      put(M.dark, box(2.4, 1.35, 0.12), 0, 2.25, sz * (d / 2 + 0.02), 0, ef);
      for (let l = 0; l < 5; l += 1) {
        put(M.louver, box(2.2, 0.12, 0.14), 0, 1.78 + l * 0.22, sz * (d / 2 + 0.05), 0, ef);
      }
    });
    // Roof equipment: 2 industrial AC condensers + turbo exhaust ventilator + skylight strip
    [-2.4, 2.4].forEach((rz) => {
      put(M.white, soft(1.3, 1.05, 0.72, 0.04), -1.1, h + 0.72, rz, 0, ef);
      put(M.dark, across(0.42, 0.06, 12), -1.1, h + 0.75, rz + 0.37, 0, ef);
    });
    fan(1.35, h + 0.45, -1.5, 0.62, ef);
    fan(1.35, h + 0.45, 1.5, 0.62, ef);
    // Exterior galvanized armored cable tray running along north side toward Transformer
    put(M.galv, box(0.65, 0.12, 3.8), -1.2, 0.65, -d / 2 - 1.5, 0, ef);
    [-1.2].forEach((cx) => [-0.18, 0, 0.18].forEach((o) => bar(M.dark, [cx + o, 0.72, -d / 2], [cx + o, 0.72, -d / 2 - 3.4], 0.045, ef, 6)));
    // High-contrast mounted signboards on both long walls + front + hazard decals
    const erSign = makeSign('ELECTRICAL ROOM', '6.0 × 10.0 m · LT/HT PANELS', '#0f3d30', '#a3d65c');
    putSign(erSign, 5.2, 1.15, w / 2 + 0.1, 3.35, 0, Math.PI / 2, ef);
    putSign(erSign, 5.2, 1.15, -(w / 2 + 0.1), 3.35, 0, -Math.PI / 2, ef);
    putSign(erSign, 4.2, 0.95, 0, 3.35, -(d / 2 + 0.1), Math.PI, ef);
    putSign(hazardMat, 0.58, 0.58, w / 2 + 0.08, 1.85, 1.65, Math.PI / 2, ef);
    putSign(hazardMat, 0.58, 0.58, -(w / 2 + 0.08), 1.85, -1.65, -Math.PI / 2, ef);
  }

  // 3) D.G. SET — 6 × 3 m at (396, 1372, 4°)
  {
    const dg = frame(396, 1372, 4);
    ground(396, 1372, 6.4, 3.4, 4, 0.7);
    // Concrete vibration-isolated foundation slab + yellow safety edge
    put(M.concrete, box(6.0, 0.42, 3.0), 0, 0.21, 0, 0, dg);
    put(M.yellow, box(6.06, 0.08, 3.06), 0, 0.42, 0, 0, dg);
    put(M.dark, box(5.5, 0.24, 2.35), 0, 0.58, 0, 0, dg);
    // Acoustic diesel generator canopy enclosure (dark emerald steel housing)
    put(M.green, soft(5.2, 2.25, 2.2, 0.08), 0, 1.8, 0, 0, dg);
    put(M.dark, box(5.32, 0.14, 2.34), 0, 2.94, 0, 0, dg);
    // Recessed side acoustic intake/service doors & louvers
    [-1, 1].forEach((sz) => {
      [-1.55, 0, 1.55].forEach((dx) => {
        put(M.dark, box(1.22, 1.72, 0.06), dx, 1.75, sz * 1.11, 0, dg);
        for (let l = 0; l < 5; l += 1) {
          put(M.louver, box(0.95, 0.12, 0.08), dx, 1.16 + l * 0.24, sz * 1.13, 0, dg);
        }
      });
      // Control panel view window with green status indicator
      put(M.glass, box(0.58, 0.42, 0.05), 1.55, 2.18, sz * 1.14, 0, dg);
      put(M.dark, box(0.06, 0.36, 0.06), 0.12, 1.65, sz * 1.14, 0, dg);
    });
    // Radiator discharge grille on end (+X)
    put(M.dark, box(0.08, 1.75, 1.8), 2.61, 1.82, 0, 0, dg);
    for (let l = 0; l < 6; l += 1) put(M.louver, box(0.1, 0.14, 1.62), 2.64, 1.18 + l * 0.24, 0, 0, dg);
    // Base diesel day-tank & fill pipe (-X end)
    put(M.grey, soft(0.55, 0.85, 1.55, 0.04), -2.85, 0.92, 0, 0, dg);
    bar(M.yellow, [-2.85, 1.35, 0.45], [-2.85, 1.7, 0.45], 0.04, dg, 6);
    // Roof-mounted cylindrical exhaust silencer / muffler + tall stainless vertical stack
    put(M.inox, lying(0.36, 2.6, 16), -0.6, 3.42, 0, 0, dg);
    bar(M.grey, [-1.2, 2.95, 0], [-1.2, 3.25, 0], 0.06, dg, 6);
    bar(M.grey, [0, 2.95, 0], [0, 3.25, 0], 0.06, dg, 6);
    bar(M.inox, [-1.85, 3.42, 0], [-2.35, 3.42, 0], 0.11, dg, 8);
    bar(M.inox, [-2.35, 3.42, 0], [-2.35, 5.45, 0], 0.11, dg, 10);
    // Rain flap cap on stack tip
    put(M.dark, cyl(0.16, 0.06, 12).rotateZ(0.28), -2.35, 5.52, 0, 0, dg);
    // Crisp D.G. SET signboards on both sides
    const dgSign = makeSign('D.G. SET', '6.0 × 3.0 m BACKUP POWER', '#1b2b27', '#f2c14e');
    putSign(dgSign, 3.2, 0.88, 0, 2.38, 1.18, 0, dg);
    putSign(dgSign, 3.2, 0.88, 0, 2.38, -1.18, Math.PI, dg);
    putSign(hazardMat, 0.46, 0.46, 2.66, 2.25, 0.65, Math.PI / 2, dg);
  }
  f = frame(325, 1825, -5); put(M.galv, box(3.4, 0.16, 18), 1.4, 0.1, 0, 0, f); for (let i = -4; i <= 4; i += 1) put(M.dark, box(3.4, 0.02, 0.05), 1.4, 0.19, i * 2, 0, f); // weighbridge

  await breathe();
  /* ── Pipes with real bends, flanges and trestles ── */
  const pipe = (pts, material, r = 0.3) => {
    const v = pts.map(([px, py, y]) => { const [x, z] = P(px, py); return new THREE.Vector3(x, y, z); }).filter((p, i, l) => !i || p.distanceTo(l[i - 1]) > 0.01);
    let run = 0, from = v[0].clone();
    const add = (g, along) => { g.setAttribute('along', new THREE.BufferAttribute(new Float32Array(along), 1)); put(material, g); };
    const straight = (a, b) => {
      const len = a.distanceTo(b); if (len < 0.02) return;
      const d = b.clone().sub(a).normalize(), g = new THREE.CylinderGeometry(r, r, len, 16, 1, true).applyQuaternion(q4.setFromUnitVectors(UP, d)).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), al = [], p = g.attributes.position;
      for (let i = 0; i < p.count; i += 1) al.push(run + (p.getX(i) - a.x) * d.x + (p.getY(i) - a.y) * d.y + (p.getZ(i) - a.z) * d.z);
      add(g, al); run += len;
      [0.12, len - 0.12].forEach((s) => { if (len > 1.2) flange(M.galv, r * 1.5, a.x + d.x * s, a.y + d.y * s, a.z + d.z * s, d.toArray()); });
      for (let s = 6; s < len - 3; s += 6) flange(M.galv, r * 1.42, a.x + d.x * s, a.y + d.y * s, a.z + d.z * s, d.toArray());
      if (Math.abs(d.y) < 0.05) for (let s = Math.min(4, len / 2); s < len - 1; s += a.y > 8 ? 9 : 6) { // stands, never through a tank
        const x = a.x + d.x * s, z = a.z + d.z * s, y = a.y - r; if (TANKS.some((q) => Math.hypot(q[0] - x, q[1] - z) < 17.6)) continue;
        const sx = -d.z, sz = d.x;
        if (y > 2.2) { const w = y > 8 ? 1.5 : 0.8; [-1, 1].forEach((k) => { bar(M.grey, [x + sx * w * k, 0.1, z + sz * w * k], [x + sx * 0.5 * k, y, z + sz * 0.5 * k], 0.1, null, 8); put(M.concrete, box(0.7, 0.4, 0.7), x + sx * w * k, 0.15, z + sz * w * k); }); bar(M.grey, [x - sx * 0.8, y, z - sz * 0.8], [x + sx * 0.8, y, z + sz * 0.8], 0.1, null, 8); for (let h = 0.3; h < y - 2; h += 3.6) { const w1 = w + ((0.5 - w) * h) / y, h2 = Math.min(y - 0.2, h + 3.6), w2 = w + ((0.5 - w) * h2) / y; bar(M.grey, [x - sx * w1, h, z - sz * w1], [x + sx * w2, h2, z + sz * w2], 0.05); bar(M.grey, [x + sx * w1, h, z + sz * w1], [x - sx * w2, h2, z - sz * w2], 0.05); } } else { put(M.concrete, box(0.5, Math.max(0.2, y), 0.5), x, y / 2, z); }
      }
    };
    for (let i = 1; i < v.length; i += 1) {
      if (i === v.length - 1) { straight(from, v[i]); break; }
      const a = v[i].clone().sub(v[i - 1]), b = v[i + 1].clone().sub(v[i]), k = Math.min(r * 3.2, a.length() / 2.1, b.length() / 2.1), s = v[i].clone().addScaledVector(a.normalize(), -k), e = v[i].clone().addScaledVector(b.normalize(), k);
      straight(from, s);
      const c = new THREE.QuadraticBezierCurve3(s, v[i], e), len = c.getLength(), g = new THREE.TubeGeometry(c, 8, r, 16), uv = g.attributes.uv, al = []; for (let j = 0; j < uv.count; j += 1) al.push(run + uv.getX(j) * len); add(g, al); run += len; from = e;
    }
  };
  const y = 5.4;
  pipe([[528, 623, 16.7], [528, 623, 18.4], [609, 625, 18.4]], M.gasPipe, 0.27); pipe([[711, 625, 16.7], [711, 625, 18.4], [609, 625, 18.4]], M.gasPipe, 0.27);
  pipe([[506, 806, 16.7], [506, 806, 18.4], [609, 806, 18.4]], M.gasPipe, 0.27); pipe([[690, 806, 16.7], [690, 806, 18.4], [609, 806, 18.4]], M.gasPipe, 0.27);
  pipe([[609, 618, 18.4], [609, 882, 18.4], [609, 882, y], [690, 895, y], [690, 999, y], [702, 999, y]], M.gasPipe, 0.36);
  pipe([[723, 999, y], [735, 999, y], [735, 1036, y], [654, 1036, y], [654, 1073, 1.4]], M.gasPipe, 0.36);
  pipe([[626, 1073, 1.4], [682, 1073, 1.4]], M.gasPipe, 0.3);
  pipe([[654, 1073, 1.4], [654, 1118, 1.4], [654, 1118, y], [600, 1118, y], [600, 1150, y]], M.gasPipe, 0.36);
  pipe([[570, 1220, 3], [570, 1228, 3]], M.cngPipe, 0.18); pipe([[534, 1230, 2.7], [515, 1230, 2.7], [515, 1222, 2.7], [515, 1222, 2.1]], M.cngPipe, 0.13);
  pipe([[660, 1220, 4.4], [660, 1276, 4.4]], M.co2Pipe, 0.3);
  pipe([[744, 470, 1.2], [772, 470, 1.2]], M.slurryPipe, 0.26); pipe([[822, 520, 1.2], [822, 545, 1.2], [619, 545, 1.2], [619, 880, 1.2]], M.slurryPipe, 0.26);
  pipe([[748, 660, 1.2], [780, 660, 1.2], [780, 640, 1.2], [828, 640, 1.2]], M.slurryPipe, 0.26); pipe([[690, 876, 1.2], [752, 890, 1.2]], M.slurryPipe, 0.26); pipe([[792, 890, 1.2], [838, 880, 1.2]], M.slurryPipe, 0.26);
  pipe([[472, 950, 1.1], [472, 876, 1.1]], M.hotPipe, 0.2); pipe([[484, 876, 1.1], [484, 950, 1.1]], M.hotPipe, 0.2);

  /* ── Street lights and people ── */
  [[440, 560], [432, 760], [398, 1010], [380, 1330], [352, 1560], [330, 1800], [1000, 560], [968, 760], [762, 1040], [742, 1320], [724, 1600], [700, 1850], [560, 430], [820, 384]].forEach(([px, py]) => { const l = frame(px, py, px < 600 ? 180 : 0); put(M.concrete, box(0.5, 0.5, 0.5), 0, 0.2, 0, 0, l); put(M.galv, cyl(0.1, 7.4, 10, 0.06), 0, 3.9, 0, 0, l); bar(M.galv, [0, 7.5, 0], [-1.6, 7.9, 0], 0.045, l, 6); put(M.dark, soft(0.75, 0.1, 0.28, 0.04), -1.8, 7.9, 0, 0, l); put(M.lamp, box(0.6, 0.03, 0.2), -1.8, 7.84, 0, 0, l); });
  [[600, 1206, 40], [566, 1196, 200], [648, 1178, 90], [560, 1320, 10], [664, 1326, 150], [530, 1216, 100], [500, 1206, 250], [521, 1250, 20], [498, 962, 60], [456, 972, 200], [748, 548, 30], [600, 556, 120], [597, 720, 90], [470, 1530, 0], [476, 1600, 70], [432, 1490, 160], [655, 990, 200], [640, 1030, 20], [402, 1560, 100], [510, 1575, 30], [600, 1890, 60], [350, 1700, 10]].forEach((p) => worker(...p));

  await breathe();
  /* ── Trees and hedges ── */
  const tree = (shape, cards, size, trunk) => { // leaf cards spread through a crown, lit as one round mass
    const leaves = [], wood = [], c = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Object3D(), base = new THREE.PlaneGeometry(1, 1).toNonIndexed();
    const mid = shape.reduce((s, b) => s + b[1], 0) / shape.length;
    for (let i = 0; i < cards; i += 1) {
      const [bx, by, bz, br, bs = 1] = shape[i % shape.length], a = rnd() * 6.283, u = rnd() * 2 - 1, r = br * (0.62 + rnd() * 0.4), s = Math.sqrt(1 - u * u);
      n.set(s * Math.cos(a), u, s * Math.sin(a)); c.set(bx + n.x * r, by + n.y * r * bs, bz + n.z * r);
      d.position.copy(c); d.lookAt(c.x + n.x + (rnd() - 0.5) * 1.3, c.y + n.y + (rnd() - 0.5) * 1.3, c.z + n.z + (rnd() - 0.5) * 1.3); d.rotateZ(rnd() * 6); d.scale.setScalar(size * (0.75 + rnd() * 0.5)); d.updateMatrix();
      const g = base.clone().applyMatrix4(d.matrix), nn = g.attributes.normal, p = g.attributes.position, col = new Float32Array(18); const shade = 0.5 + 0.5 * THREE.MathUtils.smoothstep(n.y + (c.y - mid) * 0.22, -0.9, 0.8);
      for (let k = 0; k < 6; k += 1) { n.set(p.getX(k) - bx * 0.5, (p.getY(k) - mid) * 1.1 + 0.8, p.getZ(k) - bz * 0.5).normalize(); nn.setXYZ(k, n.x, n.y, n.z); col.fill(shade * (0.9 + rnd() * 0.2), k * 3, k * 3 + 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); leaves.push(g);
    }
    const limb = (a, b, r1, r2) => { va.set(...a); vb.set(...b); const len = va.distanceTo(vb); wood.push(skin(new THREE.CylinderGeometry(r2, r1, len, 7, 1, true).applyQuaternion(q4.setFromUnitVectors(UP, vb.clone().sub(va).normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2))); };
    if (trunk) { limb([0, -0.1, 0], [0.08, trunk, 0.04], 0.24, 0.16); shape.forEach(([x, yy, z]) => limb([0.06, trunk - 0.4, 0.03], [x * 0.8, yy, z * 0.8], 0.12, 0.05)); }
    return { leaves: mergeGeometries(leaves), wood: wood.length ? mergeGeometries(wood) : null };
  };
  const k = phone ? 0.6 : 1;
  const KINDS = [
    tree([[0, 5, 0, 1.9], [1.5, 4.3, 0.5, 1.5], [-1.3, 4.5, -0.8, 1.5], [0.2, 4.1, 1.5, 1.4], [-0.3, 6.2, 0.1, 1.4]], 150 * k, 1.75, 2.9),
    tree([[0, 5.6, 0, 1.5, 1.2], [0.9, 4.4, -0.6, 1.3], [-0.9, 4.2, 0.6, 1.3], [0.1, 7.2, 0.1, 1.1, 1.2]], 125 * k, 1.5, 2.6),
    tree([[0, 2, 0, 0.8], [0, 3.6, 0, 0.75], [0, 5.2, 0, 0.62], [0, 6.7, 0, 0.42]], 90 * k, 1.05, 1.2), // ashoka
    tree([[0, 0.45, 0, 0.62, 0.8]], 16, 0.85, 0), // shrub
  ];
  const plants = KINDS.map(() => []);
  const inside = ([x, yy], poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i][1] > yy) !== (poly[j][1] > yy) && x < ((poly[j][0] - poly[i][0]) * (yy - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c; return c; };
  const spots = [];
  const clear = (p) => !(p[1] < 1730 && p[0] < 575) && !(p[0] > 575 && p[1] > 1870) && !(p[1] > 1960 && p[0] < 385);
  for (let tries = 0; tries < 3000 && spots.length < 130; tries += 1) {
    const p = [330 + rnd() * 390, 1475 + rnd() * 585], edge = p[1] > 1990 || !inside([p[0] + 38, p[1]], SOUTH) || !inside([p[0] - 38, p[1]], SOUTH);
    if (inside(p, SOUTH) && inside([p[0] + 9, p[1]], SOUTH) && inside([p[0] - 9, p[1]], SOUTH) && clear(p) && (edge || rnd() < 0.12) && spots.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 18)) spots.push(p);
  }
  [[412, 1090], [745, 1120], [742, 1175], [560, 1395], [600, 1400], [640, 1405], [470, 1390], [430, 1330], [440, 1385], [736, 1240], [545, 1010], [650, 960], [545, 1062], [560, 1110]].forEach((p) => spots.push(p));
  spots.forEach((p) => plants[rnd() < 0.62 ? 0 : 1].push([p, 0.8 + rnd() * 0.5]));
  for (let x = 445; x < 960; x += 13) plants[2].push([[x, 365 + rnd() * 3], 0.85 + rnd() * 0.3]);
  for (let yy = 1010; yy < 1400; yy += 5) { const x = 397 - (yy - 1010) * 0.05; if (inside([x - 8, yy], MIDDLE) && (yy < 1168 || yy > 1290)) plants[3].push([[x - 6, yy], 0.8 + rnd() * 0.4]); }
  for (let i = 0; i < 90; i += 1) { const p = [400 + rnd() * 350, 955 + rnd() * 450]; if (inside(p, MIDDLE) && !(p[0] > 520 && p[1] > 1125 && p[1] < 1370) && !(p[0] < 540 && p[1] > 1085 && p[1] < 1290) && Math.min(Math.hypot(p[0] - 611, p[1] - 1073), Math.hypot(p[0] - 697, p[1] - 1073)) > 38 && !(p[1] < 1020)) plants[3].push([p, 0.6 + rnd() * 0.7]); }
  for (let x = 600; x < 668; x += 5) plants[3].push([[x, 1884], 0.9]);
  // Beyond the wall: roadside trees, hedgerows and small groves
  const outer = phone ? 150 : 420;
  for (let i = 0; i < outer; i += 1) {
    const line = i % 4; let p;
    if (line === 0) { const u = rnd() * 3.4 - 1.2; p = [430 - 165 * u - 84 - rnd() * 8, 347 + 1685 * u]; } else { const c = [Math.floor(rnd() * 14) * 250 - 1150, Math.floor(rnd() * 14) * 260 - 800], v = rnd() > 0.5; const g = Math.floor(rnd() * 3) * 90; p = v ? [c[0] + g + rnd() * 55, c[1] + rnd() * 22] : [c[0] + rnd() * 22, c[1] + g + rnd() * 55]; }
    if (p[0] > 195 && p[0] < 1045 && p[1] > 310 && p[1] < 2110) continue;
    const u = (p[1] - 347) / 1685, rx = 430 - 165 * u; if (p[0] < rx - 8 && p[0] > rx - 76) continue;
    plants[rnd() < 0.7 ? 0 : 1].push([p, 0.9 + rnd() * 0.8]);
  }
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  KINDS.forEach(({ leaves, wood }, i) => {
    const list = plants[i], a = new THREE.InstancedMesh(leaves, leafMat, list.length), b = wood && new THREE.InstancedMesh(wood, M.bark, list.length);
    list.forEach(([p, s], j) => {
      const [x, z] = P(...p); dummy.position.set(x, 0, z); dummy.rotation.set(0, rnd() * 6, 0); dummy.scale.set(s, s * (0.9 + rnd() * 0.2), s); dummy.updateMatrix(); a.setMatrixAt(j, dummy.matrix); b?.setMatrixAt(j, dummy.matrix);
      a.setColorAt(j, tint.setHSL(0.15 + rnd() * 0.07, 0.2 + rnd() * 0.16, 0.44 + rnd() * 0.18));
      if (p[0] > X0 && p[0] < X0 + W && i < 3) ground(p[0], p[1], 0.4 * s, 0, 0, 0.5);
    });
    [a, b].forEach((m) => { if (m) { m.castShadow = true; m.receiveShadow = true; scene.add(m); } });
  });

  /* ── Merge ── */
  for (const [material, list] of bins) {
    await breathe();
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    list.forEach((g) => g.dispose());
    mesh.castShadow = material !== M.slurry && material !== M.water; mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const v3 = new THREE.Vector3();

  /* ── Camera ── */
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enableZoom: true,
    enablePan: true,
    enableDamping: true,
    dampingFactor: 0.07,
    rotateSpeed: 0.55,
    panSpeed: 0.7,
    minDistance: 22,
    maxDistance: 620,
    minPolarAngle: 0.08,
    maxPolarAngle: 1.44,
  });
  canvas.style.touchAction = 'none';
  controls.addEventListener('start', () => { move = null; onDrag?.(); });

  const view = (s) => {
    const [x, z] = P(...s.at);
    const fit = Math.max(1, 1.48 / camera.aspect);
    return { target: new THREE.Vector3(x, s.y, z), dist: s.dist * fit, az: s.az * D2R, el: s.el * D2R };
  };
  const place = (v) => {
    controls.target.copy(v.target);
    camera.position.set(v.target.x + v.dist * Math.cos(v.el) * Math.sin(v.az), v.target.y + v.dist * Math.sin(v.el), v.target.z + v.dist * Math.cos(v.el) * Math.cos(v.az));
    camera.lookAt(v.target);
  };
  const current = () => {
    const o = camera.position.clone().sub(controls.target), dist = o.length();
    return { target: controls.target.clone(), dist, az: Math.atan2(o.x, o.z), el: Math.asin(o.y / dist) };
  };
  let move = null, stop = -1, roofsMode = 'auto';
  const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
  const flyTo = (spec, instant) => {
    const to = view(spec);
    if (instant) { move = null; place(to); return; }
    const from = current();
    let d = to.az - from.az; d = Math.atan2(Math.sin(d), Math.cos(d)); to.az = from.az + d;
    move = { from, to, t: 0, len: Math.min(2.2, 1.15 + from.target.distanceTo(to.target) / 180) };
  };
  const goTo = (i, instant) => {
    stop = i;
    flyTo(i < 0 ? OVERVIEW : STOPS[i], instant);
  };
  const setPreset = (name, instant) => {
    const preset = CAMERA_PRESETS[name] || OVERVIEW;
    stop = -1;
    flyTo(preset, instant);
  };
  const setLighting = (mode) => {
    const cfg = LIGHTING[mode] || LIGHTING.day;
    sun.position.set(...cfg.sunPos);
    sun.color.setHex(cfg.sunColor);
    sun.intensity = cfg.sunIntensity;
    scene.fog.color.setHex(cfg.haze);
    skyMat.uniforms.uSun.value.copy(sun.position).normalize();
    skyMat.uniforms.uHaze.value.setHex(cfg.haze);
    skyMat.uniforms.uZenith.value.setRGB(...cfg.zenith);
    skyMat.uniforms.uSunColor.value.setRGB(...cfg.sunGlow);
    renderer.toneMappingExposure = cfg.exposure;
    scene.environmentIntensity = cfg.envIntensity;
    renderer.shadowMap.needsUpdate = true;
  };

  const anchors = STOPS.map((s) => { const [x, z] = P(...(s.labelAt || s.at)); return new THREE.Vector3(x, s.label, z); });
  const size = { w: 1, h: 1 };
  const labels = () => anchors.map((a) => { v3.copy(a).project(camera); return { x: ((v3.x + 1) / 2) * size.w, y: ((1 - v3.y) / 2) * size.h, on: v3.z < 1 && Math.abs(v3.x) < 1.02 && Math.abs(v3.y) < 1.02 }; });

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === size.w && h === size.h)) return;
    size.w = w; size.h = h;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    const far = view(OVERVIEW).dist; scene.fog.near = far * 1.05; scene.fog.far = far * 1.05 + 1250;
    if (!move) place(view(stop < 0 ? OVERVIEW : STOPS[stop]));
  };

  const step = (dt) => {
    if (move) {
      move.t = Math.min(1, move.t + dt / move.len);
      const e = ease(move.t), { from, to } = move;
      const hop = Math.sin(Math.PI * e) * Math.min(40, from.target.distanceTo(to.target) * 0.22);
      place({ target: from.target.clone().lerp(to.target, e), dist: THREE.MathUtils.lerp(from.dist, to.dist, e) + hop, az: THREE.MathUtils.lerp(from.az, to.az, e), el: THREE.MathUtils.lerp(from.el, to.el, e) });
      if (move.t === 1) move = null;
    } else controls.update();
    Object.entries(lifts).forEach(([key, l]) => {
      const goal = roofsMode === 'open'
        ? 1
        : roofsMode === 'closed'
          ? 0
          : (stop >= 0 && STOPS[stop].roof?.includes(key) ? 1 : 0);
      if (Math.abs(goal - l.t) < 0.002) { l.t = goal; return; }
      l.t += (goal - l.t) * Math.min(1, dt * 3.2);
      l.group.position.y = l.base + l.t * 9;
      l.mats.forEach((m) => { m.opacity = 1 - l.t * 1.02; });
      l.group.visible = l.t < 0.97; const cast = l.t < 0.3;
      if (l.cast !== cast) { l.cast = cast; l.group.children.forEach((m) => { m.castShadow = cast; }); renderer.shadowMap.needsUpdate = true; } // redrawn once, not on every frame
    });
  };

  const timer = new THREE.Timer(); timer.connect(document);
  let flowing = true;
  const frameLoop = () => {
    timer.update();
    const dt = Math.min(0.05, timer.getDelta());
    step(dt);
    uFlameTime.value += dt;
    if (flareLight) {
      const tf = uFlameTime.value;
      flareLight.intensity = 13 + Math.sin(tf * 9.3) * 3.2 + Math.cos(tf * 17.1) * 1.8;
    }
    if (flowing) uTime.value += dt;
    renderer.render(scene, camera); onFrame(labels());
  };
  resize(); goTo(-1, true); renderer.shadowMap.needsUpdate = true;
  await renderer.compileAsync(scene, camera);

  return {
    goTo, setPreset, setLighting, resize, info: renderer.info,
    resetView: () => goTo(-1, false),
    setRoofsMode: (mode) => { roofsMode = mode; },
    run: (on) => renderer.setAnimationLoop(on ? frameLoop : null),
    setFlowing: (on) => { flowing = on; },
    capturePng: () => {
      renderer.render(scene, camera);
      return canvas.toDataURL('image/png');
    },
    // Used to capture still pictures: settles everything, then draws one frame
    settle: () => { for (let i = 0; i < 200; i += 1) step(0.05); renderer.render(scene, camera); onFrame(labels()); },
    dispose: () => {
      renderer.setAnimationLoop(null); timer.dispose(); controls.dispose();
      scene.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); });
      Object.values(mats).forEach((m) => m.dispose());
      Object.values(tex).forEach((s) => { if (s.isTexture) s.dispose(); else { s.map.dispose(); s.normalMap?.dispose(); } });
      [groundMat, fieldMat, skyMat, groundTex, maskTex, fieldTex, envTarget, sun.shadow, renderer, ...flareExtras].forEach((o) => o.dispose());
    },
  };
}
