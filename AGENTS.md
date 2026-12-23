# AGENTS.md — Three.js Studio 工程与 Skills 路由指南

本仓库是基于 **Vite + Three.js 0.187.0（WebGPU + TSL）** 搭建的动态 3D 网页工作室底座，完整对接 [threejs.cc/?cat=skills](https://threejs.cc/?cat=skills) 全部 26 项专业 Skills，适合在 **Orca** 中通过多 Worktree 并行孵化与迭代不同主题的动态网页。

## 1. 技术硬规范（Three.js 0.187.0）

- **渲染入口**：统一使用 `import * as THREE from 'three/webgpu'` 与 `import { ... } from 'three/tsl'`。`WebGPURenderer` 必须在首次使用前 `await renderer.init()`，并自动在不支持 WebGPU 的浏览器中回退 WebGL 2。
- **后处理管线**：使用 `THREE.RenderPipeline(renderer)` + `pass(scene, camera)` + `three/addons/tsl/display/*`（禁止使用已废弃的 `PostProcessing` 或 WebGL 专属 `EffectComposer`）。
- **动画与计时**：统一使用 `THREE.Timer`（`timer.connect(document)` + `timer.update()`）和 `renderer.setAnimationLoop(...)`；禁止使用已废弃的 `THREE.Clock`。
- **阴影与色彩**：使用 `THREE.PCFShadowMap`（禁止 `PCFSoftShadowMap`）；`ACESFilmicToneMapping` + 默认 `SRGBColorSpace`；点光/聚光灯使用物理坎德拉强度（`decay = 2`）。
- **资源清理**：新增场景模块必须支持干净卸载，所有动态创建的几何体、材质、贴图交由 `src/engine/dispose.js` 释放，避免切换主题时显存泄漏。
- **静态构建路径**：`vite.config.js` 使用 `base: './'`，确保构建产物在本地、`gh-pages` 子路径及任意静态托管均可直接运行。

## 2. 项目目录约定

- `src/engine/StudioEngine.js`：WebGPURenderer + RenderPipeline + IBL + OrbitControls + Timer + 场景热切换核心
- `src/materials/tslPresets.js`：可复用 TSL 节点材质工厂（暴露 `material.userData.uniforms` 供实时调参，不重编译着色器）
- `src/scenes/`：每个动态网页主题独立一个模块，导出 `{ id, name, subtitle, tags, camera, create }` 并在 `src/scenes/registry.js` 注册
- `src/ui/StudioHUD.js`：极简玻璃拟态悬浮控制台与场景切换栏
- `scripts/deploy-gh-pages.mjs`：零依赖发布 `dist/` 到 `gh-pages` 分支的部署脚本

## 3. `threejs.cc/?cat=skills` 能力矩阵与调用路由

开始新主题开发前，先按场景复杂度调用 **`threejs-director`** 确定技能加载顺序，再读取对应的本机已安装技能（均位于 `~/.agents/skills/`）：

### 核心 Three.js 基础与管线（CloudAI-X/threejs-skills）
- `threejs-fundamentals`：场景、相机、WebGPU/WebGL 渲染器、Timer、清理
- `threejs-geometry`：`BufferGeometry`、`InstancedMesh`、合并与包围球
- `threejs-materials` / `threejs-textures`：PBR 材质、贴图色彩空间与 UV
- `threejs-lighting`：物理光照单位、阴影、SunLight、PMREM 环境光
- `threejs-animation`：`AnimationMixer`、骨骼/变形动画与过渡
- `threejs-loaders` / `threejs-asset-pipeline`：GLB/glTF、Draco/Meshopt/KTX2 压缩优化
- `threejs-shaders` / `threejs-postprocessing`：TSL 节点着色器、RenderPipeline、Bloom/DOF/AO
- `threejs-interaction` / `threejs-performance`：射线拾取、交互控制、Draw Call 与帧率优化
- `threejs-react-three-fiber` / `react-three-fiber`：如需 React 生态融合时参考

### 高阶程序化 3D、TSL 物理材质与世界构建（wolffe/three.js-skills）
- **总控路由**：`threejs-director`（多领域大场景必读第一站）
- **程序化几何与环境**：`procedural-geometry`、`engineered-environments`、`megacity`、`station-maglev`、`greenhouse`、`pipes`、`signage`
- **TSL 物理材质家族**：`tsl-materials` → `glass`、`metal`、`paint`、`rust`、`water`、`interior-mapping`、`material-composition`
- **自然户外与天气**：`photo-sky`、`lighting`、`indirect-lighting`、`ocean-water`、`card-grass`、`far-shade`、`snow-weather`
- **交互角色与物理载具**：`character-kit`（含 walking/camera/model/input）、`jolt-driving`、`ngin`

### 3D 资产与拓展管线
- **Blender 管线**：`blender-hardsurface-modeling`、`blender-texture-baking`、`blender-export-pipelines`、`blender-asset-qa`
- **角色动画**：`threejs-fbx-mixamo`
- **跨引擎参考**：`babylonjs`

## 4. Orca 多 Worktree 开发流

- 构思新动态网页主题时，在 Orca 中新建独立 Worktree（如 `theme/cyber-ocean`），在该分支编写 `src/scenes/<theme>.js` 并注册。
- 启动 `npm run dev`，直接在 Orca 内置浏览器预览并用 **Image Markup** 标注修改建议。
- 完成后合并到 `main` 并运行 `npm run deploy`，即可一键发布到 GitHub Pages 在线访问。
