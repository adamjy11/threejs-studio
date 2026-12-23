import * as THREE from 'three/webgpu';
import {
  createIridescentMetalMaterial,
  createSculptedGlassMaterial,
  createStudioFloorMaterial,
} from '../materials/tslPresets.js';

export const kineticAtelierScene = {
  id: 'kinetic-atelier',
  name: '流光雕塑',
  subtitle: 'WebGPU + TSL 虹彩液态金属与折射棱镜 · 动态网页主视觉底座',
  tags: ['TSL 节点材质', '物理折射玻璃', 'InstancedMesh 粒子', 'Bloom 后处理'],
  camera: {
    position: [0.4, 2.35, 8.4],
    target: [0, 0.35, 0],
  },

  create({ group, scene, palette }) {
    scene.fog = new THREE.FogExp2(palette.fog, 0.036);
    scene.environmentIntensity = 0.85;

    // 1. Studio lighting (physically-based units)
    const hemi = new THREE.HemisphereLight(0xdce8ff, 0x0b0e18, 0.55);
    group.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.6);
    keyLight.position.set(6, 9, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    const d = 7;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    group.add(keyLight);

    const accentLight = new THREE.PointLight(palette.accent, 140, 22, 2);
    accentLight.position.set(-4.5, 3.2, 3.2);
    group.add(accentLight);

    const rimLight = new THREE.PointLight(palette.rim, 120, 22, 2);
    rimLight.position.set(4.5, 1.8, -4.0);
    group.add(rimLight);

    // 2. Hero centerpiece sculpture (TSL iridescent liquid metal)
    const sculptureRoot = new THREE.Group();
    sculptureRoot.position.y = 0.7;
    group.add(sculptureRoot);

    const coreMaterial = createIridescentMetalMaterial({
      baseColor: palette.base,
      accentColor: palette.accent,
      rimColor: palette.rim,
      roughness: 0.18,
      noiseScale: 0.8,
      glowStrength: 1.05,
    });

    const coreMesh = new THREE.Mesh(new THREE.TorusKnotGeometry(1.18, 0.33, 220, 40, 2, 3), coreMaterial);
    coreMesh.castShadow = true;
    coreMesh.receiveShadow = true;
    sculptureRoot.add(coreMesh);

    // 3. Precision machined orbital rings
    const ringMaterial = new THREE.MeshStandardNodeMaterial({
      color: new THREE.Color(palette.accent),
      metalness: 0.94,
      roughness: 0.16,
      emissive: new THREE.Color(palette.glow),
      emissiveIntensity: 0.45,
    });

    const rings = [];
    const ringConfigs = [
      { radius: 2.35, tube: 0.022, tilt: [0.42, 0.2, 0], speed: 0.36 },
      { radius: 2.85, tube: 0.016, tilt: [-0.65, 0.1, 0.4], speed: -0.24 },
      { radius: 3.35, tube: 0.012, tilt: [1.1, -0.35, 0.2], speed: 0.18 },
    ];

    for (const cfg of ringConfigs) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(cfg.radius, cfg.tube, 18, 128), ringMaterial);
      ring.rotation.set(...cfg.tilt);
      ring.userData.speed = cfg.speed;
      sculptureRoot.add(ring);
      rings.push(ring);
    }

    // 4. Orbiting refractive glass prisms
    const glassMaterial = createSculptedGlassMaterial({
      tintColor: palette.glow,
      roughness: 0.07,
      ior: 1.52,
      thickness: 1.35,
    });

    const prismGeo = new THREE.OctahedronGeometry(0.42, 0);
    const prisms = [];
    const prismCount = 6;
    for (let i = 0; i < prismCount; i += 1) {
      const mesh = new THREE.Mesh(prismGeo, glassMaterial);
      mesh.castShadow = true;
      mesh.userData = {
        angle: (i / prismCount) * Math.PI * 2,
        radius: 3.15 + (i % 2) * 0.65,
        heightOffset: (i % 3 - 1) * 0.55,
        bobSpeed: 0.9 + i * 0.15,
      };
      sculptureRoot.add(mesh);
      prisms.push(mesh);
    }

    // 5. Instanced luminous orbital motes (1 draw call)
    const moteCount = 240;
    const moteGeo = new THREE.IcosahedronGeometry(0.032, 0);
    const moteMat = new THREE.MeshBasicNodeMaterial({
      color: new THREE.Color(palette.glow),
    });
    const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    const moteSeeds = [];
    const dummy = new THREE.Object3D();

    for (let i = 0; i < moteCount; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const radius = 2.1 + Math.random() * 6.8;
      const y = -1.6 + Math.random() * 4.8;
      const scale = 0.45 + Math.random() * 1.45;
      const drift = 0.08 + Math.random() * 0.24;
      moteSeeds.push({ theta, radius, y, scale, drift, phase: Math.random() * Math.PI * 2 });
    }
    group.add(motes);

    // 6. Procedural TSL pulse-grid studio floor
    const floorMaterial = createStudioFloorMaterial({
      baseColor: palette.floor,
      gridColor: palette.accent,
      glowColor: palette.glow,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(24, 96), floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.95;
    floor.receiveShadow = true;
    group.add(floor);

    return {
      update({ elapsed, pointer }) {
        // Gentle pointer-reactive tilt on centerpiece
        sculptureRoot.rotation.x = THREE.MathUtils.lerp(sculptureRoot.rotation.x, pointer.y * 0.22, 0.06);
        sculptureRoot.rotation.y = THREE.MathUtils.lerp(sculptureRoot.rotation.y, pointer.x * 0.35, 0.06);

        coreMesh.rotation.y = elapsed * 0.32;
        coreMesh.rotation.x = Math.sin(elapsed * 0.45) * 0.24;
        coreMesh.position.y = Math.sin(elapsed * 0.9) * 0.14;

        for (const ring of rings) {
          ring.rotation.z = elapsed * ring.userData.speed;
          ring.rotation.y += 0.002 * Math.sign(ring.userData.speed);
        }

        for (const prism of prisms) {
          const { angle, radius, heightOffset, bobSpeed } = prism.userData;
          const a = angle + elapsed * 0.22;
          prism.position.set(
            Math.cos(a) * radius,
            heightOffset + Math.sin(elapsed * bobSpeed + angle) * 0.32,
            Math.sin(a) * radius,
          );
          prism.rotation.x = elapsed * 0.5 + angle;
          prism.rotation.y = elapsed * 0.7 - angle;
        }

        for (let i = 0; i < moteCount; i += 1) {
          const s = moteSeeds[i];
          const a = s.theta + elapsed * s.drift;
          dummy.position.set(
            Math.cos(a) * s.radius,
            s.y + Math.sin(elapsed * 0.9 + s.phase) * 0.26,
            Math.sin(a) * s.radius,
          );
          const pulse = s.scale * (0.75 + 0.35 * Math.sin(elapsed * 2.1 + s.phase));
          dummy.scale.setScalar(pulse);
          dummy.updateMatrix();
          motes.setMatrixAt(i, dummy.matrix);
        }
        motes.instanceMatrix.needsUpdate = true;
      },

      setMood(nextPalette) {
        coreMaterial.userData.uniforms.uBase.value.set(nextPalette.base);
        coreMaterial.userData.uniforms.uAccent.value.set(nextPalette.accent);
        coreMaterial.userData.uniforms.uRim.value.set(nextPalette.rim);

        glassMaterial.userData.uniforms.uTint.value.set(nextPalette.glow);
        glassMaterial.attenuationColor.set(nextPalette.glow);

        floorMaterial.userData.uniforms.uBase.value.set(nextPalette.floor);
        floorMaterial.userData.uniforms.uGrid.value.set(nextPalette.accent);
        floorMaterial.userData.uniforms.uGlow.value.set(nextPalette.glow);

        ringMaterial.color.set(nextPalette.accent);
        ringMaterial.emissive.set(nextPalette.glow);
        moteMat.color.set(nextPalette.glow);
        accentLight.color.set(nextPalette.accent);
        rimLight.color.set(nextPalette.rim);
      },

      setSpeed(speed) {
        coreMaterial.userData.uniforms.uSpeed.value = speed;
        floorMaterial.userData.uniforms.uSpeed.value = speed;
      },
    };
  },
};
