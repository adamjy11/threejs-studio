import * as THREE from 'three/webgpu';
import {
  abs,
  cameraPosition,
  clamp,
  cos,
  dot,
  float,
  length,
  mix,
  mx_fractal_noise_float,
  mx_noise_float,
  normalLocal,
  normalWorld,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep,
  time,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';

export const MOOD_PALETTES = {
  aurora: {
    id: 'aurora',
    label: '极光蓝紫',
    bg: '#070912',
    fog: '#070912',
    base: '#172347',
    accent: '#4f7cff',
    rim: '#b678ff',
    glow: '#5ce1e6',
    floor: '#0b1020',
  },
  ember: {
    id: 'ember',
    label: '琥珀暮光',
    bg: '#0e0807',
    fog: '#0e0807',
    base: '#2e1612',
    accent: '#ff6b3d',
    rim: '#ffbe6b',
    glow: '#ff8a4c',
    floor: '#150c0a',
  },
  jade: {
    id: 'jade',
    label: '翡翠深海',
    bg: '#050d0e',
    fog: '#050d0e',
    base: '#0e2c2e',
    accent: '#1fd6a8',
    rim: '#73f5d4',
    glow: '#38bdf8',
    floor: '#081517',
  },
};

export function createIridescentMetalMaterial({
  baseColor = '#172347',
  accentColor = '#4f7cff',
  rimColor = '#b678ff',
  roughness = 0.2,
  noiseScale = 0.72,
  glowStrength = 1.15,
} = {}) {
  const uBase = uniform(new THREE.Color(baseColor));
  const uAccent = uniform(new THREE.Color(accentColor));
  const uRim = uniform(new THREE.Color(rimColor));
  const uGlow = uniform(float(glowStrength));
  const uSpeed = uniform(float(1.0));

  const t = time.mul(uSpeed);
  const flowPos = positionWorld.mul(noiseScale).add(vec3(t.mul(0.18), t.mul(0.24), t.mul(-0.14)));
  const n = mx_fractal_noise_float(flowPos);
  const band = smoothstep(float(-0.35), float(0.55), n);

  const viewDir = normalize(cameraPosition.sub(positionWorld));
  const fresnel = pow(clamp(float(1.0).sub(abs(dot(normalize(normalWorld), viewDir))), 0.0, 1.0), 2.8);

  const material = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.92,
    clearcoat: 0.75,
    clearcoatRoughness: 0.14,
    iridescence: 0.85,
    iridescenceIOR: 1.42,
  });

  material.colorNode = mix(uBase, uAccent, band.mul(0.85));
  material.roughnessNode = clamp(float(roughness).add(n.mul(0.08)), 0.06, 0.72);
  material.emissiveNode = mix(uAccent, uRim, fresnel)
    .mul(fresnel.mul(0.95).add(band.mul(0.25)))
    .mul(uGlow);

  material.userData.uniforms = { uBase, uAccent, uRim, uGlow, uSpeed };
  return material;
}

export function createSculptedGlassMaterial({
  tintColor = '#7ec8ff',
  roughness = 0.08,
  ior = 1.52,
  thickness = 1.4,
} = {}) {
  const uTint = uniform(new THREE.Color(tintColor));
  const micro = mx_noise_float(positionWorld.mul(2.5));

  const material = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.0,
    transmission: 0.92,
    ior,
    thickness,
    attenuationDistance: 2.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    iridescence: 0.55,
    iridescenceIOR: 1.35,
  });

  material.colorNode = mix(vec3(0.96, 0.98, 1.0), uTint, float(0.28));
  material.roughnessNode = clamp(float(roughness).add(micro.mul(0.025)), 0.02, 0.25);
  material.attenuationColor = new THREE.Color(tintColor);

  material.userData.uniforms = { uTint };
  return material;
}

export function createStudioFloorMaterial({
  baseColor = '#0b1020',
  gridColor = '#4f7cff',
  glowColor = '#5ce1e6',
} = {}) {
  const uBase = uniform(new THREE.Color(baseColor));
  const uGrid = uniform(new THREE.Color(gridColor));
  const uGlow = uniform(new THREE.Color(glowColor));
  const uSpeed = uniform(float(1.0));

  const dist = length(vec2(positionWorld.x, positionWorld.z));
  const fade = float(1.0).sub(smoothstep(float(4.0), float(15.5), dist));

  // Crisp hair-thin procedural grid lines via sin/cos
  const gx = smoothstep(float(0.991), float(0.9994), abs(cos(positionWorld.x.mul(Math.PI * 0.7))));
  const gz = smoothstep(float(0.991), float(0.9994), abs(cos(positionWorld.z.mul(Math.PI * 0.7))));
  const grid = clamp(gx.add(gz), 0.0, 1.0).mul(fade);

  // Subtle concentric radar ring
  const pulse = smoothstep(float(0.975), float(0.999), sin(dist.mul(0.85).sub(time.mul(uSpeed).mul(1.45)))).mul(fade);

  const material = new THREE.MeshStandardNodeMaterial({
    metalness: 0.18,
    roughness: 0.72,
    transparent: true,
    depthWrite: true,
  });

  material.colorNode = mix(uBase, uGrid, grid.mul(0.25));
  material.emissiveNode = uGrid.mul(grid.mul(0.45)).add(uGlow.mul(pulse.mul(0.42)));
  material.opacityNode = fade;

  material.userData.uniforms = { uBase, uGrid, uGlow, uSpeed };
  return material;
}

export function createWaveSurfaceMaterial({
  deepColor = '#0c1631',
  crestColor = '#4f7cff',
  glowColor = '#5ce1e6',
} = {}) {
  const uDeep = uniform(new THREE.Color(deepColor));
  const uCrest = uniform(new THREE.Color(crestColor));
  const uGlow = uniform(new THREE.Color(glowColor));
  const uSpeed = uniform(float(1.0));
  const uGlowStrength = uniform(float(1.0));
  const uPointer = uniform(new THREE.Vector2(0, 0));

  const t = time.mul(uSpeed);
  const p = positionLocal;

  // Dual directional swells + fractal detail + pointer ripple
  const swellA = sin(p.x.mul(0.42).add(t.mul(0.85))).mul(cos(p.z.mul(0.34).sub(t.mul(0.6)))).mul(0.58);
  const swellB = sin(p.x.mul(0.2).sub(p.z.mul(0.36)).add(t.mul(0.5))).mul(0.4);
  const detail = mx_fractal_noise_float(vec3(p.x.mul(0.24), t.mul(0.22), p.z.mul(0.24))).mul(0.5);

  const ptrDist = length(vec2(p.x.sub(uPointer.x), p.z.sub(uPointer.y)));
  const ripple = sin(ptrDist.mul(1.8).sub(t.mul(3.6)))
    .mul(float(1.0).sub(smoothstep(float(0.0), float(7.5), ptrDist)))
    .mul(0.35);

  const height = swellA.add(swellB).add(detail).add(ripple);
  const crestMask = smoothstep(float(-0.25), float(0.92), height);

  const edgeFade = float(1.0).sub(smoothstep(float(8.5), float(17.5), length(vec2(p.x, p.z))));
  const displacedPos = vec3(p.x, p.y.add(height.mul(edgeFade)), p.z);

  // Fine glowing topographic elevation contours
  const contour = smoothstep(float(0.968), float(0.997), abs(sin(height.mul(9.5)))).mul(edgeFade);

  const material = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.42,
    roughness: 0.34,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
    iridescence: 0.35,
    transparent: true,
    depthWrite: true,
  });

  material.positionNode = displacedPos;
  material.colorNode = mix(uDeep.mul(0.55), uCrest.mul(0.75), crestMask);
  material.emissiveNode = mix(uCrest, uGlow, crestMask)
    .mul(contour.mul(0.85).add(crestMask.mul(0.18)))
    .mul(edgeFade)
    .mul(uGlowStrength);
  material.opacityNode = edgeFade;
  material.normalNode = normalLocal;

  material.userData.uniforms = { uDeep, uCrest, uGlow, uSpeed, uGlowStrength, uPointer };
  return material;
}
