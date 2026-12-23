import './styles/main.css';
import { StudioEngine } from './engine/StudioEngine.js';
import { preloadCoastalAssets } from './engine/assetPreloader.js';
import { SCENES, getSceneById } from './scenes/registry.js';
import { mountStudioHUD } from './ui/StudioHUD.js';

async function bootstrap() {
  const viewport = document.getElementById('viewport');
  const hudRoot = document.getElementById('hud-root');
  const preloader = document.getElementById('preloader');
  const barEl = document.getElementById('preloader-bar');
  const pctEl = document.getElementById('preloader-pct');
  const detailEl = document.getElementById('preloader-detail');
  const labelEl = document.getElementById('preloader-label');

  const setProgress = (percent, detail, label) => {
    if (barEl) barEl.style.width = `${percent}%`;
    if (pctEl) pctEl.textContent = `${percent}%`;
    if (detailEl && detail) detailEl.textContent = detail;
    if (labelEl && label) labelEl.textContent = label;
  };

  setProgress(8, '启动 WebGPU 渲染后端...');
  const engine = new StudioEngine(viewport);
  await engine.init();

  setProgress(15, '预加载实景扫描礁石与 PBR 贴图...');
  const assets = await preloadCoastalAssets({
    renderer: engine.renderer,
    onProgress: ({ percent, label }) => {
      const scaled = Math.min(92, 15 + Math.round(percent * 0.77));
      setProgress(scaled, label);
    },
  });

  setProgress(96, '构建写实海面与着色器管线...', '即将进入孤岛灯塔...');
  const hashMatch = window.location.hash.match(/scene=([a-z0-9-]+)/i);
  const initialScene = getSceneById(hashMatch?.[1]);
  engine.mountScene(initialScene, assets);
  mountStudioHUD(hudRoot, { engine, scenes: SCENES });

  window.__THREEJS_STUDIO__ = { engine, scenes: SCENES, assets };

  // Let WebGPU render two initial frames before fading out the preloader curtain
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  setProgress(100, '全部实景资源就绪');
  if (preloader) preloader.dataset.done = 'true';
}

bootstrap().catch((err) => {
  console.error('[threejs-studio] Failed to initialize:', err);
  const labelEl = document.getElementById('preloader-label');
  const detailEl = document.getElementById('preloader-detail');
  if (labelEl) labelEl.textContent = '渲染器或资源加载失败';
  if (detailEl) detailEl.textContent = String(err?.message || err);
});
