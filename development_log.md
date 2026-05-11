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

## D3: 颜色匹配引擎
**日期**: 待开始
**状态**: 待进行

