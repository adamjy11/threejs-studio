import * as THREE from 'three/webgpu';
import {
  abs,
  clamp,
  dot,
  exp,
  float,
  floor,
  fract,
  length,
  max,
  mix,
  mx_fractal_noise_float,
  normalize,
  positionLocal,
  pow,
  sin,
  smoothstep,
  time,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';

export const SKY_ATMOSPHERES = {
  aurora: {
    id: 'aurora',
    label: '极光星夜',
    accent: '#22f592',
    sunAzimuth: -2.35,
    sunElevation: -0.24,
    zenith: '#020510',
    mid: '#051020',
    horizon: '#0a1e30',
    sunTint: '#8ab8ff',
    fogColor: '#071422',
    auroraStrength: 1.0,
    airglowStrength: 0.16,
    starStrength: 1.15,
    cloudStrength: 0.14,
    sunIntensity: 1.85,
    sunLightColor: '#9cd6ee',
    hemiSky: '#4195a8',
    hemiGround: '#0a1420',
    hemiIntensity: 0.88,
    beaconIntensity: 3200,
    beamOpacity: 0.38,
    exposure: 1.1,
    oceanPreset: 'Moonlit',
    oceanOverrides: {
      amplitude: 0.6,
      choppiness: 0.34,
      roughness: 0.085,
      rippleStrength: 0.42,
      rippleScale: 0.14,
      reflectivity: 0.62,
      specular: 2.0,
      absorb: 0.24,
      deep: '#020b15',
      shallow: '#09384a',
      foam: '#90bcc8',
      crestFoam: 0.55,
      shoreFoam: 2.4,
      floatFoam: 0.35,
    },
  },
  dusk: {
    id: 'dusk',
    label: '暮色金潮',
    accent: '#ff9452',
    sunAzimuth: -2.25,
    sunElevation: 0.062,
    zenith: '#0a1530',
    mid: '#382f5c',
    horizon: '#de784e',
    sunTint: '#ffb569',
    fogColor: '#463750',
    auroraStrength: 0.0,
    airglowStrength: 0.0,
    starStrength: 0.28,
    cloudStrength: 0.72,
    sunIntensity: 3.3,
    sunLightColor: '#ff9f5e',
    hemiSky: '#8290c0',
    hemiGround: '#181e2c',
    hemiIntensity: 0.72,
    beaconIntensity: 1800,
    beamOpacity: 0.22,
    exposure: 1.02,
    oceanPreset: 'Golden hour',
    oceanOverrides: {
      amplitude: 0.66,
      choppiness: 0.36,
      roughness: 0.095,
      rippleStrength: 0.4,
      rippleScale: 0.13,
      reflectivity: 0.58,
      specular: 2.25,
      absorb: 0.22,
      deep: '#051520',
      shallow: '#164e5a',
      foam: '#d6c6bf',
      crestFoam: 0.55,
      shoreFoam: 2.5,
      floatFoam: 0.35,
    },
  },
  bluehour: {
    id: 'bluehour',
    label: '蓝调微光',
    accent: '#7c9aff',
    sunAzimuth: -2.2,
    sunElevation: -0.028,
    zenith: '#050e24',
    mid: '#162952',
    horizon: '#8a586f',
    sunTint: '#ff8e6e',
    fogColor: '#19253f',
    auroraStrength: 0.42,
    airglowStrength: 0.08,
    starStrength: 0.75,
    cloudStrength: 0.42,
    sunIntensity: 1.45,
    sunLightColor: '#b5a8e6',
    hemiSky: '#4b70b0',
    hemiGround: '#0a111e',
    hemiIntensity: 0.62,
    beaconIntensity: 2600,
    beamOpacity: 0.3,
    exposure: 1.06,
    oceanPreset: 'Coastal breeze',
    oceanOverrides: {
      amplitude: 0.64,
      choppiness: 0.35,
      roughness: 0.09,
      rippleStrength: 0.42,
      rippleScale: 0.135,
      reflectivity: 0.6,
      specular: 1.9,
      absorb: 0.23,
      deep: '#041426',
      shallow: '#10465e',
      foam: '#aac2d4',
      crestFoam: 0.55,
      shoreFoam: 2.4,
      floatFoam: 0.35,
    },
  },
};

export function computeSunDirection(azimuth, elevation, target = new THREE.Vector3()) {
  const cosE = Math.cos(elevation);
  return target.set(
    Math.cos(azimuth) * cosE,
    Math.sin(elevation),
    Math.sin(azimuth) * cosE,
  ).normalize();
}

export function createProceduralSky({ radius = 1150, atmosphere = SKY_ATMOSPHERES.aurora } = {}) {
  const uZenith = uniform(new THREE.Color(atmosphere.zenith));
  const uMid = uniform(new THREE.Color(atmosphere.mid));
  const uHorizon = uniform(new THREE.Color(atmosphere.horizon));
  const uSunTint = uniform(new THREE.Color(atmosphere.sunTint));
  const uFogColor = uniform(new THREE.Color(atmosphere.fogColor));
  const uSunDir = uniform(computeSunDirection(atmosphere.sunAzimuth, atmosphere.sunElevation));
  const uAirglow = uniform(float(atmosphere.airglowStrength));
  const uStars = uniform(float(atmosphere.starStrength));
  const uClouds = uniform(float(atmosphere.cloudStrength));
  const uSpeed = uniform(float(1.0));
  const uBakeMode = uniform(float(0.0));

  const dir = normalize(positionLocal);
  const y = clamp(dir.y, float(-0.2), float(1.0));
  const yPos = max(y, float(0.0));
  const t = time.mul(uSpeed);

  // 1. Clean atmospheric gradient: horizon -> mid -> zenith
  const lowerMix = pow(clamp(yPos.mul(3.4), 0.0, 1.0), 0.62);
  const upperMix = pow(clamp(yPos.sub(0.18).mul(1.25), 0.0, 1.0), 0.78);
  const baseSky = mix(mix(uHorizon, uMid, lowerMix), uZenith, upperMix);

  // 2. Solar glow & crisp disc (dusk/twilight) + subtle moonlight antipode
  const sunUp = smoothstep(float(-0.14), float(0.12), uSunDir.y);
  const sunDot = max(dot(dir, normalize(uSunDir)), float(0.0));
  const mieGlow = pow(sunDot, 14.0).mul(0.42).add(pow(sunDot, 110.0).mul(0.82)).mul(sunUp);
  const sunDisc = smoothstep(float(0.9990), float(0.99975), sunDot).mul(2.5).mul(smoothstep(float(-0.02), float(0.04), uSunDir.y));
  const horizonGlow = pow(sunDot, 3.2).mul(exp(yPos.mul(-5.8))).mul(0.55).mul(sunUp);

  const moonUp = smoothstep(float(0.02), float(-0.12), uSunDir.y);
  const moonDot = max(dot(dir, normalize(uSunDir).negate()), float(0.0));
  const moonGlow = pow(moonDot, 28.0).mul(0.24).add(smoothstep(float(0.9994), float(0.99985), moonDot).mul(1.6)).mul(moonUp);

  // 3. High-altitude backlit wispy stratus clouds
  const cloudPlane = dir.xz.div(yPos.add(0.18));
  const cWarp = mx_fractal_noise_float(vec3(cloudPlane.mul(0.4), t.mul(0.012)), 4, 2.0, 0.5);
  const cMain = mx_fractal_noise_float(
    vec3(cloudPlane.mul(0.74).add(vec2(cWarp.mul(0.6), t.mul(0.008))), t.mul(0.007)),
    4,
    2.1,
    0.5,
  );
  const cloudMask = smoothstep(float(0.1), float(0.65), cMain)
    .mul(smoothstep(float(0.02), float(0.24), yPos))
    .mul(float(1.0).sub(smoothstep(float(0.56), float(0.92), yPos)))
    .mul(uClouds);
  const cloudLit = mix(uMid.mul(0.65), uSunTint.mul(1.15), pow(sunDot, 2.4).mul(0.85).add(0.15).mul(sunUp));

  // 4. Whisper-soft upper-atmosphere night airglow (the vivid aurora itself is rendered by 3D curtains!)
  const airglowBand = exp(abs(yPos.sub(0.18)).mul(-6.5)).mul(uAirglow);
  const airglowColor = vec3(0.06, 0.42, 0.36).mul(airglowBand);

  // 5. Two-tier crisp starfield (dense faint pinpoint stars + sparse brighter stars) + subtle Milky Way band
  const starGridA = dir.mul(220.0);
  const cellA = floor(starGridA);
  const localA = fract(starGridA).sub(0.5);
  const randA = fract(sin(dot(cellA, vec3(127.1, 311.7, 74.7))).mul(43758.5453));
  const dotA = smoothstep(float(0.26), float(0.03), length(localA)).mul(smoothstep(float(0.986), float(0.999), randA));

  const starGridB = dir.mul(95.0);
  const cellB = floor(starGridB);
  const localB = fract(starGridB).sub(0.5);
  const randB = fract(sin(dot(cellB, vec3(269.5, 183.3, 419.2))).mul(43758.5453));
  const twinkleB = sin(t.mul(2.1).add(randB.mul(90.0))).mul(0.25).add(0.75);
  const dotB = smoothstep(float(0.20), float(0.02), length(localB)).mul(smoothstep(float(0.995), float(0.9997), randB)).mul(twinkleB);

  const starVis = smoothstep(float(0.04), float(0.22), yPos).mul(float(1.0).sub(cloudMask.mul(0.85))).mul(uStars);
  const starTint = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.91, 0.78), fract(randA.mul(19.7)));
  const starColor = starTint.mul(dotA.mul(1.15).add(dotB.mul(2.4))).mul(starVis);

  // Subtle diagonal Milky Way stardust veil
  const mwCoord = dir.x.mul(0.62).add(dir.y.mul(0.55)).sub(dir.z.mul(0.56));
  const mwBand = exp(abs(mwCoord).mul(-5.5));
  const mwCloud = mx_fractal_noise_float(dir.mul(4.5), 4, 2.1, 0.52).mul(0.5).add(0.5);
  const milkyWay = vec3(0.14, 0.22, 0.36).mul(mwBand.mul(mwCloud).mul(0.22).mul(starVis));

  // Combine sky
  let skyCol = baseSky
    .add(uSunTint.mul(mieGlow.add(horizonGlow)))
    .add(vec3(1.0, 0.94, 0.82).mul(sunDisc))
    .add(vec3(0.72, 0.84, 1.0).mul(moonGlow))
    .add(airglowColor)
    .add(milkyWay);
  skyCol = mix(skyCol, cloudLit, cloudMask.mul(0.72));
  skyCol = skyCol.add(starColor);

  // Seamless horizon haze matching scene.fog.color
  const horizonBand = float(1.0).sub(smoothstep(float(-0.01), float(0.13), y));
  const finalCol = mix(skyCol, uFogColor, horizonBand.mul(float(0.92).sub(uBakeMode.mul(0.45))));

  const material = new THREE.MeshBasicNodeMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });
  material.colorNode = finalCol;

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 56, 32), material);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;

  const sunDir = computeSunDirection(atmosphere.sunAzimuth, atmosphere.sunElevation);

  return {
    mesh,
    material,
    sunDir,
    uniforms: {
      uZenith,
      uMid,
      uHorizon,
      uSunTint,
      uFogColor,
      uSunDir,
      uAirglow,
      uStars,
      uClouds,
      uSpeed,
      uBakeMode,
    },
    applyAtmosphere(next) {
      uZenith.value.set(next.zenith);
      uMid.value.set(next.mid);
      uHorizon.value.set(next.horizon);
      uSunTint.value.set(next.sunTint);
      uFogColor.value.set(next.fogColor);
      computeSunDirection(next.sunAzimuth, next.sunElevation, sunDir);
      uSunDir.value.copy(sunDir);
      uAirglow.value = next.airglowStrength ?? 0.0;
      uStars.value = next.starStrength;
      uClouds.value = next.cloudStrength;
    },
    bakeEnvironment(pmrem, target = null) {
      const bakeScene = new THREE.Scene();
      const prevPos = mesh.position.clone();
      const prevParent = mesh.parent;
      uBakeMode.value = 1.0;
      mesh.position.set(0, 0, 0);
      bakeScene.add(mesh);
      const rt = pmrem.fromScene(bakeScene, 0.04);
      uBakeMode.value = 0.0;
      mesh.position.copy(prevPos);
      if (prevParent) prevParent.add(mesh);
      if (target && target !== rt) target.dispose();
      return rt;
    },
    update(camera) {
      mesh.position.copy(camera.position);
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
