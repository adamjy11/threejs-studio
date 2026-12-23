# AGENTS.md — Three.js Studio 高品质 3D 动态网页工程与 Skills 标准

本仓库是基于 **Vite + Three.js 0.187.0（WebGPU + TSL）** 打造的写实级 3D 动态网页项目，完整对接 [threejs.cc/?cat=skills](https://threejs.cc/?cat=skills) 全部 26 项专业 Skills，适合在 **Orca** 中通过独立 Worktree 与 Bots 协作迭代。

## 1. 强制品质红线（以后所有场景必须遵守）

1. **拒绝“泥巴感 / 低模塑料感”**：
   - 写实自然地貌、岩石、悬崖、建筑主角禁止仅靠粗糙程序化噪波糊弄。优先采用 **CC0 实景扫描（Photogrammetry）模型（如 Poly Haven）+ 真实摄影 PBR 贴图（Albedo / OpenGL Normal / ARM 粗糙度与 AO）**。
   - 陡坡与地形材质必须使用**世界坐标三平面采样（Triplanar）或无拉伸 UV**，并区分潮间带湿岩反光（低粗糙度 + 暗化）与干燥岩面。
2. **必须做资产轻量化与开场预加载**：
   - 高模扫描网格上线前须经 Blender / `gltf-transform` 减面与 **WebP 贴图压缩**（尽量免额外 WASM 解码器），单场景总资产建议控制在 **3–10 MB**。
   - 页面入口必须接入 **`THREE.LoadingManager` 预加载遮罩与实时进度条**，待模型、PBR 贴图与 WebGPU 管线预热渲染完成后再平滑淡出，保证首帧即巅峰质感。
3. **写实海洋与天空参数标准**：
   - 使用 `ocean.tsl.js` 时，必须按场景尺度校准近岸网格与海底深度贴图精度（近岸单格 `<= 0.7 m`、海底贴图 `<= 0.5 m/texel`、最小波长覆盖 `>= 10` 顶点），杜绝近景尖刺三角折角。
   - 必须启用 `reflectionLayers` 白名单（仅倒映天空、3D 极光、主建筑、灯光，跳过重型贴地礁石），保持流畅帧率。
   - 极光、云雾、探照光束等大气效果须采用 **3D 立体层次（如多道蛇形飘动光幕 + 垂直磁力射线 + Fresnel 软边）**，禁止在天球上糊一团平面绿雾。
4. **Three.js 0.187.0 技术硬规范**：
   - 渲染入口：`import * as THREE from 'three/webgpu'` + `import { ... } from 'three/tsl'`，`vite.config.js` 中精确映射 `^three$` 到 `three/webgpu` 避免双实例警告。
   - 管线与计时：`await renderer.init()` → `THREE.RenderPipeline(renderer)` + `pass()` + `bloom()`；使用 `THREE.Timer` + `renderer.setAnimationLoop`；阴影用 `THREE.PCFShadowMap`；严禁 `Clock` / `PCFSoftShadowMap` / `PostProcessing`。
   - 路径与清理：`vite.config.js` 保持 `base: './'`，静态资源用相对路径 `./assets/...` 以兼容本地与 GitHub Pages 子路径；重复巨石/构件优先 `InstancedMesh`。
5. **发布前强制真机浏览器验收（Visual QA Gate）**：
   - 每次重大视觉改动，必须先在真实浏览器中启动预览，检查 **Console 0 Errors / 0 Warnings**，并对每个天色/模式逐帧截图肉眼审视光影、穿模、过曝、锯齿与帧率，**确认满意后再同步 GitHub**。

## 2. 项目目录约定

- `public/assets/models/`：经 Blender 减面与 WebP 压缩后的实景扫描 `.glb` 模型
- `public/assets/textures/`：1K/2K WebP 格式写实 PBR 贴图（`diffuse.webp` / `nor_gl.webp` / `arm.webp`）
- `src/engine/assetPreloader.js`：`THREE.LoadingManager` 预加载与模型 `Box3` 自动归一化
- `src/engine/StudioEngine.js`：WebGPU + RenderPipeline + 镜头平滑动效 + 顶层反射钩子（`beforeRender`）
- `src/env/`：环境与建筑模块（`ocean.tsl.js`、`proceduralSky.tsl.js`、`auroraCurtains.tsl.js`、`lighthouseBuilder.js`）
- `src/scenes/`：场景总装与注册表（`oceanLighthouse.js`、`registry.js`）
- `scripts/deploy-gh-pages.mjs`：零依赖发布 `dist/` 到 `gh-pages` 分支

## 3. `threejs.cc/?cat=skills` 技能路由（本机 `~/.agents/skills/` 已全量安装）

开始新主题开发前，先调用 **`threejs-director`** 规划顺序，再按需加载对应技能：
- **基础与资产**：`threejs-fundamentals`、`threejs-geometry`、`threejs-materials`、`threejs-lighting`、`threejs-textures`、`threejs-loaders`、`threejs-shaders`、`threejs-postprocessing`、`threejs-interaction`、`threejs-performance`、`threejs-asset-pipeline`
- **高阶 WebGPU/TSL 与世界构建**：`tsl-materials`（`glass`/`metal`/`paint`/`rust`/`water`/`material-composition`/`interior-mapping`）、`ocean-water`、`photo-sky`、`lighting`、`indirect-lighting`、`procedural-geometry`、`engineered-environments`、`megacity`、`station-maglev`、`greenhouse`、`snow-weather`、`card-grass`、`character-kit`、`jolt-driving`、`ngin`
- **Blender 资产压缩与烘焙**：`blender-hardsurface-modeling`、`blender-texture-baking`、`blender-export-pipelines`、`blender-asset-qa`

## 4. Orca 工作流

- 新需求 / 新主题在 Orca 中新建独立 Worktree，开发并本地预览（`npm run dev`）确认无误后，再合并 `main` 并运行 `npm run deploy` 同步 GitHub Pages。
