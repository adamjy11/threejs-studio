import { MOOD_PALETTES } from '../materials/tslPresets.js';

export function mountStudioHUD(root, { engine, scenes }) {
  let hudHidden = false;

  root.innerHTML = `
    <div class="hud-layer" data-hidden="false">
      <header class="hud-top">
        <div class="hud-brand glass-card">
          <div class="brand-row">
            <span class="status-dot" aria-hidden="true"></span>
            <span class="brand-title">THREE.JS STUDIO</span>
            <span class="pill" id="hud-backend">WebGPU</span>
            <span class="pill pill-muted" id="hud-fps">60 FPS</span>
          </div>
          <h1 class="scene-title" id="hud-scene-title">流光雕塑</h1>
          <p class="scene-subtitle" id="hud-scene-subtitle"></p>
        </div>

        <div class="hud-actions">
          <nav class="scene-switcher glass-card" id="hud-scene-switcher" aria-label="场景切换"></nav>
          <button type="button" class="icon-btn glass-card" id="hud-toggle-btn" title="隐藏/显示界面 (H)">
            隐藏界面
          </button>
        </div>
      </header>

      <footer class="hud-bottom">
        <div class="hud-meta glass-card">
          <div class="tag-list" id="hud-tags"></div>
          <div class="hint-line">拖拽旋转 · 滚轮缩放 · 移动鼠标实时交互 · <code>H</code> 隐藏 UI · <code>Space</code> 暂停 · <code>R</code> 复位镜头</div>
        </div>

        <section class="hud-controls glass-card" aria-label="实时参数控制">
          <div class="control-row">
            <span class="control-label">色板氛围</span>
            <div class="mood-group" id="hud-moods"></div>
          </div>
          <div class="control-row">
            <label class="control-label" for="ctl-bloom">辉光强度</label>
            <input id="ctl-bloom" type="range" min="0" max="1.2" step="0.02" value="0.48" />
            <span class="control-val" id="val-bloom">0.48</span>
          </div>
          <div class="control-row">
            <label class="control-label" for="ctl-speed">动态速率</label>
            <input id="ctl-speed" type="range" min="0" max="2.2" step="0.05" value="1.00" />
            <span class="control-val" id="val-speed">1.00x</span>
          </div>
          <div class="control-buttons">
            <button type="button" class="btn-chip" id="btn-pause">暂停动效</button>
            <button type="button" class="btn-chip" id="btn-orbit">自动环绕: 开</button>
            <button type="button" class="btn-chip" id="btn-reset">复位视角</button>
          </div>
        </section>
      </footer>
    </div>

    <button type="button" class="hud-restore glass-card" id="hud-restore-btn" hidden>
      显示控制台 (H)
    </button>
  `;

  const layer = root.querySelector('.hud-layer');
  const restoreBtn = root.querySelector('#hud-restore-btn');
  const toggleBtn = root.querySelector('#hud-toggle-btn');
  const backendEl = root.querySelector('#hud-backend');
  const fpsEl = root.querySelector('#hud-fps');
  const titleEl = root.querySelector('#hud-scene-title');
  const subtitleEl = root.querySelector('#hud-scene-subtitle');
  const tagsEl = root.querySelector('#hud-tags');
  const switcherEl = root.querySelector('#hud-scene-switcher');
  const moodsEl = root.querySelector('#hud-moods');
  const bloomInput = root.querySelector('#ctl-bloom');
  const bloomVal = root.querySelector('#val-bloom');
  const speedInput = root.querySelector('#ctl-speed');
  const speedVal = root.querySelector('#val-speed');
  const pauseBtn = root.querySelector('#btn-pause');
  const orbitBtn = root.querySelector('#btn-orbit');
  const resetBtn = root.querySelector('#btn-reset');

  // Render scene tabs
  for (const s of scenes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'scene-tab';
    btn.dataset.sceneId = s.id;
    btn.textContent = s.name;
    btn.addEventListener('click', () => {
      engine.mountScene(s);
      window.history.replaceState(null, '', `#scene=${s.id}`);
    });
    switcherEl.appendChild(btn);
  }

  // Render mood pills
  for (const mood of Object.values(MOOD_PALETTES)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mood-pill';
    btn.dataset.moodId = mood.id;
    btn.innerHTML = `<span class="swatch" style="background:${mood.accent}"></span>${mood.label}`;
    btn.addEventListener('click', () => engine.setMood(mood.id));
    moodsEl.appendChild(btn);
  }

  const setHudHidden = (hidden) => {
    hudHidden = hidden;
    layer.dataset.hidden = String(hidden);
    restoreBtn.hidden = !hidden;
  };

  toggleBtn.addEventListener('click', () => setHudHidden(true));
  restoreBtn.addEventListener('click', () => setHudHidden(false));

  bloomInput.addEventListener('input', (e) => engine.setBloomStrength(e.target.value));
  speedInput.addEventListener('input', (e) => engine.setSpeed(e.target.value));
  pauseBtn.addEventListener('click', () => engine.togglePaused());
  orbitBtn.addEventListener('click', () => engine.toggleAutoRotate());
  resetBtn.addEventListener('click', () => engine.resetCamera());

  const onKeyDown = (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.key === 'h' || e.key === 'H') setHudHidden(!hudHidden);
    else if (e.key === ' ') {
      e.preventDefault();
      engine.togglePaused();
    } else if (e.key === 'r' || e.key === 'R') {
      engine.resetCamera();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const unsubscribe = engine.subscribe((snap) => {
    backendEl.textContent = snap.backend;
    backendEl.dataset.backend = snap.backend.toLowerCase();
    fpsEl.textContent = `${snap.fps} FPS`;

    const activeScene = scenes.find((s) => s.id === snap.sceneId) || scenes[0];
    if (activeScene) {
      titleEl.textContent = activeScene.name;
      subtitleEl.textContent = activeScene.subtitle;
      tagsEl.innerHTML = (activeScene.tags || [])
        .map((t) => `<span class="tag-chip">${t}</span>`)
        .join('');
    }

    for (const btn of switcherEl.querySelectorAll('.scene-tab')) {
      btn.classList.toggle('active', btn.dataset.sceneId === snap.sceneId);
    }
    for (const btn of moodsEl.querySelectorAll('.mood-pill')) {
      btn.classList.toggle('active', btn.dataset.moodId === snap.mood);
    }

    bloomInput.value = String(snap.bloomStrength);
    bloomVal.textContent = snap.bloomStrength.toFixed(2);
    speedInput.value = String(snap.speed);
    speedVal.textContent = `${snap.speed.toFixed(2)}x`;
    pauseBtn.textContent = snap.paused ? '继续动效' : '暂停动效';
    orbitBtn.textContent = `自动环绕: ${snap.autoRotate ? '开' : '关'}`;
  });

  return () => {
    window.removeEventListener('keydown', onKeyDown);
    unsubscribe();
  };
}
