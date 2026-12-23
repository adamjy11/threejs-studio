import * as THREE from 'three/webgpu';
import {
  abs,
  clamp,
  cos,
  dot,
  exp,
  float,
  max,
  mix,
  mx_fractal_noise_float,
  mx_noise_float,
  normalView,
  normalize,
  positionLocal,
  pow,
  sin,
  smoothstep,
  time,
  uniform,
  uv,
  vec3,
} from 'three/tsl';

/**
 * Builds a smooth 3D serpentine ribbon mesh hanging vertically along a CatmullRom path.
 * UV.x = 0..1 along ribbon length, UV.y = 0 (bottom glowing hem) .. 1 (fading upper crown).
 */
function createRibbonGeometry(points, height, lengthSegments = 160, heightSegments = 16) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
  const cols = lengthSegments + 1;
  const rows = heightSegments + 1;
  const positions = new Float32Array(cols * rows * 3);
  const normals = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices = [];

  const pt = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();

  for (let i = 0; i < cols; i += 1) {
    const u = i / lengthSegments;
    curve.getPoint(u, pt);
    curve.getTangent(u, tangent).normalize();
    side.crossVectors(tangent, up).normalize();

    for (let j = 0; j < rows; j += 1) {
      const v = j / heightSegments;
      const idx = (i * rows + j);
      // Slight gentle outward flare as the curtain rises along geomagnetic field lines
      const flare = v * v * 14.0;
      positions[idx * 3] = pt.x + side.x * flare;
      positions[idx * 3 + 1] = pt.y + v * height;
      positions[idx * 3 + 2] = pt.z + side.z * flare;

      normals[idx * 3] = side.x;
      normals[idx * 3 + 1] = 0;
      normals[idx * 3 + 2] = side.z;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  for (let i = 0; i < lengthSegments; i += 1) {
    for (let j = 0; j < heightSegments; j += 1) {
      const a = i * rows + j;
      const b = (i + 1) * rows + j;
      const c = (i + 1) * rows + (j + 1);
      const d = i * rows + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

function createCurtainMaterial({ seed = 1.0, rayDensity = 42.0, gain = 1.0, uStrength, uSpeed }) {
  const uvNode = uv();
  const u = uvNode.x;
  const v = uvNode.y;
  const t = time.mul(uSpeed);

  // 3D billowing vertex sway along ribbon normal (stronger toward upper veil tips)
  const swayA = sin(u.mul(14.0).add(t.mul(0.42)).add(seed)).mul(11.0);
  const swayB = cos(u.mul(23.0).sub(t.mul(0.28)).add(seed * 2.1)).mul(5.5);
  const swayWeight = v.mul(0.75).add(0.25);
  const driftOffset = swayA.add(swayB).mul(swayWeight);

  // Use local normal direction for lateral ribbon undulation
  const displaced = positionLocal.add(
    vec3(
      sin(u.mul(9.0).add(t.mul(0.32)).add(seed)).mul(9.0).mul(swayWeight),
      cos(u.mul(7.0).sub(t.mul(0.22)).add(seed)).mul(4.5),
      driftOffset,
    ),
  );

  // Wavy dancing bottom hem (real aurora has a crisp, undulating lower luminous edge)
  const hemNoise = mx_noise_float(vec3(u.mul(7.5).add(t.mul(0.06)), seed * 3.1, t.mul(0.08))).mul(0.055);
  const hem = float(0.06).add(hemNoise);
  const vRel = max(v.sub(hem), float(0.0));

  const bottomEdge = smoothstep(hem.sub(0.015), hem.add(0.048), v);
  const topFade = exp(vRel.mul(-4.4)).mul(float(1.0).sub(smoothstep(float(0.76), float(1.0), v)));
  const endFade = smoothstep(float(0.0), float(0.14), u).mul(float(1.0).sub(smoothstep(float(0.86), float(1.0), u)));

  // High-frequency VERTICAL magnetic field-line rays (high U freq, very low V freq -> crisp vertical pillars!)
  const raySlow = mx_fractal_noise_float(
    vec3(u.mul(rayDensity * 0.45).add(t.mul(0.045)), v.mul(0.22).sub(t.mul(0.09)), seed * 5.7),
    3,
    2.1,
    0.55,
  ).mul(0.5).add(0.5);

  const raySharp = mx_noise_float(
    vec3(u.mul(rayDensity * 1.45).sub(t.mul(0.07)), v.mul(0.14).sub(t.mul(0.14)), seed * 11.3),
  ).mul(0.5).add(0.5);

  const rayNeedle = pow(clamp(raySharp.mul(0.65).add(raySlow.mul(0.55)), 0.0, 1.0), 1.65);
  const shimmer = sin(u.mul(rayDensity * 3.2).add(t.mul(1.1)).add(raySlow.mul(6.0))).mul(0.18).add(0.86);

  // Subtle ribbon cluster gaps so curtains breathe naturally across the stars
  const cluster = smoothstep(float(0.22), float(0.78), mx_noise_float(vec3(u.mul(6.2).add(t.mul(0.03)), seed, t.mul(0.05))).mul(0.5).add(0.5));

  // Soft grazing fade only at extreme knife-edge angles to prevent polygon aliasing, while keeping curved folds lush
  const ndv = abs(dot(normalize(normalView), vec3(0.0, 0.0, 1.0)));
  const foldBoost = smoothstep(float(0.02), float(0.22), ndv).mul(mix(float(1.55), float(0.72), ndv));

  // Physical altitude aurora emission spectrum:
  // ~95 km bottom fringe: faint rose-magenta nitrogen
  // ~105-160 km bright core: 557.7 nm luminous emerald green
  // ~160-220 km mid-upper: deep Arctic cyan-teal
  // ~220-300 km upper tips: 630 nm violet-magenta crown
  const colMagentaFringe = vec3(0.92, 0.24, 0.62);
  const colEmerald = vec3(0.10, 0.96, 0.56);
  const colCyan = vec3(0.06, 0.72, 0.94);
  const colViolet = vec3(0.52, 0.18, 0.88);

  const fringeMask = exp(vRel.mul(-28.0)).mul(0.32);
  const midMix = smoothstep(float(0.16), float(0.48), vRel);
  const topMix = smoothstep(float(0.38), float(0.82), vRel);

  let auroraHue = mix(colEmerald, colCyan, midMix);
  auroraHue = mix(auroraHue, colViolet, topMix);
  auroraHue = mix(auroraHue, colMagentaFringe, fringeMask);

  const intensity = bottomEdge
    .mul(topFade)
    .mul(endFade)
    .mul(rayNeedle.mul(1.25).add(0.16))
    .mul(shimmer)
    .mul(cluster.mul(0.78).add(0.22))
    .mul(foldBoost)
    .mul(float(gain))
    .mul(uStrength);

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });

  mat.positionNode = displaced;
  mat.colorNode = auroraHue.mul(float(1.15));
  mat.opacityNode = clamp(intensity, 0.0, 0.82);
  return mat;
}

export function createAuroraCurtains({ reflectionLayer = 4 } = {}) {
  const group = new THREE.Group();
  group.name = 'aurora-curtains';

  const uStrength = uniform(float(0.0));
  const uSpeed = uniform(float(1.0));

  // Four sweeping 3D serpentine paths arching across the northern/western sky behind the lighthouse
  const curtainConfigs = [
    {
      seed: 1.3,
      rayDensity: 46,
      height: 118,
      gain: 0.72,
      points: [
        new THREE.Vector3(-340, 62, 120),
        new THREE.Vector3(-260, 74, -85),
        new THREE.Vector3(-140, 68, -220),
        new THREE.Vector3(-25, 76, -185),
        new THREE.Vector3(85, 66, -275),
        new THREE.Vector3(235, 78, -195),
        new THREE.Vector3(345, 72, -55),
      ],
    },
    {
      seed: 4.7,
      rayDensity: 38,
      height: 145,
      gain: 0.56,
      points: [
        new THREE.Vector3(-420, 88, 20),
        new THREE.Vector3(-290, 96, -210),
        new THREE.Vector3(-115, 86, -345),
        new THREE.Vector3(35, 98, -310),
        new THREE.Vector3(175, 92, -370),
        new THREE.Vector3(365, 102, -230),
      ],
    },
    {
      seed: 8.2,
      rayDensity: 54,
      height: 98,
      gain: 0.48,
      points: [
        new THREE.Vector3(-240, 80, 210),
        new THREE.Vector3(-295, 72, 45),
        new THREE.Vector3(-210, 78, -135),
        new THREE.Vector3(-60, 70, -295),
        new THREE.Vector3(120, 76, -225),
      ],
    },
    {
      seed: 12.6,
      rayDensity: 32,
      height: 160,
      gain: 0.36,
      points: [
        new THREE.Vector3(-380, 118, -170),
        new THREE.Vector3(-165, 126, -420),
        new THREE.Vector3(60, 118, -450),
        new THREE.Vector3(280, 130, -340),
        new THREE.Vector3(440, 122, -120),
      ],
    },
  ];

  const meshes = [];
  for (const cfg of curtainConfigs) {
    const geo = createRibbonGeometry(cfg.points, cfg.height, 150, 14);
    const mat = createCurtainMaterial({
      seed: cfg.seed,
      rayDensity: cfg.rayDensity,
      gain: cfg.gain,
      uStrength,
      uSpeed,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2;
    mesh.frustumCulled = false;
    mesh.layers.enable(reflectionLayer);
    group.add(mesh);
    meshes.push(mesh);
  }

  return {
    group,
    setStrength(val) {
      uStrength.value = val;
      group.visible = val > 0.01;
    },
    setSpeed(val) {
      uSpeed.value = val;
    },
    update(camera) {
      // Subtle high-altitude sky parallax: gently follow camera horizontally at 0.35 scale so curtains feel miles away
      group.position.set(camera.position.x * 0.35, 0, camera.position.z * 0.35);
    },
    dispose() {
      for (const m of meshes) {
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
