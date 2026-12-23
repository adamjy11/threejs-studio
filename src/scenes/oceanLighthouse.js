import * as THREE from 'three/webgpu';
import { Ocean } from '../env/ocean.tsl.js';
import { SKY_ATMOSPHERES, createProceduralSky } from '../env/proceduralSky.tsl.js';
import { createAuroraCurtains } from '../env/auroraCurtains.tsl.js';
import { buildIslandAndLighthouse, getIslandStamps, islandHeightAt } from '../env/lighthouseBuilder.js';

const SEA_REFLECTION_LAYER = 4;

const ATMOSPHERE_LIST = [
  SKY_ATMOSPHERES.aurora,
  SKY_ATMOSPHERES.dusk,
  SKY_ATMOSPHERES.bluehour,
];

export const oceanLighthouseScene = {
  id: 'ocean-lighthouse',
  name: '孤岛灯塔',
  subtitle: 'WebGPU + TSL 写实 Gerstner 海洋、3D 立体极光帷幕、实景扫描海岸礁石与旋转灯塔光束',
  tags: ['Gerstner 写实海洋', '3D 丝绸极光帷幕', '实景扫描礁石 GLB', '实时平面倒影', '双光束海面投射'],
  defaultMood: 'aurora',
  defaultBloom: 0.34,
  exposure: 1.08,
  fov: 48,
  moods: ATMOSPHERE_LIST,
  controls: {
    minDistance: 14,
    maxDistance: 130,
    maxPolarAngle: Math.PI * 0.486,
    autoRotateSpeed: 0.2,
  },
  cameraPresets: [
    {
      id: 'hero',
      label: '海面远眺',
      position: [40, 10.2, 46],
      target: [0, 14.5, 0],
    },
    {
      id: 'closeup',
      label: '灯塔特写',
      position: [17, 23.0, 20],
      target: [0.5, 21.5, 0],
    },
    {
      id: 'aerial',
      label: '海岸俯瞰',
      position: [52, 34, 56],
      target: [0, 6.5, -4],
    },
  ],

  create({ group, scene, pmrem, palette, assets }) {
    const initialAtmo = SKY_ATMOSPHERES[palette?.id] || SKY_ATMOSPHERES.aurora;
    const fogFar = 780;

    scene.background = new THREE.Color(initialAtmo.fogColor);
    scene.fog = new THREE.Fog(initialAtmo.fogColor, 95, fogFar);
    scene.environmentIntensity = 0.85;

    // 1. Clean Procedural Dusk / Night Sky Dome
    const sky = createProceduralSky({ radius: 1150, atmosphere: initialAtmo });
    sky.mesh.layers.enable(SEA_REFLECTION_LAYER);
    group.add(sky.mesh);

    // 2. Real 3D Billowing Silk-Ribbon Aurora Curtains (reflected live in the Ocean mirror!)
    const auroraCurtains = createAuroraCurtains({ reflectionLayer: SEA_REFLECTION_LAYER });
    auroraCurtains.setStrength(initialAtmo.auroraStrength);
    group.add(auroraCurtains.group);

    let skyEnvTarget = sky.bakeEnvironment(pmrem);
    scene.environment = skyEnvTarget.texture;

    // 3. Physically-motivated maritime lights (enabled on reflection layer)
    const hemi = new THREE.HemisphereLight(initialAtmo.hemiSky, initialAtmo.hemiGround, initialAtmo.hemiIntensity);
    hemi.layers.enable(SEA_REFLECTION_LAYER);
    group.add(hemi);

    const sunLight = new THREE.DirectionalLight(initialAtmo.sunLightColor, initialAtmo.sunIntensity);
    sunLight.position.copy(sky.sunDir).multiplyScalar(120);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 260;
    const sBounds = 48;
    sunLight.shadow.camera.left = -sBounds;
    sunLight.shadow.camera.right = sBounds;
    sunLight.shadow.camera.top = sBounds;
    sunLight.shadow.camera.bottom = -sBounds;
    sunLight.shadow.bias = -0.0005;
    sunLight.layers.enable(SEA_REFLECTION_LAYER);
    group.add(sunLight);

    // 4. Photogrammetry-Scanned Coastal Cliffs, Reefs, Sea Stacks, Lighthouse, Cottage, Pier & Boat
    const island = buildIslandAndLighthouse({ assets, seaLayer: SEA_REFLECTION_LAYER });
    group.add(island.root);

    // 5. High-Precision Silky Open Ocean (0.66 m inner vertex grid + 0.5 m seabed depth tile!)
    const stampsData = getIslandStamps();
    const ocean = new Ocean(scene, {
      seaLevel: 0,
      focus: { x: 0, z: 0 },
      ringSpread: 9000,
      waveCount: 16,
      totalAmplitude: 0.96,
      wavelengths: [68, 8.8], // Every wave spans >=13 vertices near island -> silky liquid curves, zero jagged spikes!
      sheet: { segments: 320, inner: 72, outer: fogFar * 1.15, frac: 0.68 },
      heightAt: islandHeightAt,
      stamps: () => stampsData,
      bed: { res: 384, extent: 192, rebakeDistance: 90, rowsPerFrame: 24, deep: 40 },
      fog: { color: scene.fog.color, far: fogFar },
      mirror: { resolutionScale: 0.5, layers: 1 << SEA_REFLECTION_LAYER },
      fade: { vertex: [95, 420], detail: [75, 420], haze: [220, 740] },
      spotSlots: 2,
      spotGain: 0.00045,
      preset: initialAtmo.oceanPreset,
      params: initialAtmo.oceanOverrides,
    });
    ocean.u.shoalMax.value = 1.10;
    ocean.u.shoreWave.value = 0.28;
    ocean.setSpots(island.lighthouse.spots);
    ocean.bakeBedNow(0, 0);

    let currentSpeed = 1.0;

    function applyAtmosphere(atmo) {
      const cfg = SKY_ATMOSPHERES[atmo.id] || SKY_ATMOSPHERES.aurora;
      sky.applyAtmosphere(cfg);
      auroraCurtains.setStrength(cfg.auroraStrength);

      scene.background.set(cfg.fogColor);
      scene.fog.color.set(cfg.fogColor);

      hemi.color.set(cfg.hemiSky);
      hemi.groundColor.set(cfg.hemiGround);
      hemi.intensity = cfg.hemiIntensity;

      sunLight.color.set(cfg.sunLightColor);
      sunLight.intensity = cfg.sunIntensity;
      if (sky.sunDir.y > 0.01) {
        sunLight.position.copy(sky.sunDir).multiplyScalar(120);
      } else {
        sunLight.position.copy(sky.sunDir).negate().multiplyScalar(120);
        sunLight.position.y = Math.max(sunLight.position.y, 28);
      }

      for (const spot of island.lighthouse.spots) {
        spot.intensity = cfg.beaconIntensity;
      }
      island.lighthouse.beamMat.userData.uniforms.uOpacity.value = cfg.beamOpacity;

      ocean.applyPreset(cfg.oceanPreset);
      Object.assign(ocean.params, cfg.oceanOverrides);
      for (const key of Object.keys(cfg.oceanOverrides)) {
        ocean.push(key);
      }

      const nextEnv = sky.bakeEnvironment(pmrem, skyEnvTarget);
      skyEnvTarget = nextEnv;
      scene.environment = skyEnvTarget.texture;
    }

    return {
      update({ delta, elapsed, camera: activeCam }) {
        sky.update(activeCam);
        auroraCurtains.update(activeCam);

        island.lighthouse.beaconRig.rotation.y = elapsed * 0.38;
        ocean.update(activeCam, delta, sky.sunDir);

        // Live wave buoyancy for the moored wooden skiff
        const bx = island.boat.position.x;
        const bz = island.boat.position.z;
        const hCenter = ocean.surfaceHeightAt(bx, bz, activeCam.position.x, activeCam.position.z);
        const hFore = ocean.surfaceHeightAt(bx + 1.2, bz + 1.1, activeCam.position.x, activeCam.position.z);
        const hPort = ocean.surfaceHeightAt(bx - 1.1, bz + 1.2, activeCam.position.x, activeCam.position.z);
        island.boat.position.y = hCenter + 0.06;
        island.boat.rotation.x = THREE.MathUtils.clamp((hFore - hCenter) * 0.24, -0.18, 0.18);
        island.boat.rotation.z = THREE.MathUtils.clamp((hCenter - hPort) * 0.24, -0.2, 0.2);
      },

      beforeRender({ renderer, camera: activeCam }) {
        ocean.renderMirror(renderer, activeCam);
      },

      setMood(nextMood) {
        applyAtmosphere(nextMood);
      },

      setSpeed(speed) {
        currentSpeed = speed;
        sky.uniforms.uSpeed.value = currentSpeed;
        auroraCurtains.setSpeed(currentSpeed);
        ocean.params.timeScale = 1.05 * Math.max(0.01, currentSpeed);
      },

      dispose() {
        ocean.dispose();
        auroraCurtains.dispose();
        sky.dispose();
        if (skyEnvTarget) {
          skyEnvTarget.dispose();
          skyEnvTarget = null;
        }
      },
    };
  },
};
