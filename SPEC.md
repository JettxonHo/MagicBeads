# MagicBeads MVP 技术规格 (SPEC)

> 本文档是唯一事实来源。代码接口变更必须同步更新本文档。

---

## 一、数据类型定义

### 1.1 ColorItem — 色卡颜色项

```typescript
interface ColorItem {
  code: string        // 色号: 'A1', 'B12', 'H7'
  hex: string         // HEX: '#FAF4C8'
  rgb: [number, number, number]  // [0-255, 0-255, 0-255]
  lab: [number, number, number]  // CIE L*a*b* 预计算, L∈[0,100], a/b∈[-128,127]
  series: string      // 系列: 'A'|'B'|'C'|'D'|'E'|'F'|'G'|'H'|'M'|'P'|'Q'|'R'|'T'|'Y'|'ZG'
}
```

数据源: `src/data/mard-colors.json`, 291 条记录。

### 1.2 GridData — 像素化匹配结果

```typescript
interface GridData {
  indices: Int32Array   // 长度 = width × height, 每个值是 ColorItem 在 _colors 数组中的索引
  width: number         // 网格宽度 (最长边 = gridSize, 短边按比例)
  height: number        // 网格高度 (width ≠ height 表示非正方形)
}
```

### 1.3 MaterialItem — 材料清单项

```typescript
interface MaterialItem {
  code: string    // 色号: 'A1'
  hex: string     // HEX: '#FAF4C8'
  count: number   // 该色号使用数量
}
```

`materialList: MaterialItem[]` 按 count 降序排列。

### 1.4 Pinia Store State — `usePatternStore`

```typescript
interface PatternState {
  sourceImage: string         // 图片临时路径, 空 = 未选图
  gridSize: number            // 最长边网格尺寸, 默认 20, 范围 [10, 200] 步长 5
  gridData: GridData | null   // 匹配结果, null = 未生成
  materialList: MaterialItem[] // 材料清单
  colorGridUrl: string        // 彩色网格图临时路径 (D9+ 云存储 URL)
  codeGridUrl: string         // 色号网格图临时路径 (D9+ 云存储 URL)
  generating: boolean         // 是否正在生成
}
```

### 1.5 RenderResult — 渲染结果

```typescript
interface RenderResult {
  canvasWidth: number   // Canvas CSS 像素宽
  canvasHeight: number  // Canvas CSS 像素高
  cellSize: number      // 每格 CSS 像素尺寸
}
```

---

## 二、核心模块 API 契约

### 2.1 color-space.js

| 函数 | 签名 | 说明 |
|------|------|------|
| `rgbToLab` | `(rgb: [R,G,B]) => [L,a,b]` | 完整转换链 sRGB→LAB |
| `hexToRgb` | `(hex: string) => [R,G,B]` | |
| `rgbToHex` | `(rgb: [R,G,B]) => string` | |
| `labToRgb` | `(lab: [L,a,b]) => [R,G,B]` | 反向转换, clamp [0,255] |
| `batchRgbToLab` | `(rgbArray: [R,G,B][]) => [L,a,b][]` | 批量转换 |

### 2.2 ciede2000.js

| 函数 | 签名 | 说明 |
|------|------|------|
| `deltaE` | `(lab1: [L,a,b], lab2: [L,a,b]) => number` | 标准版 ΔE*00 |
| `deltaEFlat` | `(L1,a1,b1,L2,a2,b2: number) => number` | 内联版, 6 个数值参数 |
| `findNearest` | `(lab, labFlat, cardIndex) => number` | 批量最近色查找 |

### 2.3 color-matcher.js — ColorMatcher

```
class ColorMatcher {
  // 属性
  get count(): number
  get brandId(): string
  _colors: ColorItem[]        // 色卡原始数据
  _labFlat: Float64Array      // 扁平 LAB [L1,a1,b1, ...]
  _count: number

  // 方法
  async loadCard(brandId: string, colorData?: ColorItem[]): Promise<void>
  match(rgb: [R,G,B]): ColorItem
  matchBatch(rgbFlat: number[]|Uint8Array, pixelCount: number): Int32Array
  getColor(index: number): ColorItem
}
```

**matchBatch 性能要求**: 200×200 (40000 像素) × 291 色 < 3s (主流手机)。

### 2.4 pixelate.js

| 函数 | 签名 | 说明 |
|------|------|------|
| `pixelate` | `(imagePath, gridSize, canvas, ctx) => Promise<{rgbaFlat: Uint8Array, width, height}>` | 非正方形缩放 + RGBA 提取 |
| `processImage` | `(imagePath, gridSize, canvas, ctx, matcher) => Promise<{indices: Int32Array, width, height}>` | 像素化 + 透明→H1 + 颜色匹配 |

**非正方形**: 最长边 = gridSize, 短边 = round(gridSize × shortDim / longDim)。
**透明处理**: alpha < 128 的像素替换为 H1 (Mard 白色 `#FDFBFF`), 计入材料清单。

### 2.5 render.js

| 函数 | 签名 | 说明 |
|------|------|------|
| `renderColorGrid` | `(options) => RenderResult` | 彩色网格, DPR 适配 |
| `renderCodeGrid` | `(options) => RenderResult` | 色号网格, cellSize≥20 显示文字 |
| `renderFullPattern` | `(options) => { canvasWidth, canvasHeight }` | 完整图纸导出 (标题+标尺+网格+清单) |
| `canvasToTempFile` | `(canvas) => Promise<string>` | 导出为临时文件路径 |

**renderColorGrid/renderCodeGrid options**: `{ indices, gridWidth, gridHeight, colors, canvas, ctx, cellSize?, showGrid? }`

**renderFullPattern options**: `{ indices, gridWidth, gridHeight, colors, materialList, totalCount, canvas, ctx, cellSize? }`

**完整图纸布局**: 标题区 → 四周数字标尺 (1-indexed, 每5格标注) → 网格区 (色块+色号, 每10格加粗线) → 底部材料清单 ([色块][色号][×数量])。

**DPR 处理**: `canvas.width = cw * dpr`, `ctx.scale(dpr, dpr)`, 网格线 `lineWidth = 1 / dpr`。导出固定 dpr=2。

---

## 三、组件接口

### 3.1 GridViewer

```vue
<GridViewer
  canvas-id="string"      <!-- Canvas 元素 ID, 默认 'gridCanvas' -->
  :canvas-width="number"   <!-- Canvas CSS 宽度 px, 默认 300 -->
  :canvas-height="number"  <!-- Canvas CSS 高度 px, 默认 300 -->
/>
```

**Expose**: `getCanvasNode(): Promise<{canvas, ctx}>`

**手势行为**:
- 双指: pinch zoom, 以触点中心为锚点
- 单指: pan 拖动
- 按钮: +/− 以视口中心为锚点
- 缩放范围: [0.2, 5.0]

**事件拦截**: `disable-scroll` + `catchtouchmove` + `@touchmove.stop.prevent` 阻止页面级滚动。

### 3.2 MaterialList

```vue
<MaterialList :list="MaterialItem[]" />
```

**计算属性**: `totalCount` = Σ item.count

---

## 四、页面路由与状态流

### 4.1 路由配置

| 路径 | 导航栏标题 | 配置 | 入口 |
|------|-----------|------|------|
| `/pages/index/index` | MagicBeads | — | TabBar |
| `/pages/result/index` | 图纸详情 | `disableScroll: true` | `navigateTo` |
| `/pages/history/index` | 历史记录 | — | TabBar |

### 4.2 页面间数据流

```
首页 (index)
  │
  │  uni.chooseImage → imagePath
  │  processImage() → { indices, width, height }
  │  buildMaterialList() → MaterialItem[]
  │
  │  store.setResult({ grid, materialList, ... })
  │  uni.navigateTo → 结果页
  │
  ▼
结果页 (result)
  │
  │  store.gridData → renderColorGrid / renderCodeGrid → Canvas
  │  store.materialList → MaterialList 组件
  │  canvasToTempFile → saveToAlbum
  │
  │  ★ D9+: store.gridData + 云数据库保存
  │
  ▼
历史页 (history)  ← D9 实现
  │
  │  云数据库查询 → 图纸列表
  │  点击记录 → 加载 GridData → 跳转结果页
```

---

## 五、D9 — 历史记录 + 云数据库

### 5.1 云数据库集合定义

#### `patterns` 集合

```typescript
interface PatternRecord {
  _id: string              // 自动生成
  _openid: string          // 用户 openid (云开发自动写入)
  sourceImageUrl: string   // 源图云存储 fileID (cloud://...)
  gridSize: number         // 网格尺寸
  gridIndices: number[]    // Int32Array → 普通数组 (云数据库不支持 TypedArray)
  gridWidth: number        // = gridSize
  gridHeight: number       // = gridSize
  materialList: MaterialItem[]
  colorCount: number       // 使用的颜色种数
  totalCount: number       // 总颗数
  createdAt: Date          // 创建时间, 云数据库 Date 对象
  updatedAt: Date          // 更新时间
}
```

**权限规则**: `doc._openid == auth.openid` (用户只能读写自己的记录)。

**索引**: `_openid` (默认), `createdAt` (降序, 用于列表排序)。

### 5.2 云存储路径

```
cloud://xxx/
  └── patterns/
      └── {userId}/
          ├── {recordId}_source.jpg     // 源图缩略图
          └── {recordId}_color.png      // 彩色网格图 (D10 分享用)
```

### 5.3 cloud-service.js — 云服务封装

```typescript
// src/services/cloud-service.js

// 保存图纸记录到云数据库 + 源图到云存储
async function savePattern(data: {
  sourceImagePath: string,   // 本地临时路径
  gridSize: number,
  gridData: GridData,
  materialList: MaterialItem[]
}): Promise<string>          // 返回记录 _id

// 查询用户历史图纸列表 (分页)
async function getPatternList(options?: {
  limit?: number,            // 默认 20
  offset?: number            // 默认 0
}): Promise<PatternRecord[]>

// 获取单条图纸详情
async function getPatternDetail(recordId: string): Promise<PatternRecord | null>

// 删除图纸记录 + 关联云存储文件
async function deletePattern(recordId: string): Promise<void>
```

### 5.4 首页流程变更 (D9)

`generatePattern()` 成功后增加一步:

```
原有: processImage → store.setResult → navigateTo
新增: processImage → store.setResult → cloudService.savePattern → navigateTo
```

`savePattern` 失败不阻断跳转 (本地结果已可用, 只是云端没存上)。

### 5.5 历史页 UI Spec

```
┌──────────────────────────────────┐
│  历史记录                         │
├──────────────────────────────────┤
│                                  │
│  ┌────┐  20×20 · 12种颜色        │
│  │缩略│  2026-05-12 14:30        │
│  │ 图 │                     ›    │
│  └────┘                          │
│  ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─   │
│  ┌────┐  50×50 · 28种颜色        │
│  │缩略│  2026-05-12 10:15        │
│  │ 图 │                     ›    │
│  └────┘                          │
│                                  │
│  (空状态: 像素网格 + "还没有图纸") │
│  (加载状态: 骨架屏)               │
└──────────────────────────────────┘
```

**列表项字段**: 缩略图 | 尺寸 · 颜色种数 | 日期 | 箭头

**交互**: 点击 → 从云数据库加载 gridData → store.setResult → navigateTo 结果页

**下拉刷新**: 启用, 重新查询列表

**左滑删除**: D12 阶段可选加入

---

## 六、D10 — 分享功能 + 云函数

### 6.1 分享卡片

```typescript
// 结果页 onShareAppMessage
{
  title: '我生成了一个拼豆图纸！',
  path: '/pages/result/index?id={recordId}',  // 分享落地页路径
  imageUrl: colorGridUrl  // 彩色网格图作为分享图
}
```

### 6.2 分享落地页

用户点击分享卡片进入时, URL 带 `id` 参数:

```typescript
// result.vue onMounted
const recordId = options.id
if (recordId) {
  // 从云数据库加载, 而不是从 store
  const record = await cloudService.getPatternDetail(recordId)
  if (record) {
    store.setResult({
      grid: { indices: new Int32Array(record.gridIndices), width: record.gridWidth, height: record.gridHeight },
      materialList: record.materialList,
      colorGridUrl: '',
      codeGridUrl: ''
    })
  } else {
    // 记录不存在或已被删除
    uni.showToast({ title: '该图纸已不存在', icon: 'none' })
    setTimeout(() => uni.navigateBack(), 1500)
  }
}
```

### 6.3 云函数 pattern-service

```
cloudfunctions/pattern-service/
  ├── index.js          // 入口
  ├── config.json       // 超时配置
  └── package.json
```

**操作列表**:

| action | 参数 | 说明 |
|--------|------|------|
| `save` | PatternRecord 字段 | 保存图纸记录 (服务端校验) |
| `list` | `{limit, offset}` | 查询用户图纸列表 |
| `detail` | `{id}` | 获取单条详情 |
| `delete` | `{id}` | 删除记录 + 关联云存储文件 |
| `shareStats` | `{id}` | 分享统计 (可选, D10+) |

---

## 七、D11 — 色卡浏览器 (P2)

### 7.1 路由

`/pages/color-card/index` — 新增页面, TabBar 不变, 入口为首页底部链接或设置页。

### 7.2 页面结构

```
┌──────────────────────────────────┐
│  ← Mard 291 色卡                 │
├──────────────────────────────────┤
│  [全部] [A] [B] [C] ... [ZG]    │  ← 系列筛选 Tab
├──────────────────────────────────┤
│  ┌──┐ ┌──┐ ┌──┐ ┌──┐ ┌──┐      │
│  │A1│ │A2│ │A3│ │A4│ │A5│      │  ← 色块网格
│  └──┘ └──┘ └──┘ └──┘ └──┘      │
│  ┌──┐ ┌──┐ ┌──┐ ┌──┐ ┌──┐      │
│  │A6│ │A7│ │A8│ │A9│ │A10│     │
│  └──┘ └──┘ └──┘ └──┘ └──┘      │
│  ...                            │
├──────────────────────────────────┤
│  点击色块 → 底部弹出详情:        │
│  A1 #FAF4C8 [250,244,200]       │
│  LAB: [95.66, -4.93, 21.97]     │
│  系列: A                        │
└──────────────────────────────────┘
```

### 7.3 数据源

直接使用 `src/data/mard-colors.json`, 按系列分组。

---

## 八、D12 — 异常处理规范

### 8.1 错误场景与 UI 响应

| 场景 | 触发点 | UI 响应 |
|------|--------|---------|
| 未选图片点击生成 | 首页生成按钮 | 按钮 disabled, 无额外提示 |
| 图片加载失败 | pixelate.js img.onerror | Toast "图片加载失败" |
| 图片格式不支持 | uni.chooseImage | Toast "请选择图片文件" |
| 网格尺寸过大内存不足 | processImage | 200×200 弹窗确认 "大尺寸生成较慢, 是否继续?" |
| Canvas 节点获取失败 | getCanvasNode | Toast "渲染失败, 请重试" |
| Canvas 导出失败 | canvasToTempFile | Toast "导出失败" |
| 相册权限未授予 | saveToAlbum | 弹窗引导 → openSetting |
| 相册保存失败 (非权限) | saveToAlbum | Toast "保存失败, 请重试" |
| 云数据库写入失败 | savePattern | 静默失败, 本地结果仍可用 |
| 云数据库读取失败 | getPatternList | 空状态 + "加载失败, 下拉重试" |
| 网络离线 | 所有云操作 | 页面顶部提示条 "网络不可用" |

### 8.2 Loading 状态规范

| 操作 | Loading 形式 | 位置 |
|------|-------------|------|
| 图片选择 | 无 (系统自带) | — |
| 图纸生成 | 按钮变为 "生成中..." + 禁用 | 首页生成按钮 |
| 网格渲染 | 无 (<100ms, 省略) | — |
| 保存相册 | 无 (系统自带保存动画) | — |
| 历史列表加载 | 骨架屏 | 历史页 |
| 云数据库操作 | 无 (后台静默) | — |

---

## 九、D13 — 性能基准

### 9.1 目标指标

| 尺寸 | 匹配耗时 | 渲染耗时 | 内存 | Canvas 导出 |
|------|---------|---------|------|------------|
| 20×20 (400px) | < 0.3s | < 50ms | < 30MB | < 200ms |
| 50×50 (2500px) | < 0.8s | < 100ms | < 60MB | < 500ms |
| 100×100 (10000px) | < 1.5s | < 300ms | < 100MB | < 1s |
| 200×200 (40000px) | < 3s | < 800ms | < 200MB | < 2s |

### 9.2 优化策略 (按需启用)

| 策略 | 触发条件 | 说明 |
|------|---------|------|
| Web Worker 移入 matchBatch | 匹配 > 2s | 避免阻塞 UI 线程 |
| 分块渲染 | gridWidth > 100 | 将 Canvas 分块, requestAnimationFrame 逐块绘制 |
| 降低导出分辨率 | 导出图片 > 4096px | cellSize 适当缩小, 减少文件体积 |
| 内存预警 | 200×200 生成前 | 弹窗确认 "大尺寸可能较慢" |

---

## 十、设计系统令牌

### 10.1 品牌色

| Token | 值 | 用途 |
|-------|------|------|
| `$mb-primary` | `#18181B` | 主色调 (按钮/文字) |
| `$mb-accent` | `#EC4899` | 强调色 (Tab 指示器/进度条) |
| `$mb-accent-light` | `#F9A8D4` | 强调色浅色 |
| `$mb-success` | `#22C55E` | 成功状态 |
| `$mb-error` | `#DC2626` | 错误状态 |

### 10.2 中性色

| Token | 值 | 用途 |
|-------|------|------|
| `$mb-bg` | `#FAFAFA` | 页面背景 |
| `$mb-bg-card` | `#FFFFFF` | 卡片背景 |
| `$mb-border` | `#E4E4E7` | 边框/分割线 |
| `$mb-text-primary` | `#09090B` | 主文字 |
| `$mb-text-secondary` | `#52525B` | 辅助文字 |
| `$mb-text-tertiary` | `#A1A1AA` | 弱化文字 |

### 10.3 间距 & 圆角

- 间距: 4/8/12/16/20/24/32rpx (4pt grid)
- 圆角: 0/4/8/12/16/999rpx (像素风格, 避免 20rpx+ 大圆角)
- 触摸目标: >= 88rpx (44pt)
- 按钮间距: >= 16rpx (8dp)

---

## 变更记录

| 日期 | 变更内容 |
|------|---------|
| 2026-05-12 | 初始版本: D1-D8 完成后的完整 Spec, 含 D9-D14 接口预定义 |
| 2026-05-12 | 非正方形支持 + PNG透明→H1 + renderFullPattern 完整图纸导出 |
