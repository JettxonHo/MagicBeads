# MagicBeads

> 用工业级色彩科学，把任意照片变成一张可拼的拼豆图纸。

MagicBeads 是一个微信小程序：用户上传一张图片，几秒内拿到一份带色号、带数量的拼豆图纸——该用什么颜色、各需要多少颗，一目了然。

看似柔软的手工场景，背后是一套严谨的色彩工程：CIEDE2000 色差算法、移动端高性能匹配、TypedArray 零分配优化、经过论文标准数据集验证的算法实现。

![CIEDE2000 vs RGB 颜色匹配对比](docs/algorithm-comparison.png)

同一张含蓝色渐变的测试图，在两种色差算法下匹配 291 色卡的结果。左半蓝色过渡带的差异肉眼可见——这正是 CIEDE2000 蓝色区域旋转校正（RT 项）发挥作用的地方。

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Vue](https://img.shields.io/badge/Vue-3.4-42b883.svg)
![Vite](https://img.shields.io/badge/Vite-5-646cff.svg)
![Tests](https://github.com/JettxonHo/MagicBeads/actions/workflows/test.yml/badge.svg)
![PRs](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)

## 为什么做这个

拼豆手工在国内很流行，但多数人卡在第一步：手里有图，却不知道该买什么颜色、各买多少。市面上的工具要么不准（RGB 直比，偏色严重），要么不可用。

MagicBeads 的核心赌注是：**用真正准确的色彩匹配算法，可以把"想拼"到"能拼"的门槛降到一次上传。** 准确性不是口号——它通过了 CIE 142-2001 标准的权威测试数据集（见下文「正确性验证」）。

## 功能

| 能力 | 说明 |
|------|------|
| 图片转图纸 | 上传相册/拍照，选择 10–200 网格尺寸，自动像素化并匹配最近色 |
| 彩色网格图 | Mard 291 色填充，双指缩放、单指拖动查看 |
| 色号标注图 | 每格色号文字 + 每 10 格加粗分隔线，便于拼装定位 |
| 完整图纸导出 | 标题 + 四周标尺 + 网格 + 材料清单，一键保存到相册 |
| 材料清单 | 按用量降序，含色块、HEX、数量，自动汇总总颗数与颜色种数 |
| 历史记录 | 本地存储 + 云数据库双层持久化，长按删除 |
| 微信分享 | 社交化分享卡片，好友可「我也要做」一键收藏 |

## 技术亮点

**1. CIEDE2000 颜色知觉算法，而非 RGB 直比**

RGB 欧几里得距离无法反映人眼感知：RGB(250,250,250) 与 RGB(240,240,240) 人眼觉得几乎相同，而 RGB(5,5,5) 与 RGB(15,15,15) 人眼觉得差别很大，但两者的 RGB 距离相同。MagicBeads 在 CIE L\*a\*b\* 空间计算工业级 ΔE\*00 色差，校正了亮度非线性、色度-色调交互权重、蓝色区域的旋转项（RT）。完整实现遵循 ISO 11664-6 标准，见 [src/core/ciede2000.js](src/core/ciede2000.js)。

**2. 移动端 4 万像素实时匹配**

200×200（4 万像素）× 291 色的全量匹配在主流手机上 < 3 秒。优化手段：色卡 LAB 值预计算为连续 `Float64Array`、匹配循环内联 `deltaEFlat` 消除函数调用与数组解构开销、透明像素分离后批量匹配、全过程零中间对象分配。详见 [src/core/color-matcher.js](src/core/color-matcher.js)。

**3. 通配架构：算法与品牌完全解耦**

`ColorMatcher` 只负责"RGB → 最近色"，不绑定任何色卡。换品牌（Perler / Artkal）只需替换数据源，算法层零改动。`src/core/` 严禁引用任何 UI 或框架 API，保证了算法层的纯净与可移植。

**4. 测试驱动，且测试真的抓到了 bug**

核心算法 100% 单元测试覆盖。CIEDE2000 实现通过了 Sharma, Wu, Dalal (2005) 论文的 34 组权威测试数据集。更重要的是，这套测试在引入时立刻暴露了一个潜伏的生产 bug——详见下文「正确性验证」。

## 架构概览

```
小程序客户端
├── pages/        index 首页 · result 结果页 · history 历史页
├── core/         纯算法层（零框架依赖）
│   ├── color-space.js   sRGB ↔ XYZ ↔ L*a*b* 转换
│   ├── ciede2000.js     CIEDE2000 ΔE*00（标准版 + 内联批量版）
│   ├── color-matcher.js 通配色号匹配器（品牌无关）
│   ├── pixelate.js      图片像素化 + 透明检测 + 匹配流水线
│   └── render.js        Canvas 渲染引擎（彩色/色号/完整图纸）
├── components/   GridViewer 缩放查看器 · MaterialList 材料清单
├── store/        Pinia 图纸状态
├── services/     history-service 本地+云双层持久化
└── data/         mard-colors.json（291 色预计算 LAB）

微信云开发
├── 云数据库 beads_history   图纸记录（indices / config / materialList）
├── 云存储 previews/         分享预览图（cloud fileID）
└── 云函数 pattern-service   getPattern / saveAndGetId
```

**图片处理流水线**：

```
图片 → Canvas 缩放到 N×N → 提取像素 RGBA → 透明像素分离(alpha<128→H1)
     → 不透明像素批量匹配(CIEDE2000) → 组装 indices → 渲染图纸
```

## 正确性验证

这是整个项目最硬的部分，也是它区别于"看起来能用"的玩具的地方。

**Sharma 2005 标准数据集**：CIEDE2000 的实现通过了 Sharma, Wu, Dalal 在论文 *"The CIEDE2000 Color-Difference Formula: Implementation Notes, Supplementary Test Data, and Mathematical Observations"* (DOI: 10.1002/col.20070) 中公布的 34 组权威测试用例，误差 < 0.0005。这套数据是 CIEDE2000 实现正确性的国际通行黄金标准。

```bash
npm test   # 54 个测试，包括 34 组 Sharma 标准数据集
```

**测试真的抓到了一个生产 bug**：项目里有两份 CIEDE2000 实现——`deltaE`（标准版，清晰可读）和 `deltaEFlat`（内联版，为 `matchBatch` 的高频调用优化）。引入测试后发现，`deltaEFlat` 的 RT 色调旋转项被错误地多乘了一个常数，导致蓝色区域的色差计算偏移约 0.06——而 `deltaEFlat` 正是生产环境颜色匹配实际调用的版本。也就是说，在没有测试之前，每张图纸的蓝紫色系都在悄悄偏色。

这个 bug 在视觉上不易察觉（拼豆本就是近似的），但它恰好发生在项目当作技术卖点强调的"精度"上。测试不仅证明了算法正确，还阻止了一个会持续损害产品质量的缺陷。

## 性能基准

| 网格尺寸 | 像素数 | 匹配目标耗时 | 渲染目标 | 内存目标 |
|---------|--------|------------|---------|---------|
| 20×20 | 400 | < 0.3s | < 50ms | < 30MB |
| 50×50 | 2,500 | < 0.8s | < 100ms | < 60MB |
| 100×100 | 10,000 | < 1.5s | < 300ms | < 100MB |
| 200×200 | 40,000 | < 3s | < 800ms | < 200MB |

数据来自 [SPEC.md](SPEC.md) 第九章。匹配阶段的可优化空间（Web Worker、分块渲染）已在 SPEC 中预留。

## 快速开始

### 环境要求

- Node.js ≥ 18
- 微信开发者工具（小程序运行时）
- 一个已开通**云开发**的微信小程序 AppID

### 运行

```bash
npm install
npm run dev:mp-weixin
```

编译产物输出到 `dist/dev/mp-weixin`，用微信开发者工具导入该目录即可预览。

### 测试

```bash
npm test
```

### 构建

```bash
npm run build:mp-weixin
```

产物输出到 `dist/build/mp-weixin`，通过微信开发者工具上传发布。

### 云开发配置

1. 在 [src/manifest.json](src/manifest.json) 中将 `mp-weixin.appid` 替换为你的小程序 AppID。
2. 在 [src/App.vue](src/App.vue) 的 `onLaunch` 中将 `wx.cloud.init` 的环境 ID 替换为你的云开发环境 ID。
3. 创建云数据库集合 `beads_history`，权限规则设为「仅创建者可读写」。
4. 在微信开发者工具中右键 `cloudfunctions/pattern-service` → 上传并部署。

> 云开发不可用时，应用自动降级为纯本地存储，核心功能不受影响。

## 项目结构

```
MagicBeads/
├── src/
│   ├── pages/
│   │   ├── index/index.vue      # 首页：上传 + 尺寸选择 + 生成
│   │   ├── result/index.vue     # 结果页：彩色/色号/清单 Tab + 保存 + 分享
│   │   └── history/index.vue    # 历史记录页
│   ├── core/                    # 纯算法层（零框架依赖）
│   ├── components/
│   │   ├── GridViewer/          # 双指缩放 / 单指拖动查看器
│   │   └── MaterialList/        # 材料清单 + 统计栏
│   ├── services/
│   │   └── history-service.js   # 本地存储 + 云端双层持久化
│   ├── store/pattern.js         # Pinia 状态
│   └── data/mard-colors.json    # Mard 291 色卡（含预计算 LAB）
├── tests/                       # vitest 单元测试（算法层）
├── cloudfunctions/
│   └── pattern-service/         # 云函数（含入参校验 + 字段白名单）
├── docs/                        # 算法对比图与交互演示
└── PRD.md / SPEC.md             # 产品需求与技术规格（单一事实来源）
```

## 路线图

已规划但尚未实现的功能，欢迎贡献：

- 多品牌色卡（Perler / Artkal）——架构已解耦，只需补充数据源
- AI 文生图 → 直接生成图纸（ImageProcessor 接口已预留）
- 历史记录云端分页
- 色卡浏览器（SPEC 第七章已有完整设计）
- 图纸单格颜色编辑

## 贡献

欢迎 Issue 和 PR。开发约定见 [CONTRIBUTING.md](CONTRIBUTING.md)。

核心约束：`src/core/` 是纯算法层，严禁引入任何 UI 或框架 API；任何算法改动请补充对应的单元测试。

## 致谢

- CIEDE2000 实现参考 Sharma, Wu, Dalal (2005) 的标准与测试数据集
- 色卡数据基于 Mard 291 色
- 构建于 UniApp (Vue 3) + 微信云开发之上

## License

MIT License — 见 [LICENSE](LICENSE)。
