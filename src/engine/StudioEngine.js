import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { disposeObject3D } from './dispose.js';
import { MOOD_PALETTES } from '../materials/tslPresets.js';

function createDarkStudioEnvironment() {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x04060d);

  // Sculpted dark studio enclosure with crisp high-contrast softbox panels for jewel-like reflections
  const panels = [
    { pos: [0, 8, 2], rot: [Math.PI / 2, 0, 0], size: [10, 4], color: 0xe6f0ff, intensity: 4.2 },
    { pos: [-9, 3.5, 4], rot: [0, Math.PI / 2.4, 0], size: [7, 4.5], color: 0x6ba5ff, intensity: 3.4 },
    { pos: [9, 2.8, -3], rot: [0, -Math.PI / 2.2, 0], size: [7, 4], color: 0xc084fc, intensity: 3.0 },
    { pos: [0, 1.5, -10], rot: [0, 0, 0], size: [12, 2.2], color: 0x38e8d5, intensity: 2.2 },
  ];

  for (const p of panels) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.color).multiplyScalar(p.intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(p.size[0], p.size[1]), mat);
    mesh.position.set(...p.pos);
    mesh.rotation.set(...p.rot);
    envScene.add(mesh);
  }
  return envScene;
}

export class StudioEngine {
  constructor(container) {
    this.container = container;
    this.renderer = null;
    this.renderPipeline = null;
    this.bloomNode = null;
    this.scene = null;
    this.camera = null;
    this.controls = null;
    this.timer = null;
    this.envRenderTarget = null;

    this.activeSceneDef = null;
    this.activeInstance = null;
    this.activeGroup = null;

    this.state = {
      paused: false,
      speed: 1.0,
      bloomStrength: 0.48,
      mood: 'aurora',
      autoRotate: true,
      backend: 'WebGPU',
      fps: 60,
    };

    this.pointer = new THREE.Vector2(0, 0);
    this.pointerTarget = new THREE.Vector2(0, 0);
    this.elapsed = 0;
    this._fpsFrames = 0;
    this._fpsLastTime = performance.now();
    this._listeners = new Set();

    this._onResize = this._onResize.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
  }

  async init() {
    this.renderer = new THREE.WebGPURenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    await this.renderer.init();

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.state.backend = this.renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL2';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(MOOD_PALETTES[this.state.mood].bg);
    this.scene.fog = new THREE.FogExp2(MOOD_PALETTES[this.state.mood].fog, 0.032);

    // Procedural dark studio softbox IBL: crisp highlights on metal/glass without washing out dark floors
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const studioEnv = createDarkStudioEnvironment();
    this.envRenderTarget = pmrem.fromScene(studioEnv, 0.035);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.95;
    disposeObject3D(studioEnv);
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 160);
    this.camera.position.set(0, 2.2, 8.2);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.autoRotate = this.state.autoRotate;
    this.controls.autoRotateSpeed = 0.55;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 24;
    this.controls.maxPolarAngle = Math.PI * 0.49;

    // WebGPU/TSL native RenderPipeline with subtle bloom
    this.renderPipeline = new THREE.RenderPipeline(this.renderer);
    const scenePass = pass(this.scene, this.camera);
    const scenePassColor = scenePass.getTextureNode('output');
    this.bloomNode = bloom(scenePassColor, this.state.bloomStrength, 0.42, 0.78);
    this.renderPipeline.outputNode = scenePassColor.add(this.bloomNode);

    this.timer = new THREE.Timer();
    this.timer.connect(document);

    window.addEventListener('resize', this._onResize);
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });

    this.renderer.setAnimationLoop(() => this._tick());
    this._emit();
  }

  subscribe(fn) {
    this._listeners.add(fn);
    fn(this.getSnapshot());
    return () => this._listeners.delete(fn);
  }

  getSnapshot() {
    return {
      ...this.state,
      sceneId: this.activeSceneDef?.id ?? null,
    };
  }

  _emit() {
    const snap = this.getSnapshot();
    for (const fn of this._listeners) fn(snap);
  }

  mountScene(sceneDef) {
    if (this.activeGroup) {
      this.activeInstance?.dispose?.();
      this.scene.remove(this.activeGroup);
      disposeObject3D(this.activeGroup);
      this.activeGroup = null;
      this.activeInstance = null;
    }

    const group = new THREE.Group();
    group.name = `scene:${sceneDef.id}`;
    const palette = MOOD_PALETTES[this.state.mood] || MOOD_PALETTES.aurora;

    const instance = sceneDef.create({
      group,
      scene: this.scene,
      camera: this.camera,
      controls: this.controls,
      palette,
    });

    this.scene.add(group);
    this.activeSceneDef = sceneDef;
    this.activeGroup = group;
    this.activeInstance = instance;

    this.resetCamera();
    this.setMood(this.state.mood);
    this.setSpeed(this.state.speed);
    this._emit();
  }

  resetCamera() {
    const pose = this.activeSceneDef?.camera;
    if (pose) {
      this.camera.position.set(...pose.position);
      this.controls.target.set(...(pose.target ?? [0, 0, 0]));
    } else {
      this.camera.position.set(0, 2.2, 8.2);
      this.controls.target.set(0, 0, 0);
    }
    this.controls.update();
  }

  setMood(moodId) {
    const palette = MOOD_PALETTES[moodId];
    if (!palette) return;
    this.state.mood = moodId;
    this.scene.background = new THREE.Color(palette.bg);
    if (this.scene.fog) {
      this.scene.fog.color.set(palette.fog);
    }
    this.activeInstance?.setMood?.(palette);
    this._emit();
  }

  setBloomStrength(value) {
    this.state.bloomStrength = THREE.MathUtils.clamp(Number(value), 0, 1.4);
    if (this.bloomNode?.strength) {
      this.bloomNode.strength.value = this.state.bloomStrength;
    }
    this._emit();
  }

  setSpeed(value) {
    this.state.speed = THREE.MathUtils.clamp(Number(value), 0, 2.5);
    this.activeInstance?.setSpeed?.(this.state.speed);
    this._emit();
  }

  togglePaused() {
    this.state.paused = !this.state.paused;
    this.controls.autoRotate = !this.state.paused && this.state.autoRotate;
    this._emit();
  }

  toggleAutoRotate() {
    this.state.autoRotate = !this.state.autoRotate;
    this.controls.autoRotate = !this.state.paused && this.state.autoRotate;
    this._emit();
  }

  _onPointerMove(event) {
    const rect = this.container.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.pointerTarget.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerTarget.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _onResize() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  _tick() {
    this.timer.update();
    const rawDelta = Math.min(this.timer.getDelta(), 0.05);
    const delta = this.state.paused ? 0 : rawDelta * this.state.speed;
    this.elapsed += delta;

    this.pointer.lerp(this.pointerTarget, 0.08);

    this.activeInstance?.update?.({
      delta,
      elapsed: this.elapsed,
      pointer: this.pointer,
      camera: this.camera,
    });

    this.controls.update();
    this.renderPipeline.render();

    this._fpsFrames += 1;
    const now = performance.now();
    if (now - this._fpsLastTime >= 500) {
      this.state.fps = Math.round((this._fpsFrames * 1000) / (now - this._fpsLastTime));
      this._fpsFrames = 0;
      this._fpsLastTime = now;
      this._emit();
    }
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    this.renderer?.setAnimationLoop(null);
    this.timer?.dispose();
    if (this.activeGroup) {
      this.activeInstance?.dispose?.();
      disposeObject3D(this.activeGroup);
    }
    this.controls?.dispose();
    this.envRenderTarget?.dispose();
    this.renderer?.dispose();
  }
}
