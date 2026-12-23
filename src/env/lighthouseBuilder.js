import * as THREE from 'three/webgpu';
import {
  abs,
  bumpMap,
  clamp,
  dot,
  float,
  mix,
  mx_fractal_noise_float,
  mx_noise_float,
  normalView,
  normalWorld,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  smoothstep,
  texture,
  time,
  uniform,
  uv,
  vec3,
} from 'three/tsl';

function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2(x, z, octaves = 4) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i += 1) {
    val += (noise2(x * freq, z * freq) * 2 - 1) * amp;
    freq *= 2.08;
    amp *= 0.48;
  }
  return val;
}

function smoothstepJS(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Analytic coastal headland + seabed height function shared with ocean.tsl.js.
 * Gives realistic submerged shoals for Beer-Lambert water absorption & surf foam,
 * while real 3D-scanned photogrammetry cliffs & reefs armor the entire visible coastline!
 */
export function islandHeightAt(x, z) {
  const rMain = Math.hypot(x, z);

  // Broad seabed shoal shelf rising smoothly from -22 m toward the island
  let h = -22 + 20.5 * Math.exp(-(rMain * rMain) / (38 * 38));

  // Core rocky headland plateau supporting lighthouse & keeper's cottage
  const rx = x * 0.94 + z * 0.22;
  const rz = -x * 0.22 + z * 1.1;
  const rEll = Math.hypot(rx, rz);
  const coastWarp = fbm2(x * 0.08 + 2.3, z * 0.08 - 1.9, 3) * 3.2;
  const cliffProfile = 1 - smoothstepJS(6.5, 18.2, Math.max(0, rEll + coastWarp));
  h += cliffProfile * 10.2;

  // Lower landing terrace toward the cove & jetty
  const rCove = Math.hypot(x - 10.5, z - 5.4);
  const coveShelf = 1 - smoothstepJS(2.8, 11.2, rCove);
  h += coveShelf * 4.2;

  // Submerged shoals under the two offshore photogrammetry sea stacks (drive white surf foam rings!)
  const rStack1 = Math.hypot(x + 28, z + 13);
  h += 17.2 * Math.exp(-(rStack1 * rStack1) / (8.4 * 8.4));

  const rStack2 = Math.hypot(x - 25, z + 20);
  h += 15.8 * Math.exp(-(rStack2 * rStack2) / (7.6 * 7.6));

  // Levelled foundation pads so lighthouse & cottage sit flush into stone
  const lhPad = 1 - smoothstepJS(4.2, 7.6, rMain);
  h = h * (1 - lhPad) + 8.0 * lhPad;

  const rCot = Math.hypot(x - 7.4, z - 2.2);
  const cotPad = 1 - smoothstepJS(3.4, 6.2, rCot);
  h = h * (1 - cotPad) + 5.6 * cotPad;

  return h;
}

export function getIslandStamps() {
  return {
    domes: [
      { x: -28, z: -13, r: 5.5 },
      { x: 25, z: -20, r: 4.8 },
      { x: -16, z: 10, r: 3.4 },
      { x: 16, z: -9, r: 3.4 },
      { x: -4, z: 16, r: 3.2 },
    ],
    boxes: [
      { x: 18.2, z: 11.0, yaw: 0.52, hx: 5.2, hz: 1.5 },
    ],
  };
}

/**
 * Photographic PBR coastal headland terrain material using preloaded Poly Haven dark_rock & cliff_side
 * textures (Albedo + OpenGL Normal + ARM Roughness/AO) with wet-shore darkening & upper highland moss!
 */
function createPhotographicTerrainMaterial(textures) {
  const mat = new THREE.MeshStandardNodeMaterial({
    map: textures.darkRock.diffuse,
    normalMap: textures.darkRock.normal,
    normalScale: new THREE.Vector2(1.75, 1.75),
    roughnessMap: textures.darkRock.arm,
    aoMap: textures.darkRock.arm,
    aoMapIntensity: 0.9,
    metalness: 0.05,
    roughness: 0.92,
  });

  // Tri-planar-like world-space UV sampling so steep cliffs never stretch textures!
  const uvTop = positionWorld.xz.mul(0.085);
  const uvSideX = positionWorld.zy.mul(0.095);
  const uvSideZ = positionWorld.xy.mul(0.095);

  const blend = abs(normalWorld);
  const wSum = blend.x.add(blend.y).add(blend.z).max(0.001);
  const wX = blend.x.div(wSum);
  const wY = blend.y.div(wSum);
  const wZ = blend.z.div(wSum);

  const darkCol = texture(textures.darkRock.diffuse, uvTop).rgb;
  const cliffX = texture(textures.cliffSide.diffuse, uvSideX).rgb;
  const cliffZ = texture(textures.cliffSide.diffuse, uvSideZ).rgb;
  const cliffCol = cliffX.mul(wX).add(cliffZ.mul(wZ)).div(wX.add(wZ).max(0.001));

  const slopeCliff = float(1.0).sub(smoothstep(float(0.55), float(0.84), normalWorld.y));
  const rockAlbedo = mix(darkCol, cliffCol.mul(0.76), slopeCliff).mul(0.72);

  // Wet tidal splash zone below +1.85 m -> darkened wet coastal stone with glossy specular
  const nBroad = mx_fractal_noise_float(positionWorld.mul(0.09), 3, 2.0, 0.5);
  const wetMask = float(1.0).sub(smoothstep(float(0.25), float(2.0), positionWorld.y.add(nBroad.mul(0.35))));

  // Subtle Nordic coastal moss only on flat high plateau terraces
  const mossMask = smoothstep(float(0.78), float(0.93), normalWorld.y)
    .mul(smoothstep(float(4.4), float(6.2), positionWorld.y.add(nBroad.mul(0.6))))
    .mul(float(1.0).sub(wetMask));
  const mossTint = mix(vec3(0.09, 0.14, 0.10), vec3(0.16, 0.21, 0.12), nBroad.mul(0.5).add(0.5));

  const armRough = texture(textures.darkRock.arm, uvTop).g;
  mat.colorNode = mix(mix(rockAlbedo, mossTint, mossMask.mul(0.78)), rockAlbedo.mul(0.38), wetMask);
  mat.roughnessNode = mix(clamp(armRough.mul(1.05), 0.35, 0.96), float(0.18), wetMask);

  return mat;
}

/**
 * Clones a normalized photogrammetry rock model (sharing GPU geometries & textures for fast rendering!).
 * Only tall hero cliffs/sea-stacks enable shadow casting or sea reflection to maintain high WebGPU FPS.
 */
function placeScanAsset(template, { pos, rot = [0, 0, 0], scale = [1, 1, 1], seaLayer, reflect = false, castShadow = true }) {
  const clone = template.clone(true);
  clone.position.set(...pos);
  clone.rotation.set(...rot);
  if (typeof scale === 'number') {
    clone.scale.setScalar(scale);
  } else {
    clone.scale.set(...scale);
  }
  clone.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = castShadow;
      o.receiveShadow = true;
    }
    if (reflect) o.layers.enable(seaLayer);
  });
  return clone;
}

/**
 * Builds the entire coastal rockwork out of REAL 3D photogrammetry-scanned CC0 Poly Haven cliff & reef assets!
 * Uses InstancedMesh for repeated boulders + smart reflection whitelisting for silky-smooth WebGPU FPS.
 */
function buildPhotogrammetryHeadland(assets, seaLayer) {
  const rockGroup = new THREE.Group();
  rockGroup.name = 'photogrammetry-coastal-rocks';

  const { coastalCliff, coastRocks, boulder } = assets.models;
  const cliffSize = coastalCliff.userData.size;
  const reefSize = coastRocks.userData.size;
  const bSize = boulder.userData.size;

  // 1. Real scanned coastal reef shelf wrapping the island shoreline at sea level (receiveShadow only, off mirror pass)
  const reefScaleXZ = 38 / Math.max(reefSize.x, reefSize.z);
  const reefScaleY = 4.6 / Math.max(1.0, reefSize.y);
  rockGroup.add(
    placeScanAsset(coastRocks, {
      pos: [-1.5, -1.35, 0.5],
      rot: [0, 0.45, 0],
      scale: [reefScaleXZ, reefScaleY, reefScaleXZ * 1.08],
      seaLayer,
      reflect: false,
      castShadow: false,
    }),
  );
  rockGroup.add(
    placeScanAsset(coastRocks, {
      pos: [1.5, -1.65, -1.0],
      rot: [0, 2.55, 0],
      scale: [reefScaleXZ * 0.94, reefScaleY * 0.92, reefScaleXZ * 0.98],
      seaLayer,
      reflect: false,
      castShadow: false,
    }),
  );

  // 2. Real photogrammetry coastal cliffs armoring the headland escarpments around the island
  const cliffScaleW = 27 / Math.max(1, cliffSize.x);
  const cliffScaleH = 8.4 / Math.max(1, cliffSize.y);
  const cliffScaleD = 11.5 / Math.max(1, cliffSize.z);

  const cliffWalls = [
    { pos: [-7.5, -0.9, 9.2], rot: [0, -0.58, 0], scale: [cliffScaleW * 0.95, cliffScaleH * 0.96, cliffScaleD * 1.05] },
    { pos: [6.8, -1.2, 9.6], rot: [0, 0.46, 0], scale: [cliffScaleW * 0.72, cliffScaleH * 0.74, cliffScaleD * 0.92] },
    { pos: [-11.8, -0.8, -3.5], rot: [0, -1.85, 0], scale: [cliffScaleW * 0.92, cliffScaleH * 1.02, cliffScaleD * 1.08] },
    { pos: [1.2, -0.8, -11.5], rot: [0, 3.05, 0], scale: [cliffScaleW * 0.98, cliffScaleH * 1.04, cliffScaleD * 1.08] },
    { pos: [12.4, -1.1, -3.8], rot: [0, 1.48, 0], scale: [cliffScaleW * 0.85, cliffScaleH * 0.84, cliffScaleD * 0.96] },
  ];
  for (const cw of cliffWalls) {
    rockGroup.add(placeScanAsset(coastalCliff, { ...cw, seaLayer, reflect: false, castShadow: true }));
  }

  // 3. Instanced real 360° photogrammetry boulders (1 GPU draw call for all 14 boulders!)
  const bUnit = 1 / Math.max(0.5, bSize.y);
  const boulderSpecs = [
    // West Photogrammetry Sea Stack (-28, -13)
    { pos: [-28.0, -2.2, -13.0], rot: [0.08, 0.6, -0.05], scale: [bUnit * 9.5, bUnit * 10.6, bUnit * 8.2] },
    { pos: [-25.2, -2.5, -10.8], rot: [-0.05, 2.3, 0.08], scale: [bUnit * 6.4, bUnit * 6.8, bUnit * 5.8] },
    { pos: [-31.0, -2.4, -15.4], rot: [0.1, 4.1, -0.06], scale: [bUnit * 5.6, bUnit * 5.9, bUnit * 6.2] },

    // East Photogrammetry Sea Stack (25, -20)
    { pos: [25.0, -2.0, -20.0], rot: [-0.06, 1.9, 0.06], scale: [bUnit * 8.2, bUnit * 9.2, bUnit * 7.2] },
    { pos: [27.4, -2.4, -18.2], rot: [0.07, 4.7, -0.04], scale: [bUnit * 5.2, bUnit * 5.6, bUnit * 4.8] },

    // Foreground wave-washed reef boulders
    { pos: [-16.2, -2.0, 10.4], rot: [0.04, 1.2, -0.06], scale: [bUnit * 5.6, bUnit * 5.2, bUnit * 4.8] },
    { pos: [-13.5, -1.8, 13.0], rot: [-0.05, 3.6, 0.04], scale: [bUnit * 4.0, bUnit * 3.8, bUnit * 4.4] },
    { pos: [-4.2, -2.2, 16.2], rot: [0.06, 2.8, -0.05], scale: [bUnit * 5.2, bUnit * 4.4, bUnit * 4.5] },
    { pos: [16.4, -2.1, -8.8], rot: [-0.04, 0.8, 0.06], scale: [bUnit * 5.4, bUnit * 5.2, bUnit * 4.9] },

    // Natural rock shoulders buttressing the cove & jetty landfall
    { pos: [11.6, -0.6, 10.2], rot: [0.05, 2.1, -0.04], scale: [bUnit * 3.8, bUnit * 3.2, bUnit * 3.6] },
    { pos: [15.4, -1.2, 5.2], rot: [-0.04, 4.5, 0.05], scale: [bUnit * 4.2, bUnit * 3.6, bUnit * 3.8] },
    { pos: [-8.4, 2.4, 5.6], rot: [0.08, 1.4, -0.06], scale: [bUnit * 5.2, bUnit * 4.6, bUnit * 4.4] },
    { pos: [3.2, 2.8, 8.2], rot: [-0.05, 3.9, 0.04], scale: [bUnit * 4.6, bUnit * 3.8, bUnit * 4.0] },
    { pos: [-9.2, 1.8, -6.4], rot: [0.06, 5.1, -0.05], scale: [bUnit * 5.6, bUnit * 5.0, bUnit * 4.8] },
  ];

  // Extract normalized mesh & matrix from boulder_01 template to pack into one InstancedMesh
  let boulderMesh = null;
  boulder.updateMatrixWorld(true);
  boulder.traverse((o) => {
    if (o.isMesh && !boulderMesh) boulderMesh = o;
  });

  if (boulderMesh) {
    const baseMat = boulderMesh.matrixWorld.clone();
    const inst = new THREE.InstancedMesh(boulderMesh.geometry, boulderMesh.material, boulderSpecs.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const mat4 = new THREE.Matrix4();
    boulderSpecs.forEach((b, idx) => {
      dummy.position.set(...b.pos);
      dummy.rotation.set(...b.rot);
      dummy.scale.set(...b.scale);
      dummy.updateMatrix();
      mat4.multiplyMatrices(dummy.matrix, baseMat);
      inst.setMatrixAt(idx, mat4);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    rockGroup.add(inst);
  } else {
    for (const b of boulderSpecs) {
      rockGroup.add(placeScanAsset(boulder, { ...b, seaLayer, reflect: false }));
    }
  }

  return rockGroup;
}

function createLighthousePaintMaterial() {
  const yLocal = positionLocal.y;
  const nWeather = mx_fractal_noise_float(positionWorld.mul(0.58), 4, 2.0, 0.5);
  const streaks = mx_noise_float(vec3(positionWorld.x.mul(1.8), positionWorld.y.mul(0.22), positionWorld.z.mul(1.8)));

  const b1 = smoothstep(float(2.8), float(2.88), yLocal).mul(float(1.0).sub(smoothstep(float(6.2), float(6.28), yLocal)));
  const b2 = smoothstep(float(9.6), float(9.68), yLocal).mul(float(1.0).sub(smoothstep(float(13.0), float(13.08), yLocal)));
  const redBand = clamp(b1.add(b2), 0.0, 1.0);

  const whitePaint = vec3(0.84, 0.82, 0.77).mul(nWeather.mul(0.06).add(0.97));
  const redPaint = vec3(0.64, 0.13, 0.11).mul(nWeather.mul(0.08).add(0.96));
  const basePaint = mix(whitePaint, redPaint, redBand);

  const baseGrime = float(1.0).sub(smoothstep(float(0.0), float(2.2), yLocal)).mul(0.32);
  const streakMask = smoothstep(float(0.25), float(0.85), streaks).mul(0.11);
  const finalColor = mix(basePaint, vec3(0.18, 0.20, 0.21), clamp(baseGrime.add(streakMask), 0.0, 0.45));

  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.02,
    clearcoat: 0.12,
    clearcoatRoughness: 0.65,
  });
  mat.colorNode = finalColor;
  mat.roughnessNode = clamp(float(0.56).add(nWeather.mul(0.12)).add(baseGrime.mul(0.25)), 0.35, 0.92);
  mat.normalNode = bumpMap(nWeather, float(0.25));
  return mat;
}

function createPatinaCopperMaterial() {
  const n = mx_fractal_noise_float(positionWorld.mul(1.1), 4, 2.0, 0.5);
  const patinaMask = smoothstep(float(-0.2), float(0.45), n);
  const darkCopper = vec3(0.22, 0.15, 0.11);
  const verdigris = vec3(0.16, 0.42, 0.36);

  const mat = new THREE.MeshStandardNodeMaterial();
  mat.colorNode = mix(darkCopper, verdigris, patinaMask);
  mat.metalnessNode = mix(float(0.86), float(0.38), patinaMask);
  mat.roughnessNode = mix(float(0.34), float(0.66), patinaMask);
  return mat;
}

function createCastIronMaterial() {
  const n = mx_fractal_noise_float(positionWorld.mul(1.8), 3, 2.1, 0.5);
  const rust = smoothstep(float(0.28), float(0.75), n);
  const mat = new THREE.MeshStandardNodeMaterial();
  mat.colorNode = mix(vec3(0.11, 0.12, 0.14), vec3(0.28, 0.14, 0.09), rust.mul(0.55));
  mat.metalnessNode = mix(float(0.82), float(0.35), rust);
  mat.roughnessNode = mix(float(0.46), float(0.78), rust);
  return mat;
}

function createVolumetricBeamMaterial() {
  const uOpacity = uniform(float(0.32));
  const uColor = uniform(new THREE.Color('#ffdf9e'));

  const axial = pow(clamp(uv().y, 0.0, 1.0), 2.35);
  const originSoft = smoothstep(float(1.0), float(0.955), uv().y);
  const ndv = abs(dot(normalize(normalView), vec3(0.0, 0.0, 1.0)));
  const edgeSoft = pow(ndv, 3.4);
  const mist = mx_noise_float(positionWorld.mul(0.09).add(vec3(time.mul(0.16), 0.0, time.mul(-0.1)))).mul(0.18).add(0.88);

  const alpha = axial.mul(originSoft).mul(edgeSoft).mul(mist).mul(uOpacity);

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
  mat.colorNode = uColor.mul(float(1.8));
  mat.opacityNode = clamp(alpha, 0.0, 0.52);
  mat.userData.uniforms = { uOpacity, uColor };
  return mat;
}

function buildIslandTerrain(mat) {
  const size = 94;
  const segs = 160;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const edge = Math.max(Math.abs(x), Math.abs(z)) / (size * 0.5);
    const edgeDrop = smoothstepJS(0.78, 1.0, edge) * 16;
    pos.setY(i, islandHeightAt(x, z) - edgeDrop);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

function buildLighthouseAssembly(seaLayer) {
  const root = new THREE.Group();
  root.position.set(0, 7.6, 0);

  const stoneMat = new THREE.MeshStandardNodeMaterial({ color: 0x3b4048, roughness: 0.88, metalness: 0.04 });
  const paintMat = createLighthousePaintMaterial();
  const ironMat = createCastIronMaterial();
  const copperMat = createPatinaCopperMaterial();
  const warmWindowMat = new THREE.MeshStandardNodeMaterial({
    color: 0xffd28a,
    emissive: new THREE.Color('#ff9d3b'),
    emissiveIntensity: 3.0,
    roughness: 0.25,
  });

  const apron = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.6, 1.8, 16), stoneMat);
  apron.position.y = -0.35;
  apron.receiveShadow = true;
  apron.castShadow = true;
  root.add(apron);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.65, 3.4, 8), stoneMat);
  plinth.position.y = -0.5;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  root.add(plinth);

  const plinthCap = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 3.22, 0.35, 8), stoneMat);
  plinthCap.position.y = 1.32;
  plinthCap.castShadow = true;
  root.add(plinthCap);

  const towerProfile = [
    [2.65, 0.0],
    [2.58, 1.8],
    [2.26, 8.5],
    [1.82, 15.2],
    [1.76, 16.0],
    [2.12, 16.7],
    [2.38, 17.15],
    [2.38, 17.5],
    [1.62, 17.5],
  ].map(([r, y]) => new THREE.Vector2(r, y));

  const tower = new THREE.Mesh(new THREE.LatheGeometry(towerProfile, 36), paintMat);
  tower.position.y = 1.2;
  tower.castShadow = true;
  tower.receiveShadow = true;
  root.add(tower);

  const entryGroup = new THREE.Group();
  entryGroup.rotation.y = 0.35;
  const entryFrame = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.35, 0.72), stoneMat);
  entryFrame.position.set(2.42, 2.35, 0);
  entryFrame.castShadow = true;
  entryGroup.add(entryFrame);

  const doorMat = new THREE.MeshStandardNodeMaterial({ color: 0x2f1d14, roughness: 0.82 });
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.95, 0.92), doorMat);
  door.position.set(2.74, 2.2, 0);
  entryGroup.add(door);

  const sconceMat = new THREE.MeshBasicNodeMaterial({ color: 0xffc675 });
  const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), sconceMat);
  sconce.position.set(2.9, 3.25, 0);
  entryGroup.add(sconce);
  root.add(entryGroup);

  const winHeights = [5.4, 9.8, 13.8];
  const winAngles = [0.65, 2.45, -1.1];
  for (let i = 0; i < winHeights.length; i += 1) {
    const wy = winHeights[i];
    const rAtY = THREE.MathUtils.lerp(2.6, 1.82, wy / 16.0);
    const wg = new THREE.Group();
    wg.rotation.y = winAngles[i];
    wg.position.y = wy;

    const reveal = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.15, 0.74), stoneMat);
    reveal.position.x = rAtY - 0.04;
    wg.add(reveal);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.86), stoneMat);
    sill.position.set(rAtY + 0.04, -0.58, 0);
    wg.add(sill);

    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.92), warmWindowMat);
    pane.rotation.y = Math.PI / 2;
    pane.position.x = rAtY + 0.13;
    wg.add(pane);
    root.add(wg);
  }

  const galleryY = 18.7;
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.58, 2.52, 0.18, 36), ironMat);
  deck.position.y = galleryY;
  deck.castShadow = true;
  root.add(deck);

  const bracketCount = 16;
  const brackets = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.65, 0.14), stoneMat, bracketCount);
  const bm = new THREE.Object3D();
  for (let i = 0; i < bracketCount; i += 1) {
    const a = (i / bracketCount) * Math.PI * 2;
    bm.position.set(Math.cos(a) * 2.08, galleryY - 0.36, Math.sin(a) * 2.08);
    bm.rotation.set(0, -a, -0.32);
    bm.updateMatrix();
    brackets.setMatrixAt(i, bm.matrix);
  }
  brackets.instanceMatrix.needsUpdate = true;
  root.add(brackets);

  const postCount = 24;
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.032, 0.036, 1.1, 8), ironMat, postCount);
  for (let i = 0; i < postCount; i += 1) {
    const a = (i / postCount) * Math.PI * 2;
    bm.position.set(Math.cos(a) * 2.46, galleryY + 0.58, Math.sin(a) * 2.46);
    bm.rotation.set(0, 0, 0);
    bm.updateMatrix();
    posts.setMatrixAt(i, bm.matrix);
  }
  posts.instanceMatrix.needsUpdate = true;
  root.add(posts);

  for (const ry of [galleryY + 0.56, galleryY + 1.12]) {
    const rail = new THREE.Mesh(new THREE.TorusGeometry(2.46, 0.035, 10, 48), ironMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = ry;
    root.add(rail);
  }

  const murette = new THREE.Mesh(new THREE.CylinderGeometry(1.56, 1.62, 1.05, 24), ironMat);
  murette.position.y = galleryY + 0.6;
  root.add(murette);

  const lanternCenterY = galleryY + 2.35;
  const lanternGlassMat = new THREE.MeshPhysicalNodeMaterial({
    color: 0xd8eef5,
    metalness: 0.0,
    roughness: 0.09,
    transmission: 0.85,
    ior: 1.5,
    thickness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.42,
  });
  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 2.45, 24, 1, true), lanternGlassMat);
  lanternGlass.position.y = lanternCenterY;
  root.add(lanternGlass);

  const mullionCount = 12;
  const mullions = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 2.52, 0.08), ironMat, mullionCount);
  for (let i = 0; i < mullionCount; i += 1) {
    const a = (i / mullionCount) * Math.PI * 2;
    bm.position.set(Math.cos(a) * 1.51, lanternCenterY, Math.sin(a) * 1.51);
    bm.rotation.set(0, -a, 0);
    bm.updateMatrix();
    mullions.setMatrixAt(i, bm.matrix);
  }
  mullions.instanceMatrix.needsUpdate = true;
  root.add(mullions);

  const corniceRing = new THREE.Mesh(new THREE.CylinderGeometry(1.66, 1.56, 0.24, 24), ironMat);
  corniceRing.position.y = galleryY + 3.68;
  root.add(corniceRing);

  const domeProfile = [
    [1.60, 0.0],
    [1.56, 0.42],
    [1.34, 0.96],
    [0.92, 1.45],
    [0.42, 1.78],
    [0.14, 1.96],
    [0.08, 2.15],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const cupola = new THREE.Mesh(new THREE.LatheGeometry(domeProfile, 24), copperMat);
  cupola.position.y = galleryY + 3.78;
  cupola.castShadow = true;
  root.add(cupola);

  const ventBall = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), copperMat);
  ventBall.position.y = galleryY + 6.02;
  root.add(ventBall);

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.045, 1.25, 8), ironMat);
  finial.position.y = galleryY + 6.82;
  root.add(finial);

  const beaconRig = new THREE.Group();
  beaconRig.position.y = lanternCenterY;
  root.add(beaconRig);

  const brassMat = new THREE.MeshStandardNodeMaterial({ color: 0xc89a45, metalness: 0.9, roughness: 0.26 });
  const lensFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 1.55, 12, 1, true), brassMat);
  beaconRig.add(lensFrame);

  const coreLampMat = new THREE.MeshBasicNodeMaterial({
    color: new THREE.Color('#fff1cc').multiplyScalar(4.4),
  });
  const coreLamp = new THREE.Mesh(new THREE.SphereGeometry(0.58, 18, 14), coreLampMat);
  beaconRig.add(coreLamp);

  const lanternPoint = new THREE.PointLight(0xffcb78, 180, 22, 2);
  lanternPoint.layers.enable(seaLayer);
  beaconRig.add(lanternPoint);

  const beamMat = createVolumetricBeamMaterial();
  const beamGeo = new THREE.CylinderGeometry(0.32, 4.4, 66, 28, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  beamGeo.translate(0, 0, 33);

  const beamA = new THREE.Mesh(beamGeo, beamMat);
  beamA.position.z = 0.72;
  beamA.rotation.x = 0.07;
  beamA.renderOrder = 10;
  beaconRig.add(beamA);

  const beamB = new THREE.Mesh(beamGeo, beamMat);
  beamB.rotation.y = Math.PI;
  beamB.rotation.x = -0.07;
  beamB.position.z = -0.72;
  beamB.renderOrder = 10;
  beaconRig.add(beamB);

  const spotA = new THREE.SpotLight(0xffd796, 2600, 185, 0.22, 0.72, 1.5);
  spotA.position.set(0, 0, 1.0);
  const targetA = new THREE.Object3D();
  targetA.position.set(0, -16, 98);
  beaconRig.add(spotA, targetA);
  spotA.target = targetA;

  const spotB = new THREE.SpotLight(0xffd796, 2600, 185, 0.22, 0.72, 1.5);
  spotB.position.set(0, 0, -1.0);
  const targetB = new THREE.Object3D();
  targetB.position.set(0, -16, -98);
  beaconRig.add(spotB, targetB);
  spotB.target = targetB;

  root.traverse((obj) => {
    if (obj !== beamA && obj !== beamB) {
      obj.layers.enable(seaLayer);
    }
  });

  return {
    root,
    beaconRig,
    beamMat,
    spots: [spotA, spotB],
    lanternPoint,
  };
}

function buildKeeperCottage(seaLayer) {
  const cottage = new THREE.Group();
  cottage.position.set(7.4, 5.5, 2.2);
  cottage.rotation.y = -0.32;

  const stoneMat = new THREE.MeshStandardNodeMaterial({ color: 0x454b54, roughness: 0.88 });
  const wallMat = new THREE.MeshStandardNodeMaterial({ color: 0xd9d4c9, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardNodeMaterial({ color: 0x242b36, roughness: 0.7, metalness: 0.12 });
  const glowMat = new THREE.MeshStandardNodeMaterial({
    color: 0xffd79a,
    emissive: new THREE.Color('#ff9b3d'),
    emissiveIntensity: 2.0,
    roughness: 0.25,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.8, 4.1), stoneMat);
  base.position.y = -0.8;
  base.castShadow = true;
  base.receiveShadow = true;
  cottage.add(base);

  const walls = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.65, 3.8), wallMat);
  walls.position.y = 1.55;
  walls.castShadow = true;
  walls.receiveShadow = true;
  cottage.add(walls);

  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.25, 0);
  roofShape.lineTo(0, 1.55);
  roofShape.lineTo(2.25, 0);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 5.7, bevelEnabled: false });
  roofGeo.rotateY(Math.PI / 2);
  roofGeo.translate(-2.85, 2.82, 0);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.castShadow = true;
  cottage.add(roof);

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.1, 0.68), stoneMat);
  chimney.position.set(-1.55, 4.1, -0.55);
  chimney.castShadow = true;
  cottage.add(chimney);

  const winPositions = [
    [-1.25, 1.65, 1.92, 0],
    [1.15, 1.65, 1.92, 0],
    [2.62, 1.65, 0.0, Math.PI / 2],
  ];
  for (const [wx, wy, wz, rotY] of winPositions) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.05, 0.14), roofMat);
    frame.position.set(wx, wy, wz);
    frame.rotation.y = rotY;
    cottage.add(frame);

    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.86), glowMat);
    glass.position.set(wx + Math.sin(rotY) * 0.08, wy, wz + Math.cos(rotY) * 0.08);
    glass.rotation.y = rotY;
    cottage.add(glass);
  }

  const warmSpill = new THREE.PointLight(0xffa64d, 18, 12, 2);
  warmSpill.position.set(0.5, 1.8, 3.2);
  cottage.add(warmSpill);

  cottage.traverse((o) => {
    if (o !== warmSpill) o.layers.enable(seaLayer);
  });
  return cottage;
}

function buildPierAndBoat(seaLayer) {
  const pierGroup = new THREE.Group();
  const woodMat = new THREE.MeshStandardNodeMaterial({ color: 0x453528, roughness: 0.88 });
  const ironMat = createCastIronMaterial();

  const start = new THREE.Vector3(13.2, 1.35, 8.0);
  const end = new THREE.Vector3(23.0, 1.35, 13.6);
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = dir.length();
  const yaw = Math.atan2(dir.x, dir.z);

  const deckRoot = new THREE.Group();
  deckRoot.position.copy(start);
  deckRoot.rotation.y = yaw;
  pierGroup.add(deckRoot);

  for (const sx of [-0.95, 0.95]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, len), woodMat);
    beam.position.set(sx, -0.14, len * 0.5);
    deckRoot.add(beam);
  }

  const plankCount = 26;
  const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(2.35, 0.08, 0.34), woodMat, plankCount);
  planks.castShadow = true;
  planks.receiveShadow = true;
  const dm = new THREE.Object3D();
  for (let i = 0; i < plankCount; i += 1) {
    dm.position.set(0, 0, (i + 0.5) * (len / plankCount));
    dm.rotation.set(0, (hash2(i, 7) - 0.5) * 0.02, 0);
    dm.updateMatrix();
    planks.setMatrixAt(i, dm.matrix);
  }
  planks.instanceMatrix.needsUpdate = true;
  deckRoot.add(planks);

  const pilingPairs = 5;
  const pilings = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.16, 7.5, 10), woodMat, pilingPairs * 2);
  let pIdx = 0;
  for (let i = 0; i < pilingPairs; i += 1) {
    const pz = 1.2 + (i / (pilingPairs - 1)) * (len - 1.8);
    for (const sx of [-1.05, 1.05]) {
      dm.position.set(sx, -2.9, pz);
      dm.rotation.set(0, 0, 0);
      dm.updateMatrix();
      pilings.setMatrixAt(pIdx++, dm.matrix);
    }
  }
  pilings.instanceMatrix.needsUpdate = true;
  deckRoot.add(pilings);

  const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.7, 8), ironMat);
  lampPost.position.set(-1.02, 1.35, len - 0.5);
  deckRoot.add(lampPost);

  const lampBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 8),
    new THREE.MeshBasicNodeMaterial({ color: new THREE.Color('#ffbe6b').multiplyScalar(2.4) }),
  );
  lampBulb.position.set(-1.02, 2.75, len - 0.5);
  deckRoot.add(lampBulb);

  const pierLight = new THREE.PointLight(0xffad55, 50, 15, 2);
  pierLight.position.set(-1.02, 2.75, len - 0.5);
  deckRoot.add(pierLight);

  pierGroup.traverse((o) => o.layers.enable(seaLayer));

  const boat = new THREE.Group();
  const hullMat = new THREE.MeshStandardNodeMaterial({ color: 0x6b3a24, roughness: 0.72 });
  const trimMat = new THREE.MeshStandardNodeMaterial({ color: 0xcfc7b8, roughness: 0.65 });

  const hullGeo = new THREE.CylinderGeometry(0.85, 0.55, 3.6, 16, 1, false, 0, Math.PI);
  hullGeo.rotateZ(Math.PI / 2);
  hullGeo.rotateY(Math.PI / 2);
  hullGeo.scale(1.0, 0.68, 1.0);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0.24;
  hull.castShadow = true;
  boat.add(hull);

  for (const bz of [-0.65, 0.2, 0.95]) {
    const thwart = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.06, 0.28), trimMat);
    thwart.position.set(0, 0.28, bz);
    boat.add(thwart);
  }
  boat.position.set(24.8, 0, 10.6);
  boat.rotation.y = -0.85;
  boat.traverse((o) => o.layers.enable(seaLayer));

  return { pierGroup, boat };
}

export function buildIslandAndLighthouse({ assets, seaLayer = 4 }) {
  const root = new THREE.Group();

  const terrainMat = createPhotographicTerrainMaterial(assets.textures);
  const terrainMesh = buildIslandTerrain(terrainMat);
  root.add(terrainMesh);

  const scannedRocks = buildPhotogrammetryHeadland(assets, seaLayer);
  root.add(scannedRocks);

  const lighthouse = buildLighthouseAssembly(seaLayer);
  root.add(lighthouse.root);

  const cottage = buildKeeperCottage(seaLayer);
  root.add(cottage);

  const { pierGroup, boat } = buildPierAndBoat(seaLayer);
  root.add(pierGroup, boat);

  return {
    root,
    lighthouse,
    boat,
  };
}
