# Development Log — MagicBeads MVP

## D1: 项目初始化与环境配置 ✅
**日期**: 2026-05-12
**状态**: 已完成

### 完成项
- [x] UniApp Vue 3 + Vite 项目初始化
- [x] 目录结构创建（src/core/, src/pages/, src/components/, src/services/, src/store/）
- [x] pages.json 配置（3 页面路由 + tabBar）
- [x] manifest.json 配置（微信小程序 + 云函数目录）
- [x] Pinia 状态管理配置（store/pattern.js）
- [x] Docker 开发环境（Dockerfile + docker-compose.yml）

### 确定的项目结构
```
src/
├── pages/
│   ├── index/index.vue      # 首页（上传+尺寸选择）
│   ├── result/index.vue      # 图纸结果页（Tab: 彩色/色号/清单）
│   └── history/index.vue     # 历史记录页
├── core/                     # 纯算法层，禁止引用 uni.*/wx.*
│   ├── color-space.js        # RGB↔LAB（D2）
│   ├── ciede2000.js          # 色差算法（D3）
│   ├── color-matcher.js      # 通配匹配器（D3）
│   ├── pixelate.js           # 图片像素化（D4）
│   └── render.js             # 图纸渲染（D5）
├── data/                     # 色卡数据（D2）
│   └── mard-colors.json
├── components/               # UI 组件
├── services/                 # 小程序服务层
├── store/pattern.js          # Pinia 状态
├── App.vue / main.js / pages.json / manifest.json
```

### Docker 环境映射
| 项 | 路径 |
|----|------|
| 源码挂载 | `. → /app` |
| 编译输出 | `dist/dev/mp-weixin/`（宿主机直接可访问） |
| 微信开发者工具导入 | `/Users/ketchup/CursorProjects/MagicBeads/dist/dev/mp-weixin` |
| node_modules | named volume `magicbeads_node_modules`（不污染宿主机） |

### 已确定的接口规范

#### ColorItem
```typescript
{
  code: string        // 色号: 'A1', 'B12'
  hex: string         // HEX 值: '#FAF4C8'
  rgb: [number, number, number]  // [0-255, 0-255, 0-255]
  lab: [number, number, number]  // CIE L*a*b* 预计算值
  series: string      // 系列: 'A', 'B', 'C', ...
}
```

#### ColorMatcher 接口
```typescript
{
  loadCard(brandId: string): Promise<void>
  match(rgb: [number, number, number]): ColorItem
  matchBatch(rgbArray: [number, number, number][]): ColorItem[]
}
```

### Errors
| Error | Resolution |
|-------|------------|
| UniApp 版本号不存在 (3.0.0-4060620250129001) | 查询 npm registry，改为 `3.0.0-alpha-5000820260508001` |
| 编译报错 ENOENT src/manifest.json | UniApp Vue 3 需要 src/ 作为源目录，移动配置文件到 src/ |

---

## D2: 色卡数据与色彩空间转换 ✅
**日期**: 2026-05-12
**状态**: 已完成

### 完成项
- [x] `src/core/color-space.js` — sRGB→Linear→XYZ→L*a*b* 完整转换链
  - 正向: rgbToLab, rgbToLinear, linearToXYZ, xyzToLab
  - 反向: labToXYZ, xyzToLinear, labToRgb (render.js 需要)
  - 工具: hexToRgb, rgbToHex, batchRgbToLab
  - 含完整 CIE 数学注释 (D65 白点, gamma 校正, 分段函数)
- [x] `src/data/mard-colors.json` — 291 色，每色含 code/hex/rgb/lab/series
  - LAB 值通过 color-space.js 预计算
  - 验证: H7(黑)=[0,0,0], T1(白)=[100,0,0] ✅

### 接口确认
```
ColorItem: { code: string, hex: string, rgb: [R,G,B], lab: [L,a,b], series: string }
```
- rgb 范围 [0-255]
- L 范围 [0-100], a/b 理论范围约 [-128, 127]

### Errors
| Error | Resolution |
|-------|------------|
| color-space.js 使用 ESM export, Node CJS 无法直接 import | 生成脚本用 .mjs 后缀内联函数 |

---

## D3: 颜色匹配引擎 ✅
**日期**: 2026-05-12
**状态**: 已完成

### 完成项
- [x] `src/core/ciede2000.js` — CIEDE2000 ΔE*00 色差算法
  - `deltaE(lab1, lab2)` — 标准版，含完整注释
  - `deltaEFlat(L1,a1,b1,L2,a2,b2)` — 内联版，避免数组解构开销
  - `findNearest(lab, labFlat, cardIndex)` — 批量最近色查找
  - 含 ΔL'/ΔC'/ΔH' 加权函数 + RT 蓝色区域特殊校正
- [x] `src/core/color-matcher.js` — 通配色号匹配器（品牌无关）
  - `ColorMatcher` 类: loadCard / match / matchBatch / getColor / count / brandId
  - LAB 预计算存储为 Float64Array（缓存友好）
  - matchBatch 内联 rgbToLab，零中间对象分配
  - 导出单例 + 类（单例简单场景，类多品牌场景）
- [x] 验证测试
  - Sharma 参考值: pairs 1-3 精确通过 (2.0425, 2.8615, 3.4412)
  - 291 色自匹配: 290/291 精确（R11/Q4 为同色）
  - 近似色测试: 9/10 通过（深灰匹配黑色为正确行为）
  - 性能基准: 40000×291 匹配 = 3635ms (Node.js，浏览器 JIT 将更快)

### 关键 Bug 修复
| Bug | 根因 | 修复 |
|-----|------|------|
| Sharma pairs 1-3 计算错误 | atan2 返回 [-π,π]，CIEDE2000 要求 [0,2π) | h' 归一化 `if (h1p < 0) h1p += 2π` |
| RT 蓝色校正项值错误 | 负色调角导致 (hpAvgDeg-275) 计算偏差 | 同上，归一化后 hpAvg 正确 |

### Errors
| Error | Resolution |
|-------|------------|
| `*/` in comment breaking Function() test | 改注释文本避免正则歧义 |

---

## D4: 图片像素化 + 首页 UI ✅
**日期**: 2026-05-12
**状态**: 已完成

### 完成项
- [x] `src/core/pixelate.js` — 图片像素化处理
  - `pixelate(imagePath, gridSize, canvas, ctx)` — Canvas 缩放 + RGB 提取
  - `processImage(imagePath, gridSize, canvas, ctx, matcher)` — 像素化 + 颜色匹配流水线
  - 输出扁平 Uint8Array RGB + Int32Array 色卡索引
- [x] 首页 UI 完善
  - 离屏 Canvas 2D 节点用于像素采样
  - 生成中 loading 状态
  - 完整流程: 上传 → 选尺寸 → 像素化 → 颜色匹配 → 材料清单统计 → 跳转结果页
  - `buildMaterialList()` 统计色号使用数量并按数量降序排列
- [x] Pinia store 增加 `generating` 状态

### Errors
| Error | Resolution |
|-------|------------|
| color-matcher.js `*/` 注释导致 "Expression expected" | 同 D3 修复，移除正则表达式风格的注释文本 |

---

## D5: 图纸渲染 + GridViewer + 结果页 ✅
**日期**: 2026-05-12
**状态**: 已完成

### 完成项
- [x] `src/core/render.js` — 图纸渲染引擎
  - `renderColorGrid()` — 彩色网格: 色块填充 + 网格线
  - `renderCodeGrid()` — 色号网格: 色块 + 色号文字 (自动根据背景亮度选择黑/白字)
  - `canvasToTempFile()` — Canvas 导出为临时图片
  - 性能优化: 格子 <20px 自动隐藏文字, 格子 <4px 隐藏网格线
  - 最大 Canvas 边 4096px, 自动计算 cellSize
- [x] `src/components/GridViewer/index.vue` — 可缩放网格查看器
  - 双指缩放 (pinch zoom) 以双指中心为锚点
  - 单指拖动平移
  - 底部滑动条缩放控制 + 百分比显示
  - 通过 `defineExpose` 暴露 `getCanvasNode()` 供父组件渲染
- [x] `src/components/MaterialList/index.vue` — 材料清单组件
  - 色号列表: 色块 + 色号 + 数量
  - 顶部统计: 总颗数 + 颜色种数
- [x] `src/pages/result/index.vue` — 结果页完整实现
  - Tab 切换: 彩色网格 / 色号网格 / 材料清单
  - 切换 Tab 时自动重新渲染对应网格
  - 保存到相册 (含权限处理)
  - 分享按钮 (open-type="share")

### 渲染架构
```
Pinia gridData → renderColorGrid/renderCodeGrid → Canvas 2D
                                                    ↓
                                              canvasToTempFilePath → 保存/分享
```

### 关键设计决策
| 决策 | 原因 |
|------|------|
| 文字颜色按背景亮度自动切换 | 深色背景白色字, 浅色背景黑色字, 保证可读性 |
| 格子 <20px 隐藏文字 | 200×200 时 cellSize≈20px, 文字勉强可辨 |
| 双指缩放以触点中心为锚点 | 符合用户操作直觉, 避免图片跳变 |

---

## D5+D8: UI 重设计 (Pixel Art 设计系统) ✅
**日期**: 2026-05-12
**状态**: 已完成

### 设计系统
基于 ui-ux-pro-max skill 生成 Pixel Art 设计系统:
- **风格**: Pixel Art (8-bit retro, playful, craft) — 完美匹配拼豆像素化主题
- **配色**: Canvas neutral (#09090B / #FAFAFA) + Creative pink accent (#EC4899)
- **圆角**: 像素风格 4/8/12px，非大圆角
- **交互**: 最小触摸 44pt，加载动画用像素方块旋转

### 重设计文件
| 文件 | 变更 |
|------|------|
| `uni.scss` | 全局设计令牌: 品牌色/语义色/间距/字号，覆盖 UniApp 默认变量 |
| `App.vue` | 全局 page 样式 + 按钮重置 |
| `pages/index/index.vue` | 品牌头部 (PIXEL badge + 标题) + 像素风格上传区 + 尺寸预设芯片 + 黑色 CTA |
| `components/GridViewer/index.vue` | 自定义缩放条 (进度条 + +/- 按钮 + 百分比徽标) + 拖动提示 |
| `components/MaterialList/index.vue` | 统计栏 (总颗数/颜色种数) + 序号 + 色块卡片行 |
| `pages/result/index.vue` | 粉色 Tab 指示器 + 黑色保存按钮 + 浅灰分享按钮 |
| `pages/history/index.vue` | 像素网格空状态 + CTA 按钮 |

### 设计规范遵循
- [x] 触摸目标 >=44pt (按钮 88-96rpx)
- [x] 8px 最小间距 (间距系统 4/8/12/16/20/24/32rpx)
- [x] 文字对比度 4.5:1+ (黑底白字 / 白底深灰字)
- [x] 按下反馈 (active opacity)
- [x] 禁用状态清晰 (灰色 #D4D4D8)
- [x] 语义色令牌 (非硬编码 hex)
- [x] 无 emoji 图标 (使用像素点阵和 CSS 形状)

---

## D7: 全流程联调修复 ✅
**日期**: 2026-05-12
**状态**: 已完成

### 修复清单

#### D7-1: Canvas DPR 适配
- **问题**: 高清屏 (dpr=3 如 iPhone 14/15) 下网格线过细甚至消失，文字模糊
- **根因**: Canvas 物理像素 = CSS 像素 × dpr，未乘 dpr 导致渲染分辨率不足
- **修复**: `render.js` 中 `canvas.width = cw * dpr` + `ctx.scale(dpr, dpr)`
- **网格线**: `lineWidth = 1 / dpr` 保证始终 1 物理像素
- **文字**: DPR 缩放后自动清晰

#### D7-2: GridViewer 手势冲突
- **问题**: 双指缩放/单指拖动触发页面下拉刷新或整体滚动
- **修复**: 三层防御
  1. GridViewer view 添加 `disable-scroll` + `catchtouchmove`
  2. `@touchmove.stop.prevent` 阻止事件冒泡
  3. 结果页 `pages.json` 配置 `"disableScroll": true`
  4. 添加 `@touchcancel="onTouchEnd"` 处理中断

#### D7-3: 保存权限闭环
- **问题**: 用户首次拒绝权限后无法再次保存，缺乏引导
- **修复**: 完整权限流程
  1. `checkAlbumAuth()`: 保存前用 `uni.getSetting()` 检查是否之前已拒绝
  2. 若已拒绝 → 直接弹出引导对话框 (`uni.openSetting`)
  3. 保存失败时 → `isAuthDeny()` 识别 auth deny 错误 → 引导去设置
  4. 非权限错误 → 显示 "保存失败，请重试"

### 其他更新
- `pages.json` tabBar 选中色更新为 `#09090B`（匹配设计系统）

---

## D8+: 业务逻辑重设计 — 非正方形 + 透明 + 完整图纸导出 ✅
**日期**: 2026-05-12
**状态**: 已完成

### 变更概述
1. 非正方形图片支持 (最长边 = gridSize, 短边按比例)
2. PNG 透明底 → H1 (纯白 #FDFBFF)，计入材料清单
3. 显示/保存分离：App 内只渲染彩色预览，保存导出完整图纸

### 完整图纸布局算法 (renderFullPattern)

```
┌────────────────────────────────────────────┐
│  标题区 (60px)                              │
│  "MagicBeads 拼豆图纸"                      │
│  {W}×{H} | {N}色 | {M}颗拼豆               │
├────────────────────────────────────────────┤
│  上标尺 (32px) — 数字 1,2,3...连续标注       │
├────┬───────────────────────────────┬───────┤
│左  │                               │右     │
│标  │  网格区 (色块 + 色号)          │标     │
│尺  │  每10格加粗深色线              │尺     │
│32px│  cellSize >= 30px             │32px   │
│    │                               │       │
├────┴───────────────────────────────┴───────┤
│  下标尺 (32px)                              │
├────────────────────────────────────────────┤
│  材料清单 — 动态高度 (矩阵排版)              │
│  每行 10 项: [色块][色号][×数量]             │
│  总行数 = ceil(颜色数 / 10)                  │
│  清单高度 = 总行数 × 32px + 44px             │
├────────────────────────────────────────────┤
│  安全底边距 (100px)                          │
└────────────────────────────────────────────┘
```

### 布局计算公式
```
cs = min(30, floor((4096 - overhead) / gridSize))  // 自适应 cellSize
cs = max(cs, 10)                                     // 最小可读性
dpr = (W*2 <= 4096 && H*2 <= 4096) ? 2 : 1          // 超限降 dpr

清单:
  lCols = 10
  lRows = ceil(materialList.length / lCols)
  lH = lRows * 32 + 44

总尺寸:
  W = pad(28) + ruler(32) + gridW*cs + ruler(32) + pad(28)
  H = pad + titleH(60) + ruler + gridH*cs + ruler + 24 + lH + 100(安全边距)
```

### 尺寸自适应策略
| 网格尺寸 | cellSize | Canvas CSS | dpr | 导出像素 |
|----------|----------|-----------|-----|---------|
| 20×20 | 30 | ~740×900 | 2 | 1480×1800 |
| 50×50 | 30 | ~1640×1800 | 2 | 3280×3600 |
| 100×100 | 18 | ~1940×2080 | 2 | 3880×4160 |
| 200×200 | 10 | ~2100×2260 | 1 | 2100×2260 |

### 修改文件
| 文件 | 变更 |
|------|------|
| `pixelate.js` | RGBA 提取 + 非正方形 + 透明→H1 |
| `render.js` | 新增 renderFullPattern(), 自适应 cellSize/dpr |
| `result.vue` | 离屏 Canvas 导出完整图纸, 显示/保存分离 |
| `index.vue` | 尺寸标签 "最长边" + 单位 "格" |
| `GridViewer` | getSystemInfoSync → getWindowInfo 消除弃用警告 |

### 修复的错误
| Error | Resolution |
|-------|------------|
| `console.time is not a function` | 微信小程序真机不支持，移除所有 console.time/timeEnd |
| Canvas 节点获取失败 | `createSelectorQuery().in(instance.proxy \|\| instance)` |
| canvasToTempFilePath native buffer exceed size limit | 自适应 cellSize + 超限时降 dpr=1 |
| wx.getSystemInfoSync deprecated | 优先 wx.getWindowInfo()，fallback uni.getSystemInfoSync() |
| LifeCycle.load fail: Cannot set a non-pending waiting value | 响应式更新在页面生命周期完成前触发，改为 setTimeout 延迟 |
| ctx.scale 双重调用 bug | renderFullPattern 中 finalDpr 和 dpr 两次 scale，合并为一次 |
| 彩色/色号 Tab 预览白屏 | 三重修复: v-if→v-show, 固定 canvasId, getCanvasWithRetry 重试机制 |

### Tab 预览白屏 Bug 成因与最终修复

**根因**: 微信小程序 Canvas 2D 节点引用在跨组件/Tab 切换场景下不稳定。无论采用"父组件渲染"还是"组件自治"模式，Canvas 2D 节点在 Tab 切换后都无法正常绑定 context，导致 `fillRect`/`fillText` 无效。

**尝试过的修复（均失败）**:
1. `v-if`→`v-show` + 固定 canvasId + 重试机制 — 仍然白屏
2. "组件自治"重构: GridViewer 自己管理 Canvas + `onReady` 渲染 — 仍然白屏

**最终修复 (预览降级策略 — Canvas→Image)**:
- 放弃在 GridView 内实时 Canvas 绘图
- 页面加载时，用离屏 Canvas 分别渲染彩色/色号网格，调用 `canvasToTempFilePath` 生成临时图片
- GridViewer 改为纯 `<image>` 标签 + 缩放手势容器，接收 `imageUrl` 显示
- Tab 切换仅切换传入的 URL，无 Canvas 操作
- 保存功能继续使用 `renderFullPattern()` 在离屏 Canvas 上渲染完整图纸

**架构变更**:
```
旧: gridData → renderColorGrid → GridViewer Canvas (实时绘制)
新: gridData → renderColorGrid → canvasToTempFile → colorUrl → GridViewer <image>
    gridData → renderCodeGrid  → canvasToTempFile → codeUrl  → GridViewer <image>
    gridData → renderFullPattern → canvasToTempFile → saveImageToPhotosAlbum
```

**修改文件**:
| 文件 | 变更 |
|------|------|
| `GridViewer/index.vue` | 移除 Canvas，改为 `<image>` + 缩放手势，props: imageUrl/imageWidth/imageHeight |
| `result/index.vue` | 预览降级: onReady 时生成 colorUrl/codeUrl，Tab 切换传 URL；共用一个离屏 Canvas |

### Errors
| Error | Resolution |
|-------|------------|
| Tab 彩色/色号预览白屏 | 预览降级: Canvas→Image，避免小程序 Canvas 2D 跨组件不稳定问题 |

---

## D9: Canvas→Image 降级 + CSS 布局修复 ✅
**日期**: 2026-05-13
**状态**: 已完成

### 问题背景
Canvas→Image 降级后，Console 正确输出了 tempFilePath (`wxfile://tmp_xxx.png`)，图片也成功 load (2997×4050)，但 GridViewer 依然白屏。只有一条绿色边框可见，说明组件渲染了但高度为 0。

### 排查过程

#### 第一阶段: Canvas 导出可靠性
| 排查项 | 结果 |
|--------|------|
| 离屏 Canvas `display:none` 导致导出失败 | 改为 `position: fixed; left: -9999px;` 只偏移不隐藏 |
| Canvas 2D 异步渲染，立即导出为空白 | 加 `waitForRender()` (80ms setTimeout) |
| 两次 render 复用同一 Canvas 尺寸冲突 | 串行执行，每次 `renderAndExport()` 重新获取 Canvas 节点 |
| 一次性更新响应式数据 | 两个 export 完成后再统一赋值 `colorUrl/codeUrl/previewWidth/previewHeight` |

Console 确认 `[预览] 已更新` 和 `[GridViewer] image loaded` 均正确输出。

#### 第二阶段: 图片路径与加载
| 排查项 | 结果 |
|--------|------|
| `console.log(colorUrl)` | 输出 `wxfile://tmp_88d5a...png` ✓ |
| `<image> @load` 回调 | `width:2997, height:4050` ✓ |
| `<image> @error` 回调 | 未触发 ✓ |

路径有效，图片加载成功。问题不在数据层。

#### 第三阶段: CSS 布局 (最终根因)

**根因**: 微信小程序自定义组件的 `flex: 1` 被 shadow boundary 隔离。

```
.page (flex column, height: windowHeight px)
  └── <grid-viewer> (host 元素 — 无 flex 属性!)
       └── <view class="grid-viewer"> (内部根 — 有 flex:1 但对 host 无效)
```

- `.page` 的 flex 容器看到的是 `<grid-viewer>` host 元素
- host 元素没有 `flex: 1`（组件内部的 CSS 只作用于内部根 `<view>`）
- host 元素高度为 0，内容被 `overflow: hidden` 裁剪
- 之前的 Debug 图片能显示，因为它们是原生 `<image>` 标签直接放在 `.page` 内，不经过组件隔离

**辅助原因**: `.page` 使用 `min-height: 100vh` 而非 `height`。CSS 规范中 `min-height` 不给子元素提供可用于 flex-grow 计算的确定高度。

### 最终修复方案

#### 1. 原生 `<view>` 包裹 (核心修复)
```html
<!-- result/index.vue -->
<view class="viewer-wrap">   <!-- 原生 view, flex:1 直接生效 -->
  <GridViewer ... />          <!-- 自定义组件, absolute 填满 wrapper -->
</view>
```

```css
.viewer-wrap {
  flex: 1;            /* 原生 view 的 flex:1 不受组件隔离影响 */
  position: relative; /* 为子组件的 absolute 定位提供上下文 */
  overflow: hidden;
}
```

```css
/* GridViewer 组件内部 */
.grid-viewer {
  position: absolute;
  top: 0; left: 0; right: 0; bottom: 0;  /* 填满 wrapper */
  overflow: hidden;
  background: #E8ECF0;
}
```

#### 2. 确定页面高度
```js
const pageHeight = ref('100vh')
try {
  if (typeof wx !== 'undefined' && wx.getWindowInfo) {
    pageHeight.value = wx.getWindowInfo().windowHeight + 'px'
  }
} catch {}
```

```html
<view class="page" :style="{ height: pageHeight }">
```

CSS 移除 `min-height: 100vh`，改为 JS 设定 `windowHeight` px 的确定高度。

#### 3. GridViewer 图片显式宽高
```html
<image
  :src="imageUrl"
  :style="{ width: imageWidth + 'px', height: imageHeight + 'px' }"
/>
```

`mode="widthFix"` 已移除。在 `position: absolute` 容器内，`widthFix` 无宽度参考会坍塌。

#### 4. `:key` 强制重建 + `@load` 回调
```html
<GridViewer :key="currentPreviewUrl" ... />
```

- `:key` 确保切换 Tab (URL 变化) 时组件完全重建
- `@load` 回调中执行 `fitToScreen()`，使用图片实际加载后的时机
- `onMounted` 中也调用 `fitToScreen()` 作为兜底

#### 5. render.js 清单动态缩放
```js
// 旧: const lCols = 10 (固定 10 列)
// 新: 每格约 1/15 总宽, 不小于 60px
const lCellW = Math.max(60, Math.floor(W / 15))
const lCols = Math.max(1, Math.floor((W - 2 * PAD) / lCellW))
const lCellH = 36  // 旧 32
```

色块从 14×14 加大到 22×22，字号从 10px 加大到 12px。

### 修改文件汇总
| 文件 | 变更 |
|------|------|
| `result/index.vue` | `viewer-wrap` 原生包裹; `pageHeight` JS 计算; `v-if` + `:key`; 移除所有 DEBUG |
| `GridViewer/index.vue` | `position: absolute` 填满父级; `<image>` 显式宽高 + `@load`/`@error`; 移除 `flex:1` 和 `mode="widthFix"` |
| `render.js` | 清单单格 `max(60, W/15)` 动态列数; 色块 22×22; 字号 12/11px; 行高 36px |

### 当前渲染架构
```
generatePreviews():
  renderColorGrid  → canvasToTempFile → colorUrl
  renderCodeGrid   → canvasToTempFile → codeUrl

Tab 切换:
  activeTab → currentPreviewUrl (computed) → GridViewer imageUrl

保存:
  renderFullPattern → canvasToTempFile → saveImageToPhotosAlbum

布局:
  .page (height: windowHeight, flex column)
    .tab-bar
    .viewer-wrap (flex:1, position:relative)
      GridViewer (position:absolute, fill parent)
        <image> (explicit width/height, @load → fitToScreen)
    .bottom-bar
```

### 关键经验
1. **微信小程序自定义组件的 CSS 不穿透 host 元素** — 组件内部的 `flex:1` 对外部 flex 容器无效，必须用原生元素包裹
2. **`min-height` 不提供 flex-grow 计算所需的确定高度** — 必须用 `height` 或 JS 设定
3. **`<image>` 在 `position: absolute` 容器内必须有显式宽高** — `widthFix` 模式无宽度参考时会坍塌
4. **`canvasToTempFilePath` 需要等待 Canvas 异步渲染完成** — 80ms buffer
5. **离屏 Canvas 不能用 `display:none`/`overflow:hidden` 隐藏** — 用 `position:fixed; left:-9999px`

---

## D9b: 高保真材料清单动态布局重构 ✅
**日期**: 2026-05-13
**状态**: 进行中

### 目标
重构 `renderFullPattern` 底部材料清单 (Legend) 的排版算法，使其在任意图纸尺寸下：
- 水平撑满、间距均匀
- 色块大而清晰 (28×28px)
- 文字层级分明（色号加粗 + 数量）
- 底部留足安全区

### 动态布局算法

```
已知: W (图纸总宽度), PAD (边距=28), materialList (颜色数组)

1. 可用宽度 = W - 2×PAD
2. 单元格最小宽度 = 140px
3. 列数 cols = floor(可用宽度 / 140)
4. 实际单元格宽度 = floor(可用宽度 / cols)   ← 均分，自动撑满
5. 行数 rows = ceil(materialList.length / cols)
6. 每行高度 = 40px (28px色块 + 6px上下padding)
7. 清单总高度 = 标题区(40px) + rows × 40px
8. 安全区 = 160px (原图纸100px + 额外60px)

坐标:
  legendStartY = gridBottom + RULER + 18
  分割线 @ legendStartY
  "材料清单" 标题 @ legendStartY + 8
  内容起始 @ legendStartY + lTitleH
  每个单元格:
    col = i % cols
    row = floor(i / cols)
    x = (W - cols × cellW) / 2 + col × cellW
    y = contentStartY + row × cellH
    色块 28×28 @ (x+4, y+6)
    色号 bold 13px @ (x+36, y+20)   ← 垂直居中于色块
    数量 12px @ (x+36+codeWidth+4, y+20)
```

### DPR 适配
- Canvas 在函数开头 `ctx.scale(dpr, dpr)`
- 所有坐标和字号在 CSS 像素空间计算，由 DPR 缩放保证导出清晰
- 大图纸 (W×2 > 4096) 自动降 dpr=1，避免超出 Canvas 内存上限

### 修改文件
| 文件 | 变更 |
|------|------|
| `render.js` | 清单: min 140px 单元格 → 均分列数 → 28×28 色块 → bold 13px 色号 → 安全区 160px |
| `development_log.md` | 本节 |

---

## D9c: 色号 Tab 与导出图纸视觉对齐 ✅
**日期**: 2026-05-13
**状态**: 进行中

### 目标
"色号"Tab 预览与"保存到相册"的图片视觉完全一致——包含标尺、色号、材料清单。
彩色 Tab 保持轻量预览不变。

### 方案
```
旧流程:
  colorUrl ← renderColorGrid (轻量彩色网格)
  codeUrl  ← renderCodeGrid  (仅色号网格，无标尺/清单)

新流程:
  colorUrl ← renderColorGrid   (不变)
  codeUrl  ← renderFullPattern (cellSize=20，完整图纸含标尺+色号+清单)
  保存    ← renderFullPattern (cellSize=30 默认，更高清)
```

### 关键决策
- **复用 `renderFullPattern`**，传入 `cellSize: 20` 做预览，而非新建渲染函数
- 预览 cellSize=20 比导出默认 30 小，减少渲染时间和 Canvas 内存
- DPR 自动适配：小尺寸图纸用 dpr=2 保证清晰
- `renderCodeGrid` 保留在 render.js 中但不再被页面引用

### 修改文件
| 文件 | 变更 |
|------|------|
| `result/index.vue` | `generatePreviews` 中 codeUrl 改用 `renderFullPattern(cellSize=20)`；import 移除 `renderCodeGrid` |
| `development_log.md` | 本节 |

---

## D9d: 预览状态解耦 + 清单色块升级 ✅
**日期**: 2026-05-13
**状态**: 已完成

### 最终方案: 双预览信息对象 + 组件 Key 强制刷新

```js
// 旧: 共用宽高 ref，Tab 切换时比例错乱
const colorUrl = ref('')
const codeUrl = ref('')
const previewWidth = ref(300)
const previewHeight = ref(300)

// 新: 各自独立，切换瞬间定位
const colorPreviewInfo = ref({ url: '', width: 300, height: 300 })
const codePreviewInfo = ref({ url: '', width: 300, height: 300 })
const currentPreviewInfo = computed(() =>
  activeTab.value === 'code' ? codePreviewInfo.value : colorPreviewInfo.value
)
```

### 清单色块升级
- 色块: 28×28 → **32×32** CSS 像素 (DPR=2 下 64 物理像素，满足 ≥60px 要求)
- 色块垂直居中: `(40-32)/2 = 4px` 上下 padding
- 文字起点: `lx + 42` (4px padding + 32px block + 6px gap)
- 独立于网格 cellSize，任意图纸尺寸下保持可读

### 交互润色
- Loading 文案: "图纸生成中..." → "正在生成专业图纸..."
- `renderCodeGrid` 已从 import 中移除，页面无冗余引用

### 修改文件
| 文件 | 变更 |
|------|------|
| `result/index.vue` | 双 Info 对象解耦; Loading 文案; 移除 renderCodeGrid import |
| `render.js` | 清单色块 28→32; 文字偏移 38→42 |
| `development_log.md` | 本节 |

---

## D9e: GridViewer 手势处理器重写 ✅
**日期**: 2026-05-13
**状态**: 进行中

### Bug 根因
1. **`catchtouchmove` 与 `@touchmove.stop.prevent` 冲突** — 原生 `catchtouchmove` 在事件到达 Vue handler 前拦截，`onTouchMove` 可能根本不触发
2. **`onTouchEnd()` 无 `e` 参数** — 从双指→单指过渡时，未重新锚定剩余手指坐标，导致下次 move 用过期坐标产生跳跃

### 手势状态机
```
触摸开始 (touchstart):
  ├─ 1指 → isDragging=true, 记录 panStartXY + panStartTXY
  └─ 2指 → isPinching=true, 记录 pinchStartDist/Scale/CX/CY/TX/TY

触摸移动 (touchmove):
  ├─ 2指 && isPinching → 缩放计算 (以 pinchCenter 为锚点)
  └─ 1指 && isDragging && !isPinching → 平移计算 (delta from panStart)

触摸结束 (touchend):
  ├─ 剩余1指 → isPinching→false, isDragging→true, 用剩余手指重新锚定 panStart
  └─ 0指 → 全部重置, 执行 clampToBounds()

边界检测 (clampToBounds):
  图片 < 视口 → 居中
  图片 > 视口 → translateX ∈ [vw - sw, 0], translateY ∈ [vh - sh, 0]
```

### 性能优化
- `transform: translate3d()` 强制 GPU 合成层
- `will-change: transform` 保留
- 移除冗余 `catchtouchmove`，仅保留 `@touchmove.stop.prevent`
- Tab 切换时 `:key` 强制重建 → 状态自动重置 → `fitToScreen()` 居中

### 修改文件
| 文件 | 变更 |
|------|------|
| `GridViewer/index.vue` | 移除 catchtouchmove; 重写触摸状态机; 新增 clampToBounds; translate3d |

---

## D9f: 手势方案定型 + 视觉纯净度清理 ✅
**日期**: 2026-05-13
**状态**: 已完成

### 最终手势交互方案
- **单指拖动**: 增量 delta `tx += cx - lastX`，实时累加
- **双指缩放**: `Math.hypot` 计算指距，`scale *= dist / lastDist`
- **双指→单指过渡**: `onTouchEnd` 中用剩余手指重锚定 `lastX/Y`
- **全事件接管**: `@touch*.stop` 编译为 `catch*`，完全阻断冒泡
- **坐标**: `clientX/clientY`

### 移除的组件
| 移除项 | 原因 |
|--------|------|
| zoom-bar (缩放滑块+按钮) | 手势已完全替代按钮操作 |
| debug-bar (绿色状态文本) | 调试用，手势已验证通过 |
| zoomIn/zoomOut 函数 | 随 zoom-bar 移除 |
| zoomPercent 计算 | 随 zoom-bar 移除 |

### 视觉优化
- GridViewer 背景: `#E8ECF0` → `#FAFAFA` (与 result 页面一致，图片"漂浮"效果)
- Tab 切换: `:key="currentPreviewInfo.url"` 强制重建 → scale/tx/ty 全部重置 → `fitToScreen()` 居中
- 高度分配: `.viewer-wrap { flex: 1 }` 撑满 Tab 栏与底部操作栏之间的全部空间

### 最终 GridViewer 结构
```
grid-viewer (position: absolute, catch all touch)
  grid-content (will-change: transform, translate3d + scale)
    image (explicit width/height)
  drag-hint (3s 后消失)
```

### 修改文件
| 文件 | 变更 |
|------|------|
| `GridViewer/index.vue` | 移除 zoom-bar/debug-bar/zoomPercent/zoomIn/zoomOut; 背景 #FAFAFA; 纯手势交互 |

---

## D9: 云端历史记录功能
**日期**: 2026-05-13
**状态**: 进行中

### 技术架构

#### 数据库表设计: `beads_history`

```json
{
  "_id": "auto",
  "_openid": "auto (云开发自动填充)",
  "title": "20×20 拼豆图纸",
  "createTime": 1715673600000,
  "config": {
    "gridWidth": 20,
    "gridHeight": 20,
    "colorCount": 8,
    "totalCount": 400
  },
  "indices": [0, 5, 12, ...],
  "materialList": [
    { "code": "A1", "hex": "#FAF4C8", "count": 45 }
  ]
}
```

#### 持久化策略: 双层架构

| 层级 | 存储 | 条件 |
|------|------|------|
| 主存储 | `uni.setStorageSync` (本地) | 始终可用，MVP 主力 |
| 云存储 | `wx.cloud.database()` | 需 appid + 云环境，未来升级 |

**设计原则**: history-service.js 对外暴露统一 API (`save/load/remove`)，内部先尝试云端，失败则回退本地存储。

#### 本地存储结构

```
key: 'beads_history'
value: [
  {
    id: 'local_${timestamp}',
    title: '20×20 拼豆图纸',
    createTime: 1715673600000,
    config: { gridWidth, gridHeight, colorCount, totalCount },
    indices: [...],
    materialList: [...]
  },
  ...最多 50 条
]
```

#### 核心模块

| 模块 | 职责 |
|------|------|
| `src/services/history-service.js` | 统一 CRUD 接口，本地/云端双写 |
| `src/store/pattern.js` | 新增 `loadFromHistory(data)` 方法 |
| `src/App.vue` | `wx.cloud.init()` 云开发初始化 |
| `src/pages/history/index.vue` | 历史列表页，展示 + 删除 + 跳转 |
| `src/pages/result/index.vue` | 预览生成成功后自动存档 |

#### 路由逻辑

```
历史列表 → 点击 item → uni.navigateTo('/pages/result/index?from=history&id=xxx')
                     → result 页 onMounted 检测 query.from === 'history'
                     → 从 store 加载数据，跳过 generatePreviews 重新渲染
```

#### 云端初始化 (App.vue)

```js
onLaunch() {
  try {
    if (typeof wx !== 'undefined' && wx.cloud) {
      wx.cloud.init({ traceUser: true })
      console.log('[Cloud] 初始化成功')
    }
  } catch (e) {
    console.warn('[Cloud] 初始化失败，使用本地存储:', e.message)
  }
}
```

### 实现完成记录

#### 新增/修改文件

| 文件 | 操作 | 说明 |
|------|------|------|
| `src/services/history-service.js` | 新增 | 统一 CRUD 服务，本地存储主力 + 云端异步预留 |
| `src/store/pattern.js` | 修改 | 新增 `fromHistory` 状态 + `loadFromHistory()` 方法 |
| `src/App.vue` | 修改 | 添加 `wx.cloud.init()` 云开发初始化 |
| `src/pages/result/index.vue` | 修改 | 预览生成后自动存档 `saveRecord()`，跳过历史记录 |
| `src/pages/history/index.vue` | 重写 | 完整历史列表页，卡片式 UI，长按删除，点击查看 |

#### 关键实现细节

1. **自动存档**: `result/index.vue` 的 `generatePreviews()` 成功后调用 `autoSaveHistory()`，仅对新生成的图纸存档（`!patternStore.fromHistory`）
2. **历史列表 UI**: 卡片布局，左侧颜色条预览（Top 5 色块）+ 尺寸徽章，右侧标题/色数/颗数/日期
3. **时间格式化**: 相对时间（刚刚/N分钟前/N小时前/N天前），超过 7 天切换为绝对日期
4. **路由**: history → `patternStore.loadFromHistory(item)` → `navigateTo('/pages/result/index?from=history')` → result 页从 store 读数据重新渲染
5. **删除**: 长按卡片触发 `uni.showModal` 确认，确认后 `removeRecord()` 同步清理本地 + 异步清理云端

#### 构建验证
- `npm run build:mp-weixin` ✅ 编译通过
- `dist/build/mp-weixin/services/history-service.js` ✅ 生成
- `app.js` 中 `wx.cloud.init` ✅ 包含

---

## D10: 分享功能 + 云函数
**日期**: 2026-05-13
**状态**: 进行中

### 技术方案

#### 核心问题
分享出去的图纸，接收者需要能看到。beads_history 集合权限为"仅创建者可读写"，接收者无法直接查云数据库。需要一个云函数（拥有 admin 权限）中转获取数据。

#### 分享流程

```
分享者:
  result 页 → 点击"分享" → onShareAppMessage() 触发
    → 确保 cloudId 已绑定 (首次分享时调云函数 getCloudId)
    → 返回 { title, path: '/pages/result/index?shareId=cloudId', imageUrl }

接收者:
  打开小程序 → result 页 onLoad 检测 query.shareId
    → 调云函数 getPattern(shareId)
    → 云函数 admin 权限读取 beads_history
    → 返回 indices/materialList/config
    → 前端加载渲染
```

#### 云函数设计: pattern-service

```js
// cloudfunctions/pattern-service/index.js
exports.main = async (event, context) => {
  const { action, data } = event
  const db = wx.cloud.database()

  switch (action) {
    case 'getPattern':
      // admin 权限读取任意记录
      return await db.collection('beads_history').doc(data.id).get()

    case 'saveAndGetId':
      // 保存记录并返回云数据库 _id
      return await db.collection('beads_history').add({ data: data.record })
  }
}
```

#### 数据模型扩展

history-service.js 中 `tryCloudSave` 需要回填 cloudId：
- 保存后拿到 `_id`
- 存入本地记录的 `cloudId` 字段
- 分享时使用 `cloudId` 而非 `local_xxx`

#### result 页修改

1. `onShareAppMessage` — 自定义分享卡片（标题、图片、路径）
2. `onLoad` — 检测 `shareId` 参数，调云函数加载
3. 分享入口不显示"保存到相册"（因为不是自己的图纸），改为"我也要做"按钮

### 实现完成记录

#### 新增/修改文件

| 文件 | 操作 | 说明 |
|------|------|------|
| `cloudfunctions/pattern-service/index.js` | 新增 | 云函数，getPattern (admin读取) + saveAndGetId (保存返回_id) |
| `cloudfunctions/pattern-service/package.json` | 新增 | wx-server-sdk ~2.6.3 |
| `src/services/history-service.js` | 修改 | cloudId 回填逻辑，ensureCloudId()，getSharedPattern() |
| `src/pages/result/index.vue` | 修改 | onShareAppMessage + onLoad(shareId) + isShareView 状态 |

#### 关键实现细节

1. **分享卡片**: `onShareAppMessage` 返回自定义标题、图片(彩色预览)、路径(含 shareId)
2. **cloudId 获取**: 首次分享时调 `ensureCloudId(localId)` → 云函数 `saveAndGetId` → 回填到本地记录
3. **分享入口**: `onLoad` 检测 `query.shareId` → 调 `getSharedPattern(shareId)` → 云函数 admin 权限读取 → 渲染
4. **分享视图**: `isShareView=true` 时隐藏分享按钮，保存按钮变为"我也要做"（跳转首页）
5. **云函数权限**: 云函数拥有 admin 权限，可跨用户读取 beads_history 集合

#### 部署步骤

1. 微信开发者工具中右键 `cloudfunctions/pattern-service` →「上传并部署：云端安装依赖」
2. 等待部署完成（约 30 秒）
3. 在模拟器/真机测试分享功能

#### 构建验证
- `npm run build:mp-weixin` ✅ 编译通过

---

## D11: 分享图片持久化 + 社交体验优化
**日期**: 2026-05-13
**状态**: 进行中

### 云存储路径规划

```
cloud://cloud1-d6g1vphrqe92e71df/
  └── previews/
      └── {cloudId}.png      ← 彩色预览图
```

- 文件名: `{cloudId}.png`，与云数据库记录 ID 绑定
- 存储在 `previews/` 目录下，便于批量管理
- 返回的 `fileID` 存入 beads_history 的 `previewId` 字段

### 幂等去重策略

**方案**: 以 `createTime` 作为唯一键。

1. `tryCloudSave` 先按 `createTime` 查询云端
2. 已存在 → 直接拿回 `_id`，跳过写入
3. 不存在 → `add` 新记录，返回 `_id`
4. `ensureCloudId` 同理，避免重复上传

### 数据模型扩展

```json
{
  "_id": "auto",
  "_openid": "auto",
  "title": "20×20 拼豆图纸",
  "createTime": 1715673600000,
  "config": { ... },
  "indices": [...],
  "materialList": [...],
  "previewId": "cloud://cloud1-xxx/previews/xxx.png"
}
```

### 分享卡片优化

| 字段 | 优化前 | 优化后 |
|------|--------|--------|
| title | `20×20 拼豆图纸 \| MagicBeads` | `这张 20×20 的图纸太赞了，送给你！` |
| imageUrl | 临时文件路径 (会过期) | cloud fileID (永久) |
| path | `/pages/result/index?shareId=xxx` | 不变 |

### "我也要做" 闭环

```
点击"我也要做" → 将当前图纸存入本地历史
               → isShareView = false
               → 显示"保存到相册"+"分享"按钮
               → 用户可直接保存或二次分享
```

### 实现完成记录

#### 修改文件

| 文件 | 操作 | 说明 |
|------|------|------|
| `src/services/history-service.js` | 重构 | uploadPreview, 幂等 tryCloudSave (先查再写), ensureCloudId 查询优先, getPreviewId |
| `src/pages/result/index.vue` | 修改 | fileID 分享图, 社交文案, "我也要做"存入本地历史 |

#### 关键实现细节

1. **云存储上传**: `uploadPreview(localId, tempFilePath)` → `wx.cloud.uploadFile` → `previews/{cloudId}.png` → 返回 fileID
2. **previewId 同步**: 上传成功后 `db.doc(cloudId).update({ previewId })` 写入云数据库
3. **幂等去重**: `tryCloudSave` 先 `where({ createTime }).count()` → 已存在则拿回 `_id`，不存在才 `add`
4. **ensureCloudId 同样幂等**: 先查云端 `where({ createTime })` → 有则拿回 `_id` + `previewId`
5. **分享卡片**: `onShareAppMessage` 优先用 `getPreviewId()` → 没有则 `uploadPreview()` → 用 fileID 作为 imageUrl
6. **社交文案**: `这张 ${width}×${height} 的图纸太赞了，送给你！`
7. **"我也要做"**: `saveRecord()` 存入本地历史 → `isShareView = false` → 显示完整操作栏

#### 构建验证
- `npm run build:mp-weixin` ✅ 编译通过

