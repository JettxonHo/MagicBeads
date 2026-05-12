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

