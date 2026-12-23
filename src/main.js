import './styles/main.css';
import { StudioEngine } from './engine/StudioEngine.js';
import { SCENES, getSceneById } from './scenes/registry.js';
import { mountStudioHUD } from './ui/StudioHUD.js';

async function bootstrap() {
  const viewport = document.getElementById('viewport');
  const hudRoot = document.getElementById('hud-root');

  const engine = new StudioEngine(viewport);
  await engine.init();

  const hashMatch = window.location.hash.match(/scene=([a-z0-9-]+)/i);
  const initialScene = getSceneById(hashMatch?.[1]);
  engine.mountScene(initialScene);

  mountStudioHUD(hudRoot, { engine, scenes: SCENES });

  // Expose for live debugging in DevTools / Orca embedded browser
  window.__THREEJS_STUDIO__ = { engine, scenes: SCENES };
}

bootstrap().catch((err) => {
  console.error('[threejs-studio] Failed to initialize:', err);
  const viewport = document.getElementById('viewport');
  if (viewport) {
    viewport.innerHTML = `
      <div style="display:grid;place-items:center;height:100%;padding:24px;text-align:center;color:#e2e8f0;">
        <div>
          <h2 style="margin:0 0 8px;">WebGPU / WebGL 渲染器初始化失败</h2>
          <p style="margin:0;opacity:.75;font-size:14px;">${String(err?.message || err)}</p>
        </div>
      </div>
    `;
  }
});
