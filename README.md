# Three.js Studio

基于 **Vite + Three.js 0.187.0（WebGPU + TSL）** 打造的模块化 3D 动态网页工作室底座，完整接入 [threejs.cc/?cat=skills](https://threejs.cc/?cat=skills) 的 26 项 Three.js / TSL / 程序化场景 / Blender 技能体系，支持直接在 **GitHub Pages** 在线运行，并天然适配 **Orca** 多 Agent / 多 Worktree 协作开发。

## 在线预览

- GitHub Pages：`https://adamjy11.github.io/threejs-studio/`

## 特性

- **WebGPU + TSL 渲染管线**：原生 `WebGPURenderer` + `THREE.RenderPipeline` + TSL Bloom 后处理，在不支持 WebGPU 的浏览器上自动回退 WebGL 2。
- **模块化主题插槽**：在 `src/scenes/` 新增场景模块并注册到 `src/scenes/registry.js`，即可随时扩展或切换动态网页主题，支持 `#scene=<id>` 链接直达。
- **内置 2 个零外部资源程序化 Starter 场景**：
  - **流光雕塑（Kinetic Atelier）**：TSL 虹彩液态金属核心、折射玻璃棱镜、InstancedMesh 轨道光粒、程序化脉动网格地面。
  - **引力波场（TSL Wave Field）**：GPU 实时 TSL 顶点位移波场、鼠标涟漪交互、悬浮方碑与大气光环。
- **一键部署到 GitHub Pages**：内置 `npm run deploy`，零额外依赖将构建产物推送到 `gh-pages` 分支。

## 本地运行与发布

```bash
# 安装依赖
npm install

# 启动本地开发服务器
npm run dev

# 生产构建
npm run build

# 构建并一键发布到 GitHub Pages (gh-pages 分支)
npm run deploy
```

## 快捷键

- `H`：隐藏 / 显示控制界面（纯享 3D 画布）
- `Space`：暂停 / 继续动态效果
- `R`：复位相机视角

## Skills 与 Agent 协作

项目根目录的 `AGENTS.md` / `CLAUDE.md` 已写入 `threejs.cc/?cat=skills` 全部 26 项 Skills 的分工与 Three.js `0.187.0` 工程规范。在 Orca 中使用 Antigravity、Claude Code、Codex 或 Gemini 打开本项目即可直接按需调度对应技能。
