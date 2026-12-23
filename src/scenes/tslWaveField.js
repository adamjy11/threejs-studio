import * as THREE from 'three/webgpu';
import {
  createIridescentMetalMaterial,
  createSculptedGlassMaterial,
  createWaveSurfaceMaterial,
} from '../materials/tslPresets.js';

export const tslWaveFieldScene = {
  id: 'tsl-wave-field',
  name: '引力波场',
  subtitle: 'GPU 实时 TSL 顶点波场位移 + 鼠标涟漪交互 · 沉浸式景观原型',
  tags: ['GPU 顶点位移', '鼠标涟漪', '大气雾效', '悬浮方碑'],
  camera: {
    position: [0, 4.4, 11.2],
    target: [0, 0.3, 0],
  },

  create({ group, scene, palette }) {
    scene.fog = new THREE.FogExp2(palette.fog, 0.042);
    scene.environmentIntensity = 0.78;

    const hemi = new THREE.HemisphereLight(0xd9ecff, 0x090b12, 0.5);
    group.add(hemi);

    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(-7, 10, -5);
    group.add(sun);

    const beaconLight = new THREE.PointLight(palette.glow, 220, 28, 2);
    beaconLight.position.set(0, 3.6, -2.5);
    group.add(beaconLight);

    // 1. GPU-displaced wave surface (positionNode in TSL)
    const waveMaterial = createWaveSurfaceMaterial({
      deepColor: palette.base,
      crestColor: palette.accent,
      glowColor: palette.glow,
    });
    const waveGeo = new THREE.PlaneGeometry(42, 42, 160, 160);
    waveGeo.rotateX(-Math.PI / 2);
    const waveMesh = new THREE.Mesh(waveGeo, waveMaterial);
    waveMesh.position.y = -1.2;
    group.add(waveMesh);

    // 2. Horizon energy halo
    const haloMat = new THREE.MeshBasicNodeMaterial({
      color: new THREE.Color(palette.glow),
    });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.032, 16, 128), haloMat);
    halo.position.set(0, 2.0, -3.6);
    group.add(halo);

    // 3. Levitating monoliths
    const metalMat = createIridescentMetalMaterial({
      baseColor: palette.base,
      accentColor: palette.accent,
      rimColor: palette.rim,
      roughness: 0.22,
      noiseScale: 0.6,
      glowStrength: 0.85,
    });
    const glassMat = createSculptedGlassMaterial({
      tintColor: palette.glow,
      roughness: 0.08,
      ior: 1.5,
      thickness: 1.6,
    });

    const monolithSpecs = [
      { pos: [0, 1.5, -1.2], size: [0.95, 2.9, 0.95], mat: metalMat, phase: 0 },
      { pos: [-3.1, 1.0, 0.6], size: [0.65, 2.0, 0.65], mat: glassMat, phase: 1.6 },
      { pos: [3.2, 1.15, 0.2], size: [0.7, 2.2, 0.7], mat: glassMat, phase: 3.1 },
      { pos: [-1.8, 0.7, -3.2], size: [0.55, 1.6, 0.55], mat: metalMat, phase: 4.4 },
      { pos: [2.1, 0.85, -3.0], size: [0.58, 1.75, 0.58], mat: metalMat, phase: 5.2 },
    ];

    const monoliths = monolithSpecs.map((spec) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...spec.size), spec.mat);
      m.position.set(...spec.pos);
      m.userData = { baseY: spec.pos[1], phase: spec.phase };
      group.add(m);
      return m;
    });

    // 4. Rising atmospheric sparks
    const sparkCount = 160;
    const sparkGeo = new THREE.OctahedronGeometry(0.036, 0);
    const sparkMat = new THREE.MeshBasicNodeMaterial({
      color: new THREE.Color(palette.rim),
    });
    const sparks = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
    const sparkSeeds = Array.from({ length: sparkCount }, () => ({
      x: (Math.random() - 0.5) * 20,
      z: (Math.random() - 0.5) * 20,
      yOffset: Math.random() * 8,
      riseSpeed: 0.35 + Math.random() * 0.55,
      scale: 0.5 + Math.random() * 1.2,
      phase: Math.random() * Math.PI * 2,
    }));
    const dummy = new THREE.Object3D();
    group.add(sparks);

    return {
      update({ elapsed, pointer }) {
        // Map normalized pointer into wave-plane coordinates for live GPU ripple
        waveMaterial.userData.uniforms.uPointer.value.set(pointer.x * 7.5, -pointer.y * 7.5);

        halo.rotation.z = elapsed * 0.18;
        halo.rotation.y = Math.sin(elapsed * 0.35) * 0.25 + pointer.x * 0.25;

        for (const m of monoliths) {
          m.position.y = m.userData.baseY + Math.sin(elapsed * 0.85 + m.userData.phase) * 0.26;
          m.rotation.y = elapsed * 0.16 + m.userData.phase;
        }

        for (let i = 0; i < sparkCount; i += 1) {
          const s = sparkSeeds[i];
          const y = ((elapsed * s.riseSpeed + s.yOffset) % 7.5) - 0.6;
          dummy.position.set(
            s.x + Math.sin(elapsed * 0.7 + s.phase) * 0.35,
            y,
            s.z + Math.cos(elapsed * 0.6 + s.phase) * 0.35,
          );
          dummy.scale.setScalar(s.scale * Math.sin(Math.min(1, Math.max(0, (y + 0.6) / 7.5)) * Math.PI));
          dummy.updateMatrix();
          sparks.setMatrixAt(i, dummy.matrix);
        }
        sparks.instanceMatrix.needsUpdate = true;
      },

      setMood(nextPalette) {
        waveMaterial.userData.uniforms.uDeep.value.set(nextPalette.base);
        waveMaterial.userData.uniforms.uCrest.value.set(nextPalette.accent);
        waveMaterial.userData.uniforms.uGlow.value.set(nextPalette.glow);

        metalMat.userData.uniforms.uBase.value.set(nextPalette.base);
        metalMat.userData.uniforms.uAccent.value.set(nextPalette.accent);
        metalMat.userData.uniforms.uRim.value.set(nextPalette.rim);

        glassMat.userData.uniforms.uTint.value.set(nextPalette.glow);
        glassMat.attenuationColor.set(nextPalette.glow);

        haloMat.color.set(nextPalette.glow);
        sparkMat.color.set(nextPalette.rim);
        beaconLight.color.set(nextPalette.glow);
      },

      setSpeed(speed) {
        waveMaterial.userData.uniforms.uSpeed.value = speed;
        metalMat.userData.uniforms.uSpeed.value = speed;
      },
    };
  },
};
