# MagicBeads MVP — 产品需求文档 (PRD)

## Context

拼豆手工在国内流行，但多数人无法将想要的图案转换为拼豆图纸——不知道该用什么颜色、需要多少颗。本产品解决的核心问题是：**降低从"想拼"到"能拼"的门槛**。

MVP 阶段只做一件事：用户上传图片 → 自动生成 Mard 色号图纸 + 材料清单。后续迭代再加 AI 文生图、多品牌支持等功能。

---

## 开发协议（必须遵守）

### 文档驱动
- 任何代码编写前，先读 MagicBeads-design.md 和本 PRD
- 架构或接口变更必须同步更新设计文档，文档是唯一事实来源

### 原子化任务
- 严格按第七章排期逐项执行，每次只做一个 Task
- 完成后更新 development_log.md，记录具体接口字段

### 架构约束
- `src/core/` 禁止引用 UI 框架 API（uni.* / wx.*）
- ColorMatcher 保持品牌无关性，不硬编码任何色卡
- 数据持久化和分享逻辑必须基于微信云开发

---

## 一、产品定位

| 项 | 内容 |
|----|------|
| 产品名 | MagicBeads（拼豆图纸生成器） |
| 形态 | 微信小程序（UniApp Vue 3） |
| 目标用户 | 全年龄段拼豆手工爱好者 |
| 核心价值 | 一键将图片转换为可操作的拼豆图纸 |
| MVP 周期 | 2-3 周 |

---

## 二、MVP 功能范围

### 2.1 包含

| 编号 | 功能 | 优先级 |
|------|------|--------|
| F1 | 图片上传（相册/拍照） | P0 |
| F2 | 尺寸选择（10-200，步长 5） | P0 |
| F3 | 图片像素化处理 | P0 |
| F4 | Mard 291 色卡颜色匹配 | P0 |
| F5 | 彩色网格图生成 | P0 |
| F6 | 色号网格图生成 | P0 |
| F7 | 材料清单（色号 + 数量统计） | P0 |
| F8 | 保存图纸到相册 | P0 |
| F9 | 历史记录（云存储） | P1 |
| F10 | 分享给微信好友 | P1 |
| F11 | 色卡浏览器（查看 291 色详情） | P2 |

### 2.2 不包含（后续迭代）

- 文生图（AI 图片生成）
- 图纸编辑（修改单格颜色）
- 多品牌色卡（Perler/Artkal）
- PDF 导出
- 激励视频 / 变现

---

## 三、用户操作流程

```
首页                     结果页                     历史记录页
┌──────────────┐     ┌──────────────────┐     ┌──────────────┐
│              │     │  [彩色] [色号] [清单] │     │              │
│  [图片预览]   │     │                  │     │  图纸列表     │
│              │     │  ┌──────────┐    │     │              │
│  尺寸: ▓▓░░  │     │  │  网格图   │    │     │  [缩略图] →  │
│              │ ──→ │  │  (可缩放)  │    │     │  [缩略图] →  │
│  [上传图片]   │     │  └──────────┘    │     │              │
│              │     │                  │     │              │
│  [生成图纸]   │     │  [保存] [分享]    │     │              │
└──────────────┘     └──────────────────┘     └──────────────┘
```

### 详细步骤

1. 用户进入首页，点击"上传图片"
2. 选择从相册选取或拍照
3. 图片显示在预览区域
4. 用户通过滑块选择目标尺寸（10-200）
5. 点击"生成图纸"
6. 客户端执行像素化 + 颜色匹配（约 1-3 秒）
7. 跳转结果页，默认显示彩色网格
8. 用户可切换 Tab 查看色号网格或材料清单
9. 点击"保存"将图纸存入相册，"分享"发送给好友
10. 生成记录自动存入云数据库

---

## 四、技术架构

### 4.1 整体架构

```
┌─────────────────────────────────┐
│         小程序客户端              │
│  ┌───────┐ ┌────────┐ ┌──────┐ │
│  │ Pages │ │ Utils  │ │ Data │ │
│  └───┬───┘ └───┬────┘ └──┬───┘ │
│      │         │         │      │
│  ┌───┴─────────┴─────────┴───┐ │
│  │     ColorMatcher 接口      │ │
│  │  (通配色号映射，不绑定品牌)   │ │
│  └───────────┬───────────────┘ │
└──────────────┼──────────────────┘
               │
        ┌──────┴──────┐
        │ 微信云开发    │
        │ ┌─────────┐ │
        │ │ 云数据库 │ │ → 色卡表 (未来: mard/perler/artkal)
        │ │ 云存储   │ │ → 图纸图片文件
        │ │ 云函数   │ │ → 分享/历史记录
        │ └─────────┘ │
        └─────────────┘
```

### 4.2 核心模块设计

#### A. ColorMatcher（通配色号匹配接口）

```
interface ColorCard {
  id: string          // 品牌标识: 'mard' | 'perler' | ...
  name: string        // 品牌名称
  colors: ColorItem[]
}

interface ColorItem {
  code: string        // 色号: 'A1', 'B12'
  hex: string         // HEX 值: '#FAF4C8'
  rgb: [number, number, number]
  lab: [number, number, number]  // 预计算
}

interface ColorMatcher {
  loadCard(brandId: string): Promise<void>
  match(rgb: [number, number, number]): ColorItem
  matchBatch(rgbArray: [number, number, number][]): ColorItem[]
}
```

**关键解耦**：核心算法只处理 `RGB → 最近色`，不关心具体品牌。换品牌 = 换数据源。

#### B. 图片处理流水线

```
Image → Canvas 缩放到 N×N → 提取像素 RGB[] → ColorMatcher.matchBatch() → 渲染图纸
```

#### C. 色彩空间转换链

```
RGB → linearize → XYZ → LAB → CIEDE2000 距离计算
```

### 4.3 项目目录结构

```
MagicBeads/
├── src/
│   ├── pages/
│   │   ├── index/              # 首页
│   │   │   └── index.vue
│   │   ├── result/             # 图纸结果页
│   │   │   └── index.vue
│   │   └── history/            # 历史记录页
│   │       └── index.vue
│   ├── core/
│   │   ├── color-matcher.js    # 通配色号匹配器
│   │   ├── color-space.js      # RGB↔XYZ↔LAB 转换
│   │   ├── ciede2000.js        # CIEDE2000 色差算法
│   │   ├── pixelate.js         # 图片像素化
│   │   └── render.js           # 图纸 Canvas 渲染
│   ├── services/
│   │   ├── image-service.js    # 图片上传/选择
│   │   └── cloud-service.js    # 云开发封装
│   ├── components/
│   │   ├── GridViewer/         # 可缩放网格查看器
│   │   ├── SizeSelector/       # 尺寸滑块选择器
│   │   └── MaterialList/       # 材料清单
│   ├── store/
│   │   └── pattern.js          # Pinia 状态
│   └── static/
├── cloudfunctions/
│   └── pattern-service/        # 云函数
├── package.json
├── manifest.json
├── pages.json
└── uni.scss
```

---

## 五、颜色匹配算法

### 5.1 为什么用 CIEDE2000

RGB 空间的欧几里得距离不反映人眼感知。例如：
- RGB(250,250,250) vs RGB(240,240,240)：人眼觉得几乎一样
- RGB(5,5,5) vs RGB(15,15,15)：人眼觉得差别很大
- 但 RGB 距离都是 10√3

CIEDE2000 在 CIE LAB 空间中计算，校正了：
- 亮度感知的非线性
- 色度-色调的交互权重
- 蓝色区域的特殊处理

### 5.2 算法流程

```
输入: 像素 RGB(r, g, b)
1. sRGB → linear RGB (gamma 校正)
2. linear RGB → XYZ (D65 白点)
3. XYZ → CIE L*aB*
4. 遍历色卡中所有颜色的预计算 LAB 值
5. 计算 CIEDE2000 ΔE 距离
6. 返回距离最小的色卡颜色
```

### 5.3 性能优化策略（关键）

- **LAB 预计算**：291 色的 LAB 值在 `color-space.js` 加载时一次性算好，存为常量 JSON，**绝不**在 matchBatch 循环中重复计算
- 200×200 = 40000 像素，每像素对比 291 色的预计算 LAB 值
- 每次对比约 20 次乘法 + 10 次加法
- 预计总耗时: < 2 秒 (主流手机)
- **Web Worker**：如果 200×200 出现 UI 卡顿，将 `color-matcher.js` 的匹配逻辑移入 Worker 线程，主线程只负责渲染

---

## 六、云数据库设计

### 色卡表 `color_cards`

```
{
  _id: 'mard_A1',
  brand: 'mard',
  code: 'A1',
  hex: '#FAF4C8',
  rgb: [250, 244, 200],
  lab: [96.84, -4.23, 14.56],
  series: 'A'
}
```

### 图纸记录表 `patterns`

```
{
  _id: 'auto',
  userId: 'openid',
  imageSize: 20,
  gridData: 'cloud://xxx/grid.json',   // 像素化结果
  colorGridUrl: 'cloud://xxx/color.png',
  codeGridUrl: 'cloud://xxx/code.png',
  materialList: [
    { code: 'A1', count: 45 },
    { code: 'H7', count: 30 }
  ],
  createdAt: '2026-05-12T00:00:00Z'
}
```

---

## 七、MVP 开发排期

### 第一周：核心算法 + 基础页面

| 天 | 任务 | 产出 |
|----|------|------|
| D1 | ~~项目初始化（UniApp + 云开发 + 目录结构）~~ ✅ 2026-05-12 | 可运行的空项目 + Docker 开发环境 |
| D2 | ~~色卡数据整理 + `color-space.js` (RGB↔LAB)~~ ✅ 2026-05-12 | 291 色 LAB 预计算数据 |
| D3 | ~~`ciede2000.js` + `color-matcher.js`~~ ✅ 2026-05-12 | 颜色匹配引擎 |
| D4 | ~~`pixelate.js` + 首页 UI (上传+尺寸)~~ ✅ 2026-05-12 | 图片可像素化 |
| D5 | ~~`render.js` (彩色网格 + 色号网格 + 局部放大)~~ ✅ 2026-05-12 | 可生成图纸 |
| D6 | ~~`MaterialList` 组件 + 结果页 Tab 切换~~ ✅ 2026-05-12 | 材料清单可查看 |
| D7 | ~~保存到相册 + 联调测试~~ ✅ 2026-05-12 | 核心闭环跑通 |

### 第二周：打磨 + P1 功能

| 天 | 任务 |
|----|------|
| D8 | ~~GridViewer 缩放/拖动 + 图纸渲染优化~~ ✅ 2026-05-12 |
| D9 | 历史记录页 + 云数据库存取 |
| D10 | 分享功能 + 云函数 |
| D11 | 色卡浏览器 (P2) |
| D12 | UI 打磨 + 异常处理 + 全流程测试 |
| D13 | 性能优化 + 200×200 压力测试 |
| D14 | Bug 修复 + 提交微信审核 |

---

## 八、验证方案

### 手动测试

1. **基础流程**: 上传图片 → 选 20×20 → 生成 → 查看三种输出 → 保存
2. **极端尺寸**: 10×10（色号文字可读性）, 200×200（性能 + 内存）
3. **特殊图片**: 纯色图、渐变图、高对比度图、照片
4. **颜色准确性**: 用已知颜色的图片验证匹配结果
5. **保存验证**: 保存到相册后查看清晰度

### 性能基准

| 尺寸 | 目标耗时 | 目标内存 |
|------|---------|---------|
| 20×20 | < 0.5s | < 50MB |
| 50×50 | < 1s | < 100MB |
| 100×100 | < 2s | < 150MB |
| 200×200 | < 3s | < 200MB |

---

## 九、为 AI 迭代预留的接口

```typescript
// 图像处理统一接口 — 未来 AI 生成的图片也走这个入口
interface ImageProcessor {
  process(imageData: ImageData, size: number): PatternResult
}

interface PatternResult {
  grid: ColorItem[][]           // N×N 的色号映射
  materialList: MaterialItem[]  // 材料清单
  colorGridCanvas: OffscreenCanvas
  codeGridCanvas: OffscreenCanvas
}
```

### 为什么这是 AI Agent 的完美铺路

**Tool-Use 模式**：在 LangChain 架构中，`ImageProcessor.process()` 就是一个标准的 Tool。未来 AI Agent（"拼豆设计助手"）只需负责"生成/搜索图片"，然后通过这个接口一键转化为图纸。Agent 不需要知道颜色匹配的细节，就像人不应该知道路由器怎么工作一样。

**RAG 潜力**：`patterns` 云数据库结构（第六章）积累用户历史图纸后，可作为 RAG 的向量库基础。AI 可以学习"什么样的图片转化效果最好"，在新用户上传图片时给出智能建议。

---

## 十、技术亮点（简历/作品集素材）

本项目的技术含金量远超普通 UI 开发，值得在简历中突出：

| 关键词 | 说明 |
|--------|------|
| **CIEDE2000 颜色知觉算法** | 工业级色差算法，比 RGB 直比精确 10 倍以上 |
| **前端高性能计算** | 移动端实时处理 4 万像素点 × 291 色匹配，< 2 秒 |
| **通配架构设计** | ColorMatcher 解耦接口，算法与数据完全分离 |
| **云原生全栈** | 微信云开发实现存储/数据库/函数的完整闭环，零运维 |
| **AI Agent 扩展性** | 预留 ImageProcessor 接口，可直接作为 LangChain Tool 接入 |
