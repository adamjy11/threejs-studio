import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ASSET_LABELS = {
  'coastal_cliff_01.glb': '实景扫描海岸悬崖模型',
  'coast_rocks_01.glb': '实景扫描海岸礁石群模型',
  'boulder_01.glb': '实景扫描 360° 海岸巨石模型',
  'dark_rock/diffuse.webp': '暗色海岩 Albedo PBR 贴图',
  'dark_rock/nor_gl.webp': '暗色海岩 Normal 法线贴图',
  'dark_rock/arm.webp': '暗色海岩 AO/粗糙度贴图',
  'cliff_side/diffuse.webp': '岩壁断层 Albedo PBR 贴图',
  'cliff_side/nor_gl.webp': '岩壁断层 Normal 法线贴图',
  'cliff_side/arm.webp': '岩壁断层 AO/粗糙度贴图',
};

function labelForUrl(url) {
  for (const [suffix, label] of Object.entries(ASSET_LABELS)) {
    if (url.endsWith(suffix)) return label;
  }
  return '正在加载 3D 场景资源';
}

/**
 * Normalizes a loaded GLTF scene into a wrapper Group whose X/Z center is 0 and bottom min.y is 0.
 * Also applies coastal dark-basalt harmonization & crisp normal-map intensity.
 */
function normalizePhotogrammetryModel(gltfScene, { tint = 0x8e98a6, normalStrength = 1.25, roughnessMult = 1.0 } = {}) {
  gltfScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltfScene);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);

  const wrapper = new THREE.Group();
  gltfScene.position.set(-center.x, -box.min.y, -center.z);
  wrapper.add(gltfScene);

  wrapper.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      // Keep natural photogrammetry rock contrast crisp under twilight & polar moonlight
      if (mat.color) mat.color.multiply(new THREE.Color(tint));
      if (mat.normalScale) mat.normalScale.set(normalStrength, normalStrength);
      if (typeof mat.roughness === 'number') {
        mat.roughness = THREE.MathUtils.clamp(mat.roughness * roughnessMult, 0.25, 0.94);
      }
      mat.envMapIntensity = 1.25;
      mat.needsUpdate = true;
    }
  });

  wrapper.userData.size = size;
  return wrapper;
}

function configureTexture(tex, { isColor = false, repeat = 6, anisotropy = 8 } = {}) {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export async function preloadCoastalAssets({ renderer, onProgress } = {}) {
  const manager = new THREE.LoadingManager();
  const maxAniso = Math.min(8, renderer?.getMaxAnisotropy?.() ?? 4);

  manager.onProgress = (url, loaded, total) => {
    const pct = total > 0 ? Math.round((loaded / total) * 100) : 0;
    onProgress?.({
      percent: pct,
      loaded,
      total,
      label: labelForUrl(url),
    });
  };

  const gltfLoader = new GLTFLoader(manager);
  const texLoader = new THREE.TextureLoader(manager);

  const [
    cliffGltf,
    coastRocksGltf,
    boulderGltf,
    darkDiff,
    darkNor,
    darkArm,
    cliffDiff,
    cliffNor,
    cliffArm,
  ] = await Promise.all([
    gltfLoader.loadAsync('./assets/models/coastal_cliff_01.glb'),
    gltfLoader.loadAsync('./assets/models/coast_rocks_01.glb'),
    gltfLoader.loadAsync('./assets/models/boulder_01.glb'),
    texLoader.loadAsync('./assets/textures/dark_rock/diffuse.webp'),
    texLoader.loadAsync('./assets/textures/dark_rock/nor_gl.webp'),
    texLoader.loadAsync('./assets/textures/dark_rock/arm.webp'),
    texLoader.loadAsync('./assets/textures/cliff_side/diffuse.webp'),
    texLoader.loadAsync('./assets/textures/cliff_side/nor_gl.webp'),
    texLoader.loadAsync('./assets/textures/cliff_side/arm.webp'),
  ]);

  const models = {
    coastalCliff: normalizePhotogrammetryModel(cliffGltf.scene, {
      tint: 0xc4ced9,
      normalStrength: 1.45,
      roughnessMult: 0.86,
    }),
    coastRocks: normalizePhotogrammetryModel(coastRocksGltf.scene, {
      tint: 0xb6c4d1,
      normalStrength: 1.45,
      roughnessMult: 0.78,
    }),
    boulder: normalizePhotogrammetryModel(boulderGltf.scene, {
      tint: 0xc9d2dc,
      normalStrength: 1.45,
      roughnessMult: 0.84,
    }),
  };

  const textures = {
    darkRock: {
      diffuse: configureTexture(darkDiff, { isColor: true, repeat: 10, anisotropy: maxAniso }),
      normal: configureTexture(darkNor, { isColor: false, repeat: 10, anisotropy: maxAniso }),
      arm: configureTexture(darkArm, { isColor: false, repeat: 10, anisotropy: maxAniso }),
    },
    cliffSide: {
      diffuse: configureTexture(cliffDiff, { isColor: true, repeat: 8, anisotropy: maxAniso }),
      normal: configureTexture(cliffNor, { isColor: false, repeat: 8, anisotropy: maxAniso }),
      arm: configureTexture(cliffArm, { isColor: false, repeat: 8, anisotropy: maxAniso }),
    },
  };

  return {
    models,
    textures,
    dispose() {
      for (const tGroup of Object.values(textures)) {
        for (const t of Object.values(tGroup)) t.dispose();
      }
    },
  };
}
