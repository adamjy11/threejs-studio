# 孤岛灯塔 · Three.js Studio

基于 **Vite + Three.js 0.187.0（WebGPU + TSL）** 打造的写实 3D 动态网页：**极光星夜 / 暮色金潮 / 蓝调微光**下的动态海洋与孤岛灯塔，融合 **Poly Haven CC0 实景扫描礁石模型 + 写实 PBR 贴图预加载**、Gerstner 物理海洋与 3D 立体丝绸极光帷幕。

## 在线体验

- **GitHub Pages**：https://adamjy11.github.io/threejs-studio/

## 核心视觉与技术特性

- **实景扫描海岸悬崖与礁石（预加载保证质感）**：内置 `THREE.LoadingManager` 开场预加载进度条，加载经 Blender 减面 + WebP 压缩的 CC0 实景扫描悬崖（`coastal_cliff_01.glb`）、潮间带礁石盘（`coast_rocks_01.glb`）与 360° 扫描海岸巨石（`boulder_01.glb`，`InstancedMesh` 单次绘制），搭配三平面 PBR 岩壁贴图与潮间带湿岩暗化。
- **WebGPU + TSL 写实海洋（`ocean.tsl.js`）**：16 阶 Gerstner 环形涌浪（0.66 m 近岸高密网格 + 0.5 m 海底深度贴图）、Beer-Lambert 深浅水光吸收、焦散、岸线泡沫、实时顶层平面倒影，以及双旋转灯塔探照灯海面投射。
- **3D 立体丝绸极光帷幕（`auroraCurtains.tsl.js`）**：4 道高空蛇形飘动光幕，具备 3D 顶点波浪起伏、锐利跳动下边缘、高频垂直磁力射线光柱与物理海拔光谱（洋红底缘 → 翡翠绿 → 青蓝 → 紫罗兰），并实时倒映于海面。
- **全程序化海事灯塔与活态细节**：红白风化石砌塔身、凹陷暖光塔窗、铸铁回廊栏杆、物理折射玻璃灯室、铜绿穹顶、内部旋转菲涅尔透镜与双体积光束、守塔人石屋、木质栈桥及通过 `ocean.surfaceHeightAt` 随浪起伏的小木船。
- **一键切换天色与机位**：支持 **极光星夜 / 暮色金潮 / 蓝调微光** 与 **海面远眺 / 灯塔特写 / 海岸俯瞰** 镜头平滑动效。

## 本地运行与发布

```bash
# 安装依赖
npm install

# 启动本地开发预览
npm run dev

# 生产构建
npm run build

# 构建并发布到 GitHub Pages (gh-pages 分支)
npm run deploy
```

## 快捷键

- `H`：隐藏 / 显示控制界面
- `Space`：暂停 / 继续动态效果
- `R`：复位镜头视角

## 资产致谢（CC0 Public Domain）

- 海岸悬崖、礁石、巨石 3D 扫描模型与岩壁 PBR 贴图来自 [Poly Haven](https://polyhaven.com/)（CC0 开源协议），已通过 Blender 减面与 WebP 纹理优化打包至 `public/assets/`。
