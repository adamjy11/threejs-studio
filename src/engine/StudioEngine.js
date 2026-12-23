import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { disposeObject3D } from './dispose.js';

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
    this.pmrem = null;

    this.activeSceneDef = null;
    this.activeInstance = null;
    this.activeGroup = null;

    this.state = {
      paused: false,
      speed: 1.0,
      bloomStrength: 0.34,
      mood: 'aurora',
      cameraPreset: null,
      autoRotate: true,
      backend: 'WebGPU',
      fps: 60,
    };

    this.pointer = new THREE.Vector2(0, 0);
    this.pointerTarget = new THREE.Vector2(0, 0);
    this.elapsed = 0;
    this._cameraAnim = null;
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
    this.scene.background = new THREE.Color('#071422');
    this.pmrem = new THREE.PMREMGenerator(this.renderer);

    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.2, 1800);
    this.camera.position.set(40, 10.2, 46);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.autoRotate = this.state.autoRotate;
    this.controls.autoRotateSpeed = 0.2;
    this.controls.minDistance = 14;
    this.controls.maxDistance = 130;
    this.controls.maxPolarAngle = Math.PI * 0.486;
    this.controls.addEventListener('start', () => {
      this._cameraAnim = null;
    });

    this.renderPipeline = new THREE.RenderPipeline(this.renderer);
    const scenePass = pass(this.scene, this.camera);
    const scenePassColor = scenePass.getTextureNode('output');
    this.bloomNode = bloom(scenePassColor, this.state.bloomStrength, 0.42, 0.88);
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

  mountScene(sceneDef, assets = null) {
    if (this.activeGroup) {
      this.activeInstance?.dispose?.();
      this.scene.remove(this.activeGroup);
      disposeObject3D(this.activeGroup);
      this.activeGroup = null;
      this.activeInstance = null;
    }

    this._cameraAnim = null;
    this.renderer.toneMappingExposure = sceneDef.exposure ?? 1.08;
    this.controls.minDistance = sceneDef.controls?.minDistance ?? 14;
    this.controls.maxDistance = sceneDef.controls?.maxDistance ?? 130;
    this.controls.maxPolarAngle = sceneDef.controls?.maxPolarAngle ?? Math.PI * 0.486;
    this.controls.autoRotateSpeed = sceneDef.controls?.autoRotateSpeed ?? 0.2;
    this.camera.fov = sceneDef.fov ?? 48;
    this.camera.updateProjectionMatrix();

    const moods = sceneDef.moods || [];
    const defaultMood = sceneDef.defaultMood || moods[0]?.id || 'aurora';
    this.state.mood = moods.some((m) => m.id === this.state.mood) ? this.state.mood : defaultMood;
    this.state.cameraPreset = sceneDef.cameraPresets?.[0]?.id ?? null;

    if (typeof sceneDef.defaultBloom === 'number') {
      this.state.bloomStrength = sceneDef.defaultBloom;
      if (this.bloomNode?.strength) {
        this.bloomNode.strength.value = this.state.bloomStrength;
      }
    }

    const group = new THREE.Group();
    group.name = `scene:${sceneDef.id}`;
    const palette = moods.find((m) => m.id === this.state.mood) || moods[0];

    const instance = sceneDef.create({
      group,
      scene: this.scene,
      camera: this.camera,
      controls: this.controls,
      renderer: this.renderer,
      pmrem: this.pmrem,
      palette,
      assets,
    });

    this.scene.add(group);
    this.activeSceneDef = sceneDef;
    this.activeGroup = group;
    this.activeInstance = instance;

    this.resetCamera(false);
    this.setMood(this.state.mood);
    this.setSpeed(this.state.speed);
    this._emit();
  }

  flyToCamera(position, target, presetId = null, smooth = true) {
    this.state.cameraPreset = presetId;
    if (!smooth) {
      this._cameraAnim = null;
      this.camera.position.set(...position);
      this.controls.target.set(...target);
      this.controls.update();
      this._emit();
      return;
    }
    this._cameraAnim = {
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(...position),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(...target),
      progress: 0,
      duration: 1.15,
    };
    this._emit();
  }

  selectCameraPreset(presetId) {
    const preset = this.activeSceneDef?.cameraPresets?.find((p) => p.id === presetId);
    if (!preset) return;
    this.flyToCamera(preset.position, preset.target ?? [0, 0, 0], preset.id, true);
  }

  resetCamera(smooth = true) {
    const firstPreset = this.activeSceneDef?.cameraPresets?.[0];
    const pose = firstPreset || this.activeSceneDef?.camera;
    if (pose) {
      this.flyToCamera(pose.position, pose.target ?? [0, 0, 0], firstPreset?.id ?? null, smooth);
    }
  }

  setMood(moodId) {
    const moods = this.activeSceneDef?.moods || [];
    const palette = moods.find((m) => m.id === moodId);
    if (!palette) return;
    this.state.mood = moodId;
    if (palette.fogColor && this.scene.fog) {
      this.scene.fog.color.set(palette.fogColor);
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

    if (this._cameraAnim) {
      const a = this._cameraAnim;
      a.progress = Math.min(1, a.progress + rawDelta / a.duration);
      const ease = 1 - Math.pow(1 - a.progress, 3);
      this.camera.position.lerpVectors(a.fromPos, a.toPos, ease);
      this.controls.target.lerpVectors(a.fromTarget, a.toTarget, ease);
      if (a.progress >= 1) this._cameraAnim = null;
    }

    this.controls.update();

    this.activeInstance?.update?.({
      delta,
      rawDelta,
      elapsed: this.elapsed,
      pointer: this.pointer,
      camera: this.camera,
      renderer: this.renderer,
    });

    this.activeInstance?.beforeRender?.({
      renderer: this.renderer,
      camera: this.camera,
      delta,
      elapsed: this.elapsed,
    });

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
    this.pmrem?.dispose();
    this.renderer?.dispose();
  }
}
